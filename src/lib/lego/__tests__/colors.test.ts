// src/lib/lego/__tests__/colors.test.ts
import { describe, it, expect } from 'vitest'
import {
  hexToRgb,
  rgbToLab,
  colorDistance,
  findClosestColor,
  getColorById,
  getCommonColors,
} from '../colors'

describe('hexToRgb', () => {
  it('converts #FFFFFF to {255,255,255}', () => {
    expect(hexToRgb('#FFFFFF')).toEqual({ r: 255, g: 255, b: 255 })
  })

  it('converts #000000 to {0,0,0}', () => {
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 })
  })

  it('handles without # prefix', () => {
    expect(hexToRgb('FF0000')).toEqual({ r: 255, g: 0, b: 0 })
  })

  it('handles mixed case', () => {
    expect(hexToRgb('#FfFfFf')).toEqual({ r: 255, g: 255, b: 255 })
  })
})

describe('rgbToLab', () => {
  it('white has high L, near-zero a/b', () => {
    const lab = rgbToLab(255, 255, 255)
    expect(lab.l).toBeGreaterThan(99)
    expect(Math.abs(lab.a)).toBeLessThan(1)
    expect(Math.abs(lab.b)).toBeLessThan(1)
  })

  it('black has near-zero L', () => {
    const lab = rgbToLab(0, 0, 0)
    expect(lab.l).toBeLessThan(1)
  })

  it('red has positive a', () => {
    const lab = rgbToLab(255, 0, 0)
    expect(lab.a).toBeGreaterThan(50)
  })

  it('green has negative a', () => {
    const lab = rgbToLab(0, 255, 0)
    expect(lab.a).toBeLessThan(-50)
  })

  it('blue has negative b', () => {
    const lab = rgbToLab(0, 0, 255)
    expect(lab.b).toBeLessThan(-50)
  })

  it('yellow has positive b', () => {
    const lab = rgbToLab(255, 255, 0)
    expect(lab.b).toBeGreaterThan(50)
  })
})

describe('colorDistance', () => {
  it('identical colors have distance 0', () => {
    const lab = { l: 50, a: 20, b: -10 }
    expect(colorDistance(lab, lab)).toBe(0)
  })

  it('black vs white has large distance', () => {
    const black = rgbToLab(0, 0, 0)
    const white = rgbToLab(255, 255, 255)
    expect(colorDistance(black, white)).toBeGreaterThan(90)
  })

  it('red vs green has large distance', () => {
    const red = rgbToLab(255, 0, 0)
    const green = rgbToLab(0, 255, 0)
    expect(colorDistance(red, green)).toBeGreaterThan(100)
  })
})

describe('findClosestColor', () => {
  it('pure white matches White (id=15)', () => {
    const match = findClosestColor(255, 255, 255, true)
    expect(match.ldrawCode).toBe(15)
    expect(match.name).toBe('White')
  })

  it('pure black matches Black (id=0)', () => {
    const match = findClosestColor(0, 0, 0, true)
    expect(match.ldrawCode).toBe(0)
    expect(match.name).toBe('Black')
  })

  it('common mode returns only common colors', () => {
    const match = findClosestColor(128, 0, 0, true)
    expect(match.isCommon).toBe(true)
  })

  it('pure red matches Red (id=4)', () => {
    const match = findClosestColor(201, 26, 9, true) // RGB for Red
    expect(match.ldrawCode).toBe(4)
    expect(match.name).toBe('Red')
  })

  it('pure yellow matches Yellow (id=13)', () => {
    const match = findClosestColor(242, 205, 55, true) // RGB for Yellow
    expect(match.ldrawCode).toBe(14)
    expect(match.name).toBe('Yellow')
  })
})

describe('getColorById', () => {
  it('returns correct color for known id', () => {
    const color = getColorById(15)
    expect(color).toBeDefined()
    expect(color!.name).toBe('White')
    expect(color!.hex).toBe('#FFFFFF')
  })

  it('returns undefined for unknown id', () => {
    expect(getColorById(9999)).toBeUndefined()
  })

  it('returns Black for id=0', () => {
    const color = getColorById(0)
    expect(color).toBeDefined()
    expect(color!.name).toBe('Black')
  })
})

describe('getCommonColors', () => {
  it('returns 45+ colors', () => {
    expect(getCommonColors().length).toBeGreaterThanOrEqual(45)
  })

  it('all colors have isCommon=true', () => {
    for (const c of getCommonColors()) {
      expect(c.isCommon).toBe(true)
    }
  })

  it('includes essential colors', () => {
    const colors = getCommonColors()
    const hasWhite = colors.some(c => c.name === 'White')
    const hasBlack = colors.some(c => c.name === 'Black')
    const hasRed = colors.some(c => c.name === 'Red')
    const hasBlue = colors.some(c => c.name === 'Blue')
    expect(hasWhite).toBe(true)
    expect(hasBlack).toBe(true)
    expect(hasRed).toBe(true)
    expect(hasBlue).toBe(true)
  })
})
