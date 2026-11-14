import { describe, expect, it, vi } from 'vitest'
import * as colors from '../colors'
import { depthToLayers, parseObjModel, voxelizeObjModel } from '../voxelizer'
import { LEGO_UNITS } from '../geometry'

const cubeVertices = 'v 0 0 0\nv 1 0 0\nv 1 0 1\nv 0 0 1\nv 0 1 0\nv 1 1 0\nv 1 1 1\nv 0 1 1'
const cubeFaces = 'f 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8'
export const cubeObj = `${cubeVertices}\n${cubeFaces}`
const rgba = (...values: number[]) => new Uint8ClampedArray(values.flatMap(value => [value, value, value, 255]))
const count = (layers: number[][][]) => layers.flat(2).filter(color => color >= 0).length

describe('depthToLayers', () => {
  it('keeps positive constant depth at the requested maximum height', () => {
    const layers = depthToLayers(rgba(255, 255, 255, 255), rgba(128, 128, 128, 128), 2, 2, 2, 4)
    expect(count(layers)).toBe(16)
  })
  it('keeps minimum positive depth on the base and treats zero as invalid', () => {
    const layers = depthToLayers(rgba(255, 255, 255), rgba(0, 1, 255), 3, 1, 3, 3)
    expect(layers.map(layer => layer[0].map(color => color >= 0))).toEqual([
      [false, true, true], [false, false, true], [false, false, true],
    ])
  })
  it('rejects mismatched RGBA data instead of silently inventing colors', () => {
    expect(() => depthToLayers(rgba(255), rgba(128), 2, 2, 2, 4)).toThrow()
  })
  it('rejects invalid dimensions and oversized output', () => {
    for (const width of [0, -1, 1.5, Infinity, 129]) {
      expect(() => depthToLayers(rgba(255), rgba(128), 1, 1, width, 4)).toThrow()
    }
    expect(() => depthToLayers(rgba(255), rgba(128), 1, 1, 128, 64)).toThrow()
  })
  it('matches each distinct RGB only once across all depth layers', () => {
    const match = vi.spyOn(colors, 'findClosestColor')
    depthToLayers(rgba(255, 255), rgba(1, 255), 2, 1, 2, 64)
    expect(match).toHaveBeenCalledOnce()
    match.mockRestore()
  })
  it('uses an explicit target height and skips transparent RGB pixels', () => {
    const transparent = rgba(255, 255)
    transparent[3] = 0
    const layers = depthToLayers(transparent, rgba(128, 128), 2, 1, 2, 2, 'common', { targetHeight: 3 })
    expect([layers.length, layers[0].length, layers[0][0].length]).toEqual([2, 3, 2])
    expect(count(layers)).toBe(6)
  })
  it('rejects depth maps without any valid positive sample', () => {
    expect(() => depthToLayers(rgba(255), rgba(0), 1, 1, 1, 4)).toThrow(/有效深度/)
  })
})

describe('OBJ model validation and solid voxelization', () => {
  it('fills every cell in a closed cube, including interior layers', () => {
    const layers = voxelizeObjModel(cubeObj, 4, 4, 10)
    expect(layers).toHaveLength(10)
    expect(layers.map(layer => layer.flat().filter(color => color >= 0).length)).toEqual(Array(10).fill(16))
  })
  it('supports negative vertex references and triangulates a quad', () => {
    const model = parseObjModel('v 0 0 0\nv 1 0 0\nv 1 0 1\nv 0 0 1\nf -4 -3 -2 -1')
    expect(model.faces).toHaveLength(2)
    expect(model.faces.every(face => face.length === 3)).toBe(true)
  })
  it('uses [layerY][rowZ][columnX] for rectangular solids', () => {
    const rectangular = cubeObj.replace(/^v (\d) (\d) (\d)$/gm, (_, x, y, z) => `v ${Number(x) * 2} ${y} ${z}`)
    const layers = voxelizeObjModel(rectangular, 8, 4, 10)
    expect([layers.length, layers[0].length, layers[0][0].length]).toEqual([10, 4, 8])
    expect(count(layers)).toBe(320)
  })
  it('preserves physical aspect ratio within the selected bounds', () => {
    const layers = voxelizeObjModel(cubeObj, 4, 4, 5)
    expect([layers.length, layers[0].length, layers[0][0].length]).toEqual([5, 2, 2])
  })
  it('rejects open, invalid, nonfinite, and empty models', () => {
    for (const obj of ['', 'v NaN 0 0', 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3', `${cubeVertices}\nf 1 2 99`]) {
      expect(() => voxelizeObjModel(obj, 4, 4, 4)).toThrow()
    }
  })
  it('rejects a nonplanar polygon and a degenerate triangle', () => {
    expect(() => parseObjModel('v 0 0 0\nv 1 0 0\nv 1 1 1\nv 0 0 1\nf 1 2 3 4')).toThrow()
    expect(() => parseObjModel('v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3')).toThrow()
  })
  it('fills a concave L prism without filling its missing quadrant', () => {
    const polygon = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]]
    const vertices = [0, 1].flatMap(y => polygon.map(([x, z]) => `v ${x} ${y} ${z}`))
    const sides = polygon.map((_, index) => {
      const a = index + 1, b = (index + 1) % polygon.length + 1
      return `f ${b} ${a} ${a + 6} ${b + 6}`
    })
    const obj = [...vertices, 'f 1 2 3 4 5 6', 'f 12 11 10 9 8 7', ...sides].join('\n')
    const layers = voxelizeObjModel(obj, 4, 4, 5)
    expect(layers).toHaveLength(5)
    expect(layers.map(layer => layer.flat().filter(color => color >= 0).length)).toEqual(Array(5).fill(12))
    expect(layers[2][3][3]).toBe(-1)
    expect(layers[2][0][3]).toBe(1)
    expect(layers[2][3][0]).toBe(1)
  })
  it('keeps a thin solid at least one cell thick', () => {
    const thin = cubeObj.replace(/^v (\d) (\d) (\d)$/gm, (_, x, y, z) => `v ${Number(x) * 0.001} ${y} ${z}`)
    const layers = voxelizeObjModel(thin, 4, 4, 10)
    expect(layers[0][0]).toHaveLength(1)
    expect(count(layers)).toBe(40)
  })
  it('does not depend on OBJ source units or world-space translation', () => {
    const tiny = cubeObj.replace(/^v (\d) (\d) (\d)$/gm, (_, x, y, z) => `v ${Number(x) * 0.00001 + 1000} ${Number(y) * 0.00001 + 2000} ${Number(z) * 0.00001 + 3000}`)
    const layers = voxelizeObjModel(tiny, 4, 4, 10)
    expect(count(layers)).toBe(160)
  })
  it('reports monotonic progress ending at 100', () => {
    const progress: number[] = []
    voxelizeObjModel(cubeObj, 4, 4, 10, 1, { onProgress: value => progress.push(value) })
    expect(progress.at(-1)).toBe(100)
    expect(progress.every((value, index) => index === 0 || value >= progress[index - 1])).toBe(true)
  })
})

describe('LEGO proportions', () => {
  it('normalizes 8 mm stud spacing and 3.2 mm plate height consistently with LDraw', () => {
    expect(LEGO_UNITS.PLATE_HEIGHT / LEGO_UNITS.PLATE_WIDTH).toBeCloseTo(8 / 20)
    expect(LEGO_UNITS.STUD_DIAMETER).toBeCloseTo(0.6)
    expect(LEGO_UNITS.BRICK_HEIGHT).toBeCloseTo(1.2)
  })
})
