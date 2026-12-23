import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById, getMaxColorId } from '@/lib/lego/colors'
import { LEGO_UNITS } from '@/lib/lego/geometry'

export interface BrickGroup {
  colorId: number
  color: string
  /** x, y, z of every brick, centered on the baseplate. */
  positions: Float32Array
}

/**
 * Mark the bricks with a brick on all 26 sides. Checking only the six faces is not enough:
 * plates are narrower than a stud, so bricks also show through the gaps at a diagonal.
 */
function findHidden({ width, depth, layers, cells }: VoxelGrid): Uint8Array {
  let filled = new Uint8Array(cells.length)
  for (let index = 0; index < cells.length; index++) filled[index] = cells[index] === -1 ? 0 : 1
  // Requiring filled neighbors along one axis after another covers the whole 3 x 3 x 3 block.
  for (const [stride, size] of [[1, width], [width, depth], [width * depth, layers]]) {
    const next = new Uint8Array(filled.length)
    // The first and last cells along the axis have no neighbor on one side, so they stay visible.
    for (let start = 0; start < filled.length; start += stride * size) {
      const end = start + stride * (size - 1)
      for (let index = start + stride; index < end; index++) next[index] = filled[index - stride] & filled[index] & filled[index + stride]
    }
    filled = next
  }
  return filled
}

/** Positions of the bricks that can be seen, by color. */
export function groupBricks(grid: VoxelGrid): BrickGroup[] {
  const { width, depth, layers, cells } = grid
  const { counts } = inspectGrid(grid, { allowHoles: true })
  const hidden = findHidden(grid)
  const hiddenCounts = new Int32Array(getMaxColorId() + 1)
  for (let index = 0; index < cells.length; index++) if (hidden[index]) hiddenCounts[cells[index]]++
  const groups = new Map<number, BrickGroup & { used: number }>()
  for (const [colorId, total] of counts) {
    const count = total - hiddenCounts[colorId]
    if (count) groups.set(colorId, { colorId, color: getColorById(colorId)?.hex ?? '#ccc', positions: new Float32Array(count * 3), used: 0 })
  }
  let index = 0
  for (let y = 0; y < layers; y++) for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++, index++) {
    const group = hidden[index] ? undefined : groups.get(cells[index])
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
