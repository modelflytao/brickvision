import { describe, expect, it } from 'vitest'
import { gridFromLayers, gridToLayers, inspectGrid, isVoxelGrid, topView, type VoxelGrid } from '../voxel-grid'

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

describe('grid inspection', () => {
  const filled = (width: number, depth: number, layers: number): VoxelGrid =>
    ({ width, depth, layers, cells: new Int32Array(width * depth * layers).fill(15) })

  it('counts colors in first-seen order and ignores holes', () => {
    const summary = inspectGrid({ width: 4, depth: 1, layers: 1, cells: Int32Array.of(4, -1, 1, 4) }, { allowHoles: true })
    expect([...summary.counts]).toEqual([[4, 2], [1, 1]])
    expect(summary.occupied).toBe(3)
  })

  it('rejects unknown colors, holes in 2D and empty models', () => {
    const inspect = (cells: number[], allowHoles: boolean) => () => inspectGrid({ width: cells.length, depth: 1, layers: 1, cells: Int32Array.from(cells) }, { allowHoles })
    for (const id of [999999, 16, 99999, -2, -2147483648]) expect(inspect([15, id], true)).toThrow('颜色矩阵包含无效颜色')
    expect(inspect([15, -1], false)).toThrow('颜色矩阵包含无效颜色')
    expect(inspect([-1, -1], true)).toThrow('模型中没有可用零件')
  })

  it('rejects dimensions beyond 128, 64 layers or 262144 cells', () => {
    const options = { allowHoles: true }
    expect(() => inspectGrid(filled(129, 1, 1), options)).toThrow('尺寸必须为 1 到 128 的整数')
    expect(() => inspectGrid(filled(1, 129, 1), options)).toThrow('尺寸必须为 1 到 128 的整数')
    expect(() => inspectGrid(filled(1, 1, 65), options)).toThrow('层数必须为 1 到 64')
    expect(() => inspectGrid(filled(128, 128, 17), options)).toThrow('模型体素数量超出限制')
    expect(inspectGrid(filled(128, 128, 16), options).occupied).toBe(262144)
  })

  it('projects the topmost occupied color', () => {
    const grid = gridFromLayers([[[4, 4, -1]], [[-1, 1, -1]]])
    expect(topView(grid)).toEqual({ width: 3, depth: 1, layers: 1, cells: Int32Array.of(4, 1, -1) })
    expect(topView(grid)).toBe(topView(grid))
    expect([...grid.cells]).toEqual([4, 4, -1, -1, 1, -1])
  })
})
