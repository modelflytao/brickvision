import { describe, expect, it } from 'vitest'
import { getAllColors, getColorById, getCommonColors, findClosestColor } from '../colors'

describe('traceable color identities', () => {
  it('does not treat the LDraw current-color and edge-color placeholders as buyable colors', () => {
    expect(getAllColors().some(c => c.ldrawCode === 16 || c.ldrawCode === 24)).toBe(false)
  })
  it('matches from unique colors and offers a genuinely larger extended palette', () => {
    const common = getCommonColors()
    expect(new Set(common.map(c => c.hex)).size).toBe(common.length)
    expect(getAllColors().length).toBeGreaterThan(common.length)
  })
  it('preserves legacy identities while correcting export codes', () => {
    expect(getColorById(22)?.ldrawCode).toBe(73)
    expect(getColorById(39)?.ldrawCode).toBe(28)
    for (const id of [0, 1, 4, 13, 15, 17, 21, 23, 44, 45]) {
      expect(getColorById(id)).toBeDefined()
    }
  })
  it('all matchable colors export to a known official color code', () => {
    for (const color of getAllColors()) {
      expect(Number.isInteger(color.ldrawCode)).toBe(true)
      const rgb = color.hex.slice(1).match(/../g)!.map(v => parseInt(v, 16))
      expect(findClosestColor(rgb[0], rgb[1], rgb[2], false).hex).toBe(color.hex)
    }
  })
})
