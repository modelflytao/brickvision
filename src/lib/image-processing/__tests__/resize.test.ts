import { describe, expect, it } from 'vitest'
import { calculateTargetSize } from '../resize'

describe('calculateTargetSize', () => {
  it('keeps extreme panoramas above zero in both orientations', () => {
    expect(calculateTargetSize(10000, 10, 32)).toEqual({ width: 32, height: 1 })
    expect(calculateTargetSize(10, 10000, 32)).toEqual({ width: 1, height: 32 })
  })

  it.each([[0, 10, 32], [10, 0, 32], [NaN, 10, 32], [10, 10, 129], [10, 10, 1.5]])('rejects invalid input %s %s %s', (w, h, max) => {
    expect(() => calculateTargetSize(w, h, max)).toThrow()
  })
})
