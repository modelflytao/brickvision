import { getColorById, getMaxColorId } from '@/lib/lego/colors'
import { VOXEL_LIMITS } from './limits'

/** Color ids in `(y * depth + z) * width + x` order; -1 is an empty cell. */
export interface VoxelGrid {
  readonly width: number
  readonly depth: number
  readonly layers: number
  readonly cells: Int32Array
}

/** Structural check for data that crossed a worker boundary. Colors are validated separately. */
export function isVoxelGrid(value: unknown): value is VoxelGrid {
  if (typeof value !== 'object' || value === null) return false
  const { width, depth, layers, cells } = value as Partial<Record<keyof VoxelGrid, unknown>>
  if (![width, depth, layers].every(size => Number.isSafeInteger(size) && Number(size) > 0)) return false
  return cells instanceof Int32Array && cells.length === Number(width) * Number(depth) * Number(layers)
}

export function gridFromLayers(source: number[][][]): VoxelGrid {
  const layers = source.length, depth = source[0]?.length ?? 0, width = source[0]?.[0]?.length ?? 0
  if (!width || !depth) throw new Error('颜色矩阵为空')
  const cells = new Int32Array(width * depth * layers)
  let offset = 0
  for (const layer of source) {
    if (layer.length !== depth) throw new Error('所有层的尺寸必须一致')
    for (const row of layer) {
      if (row.length !== width) throw new Error('颜色矩阵每行宽度必须一致')
      cells.set(row, offset)
      offset += width
    }
  }
  return { width, depth, layers, cells }
}

export function gridToLayers({ width, depth, layers, cells }: VoxelGrid): number[][][] {
  return Array.from({ length: layers }, (_, y) => Array.from({ length: depth }, (_, z) => {
    const start = (y * depth + z) * width
    return Array.from(cells.subarray(start, start + width))
  }))
}

export interface GridSummary {
  readonly occupied: number
  /** Bricks per color id, in the order the colors first appear. */
  readonly counts: ReadonlyMap<number, number>
}

export function assertGridSize(width: number, depth: number, layers: number): void {
  if (!Number.isInteger(layers) || layers < 1 || layers > VOXEL_LIMITS.layers) throw new Error(`层数必须为 1 到 ${VOXEL_LIMITS.layers}`)
  const isSide = (size: number, max: number) => Number.isInteger(size) && size >= 1 && size <= max
  if (!isSide(width, VOXEL_LIMITS.width) || !isSide(depth, VOXEL_LIMITS.depth)) throw new Error(`尺寸必须为 1 到 ${VOXEL_LIMITS.width} 的整数`)
  if (width * depth * layers > VOXEL_LIMITS.cells) throw new Error('模型体素数量超出限制')
}

/** Validate every cell and count the bricks in one pass. */
export function inspectGrid({ width, depth, layers, cells }: VoxelGrid, { allowHoles }: { allowHoles: boolean }): GridSummary {
  assertGridSize(width, depth, layers)
  if (cells.length !== width * depth * layers) throw new Error('颜色矩阵格式无效')
  // Slot 0 counts holes and slot id + 1 counts a color. Writes outside the table are dropped,
  // which leaves the total short. Counting without branches is several times faster.
  const slots = new Int32Array(getMaxColorId() + 2)
  for (let index = 0; index < cells.length; index++) slots[cells[index] + 1]++
  const holes = slots[0]
  let counted = holes, colors = 0
  for (let slot = 1; slot < slots.length; slot++) {
    if (slots[slot] === 0) continue
    if (!getColorById(slot - 1)) throw new Error('颜色矩阵包含无效颜色')
    counted += slots[slot]
    colors++
  }
  if (counted !== cells.length || (holes > 0 && !allowHoles)) throw new Error('颜色矩阵包含无效颜色')
  if (colors === 0) throw new Error('模型中没有可用零件')
  const counts = new Map<number, number>()
  for (let index = 0; counts.size < colors; index++) {
    const id = cells[index], count = slots[id + 1]
    if (id === -1 || count === 0) continue
    counts.set(id, count)
    slots[id + 1] = 0
  }
  return { occupied: cells.length - holes, counts }
}

const topViews = new WeakMap<VoxelGrid, VoxelGrid>()

/** The colors seen from above, as a one-layer grid. */
export function topView(grid: VoxelGrid): VoxelGrid {
  if (grid.layers === 1) return grid
  const known = topViews.get(grid)
  if (known) return known
  const { width, depth, layers, cells } = grid
  const area = width * depth
  const top = cells.slice((layers - 1) * area)
  for (let index = 0; index < area; index++) {
    for (let below = index + (layers - 2) * area; top[index] === -1 && below >= 0; below -= area) top[index] = cells[below]
  }
  const view = { width, depth, layers: 1, cells: top }
  topViews.set(grid, view)
  return view
}
