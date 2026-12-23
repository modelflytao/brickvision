import { describe, expect, it } from 'vitest'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { LEGO_UNITS } from '@/lib/lego/geometry'
import { groupBricks, writeBrickMatrices } from '../brick-instances'

describe('brick instances', () => {
  it('groups centered positions by color in first-seen order and skips holes', () => {
    const groups = groupBricks(gridFromLayers([[[4, -1], [1, 4]], [[-1, 4], [-1, -1]]]))
    expect(groups.map(group => [group.colorId, group.color])).toEqual([[4, '#C91A09'], [1, '#0055BF']])
    const height = Math.fround(LEGO_UNITS.PLATE_HEIGHT)
    expect([...groups[0].positions]).toEqual([-0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, height, -0.5])
    expect([...groups[1].positions]).toEqual([-0.5, 0, 0.5])
  })

  it('writes one translation matrix per brick', () => {
    const target = new Float32Array(32).fill(7)
    writeBrickMatrices(Float32Array.of(1, 2, 3, 4, 5, 6), target)
    expect([...target]).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 5, 6, 1])
  })
})
