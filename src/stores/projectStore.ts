import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { MosaicProject, AppSettings } from '@/types'
import type { GridSummary, VoxelGrid } from '@/lib/compute/voxel-grid'
import { partsFromSummary } from '@/lib/project'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validDimension(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 128 ? value : fallback
}

/** A generated design. `summary` must describe `grid`; the generators validate both. */
export interface GenerationResult {
  grid: VoxelGrid
  summary: GridSummary
  is3D: boolean
  colorMode: MosaicProject['colorMode']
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

      setCurrentProject: (project) => set({ currentProject: project }),

      commitGeneration: (projectId, { grid, summary, is3D, colorMode }) => {
        const current = get().currentProject
        if (!current || current.id !== projectId) return false
        set({ currentProject: {
          ...current, grid, is3D, colorMode, width: grid.width, height: grid.depth,
          partsList: partsFromSummary(summary), estimatedPrice: undefined, updatedAt: new Date(),
        } })
        return true
      },

      markSaved: (id) => set((state) => ({ savedProjectIds: [id, ...state.savedProjectIds.filter(saved => saved !== id)], lastProjectId: state.currentProject?.id === id ? id : state.lastProjectId })),
      forgetSaved: (id) => set((state) => ({
        savedProjectIds: state.savedProjectIds.filter(saved => saved !== id),
        lastProjectId: state.lastProjectId === id ? null : state.lastProjectId,
        currentProject: state.currentProject?.id === id ? null : state.currentProject,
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
