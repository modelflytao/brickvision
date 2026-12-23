import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from '@/lib/lego/colors'
import { LEGO_UNITS } from '@/lib/lego/geometry'

export interface BrickGroup {
  colorId: number
  color: string
  /** x, y, z of every brick, centered on the baseplate. */
  positions: Float32Array
}

export function groupBricks(grid: VoxelGrid): BrickGroup[] {
  const { width, depth, layers, cells } = grid
  const { counts } = inspectGrid(grid, { allowHoles: true })
  const groups = new Map<number, BrickGroup & { used: number }>()
  for (const [colorId, count] of counts) {
    groups.set(colorId, { colorId, color: getColorById(colorId)?.hex ?? '#ccc', positions: new Float32Array(count * 3), used: 0 })
  }
  let index = 0
  for (let y = 0; y < layers; y++) for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) {
    const group = groups.get(cells[index++])
    if (!group) continue
    group.positions[group.used++] = x - width / 2 + 0.5
    group.positions[group.used++] = y * LEGO_UNITS.PLATE_HEIGHT
    group.positions[group.used++] = z - depth / 2 + 0.5
  }
  return Array.from(groups.values(), ({ colorId, color, positions }) => ({ colorId, color, positions }))
}

interface NumberBuffer { fill(value: number): unknown; [index: number]: number }

/** Fill column-major 4 x 4 matrices that only translate. */
export function writeBrickMatrices(positions: Float32Array, target: NumberBuffer): void {
  target.fill(0)
  for (let source = 0, offset = 0; source < positions.length; source += 3, offset += 16) {
    target[offset] = target[offset + 5] = target[offset + 10] = target[offset + 15] = 1
    target[offset + 12] = positions[source]
    target[offset + 13] = positions[source + 1]
    target[offset + 14] = positions[source + 2]
  }
}
