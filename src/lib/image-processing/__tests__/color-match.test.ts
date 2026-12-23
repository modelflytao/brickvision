// src/lib/image-processing/__tests__/color-match.test.ts
import { describe, it, expect } from 'vitest'
import { imageToMosaic } from '../color-match'
import { getCommonColors } from '@/lib/lego/colors'

// 创建一个假的 ImageData
function createMockImageData(
  width: number,
  height: number,
  fillColor: [number, number, number]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fillColor[0]     // R
    data[i * 4 + 1] = fillColor[1] // G
    data[i * 4 + 2] = fillColor[2] // B
    data[i * 4 + 3] = 255          // A
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData
}

describe('imageToMosaic', () => {
  it('composites transparent pixels onto a white backing', () => {
    const imageData = createMockImageData(1, 1, [0, 0, 0])
    imageData.data[3] = 0
    expect(imageToMosaic(imageData, true)).toEqual([[100015]])
  })

  it('rejects dimensions inconsistent with the pixel buffer', () => {
    const imageData = createMockImageData(1, 1, [0, 0, 0])
    expect(() => imageToMosaic({ ...imageData, width: 2 }, true)).toThrow()
  })
  it('returns correct matrix dimensions', () => {
    const imageData = createMockImageData(4, 3, [255, 255, 255])
    const matrix = imageToMosaic(imageData, true)
    expect(matrix.length).toBe(3)       // height
    expect(matrix[0].length).toBe(4)    // width
  })

  it('all-white image maps to canonical White', () => {
    const imageData = createMockImageData(2, 2, [255, 255, 255])
    const matrix = imageToMosaic(imageData, true)
    for (const row of matrix) {
      for (const colorId of row) {
        expect(colorId).toBe(100015)
      }
    }
  })

  it('all-black image maps to canonical Black', () => {
    const imageData = createMockImageData(2, 2, [0, 0, 0])
    const matrix = imageToMosaic(imageData, true)
    for (const row of matrix) {
      for (const colorId of row) {
        expect(colorId).toBe(100000)
      }
    }
  })

  it('handles single pixel image', () => {
    const imageData = createMockImageData(1, 1, [255, 0, 0])
    const matrix = imageToMosaic(imageData, true)
    expect(matrix.length).toBe(1)
    expect(matrix[0].length).toBe(1)
    expect(matrix[0][0]).toBeDefined()
  })

  it('handles rectangular image (non-square)', () => {
    const imageData = createMockImageData(10, 5, [128, 128, 128])
    const matrix = imageToMosaic(imageData, true)
    expect(matrix.length).toBe(5)
    expect(matrix[0].length).toBe(10)
  })

  it('common mode returns only common colors', () => {
    const imageData = createMockImageData(2, 2, [128, 0, 0])
    const matrix = imageToMosaic(imageData, true)
    const commonIds = new Set(getCommonColors().map(color => color.id))
    for (const row of matrix) {
      for (const colorId of row) {
        expect(commonIds.has(colorId)).toBe(true)
      }
    }
  })
})
