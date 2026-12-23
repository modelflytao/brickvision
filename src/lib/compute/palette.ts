import { getAllColors, getCommonColors, hexToRgb } from '@/lib/lego/colors'

/** The palette in the kernel's layout; earlier entries win ties. */
export function packPalette(colorMode: 'precise' | 'common'): { ids: Int32Array; rgb: Uint8Array } {
  const colors = colorMode === 'common' ? getCommonColors() : getAllColors()
  return {
    ids: Int32Array.from(colors, color => color.id),
    rgb: Uint8Array.from(colors.flatMap(color => {
      const { r, g, b } = hexToRgb(color.hex)
      return [r, g, b]
    })),
  }
}
