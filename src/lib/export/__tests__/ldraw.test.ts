// src/lib/export/__tests__/ldraw.test.ts
import { describe, it, expect } from 'vitest'
import { exportToLDraw, LDRAW_COLOR_MAP } from '../ldraw'

describe('LDRAW_COLOR_MAP', () => {
  it('maps Black (0) to LDraw code 0', () => {
    expect(LDRAW_COLOR_MAP[0]).toBe(0)
  })

  it('maps White (15) to LDraw code 15', () => {
    expect(LDRAW_COLOR_MAP[15]).toBe(15)
  })

  it('maps Red (4) to LDraw code 4', () => {
    expect(LDRAW_COLOR_MAP[4]).toBe(4)
  })

  it('covers most common color IDs', () => {
    // 检查 0-45 范围内的颜色 ID 是否都有映射（跳过 id 16）
    for (let i = 0; i <= 45; i++) {
      if (i === 16) continue // id 16 不存在
      expect(LDRAW_COLOR_MAP[i]).toBeDefined()
    }
  })
})

describe('exportToLDraw', () => {
  it('generates valid LDraw header', () => {
    const matrix = [[0, 15], [4, 1]]
    const ldr = exportToLDraw(matrix, 'test')
    expect(ldr).toContain('0 test')
    expect(ldr).toContain('0 Name: test.ldr')
    expect(ldr).toContain('0 Author: BrickVision')
  })

  it('generates correct number of part lines', () => {
    const matrix = [[0, 15], [4, 1]]
    const ldr = exportToLDraw(matrix, 'test')
    const partLines = ldr.split('\n').filter(l => l.startsWith('1 '))
    expect(partLines.length).toBe(4) // 2x2 = 4 parts
  })

  it('uses correct LDraw color codes', () => {
    const matrix = [[0]]  // Black only
    const ldr = exportToLDraw(matrix, 'test')
    const partLine = ldr.split('\n').find(l => l.startsWith('1 '))!
    expect(partLine.startsWith('1 0 ')).toBe(true) // LDraw Black = 0
  })

  it('uses 3024.dat part number', () => {
    const matrix = [[0]]
    const ldr = exportToLDraw(matrix, 'test')
    expect(ldr).toContain('3024.dat')
  })

  it('handles single pixel matrix', () => {
    const matrix = [[15]]
    const ldr = exportToLDraw(matrix, 'single')
    expect(ldr).toContain('1 15')
    expect(ldr).toContain('3024.dat')
  })

  it('handles rectangular matrix', () => {
    const matrix = [[0, 1, 2], [3, 4, 5]]
    const ldr = exportToLDraw(matrix, 'rect')
    const partLines = ldr.split('\n').filter(l => l.startsWith('1 '))
    expect(partLines.length).toBe(6) // 2x3 = 6 parts
  })

  it('includes size comment', () => {
    const matrix = [[0, 0, 0], [0, 0, 0]]
    const ldr = exportToLDraw(matrix, 'test')
    expect(ldr).toContain('Size: 3x2 studs')
  })

  it('includes total parts count', () => {
    const matrix = [[0, 0], [0, 0], [0, 0]]
    const ldr = exportToLDraw(matrix, 'test')
    expect(ldr).toContain('Total parts: 6')
  })

  it('ends with end-of-file comment', () => {
    const matrix = [[0]]
    const ldr = exportToLDraw(matrix, 'test')
    expect(ldr).toContain('0 // End of file')
  })
})
