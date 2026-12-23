import type { LegoColor } from '@/types'
import catalog from './color-catalog.json'

// Legacy IDs retain their stored RGB values. New designs use the source-pinned catalog.
export const LEGACY_COLOR_CODES: Record<number, number> = {
  0:0,1:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9,10:10,11:17,12:226,
  13:14,14:25,15:15,17:7,18:92,19:19,20:121,21:4,22:73,23:1,
  24:14,25:25,26:10,27:29,28:31,29:484,30:272,31:288,32:308,
  33:320,34:86,35:78,36:84,37:378,38:379,39:28,40:366,41:71,
  42:72,43:71,44:7,45:8,
}
const LEGACY_COLORS: LegoColor[] = [
  // 基础色
  { id: 0, name: 'Black', rgb: '1B2A34', hex: '#1B2A34', isTrans: false, isCommon: true },
  { id: 1, name: 'Blue', rgb: '0055BF', hex: '#0055BF', isTrans: false, isCommon: true },
  { id: 2, name: 'Green', rgb: '237841', hex: '#237841', isTrans: false, isCommon: true },
  { id: 3, name: 'Dark Turquoise', rgb: '008F9B', hex: '#008F9B', isTrans: false, isCommon: true },
  { id: 4, name: 'Red', rgb: 'C91A09', hex: '#C91A09', isTrans: false, isCommon: true },
  { id: 5, name: 'Dark Pink', rgb: 'C870A0', hex: '#C870A0', isTrans: false, isCommon: true },
  { id: 6, name: 'Brown', rgb: '583927', hex: '#583927', isTrans: false, isCommon: true },
  { id: 7, name: 'Light Gray', rgb: '9BA19D', hex: '#9BA19D', isTrans: false, isCommon: true },
  { id: 8, name: 'Dark Gray', rgb: '6D6E5C', hex: '#6D6E5C', isTrans: false, isCommon: true },
  { id: 9, name: 'Light Blue', rgb: 'B4D2E3', hex: '#B4D2E3', isTrans: false, isCommon: true },
  { id: 10, name: 'Bright Green', rgb: '4B9F4A', hex: '#4B9F4A', isTrans: false, isCommon: true },

  // 更多常用色
  { id: 11, name: 'Light Green', rgb: 'C4D525', hex: '#C4D525', isTrans: false, isCommon: true },
  { id: 12, name: 'Light Yellow', rgb: 'F5CD2F', hex: '#F5CD2F', isTrans: false, isCommon: true },
  { id: 13, name: 'Yellow', rgb: 'F2CD37', hex: '#F2CD37', isTrans: false, isCommon: true },
  { id: 14, name: 'Orange', rgb: 'FE8A18', hex: '#FE8A18', isTrans: false, isCommon: true },
  { id: 15, name: 'White', rgb: 'FFFFFF', hex: '#FFFFFF', isTrans: false, isCommon: true },
  { id: 17, name: 'Light Gray', rgb: '9BA19D', hex: '#9BA19D', isTrans: false, isCommon: true },
  { id: 18, name: 'Nougat', rgb: 'D09168', hex: '#D09168', isTrans: false, isCommon: true },
  { id: 19, name: 'Tan', rgb: 'E4CD9E', hex: '#E4CD9E', isTrans: false, isCommon: true },
  { id: 20, name: 'Light Orange', rgb: 'F4A460', hex: '#F4A460', isTrans: false, isCommon: true },

  // 深色系
  { id: 21, name: 'Bright Red', rgb: 'C91A09', hex: '#C91A09', isTrans: false, isCommon: true },
  { id: 22, name: 'Medium Blue', rgb: '5A93DB', hex: '#5A93DB', isTrans: false, isCommon: true },
  { id: 23, name: 'Bright Blue', rgb: '0055BF', hex: '#0055BF', isTrans: false, isCommon: true },
  { id: 24, name: 'Bright Yellow', rgb: 'F5CD2F', hex: '#F5CD2F', isTrans: false, isCommon: true },
  { id: 25, name: 'Bright Orange', rgb: 'FE8A18', hex: '#FE8A18', isTrans: false, isCommon: true },
  { id: 26, name: 'Bright Green', rgb: '4B9F4A', hex: '#4B9F4A', isTrans: false, isCommon: true },
  { id: 27, name: 'Bright Pink', rgb: 'FC97AC', hex: '#FC97AC', isTrans: false, isCommon: true },
  { id: 28, name: 'Lavender', rgb: 'E1D5ED', hex: '#E1D5ED', isTrans: false, isCommon: true },
  { id: 29, name: 'Dark Orange', rgb: 'A95500', hex: '#A95500', isTrans: false, isCommon: true },
  { id: 30, name: 'Dark Blue', rgb: '143044', hex: '#143044', isTrans: false, isCommon: true },

  // 更多颜色
  { id: 31, name: 'Dark Green', rgb: '184632', hex: '#184632', isTrans: false, isCommon: true },
  { id: 32, name: 'Dark Brown', rgb: '352100', hex: '#352100', isTrans: false, isCommon: true },
  { id: 33, name: 'Dark Red', rgb: '720E0F', hex: '#720E0F', isTrans: false, isCommon: true },
  { id: 34, name: 'Light Brown', rgb: '95805F', hex: '#95805F', isTrans: false, isCommon: true },
  { id: 35, name: 'Light Nougat', rgb: 'F7D49E', hex: '#F7D49E', isTrans: false, isCommon: true },
  { id: 36, name: 'Medium Nougat', rgb: 'C47C5E', hex: '#C47C5E', isTrans: false, isCommon: true },
  { id: 37, name: 'Sand Green', rgb: '789487', hex: '#789487', isTrans: false, isCommon: true },
  { id: 38, name: 'Sand Blue', rgb: '6B7FA0', hex: '#6B7FA0', isTrans: false, isCommon: true },
  { id: 39, name: 'Sand Yellow', rgb: 'C4A574', hex: '#C4A574', isTrans: false, isCommon: true },
  { id: 40, name: 'Earth Orange', rgb: 'E07830', hex: '#E07830', isTrans: false, isCommon: true },

  // 灰色系
  { id: 41, name: 'Light Bluish Gray', rgb: 'A0A5A9', hex: '#A0A5A9', isTrans: false, isCommon: true },
  { id: 42, name: 'Dark Bluish Gray', rgb: '6C6E68', hex: '#6C6E68', isTrans: false, isCommon: true },
  { id: 43, name: 'Medium Bluish Gray', rgb: '9CA3A8', hex: '#9CA3A8', isTrans: false, isCommon: true },
  { id: 44, name: 'Light Gray', rgb: '9BA19D', hex: '#9BA19D', isTrans: false, isCommon: true },
  { id: 45, name: 'Dark Gray', rgb: '6D6E5C', hex: '#6D6E5C', isTrans: false, isCommon: true },
]


