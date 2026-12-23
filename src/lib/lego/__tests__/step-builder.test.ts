import { describe, expect, it } from 'vitest'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { buildStepIndex, readStep } from '../step-builder'

const mosaic = (matrix: number[][], partsPerStep: number) => buildStepIndex(gridFromLayers([matrix]), false, partsPerStep)
const model = (layers: number[][][], partsPerStep: number) => buildStepIndex(gridFromLayers(layers), true, partsPerStep)
const allSteps = (index: ReturnType<typeof buildStepIndex>) => index.ranges.map((_, position) => readStep(index, position))

describe('build steps', () => {
  it('numbers the steps and covers every cell', () => {
    const steps = allSteps(mosaic([[0, 15, 4], [1, 2, 3]], 4))
    expect(steps.map(step => [step.stepNumber, step.totalSteps])).toEqual([[1, 2], [2, 2]])
    expect(steps.map(step => step.parts.reduce((sum, part) => sum + part.positions.length, 0))).toEqual([4, 2])
    expect(steps.flatMap(step => step.parts.flatMap(part => part.positions.map(({ x, y }) => [part.colorId, x, y])))).toEqual([
      [0, 0, 0], [15, 1, 0], [4, 2, 0], [1, 0, 1], [2, 1, 1], [3, 2, 1],
    ])
  })

  it('keeps color groups in first-seen order', () => {
    const [step] = allSteps(mosaic([[0, 0, 15], [15, 4, 0]], 6))
    expect(step).toEqual({ stepNumber: 1, totalSteps: 1, parts: [
      { partNum: '3024', colorId: 0, positions: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 1 }] },
      { partNum: '3024', colorId: 15, positions: [{ x: 2, y: 0 }, { x: 0, y: 1 }] },
      { partNum: '3024', colorId: 4, positions: [{ x: 1, y: 1 }] },
    ] })
  })

  it('counts distinct colors per step', () => {
    expect(mosaic([[0, 0, 15, 4, 0, 4]], 3).ranges).toEqual([
      { layerIndex: 0, start: 0, end: 3, colorCount: 2 }, { layerIndex: 0, start: 3, end: 6, colorCount: 2 },
    ])
  })

  it('starts a new step on every layer and skips holes', () => {
    const index = model([[[0, 0], [0, 0]], [[1, -1], [-1, 1]]], 3)
    expect(index.ranges.map(range => [range.layerIndex, range.start, range.end])).toEqual([[0, 0, 3], [0, 3, 4], [1, 4, 8]])
    expect(readStep(index, 2)).toEqual({ stepNumber: 3, totalSteps: 3, layerIndex: 1, totalLayers: 2, parts: [
      { partNum: '3024', colorId: 1, positions: [{ x: 0, y: 0, z: 1 }, { x: 1, y: 1, z: 1 }] },
    ] })
  })

  it('skips empty layers without creating steps', () => {
    const index = model([[[1]], [[-1]], [[4]]], 5)
    expect(index.ranges.map(range => range.layerIndex)).toEqual([0, 2])
    expect(readStep(index, 1).totalLayers).toBe(3)
  })

  it('rejects step sizes that are not positive integers and unknown steps', () => {
    for (const size of [0, -1, 0.5, NaN, Infinity]) expect(() => mosaic([[0]], size)).toThrow('每步零件数必须是正整数')
    expect(() => readStep(mosaic([[0]], 1), 1)).toThrow('搭建步骤不存在')
  })
})
