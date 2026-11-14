import { getColorById } from '@/lib/lego/colors'
import type { MosaicProject, PartListItem } from '@/types'

export const PROJECT_LIMITS = { maxDimension: 128, maxLayers: 64, maxVoxels: 262144 }

export function assertDimensions(width: number, height: number, max = 128): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > max || height > max || width * height > max * max) {
    throw new Error(`尺寸必须为 1 到 ${max} 的整数`)
  }
}

export function validateMatrix(matrix: unknown, options: { allowEmpty?: boolean; allowHoles?: boolean } = {}): { width: number; height: number } {
  if (!Array.isArray(matrix)) throw new Error('颜色矩阵格式无效')
  if (matrix.length === 0 && options.allowEmpty) return { width: 0, height: 0 }
  if (matrix.length === 0 || !Array.isArray(matrix[0])) throw new Error('颜色矩阵为空')
  const width = matrix[0].length
  assertDimensions(width, matrix.length)
  for (const row of matrix) {
    if (!Array.isArray(row) || row.length !== width) throw new Error('颜色矩阵每行宽度必须一致')
    for (const color of row) {
      if (!Number.isInteger(color) || (color === -1 ? !options.allowHoles : !getColorById(color))) throw new Error('颜色矩阵包含无效颜色')
    }
  }
  return { width, height: matrix.length }
}

export function validateLayers(layers: unknown): { width: number; height: number; layerCount: number } {
  if (!Array.isArray(layers) || layers.length === 0 || layers.length > PROJECT_LIMITS.maxLayers) throw new Error('层数必须为 1 到 64')
  const size = validateMatrix(layers[0], { allowHoles: true })
  if (size.width * size.height * layers.length > PROJECT_LIMITS.maxVoxels) throw new Error('模型体素数量超出限制')
  let occupied = false
  for (const layer of layers) {
    const current = validateMatrix(layer, { allowHoles: true })
    if (current.width !== size.width || current.height !== size.height) throw new Error('所有层的尺寸必须一致')
    if (layer.some((row: number[]) => row.some(color => color !== -1))) occupied = true
  }
  if (!occupied) throw new Error('模型中没有可用零件')
  return { ...size, layerCount: layers.length }
}

function partsFromMatrices(matrices: number[][][]): PartListItem[] {
  const counts = new Map<number, number>()
  for (const matrix of matrices) for (const row of matrix) for (const id of row) {
    if (id !== -1) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts].map(([colorId, quantity]) => {
    const color = getColorById(colorId)
    if (!color) throw new Error('零件包含无效颜色')
    return { partNum: '3024', partName: 'Plate 1×1', colorId, colorName: color.name, quantity }
  }).sort((a, b) => b.quantity - a.quantity || a.colorId - b.colorId)
}

export function buildPartsList(matrix: number[][]): PartListItem[] {
  validateMatrix(matrix, { allowEmpty: true })
  return partsFromMatrices([matrix])
}

export function buildPartsListFromLayers(layers: number[][][]): PartListItem[] {
  validateLayers(layers)
  return partsFromMatrices(layers)
}

export function projectLayersToMosaic(layers: number[][][]): number[][] {
  const { width, height } = validateLayers(layers)
  const projection = Array.from({ length: height }, () => Array<number>(width).fill(-1))
  for (const layer of layers) for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) {
    if (layer[z][x] !== -1) projection[z][x] = layer[z][x]
  }
  return projection
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readDate(value: unknown): Date {
  const date = value instanceof Date ? new Date(value) : typeof value === 'string' ? new Date(value) : new Date(NaN)
  if (!Number.isFinite(date.getTime())) throw new Error('项目日期无效')
  return date
}

function readMatrix(value: unknown, allowHoles: boolean): number[][] {
  validateMatrix(value, { allowEmpty: !allowHoles, allowHoles })
  if (!Array.isArray(value)) throw new Error('颜色矩阵格式无效')
  return value.map(row => {
    if (!Array.isArray(row)) throw new Error('颜色矩阵格式无效')
    return row.map(color => {
      if (typeof color !== 'number') throw new Error('颜色值无效')
      return color
    })
  })
}

/** Recover derived metadata from valid matrix data; reject malformed source data. */
export function normalizeProject(value: unknown): MosaicProject {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim() || typeof value.name !== 'string' || !value.name.trim()) throw new Error('项目标识或名称无效')
  if (value.colorMode !== 'common' && value.colorMode !== 'precise') throw new Error('颜色模式无效')
  const sourceType = value.sourceType ?? (value.originalImage === '' && value.is3D === true ? 'obj' : 'image')
  if (sourceType !== 'image' && sourceType !== 'obj' && sourceType !== 'depth') throw new Error('项目来源类型无效')
  if (typeof value.originalImage !== 'string' || (value.originalImage === '' ? sourceType !== 'obj' : !/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i.test(value.originalImage))) throw new Error('项目图片必须为有效的 data URL')
  let layers: number[][][] | undefined
  let mosaicData: number[][]
  let width: number
  let height: number
  if (value.is3D === true) {
    const size = validateLayers(value.layers)
    if (!Array.isArray(value.layers)) throw new Error('层数据无效')
    layers = value.layers.map(layer => readMatrix(layer, true))
    mosaicData = projectLayersToMosaic(layers)
    width = size.width
    height = size.height
  } else {
    mosaicData = readMatrix(value.mosaicData, false)
    if (mosaicData.length) {
      width = mosaicData[0].length
      height = mosaicData.length
    } else {
      if (typeof value.width !== 'number' || typeof value.height !== 'number') throw new Error('项目尺寸无效')
      assertDimensions(value.width, value.height)
      width = value.width
      height = value.height
    }
  }
  const project: MosaicProject = {
    id: value.id, name: value.name, createdAt: readDate(value.createdAt), updatedAt: readDate(value.updatedAt),
    originalImage: value.originalImage, sourceType, width, height, colorMode: value.colorMode,
    mosaicData, partsList: layers ? buildPartsListFromLayers(layers) : buildPartsList(mosaicData), is3D: Boolean(layers),
  }
  if (layers) project.layers = layers
  if (typeof value.estimatedPrice === 'number' && Number.isFinite(value.estimatedPrice) && value.estimatedPrice >= 0) project.estimatedPrice = value.estimatedPrice
  return project
}

export function validateProject(value: unknown): void {
  normalizeProject(value)
}

export function createImageProject(name: string, dataUrl: string, width: number, height: number): MosaicProject {
  assertDimensions(width, height)
  return normalizeProject({
    id: crypto.randomUUID(), name, originalImage: dataUrl, sourceType: 'image', width, height, colorMode: 'common',
    createdAt: new Date(), updatedAt: new Date(), mosaicData: [], partsList: [],
  })
}

export function createModelProject(name: string): MosaicProject {
  return normalizeProject({
    id: crypto.randomUUID(), name, originalImage: '', sourceType: 'obj', width: 1, height: 1, colorMode: 'common',
    createdAt: new Date(), updatedAt: new Date(), mosaicData: [], partsList: [],
  })
}
