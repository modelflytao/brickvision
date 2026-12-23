import type { VoxelGrid } from '@/lib/compute/voxel-grid'
import type { BuildStep } from '@/types'
import { getMaxColorId } from './colors'

/** The bricks of one step: every occupied cell from `start` up to, but not including, `end`. */
export interface StepRange {
  readonly layerIndex: number
  readonly start: number
  readonly end: number
  readonly colorCount: number
}

export interface StepIndex {
  readonly grid: VoxelGrid
  readonly is3D: boolean
  readonly ranges: readonly StepRange[]
}

export function validatePartsPerStep(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('每步零件数必须是正整数')
}

/** Split every layer, row by row, into steps of at most `partsPerStep` bricks. */
export function buildStepIndex(grid: VoxelGrid, is3D: boolean, partsPerStep: number): StepIndex {
  validatePartsPerStep(partsPerStep)
  const { cells, layers } = grid
  const area = grid.width * grid.depth
  const ranges: StepRange[] = []
  // The number of the step in which a color was last seen, starting at 1.
  const lastStep = new Int32Array(getMaxColorId() + 1)
  for (let layerIndex = 0; layerIndex < layers; layerIndex++) {
    const layerEnd = (layerIndex + 1) * area
    let used = 0, start = 0, end = 0, colorCount = 0
    const finish = () => {
      if (used > 0) ranges.push({ layerIndex, start, end, colorCount })
      used = colorCount = 0
    }
    for (let index = layerIndex * area; index < layerEnd; index++) {
      const color = cells[index]
      if (color < 0) continue
      if (used === partsPerStep) finish()
      if (used++ === 0) start = index
      end = index + 1
      if (lastStep[color] !== ranges.length + 1) {
        lastStep[color] = ranges.length + 1
        colorCount++
      }
    }
    finish()
  }
  return { grid, is3D, ranges }
}

/** List the bricks of one step, grouped by color in the order the colors first appear. */
export function readStep({ grid, is3D, ranges }: StepIndex, position: number): BuildStep {
  const range = ranges[position]
  if (!range) throw new Error('搭建步骤不存在')
  const { width, depth, layers, cells } = grid
  const { layerIndex, start, end } = range
  const layerStart = layerIndex * width * depth
  const groups = new Map<number, BuildStep['parts'][number]>()
  for (let index = start; index < end; index++) {
    const colorId = cells[index]
    if (colorId < 0) continue
    let group = groups.get(colorId)
    if (!group) groups.set(colorId, group = { partNum: '3024', colorId, positions: [] })
    const offset = index - layerStart
    group.positions.push({ x: offset % width, y: Math.floor(offset / width), ...(is3D ? { z: layerIndex } : {}) })
  }
  return {
    stepNumber: position + 1, totalSteps: ranges.length,
    ...(is3D ? { layerIndex, totalLayers: layers } : {}),
    parts: [...groups.values()],
  }
}
