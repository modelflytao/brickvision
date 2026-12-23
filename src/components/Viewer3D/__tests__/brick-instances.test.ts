import { describe, expect, it } from 'vitest'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { LEGO_UNITS } from '@/lib/lego/geometry'
import { createRandom } from '../../../../tests/fixtures/kernel-inputs.mjs'
import { groupBricks, writeBrickMatrices } from '../brick-instances'

describe('brick instances', () => {
  it('groups centered positions by color in first-seen order and skips holes', () => {
    const groups = groupBricks(gridFromLayers([[[4, -1], [1, 4]], [[-1, 4], [-1, -1]]]))
    expect(groups.map(group => [group.colorId, group.color])).toEqual([[4, '#C91A09'], [1, '#0055BF']])
    const height = Math.fround(LEGO_UNITS.PLATE_HEIGHT)
    expect([...groups[0].positions]).toEqual([-0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, height, -0.5])
    expect([...groups[1].positions]).toEqual([-0.5, 0, 0.5])
  })

  const solid = (size: number, colorId: number) => Array.from({ length: size }, () => Array.from({ length: size }, () => Array<number>(size).fill(colorId)))
  const count = (layers: number[][][]) => groupBricks(gridFromLayers(layers)).reduce((sum, group) => sum + group.positions.length / 3, 0)

  it('leaves out bricks that are surrounded on every side', () => {
    const layers = solid(3, 4)
    layers[1][1][1] = 1
    const groups = groupBricks(gridFromLayers(layers))
    expect(groups.map(group => group.colorId)).toEqual([4])
    expect(groups[0].positions.length / 3).toBe(26)
    expect(count(solid(5, 4))).toBe(125 - 27)
  })

  it('keeps a brick that only shows through a diagonal gap', () => {
    for (const [y, z, x] of [[0, 0, 0], [0, 1, 0], [2, 2, 1]]) {
      const layers = solid(3, 4)
      layers[y][z][x] = -1
      layers[1][1][1] = 1
      expect(groupBricks(gridFromLayers(layers)).map(group => group.colorId)).toContain(1)
    }
  })

  it('keeps every brick around a cavity and in designs up to two bricks thick', () => {
    const layers = solid(5, 4)
    layers[2][2][2] = -1
    expect(count(layers)).toBe(124)
    expect(count([solid(5, 4)[0]])).toBe(25)
    expect(count(solid(5, 4).slice(0, 2))).toBe(50)
  })

  it('matches a check of all 26 neighbors on random designs', () => {
    const random = createRandom(5)
    for (let round = 0; round < 30; round++) {
      const [height, depth, width] = [0, 0, 0].map(() => 1 + Math.floor(random() * 7))
      const layers = Array.from({ length: height }, () => Array.from({ length: depth }, () => Array.from({ length: width }, () => random() < 0.04 ? -1 : 4)))
      layers[0][0][0] = 4
      const expected: number[] = []
      layers.forEach((layer, y) => layer.forEach((row, z) => row.forEach((id, x) => {
        const around = [-1, 0, 1].flatMap(dy => [-1, 0, 1].flatMap(dz => [-1, 0, 1].map(dx => layers[y + dy]?.[z + dz]?.[x + dx] ?? -1)))
        if (id !== -1 && around.includes(-1)) expected.push(x - width / 2 + 0.5, Math.fround(y * LEGO_UNITS.PLATE_HEIGHT), z - depth / 2 + 0.5)
      })))
      expect([...groupBricks({ width, depth, layers: height, cells: Int32Array.from(layers.flat(2)) })[0].positions]).toEqual(expected)
    }
  })

  it('writes one translation matrix per brick', () => {
    const target = new Float32Array(32).fill(7)
    writeBrickMatrices(Float32Array.of(1, 2, 3, 4, 5, 6), target)
    expect([...target]).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1])
  })
})