const commonCodes = new Set([0,1,2,3,4,5,6,7,8,9,10,14,15,19,22,25,26,27,28,29,30,31,70,71,72,73,78,84,86,92,118,121,151,191,212,226,272,288,308,320,321,322,323,330,353,366,378,379,484])
const sourceColors: LegoColor[] = catalog.colors.map(c => ({
  id: 100000 + c.code, name: c.name, rgb: c.hex.slice(1), hex: c.hex,
  isTrans: false, isCommon: commonCodes.has(c.code), ldrawCode: c.code,
}))
export const COMMON_COLORS: LegoColor[] = sourceColors.filter(c => c.isCommon)
let allColors = [...sourceColors]
const legacyById = new Map(LEGACY_COLORS.map(c => [c.id, { ...c, ldrawCode: LEGACY_COLOR_CODES[c.id] }]))
let colorById = new Map([...legacyById, ...allColors.map(c => [c.id, c] as const)])
let maxColorId = Math.max(...colorById.keys())
type PreparedPalette = { color: LegoColor; lab: ReturnType<typeof rgbToLab> }[]
let prepared: PreparedPalette | null = null
let preparedCommon: PreparedPalette | null = null
export function getAllColors(): LegoColor[] { return [...allColors] }
export function getCommonColors(): LegoColor[] { return [...COMMON_COLORS] }
export function getColorById(id: number): LegoColor | undefined { return colorById.get(id) }
/** The largest id that `getColorById` can resolve. */
export function getMaxColorId(): number { return maxColorId }
export function setAllColors(colors: LegoColor[]) {
  if (!colors.length || colors.some(c => !Number.isInteger(c.id) || !/^#[0-9a-f]{6}$/i.test(c.hex)) || new Set(colors.map(c => c.id)).size !== colors.length) {
    throw new Error('Invalid color catalog')
  }
  const unique = new Map<string, LegoColor>()
  for (const c of colors) if (!unique.has(c.hex.toUpperCase())) unique.set(c.hex.toUpperCase(), { ...c })
  allColors = [...unique.values()]
  colorById = new Map([...legacyById, ...sourceColors.map(c => [c.id, c] as const), ...allColors.map(c => [c.id, c] as const)])
  maxColorId = Math.max(...colorById.keys())
  prepared = null
}
// 将HEX转换为RGB
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 }
}

