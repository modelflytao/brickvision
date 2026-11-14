import { hexToRgb, rgbToLab } from '@/lib/lego/colors'
import { assertDimensions } from '@/lib/project'

export interface PixelBuffer {
  data: Uint8ClampedArray
  width: number
  height: number
}

export interface PaletteEntry { id: number; hex: string }

/** Shared by the browser fallback and the worker; transparent input uses white backing. */
export function matchPixels(image: PixelBuffer, colors: PaletteEntry[], onProgress?: (progress: number) => void, signal?: AbortSignal): number[][] {
  const { width, height, data } = image
  assertDimensions(width, height)
  if (!(data instanceof Uint8ClampedArray) || data.length !== width * height * 4) throw new Error('图像像素缓冲区尺寸无效')
  if (colors.length === 0) throw new Error('调色板为空')
  const palette = colors.map(color => {
    const rgb = hexToRgb(color.hex)
    return { id: color.id, lab: rgbToLab(rgb.r, rgb.g, rgb.b) }
  })
  const matched = new Map<number, number>()
  const matrix: number[][] = []
  for (let y = 0; y < height; y++) {
    if (signal?.aborted) throw new DOMException('处理已取消', 'AbortError')
    const row: number[] = []
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const alpha = data[i + 3] / 255
      const r = Math.round(data[i] * alpha + 255 * (1 - alpha))
      const g = Math.round(data[i + 1] * alpha + 255 * (1 - alpha))
      const b = Math.round(data[i + 2] * alpha + 255 * (1 - alpha))
      const key = (r << 16) | (g << 8) | b
      let id = matched.get(key)
      if (id === undefined) {
        const lab = rgbToLab(r, g, b)
        let best = palette[0].id
        let bestDistance = Infinity
        for (const color of palette) {
          const distance = (lab.l - color.lab.l) ** 2 + (lab.a - color.lab.a) ** 2 + (lab.b - color.lab.b) ** 2
          if (distance < bestDistance) { bestDistance = distance; best = color.id }
        }
        matched.set(key, best)
        id = best
      }
      row.push(id)
    }
    matrix.push(row)
    if (y % 10 === 0 || y === height - 1) onProgress?.(Math.round(((y + 1) / height) * 100))
  }
  return matrix
}
