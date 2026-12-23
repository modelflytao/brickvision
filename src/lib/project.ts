import { assertGridSize, gridToLayers, inspectGrid, topView, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from '@/lib/lego/colors'
import type { MosaicProject, PartListItem } from '@/types'

/** The stored form of a project. Its fields have not changed since the first release. */
export interface ProjectRecord {
  id: string
  name: string
  createdAt: Date
  updatedAt: Date
  originalImage: string
  sourceType: NonNullable<MosaicProject['sourceType']>
  width: number
  height: number
  colorMode: MosaicProject['colorMode']
  mosaicData: number[][]
  layers?: number[][][]
  is3D: boolean
  partsList: PartListItem[]
  estimatedPrice?: number
}

export function assertDimensions(width: number, height: number): void {
  assertGridSize(width, height, 1)
}

export function partsFromSummary({ counts }: GridSummary): PartListItem[] {
  return [...counts].map(([colorId, quantity]) => {
    const color = getColorById(colorId)
    if (!color) throw new Error('零件包含无效颜色')
    return { partNum: '3024', partName: 'Plate 1×1', colorId, colorName: color.name, quantity }
  }).sort((a, b) => b.quantity - a.quantity || a.colorId - b.colorId)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readDate(value: unknown): Date {
  const date = value instanceof Date ? new Date(value) : typeof value === 'string' ? new Date(value) : new Date(NaN)
  if (!Number.isFinite(date.getTime())) throw new Error('项目日期无效')
  return date
}

/** Read nested arrays of unknown origin. Colors are only checked to be 32-bit integers here. */
export function readLayers(value: unknown): VoxelGrid {
  if (!Array.isArray(value)) throw new Error('层数必须为 1 到 64')
  const source: unknown[] = value
  const first = source[0]
  const rows: unknown[] = Array.isArray(first) ? first : []
  const width = Array.isArray(rows[0]) ? rows[0].length : 0, depth = rows.length
  if (source.length > 0 && !Array.isArray(first)) throw new Error('颜色矩阵格式无效')
  if (source.length > 0 && !Array.isArray(rows[0])) throw new Error('颜色矩阵为空')
  assertGridSize(width, depth, source.length)
  const cells = new Int32Array(width * depth * source.length)
  let offset = 0
  for (const layer of source) {
    if (!Array.isArray(layer)) throw new Error('颜色矩阵格式无效')
    if (layer.length !== depth) throw new Error('所有层的尺寸必须一致')
    for (const row of layer) {
      if (!Array.isArray(row)) throw new Error('颜色矩阵格式无效')
      if (row.length !== width) throw new Error(layer === first ? '颜色矩阵每行宽度必须一致' : '所有层的尺寸必须一致')
      for (const color of row) {
        cells[offset] = color
        // The assignment converts to a 32-bit integer; anything it changed was not a color id.
        if (cells[offset++] !== color) throw new Error('颜色矩阵包含无效颜色')
      }
    }
  }
  return { width, depth, layers: source.length, cells }
}

function readMetadata(value: Record<string, unknown>) {
  const { id, name, colorMode, originalImage, estimatedPrice } = value
  if (typeof id !== 'string' || !id.trim() || typeof name !== 'string' || !name.trim()) throw new Error('项目标识或名称无效')
  if (colorMode !== 'common' && colorMode !== 'precise') throw new Error('颜色模式无效')
  const sourceType = value.sourceType ?? (originalImage === '' && value.is3D === true ? 'obj' : 'image')
  if (sourceType !== 'image' && sourceType !== 'obj' && sourceType !== 'depth') throw new Error('项目来源类型无效')
  if (typeof originalImage !== 'string' || (originalImage === '' ? sourceType !== 'obj' : !/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i.test(originalImage))) throw new Error('项目图片必须为有效的 data URL')
  const hasPrice = typeof estimatedPrice === 'number' && Number.isFinite(estimatedPrice) && estimatedPrice >= 0
  return {
    id, name, createdAt: readDate(value.createdAt), updatedAt: readDate(value.updatedAt),
    originalImage, sourceType, colorMode, ...(hasPrice ? { estimatedPrice } : {}),
  } as const
}

function draftSize(width: unknown, height: unknown): { width: number; height: number } {
  if (typeof width !== 'number' || typeof height !== 'number') throw new Error('项目尺寸无效')
  assertDimensions(width, height)
  return { width, height }
}

/** Recover derived metadata from valid cells; reject malformed source data. */
export function projectFromRecord(value: unknown): MosaicProject {
  if (!isRecord(value)) throw new Error('项目标识或名称无效')
  const metadata = readMetadata(value)
  const is3D = value.is3D === true
  if (!is3D && !Array.isArray(value.mosaicData)) throw new Error('颜色矩阵格式无效')
  if (!is3D && Array.isArray(value.mosaicData) && value.mosaicData.length === 0) {
    return { ...metadata, ...draftSize(value.width, value.height), grid: null, is3D, partsList: [] }
  }
  const grid = readLayers(is3D ? value.layers : [value.mosaicData])
  return { ...metadata, width: grid.width, height: grid.depth, grid, is3D, partsList: partsFromSummary(inspectGrid(grid, { allowHoles: is3D })) }
}

/** Validate a project and convert it to its stored form. */
export function projectToRecord(project: MosaicProject): ProjectRecord {
  const metadata = readMetadata({ ...project })
  const { grid, is3D } = project
  if (!grid) return { ...metadata, ...draftSize(project.width, project.height), mosaicData: [], partsList: [], is3D: false }
  const partsList = partsFromSummary(inspectGrid(grid, { allowHoles: is3D }))
  const [mosaicData] = gridToLayers(topView(grid))
  return { ...metadata, width: grid.width, height: grid.depth, mosaicData, partsList, is3D, ...(is3D ? { layers: gridToLayers(grid) } : {}) }
}

function createDraft(draft: Pick<MosaicProject, 'name' | 'originalImage' | 'sourceType' | 'width' | 'height'>): MosaicProject {
  const now = new Date()
  return projectFromRecord({ ...draft, id: crypto.randomUUID(), colorMode: 'common', createdAt: now, updatedAt: now, mosaicData: [] })
}

export function createImageProject(name: string, dataUrl: string, width: number, height: number): MosaicProject {
  return createDraft({ name, originalImage: dataUrl, sourceType: 'image', width, height })
}

export function createModelProject(name: string): MosaicProject {
  return createDraft({ name, originalImage: '', sourceType: 'obj', width: 1, height: 1 })
}