// 将RGB转换为LAB色彩空间（用于更准确的颜色匹配）
export function rgbToLab(r: number, g: number, b: number): { l: number; a: number; b: number } {
  // RGB to XYZ
  let rr = r / 255
  let gg = g / 255
  let bb = b / 255

  rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92
  gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92
  bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92

  rr *= 100
  gg *= 100
  bb *= 100

  const x = rr * 0.4124 + gg * 0.3576 + bb * 0.1805
  const y = rr * 0.2126 + gg * 0.7152 + bb * 0.0722
  const z = rr * 0.0193 + gg * 0.1192 + bb * 0.9505

  // XYZ to LAB
  const xn = 95.047
  const yn = 100.000
  const zn = 108.883

  const fx = x / xn > 0.008856 ? Math.pow(x / xn, 1/3) : (7.787 * x / xn) + 16/116
  const fy = y / yn > 0.008856 ? Math.pow(y / yn, 1/3) : (7.787 * y / yn) + 16/116
  const fz = z / zn > 0.008856 ? Math.pow(z / zn, 1/3) : (7.787 * z / zn) + 16/116

  return {
    l: (116 * fy) - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  }
}

// 计算两个颜色之间的色差 (ΔE)
export function colorDistance(lab1: { l: number; a: number; b: number }, lab2: { l: number; a: number; b: number }): number {
  const dl = lab1.l - lab2.l
  const da = lab1.a - lab2.a
  const db = lab1.b - lab2.b
  return Math.sqrt(dl * dl + da * da + db * db)
}


export function findClosestColor(r: number, g: number, b: number, useCommonOnly = false): LegoColor {
  if (![r,g,b].every(v => Number.isFinite(v) && v >= 0 && v <= 255)) throw new Error('Invalid RGB value')
  const prepare = (colors: LegoColor[]) => colors.map(color => {
    const rgb = hexToRgb(color.hex)
    return { color, lab: rgbToLab(rgb.r, rgb.g, rgb.b) }
  })
  const palette = useCommonOnly ? (preparedCommon ??= prepare(COMMON_COLORS)) : (prepared ??= prepare(allColors))
  const lab = rgbToLab(r,g,b)
  let best = palette[0].color, distance = Infinity
  for (const entry of palette) {
    const d = (lab.l-entry.lab.l)**2 + (lab.a-entry.lab.a)**2 + (lab.b-entry.lab.b)**2
    if (d < distance) { best = entry.color; distance = d }
  }
  return best
}
