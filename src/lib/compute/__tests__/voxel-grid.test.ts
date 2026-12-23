import { describe, expect, it } from 'vitest'
import { gridFromLayers, gridToLayers, isVoxelGrid } from '../voxel-grid'

describe('voxel grid', () => {
  const layers = [[[1, 2, 3], [4, 5, 6]], [[7, 8, 9], [10, 11, -1]]]

  it('round-trips layers in [y][z][x] order', () => {
    const grid = gridFromLayers(layers)
    expect(grid).toEqual({ width: 3, depth: 2, layers: 2, cells: Int32Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, -1) })
    expect(gridToLayers(grid)).toEqual(layers)
  })

  it('rejects ragged rows and layers', () => {
    expect(() => gridFromLayers([[[1, 2], [3]]])).toThrow()
    expect(() => gridFromLayers([[[1], [2]], [[3]]])).toThrow()
    expect(() => gridFromLayers([])).toThrow()
    expect(() => gridFromLayers([[[]]])).toThrow()
  })

  it('recognizes only grids whose cells match their dimensions', () => {
    const grid = gridFromLayers(layers)
    expect(isVoxelGrid(grid)).toBe(true)
    for (const value of [null, undefined, [], { ...grid, width: 4 }, { ...grid, width: 0 }, { ...grid, width: 1.5, depth: 4 }, { ...grid, width: -3, depth: -2 }, { ...grid, cells: [...grid.cells] }]) {
      expect(isVoxelGrid(value)).toBe(false)
    }
  })
})
