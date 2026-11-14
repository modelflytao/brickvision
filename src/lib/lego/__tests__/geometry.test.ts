import { describe, expect, it } from 'vitest'
import { createPlateGeometry, LEGO_UNITS } from '../geometry'

describe('shared plate geometry', () => {
  it('preserves all indexed source triangles when merging plate and stud', () => {
    const geometry = createPlateGeometry()
    const vertexCount = geometry.getAttribute('position').count
    const triangles = geometry.index ? geometry.index.count / 3 : vertexCount / 3
    expect(triangles).toBe(12 + LEGO_UNITS.STUD_SEGMENTS * 4)
    expect(Number.isInteger(triangles)).toBe(true)
    geometry.computeBoundingBox()
    expect(geometry.boundingBox?.min.y).toBeCloseTo(0)
    expect(geometry.boundingBox?.max.y).toBeCloseTo(LEGO_UNITS.PLATE_HEIGHT + LEGO_UNITS.STUD_HEIGHT)
    geometry.dispose()
  })
})
