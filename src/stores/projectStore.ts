import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { MosaicProject, AppSettings, PartListItem } from '@/types'
import { normalizeProject } from '@/lib/project'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validDimension(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 128 ? value : fallback
}

export interface GenerationResult {
  mosaicData: number[][]
  layers?: number[][][]
  width: number
  height: number
  colorMode: MosaicProject['colorMode']
  partsList: PartListItem[]
}

interface ProjectState {
  // 当前项目
  currentProject: MosaicProject | null

  // 已保存的项目列表（仅ID和元数据）
  savedProjectIds: string[]
  lastProjectId: string | null

  // 应用设置
  settings: AppSettings

  // Actions
  setCurrentProject: (project: MosaicProject | null) => void
  updateCurrentProject: (updates: Partial<MosaicProject>) => void
  setMosaicData: (data: number[][]) => void
  setLayersData: (layers: number[][][]) => void // 3D 模式
  setPartsList: (parts: PartListItem[]) => void
  setEstimatedPrice: (price: number) => void
  commitGeneration: (projectId: string, result: GenerationResult) => boolean
  markSaved: (id: string) => void
  forgetSaved: (id: string) => void

  // 设置
  updateSettings: (settings: Partial<AppSettings>) => void
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      currentProject: null,
      savedProjectIds: [],
      lastProjectId: null,
      settings: {
        colorMode: 'common',
        defaultWidth: 32,
        defaultHeight: 32,
        showPriceEstimate: true,
      },

      setCurrentProject: (project) => set({ currentProject: project ? normalizeProject(project) : null }),

      commitGeneration: (projectId, result) => {
        const current = get().currentProject
        if (!current || current.id !== projectId) return false
        const project = normalizeProject({ ...current, ...result, is3D: Boolean(result.layers), updatedAt: new Date(), estimatedPrice: undefined })
        if (project.width !== result.width || project.height !== result.height) throw new Error('生成尺寸与数据不一致')
        set({ currentProject: project })
        return true
      },

      markSaved: (id) => set((state) => ({ savedProjectIds: [id, ...state.savedProjectIds.filter(saved => saved !== id)], lastProjectId: state.currentProject?.id === id ? id : state.lastProjectId })),
      forgetSaved: (id) => set((state) => ({
        savedProjectIds: state.savedProjectIds.filter(saved => saved !== id),
        lastProjectId: state.lastProjectId === id ? null : state.lastProjectId,
        currentProject: state.currentProject?.id === id ? null : state.currentProject,
      })),

      updateCurrentProject: (updates) =>
        set((state) => ({
          currentProject: state.currentProject
            ? normalizeProject({ ...state.currentProject, ...updates, updatedAt: new Date() })
            : null,
        })),

      setMosaicData: (data) =>
        set((state) => ({
          currentProject: state.currentProject
            ? normalizeProject({ ...state.currentProject, mosaicData: data, is3D: false, layers: undefined, updatedAt: new Date(), estimatedPrice: undefined })
            : null,
        })),

      setLayersData: (layers) =>
        set((state) => ({
          currentProject: state.currentProject
            ? normalizeProject({ ...state.currentProject, layers, is3D: true, updatedAt: new Date(), estimatedPrice: undefined })
            : null,
        })),

      setPartsList: (parts) =>
        set((state) => ({
          currentProject: state.currentProject
            ? { ...state.currentProject, partsList: parts, updatedAt: new Date() }
            : null,
        })),

      setEstimatedPrice: (price) =>
        set((state) => ({
          currentProject: state.currentProject
            ? { ...state.currentProject, estimatedPrice: price, updatedAt: new Date() }
            : null,
        })),

      updateSettings: (newSettings) =>
        set((state) => ({
          settings: { ...state.settings, ...newSettings },
        })),
    }),
    {
      name: 'brick-vision-project',
      merge: (persisted, current) => {
        if (!isRecord(persisted)) return current
        const settings = isRecord(persisted.settings) ? persisted.settings : {}
        const mode = settings.colorMode === 'common' || settings.colorMode === 'precise' ? settings.colorMode : current.settings.colorMode
        return {
          ...current,
          settings: {
            colorMode: mode,
            defaultWidth: validDimension(settings.defaultWidth, current.settings.defaultWidth),
            defaultHeight: validDimension(settings.defaultHeight, current.settings.defaultHeight),
            showPriceEstimate: typeof settings.showPriceEstimate === 'boolean' ? settings.showPriceEstimate : current.settings.showPriceEstimate,
          },
          savedProjectIds: Array.isArray(persisted.savedProjectIds) ? [...new Set(persisted.savedProjectIds.filter((id): id is string => typeof id === 'string' && id.length > 0))] : [],
          lastProjectId: typeof persisted.lastProjectId === 'string' && persisted.lastProjectId.length > 0 ? persisted.lastProjectId : null,
        }
      },
      partialize: (state) => ({
        settings: state.settings,
        savedProjectIds: state.savedProjectIds,
        lastProjectId: state.lastProjectId,
      }),
    }
  )
)
