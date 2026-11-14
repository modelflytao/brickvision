// 颜色匹配和量化

import { getAllColors, getCommonColors } from '../lego/colors'
import { matchPixels } from './match-core'

/**
 * 将 ImageData 转换为 LEGO 颜色矩阵
 */
export function imageToMosaic(
  imageData: ImageData,
  useCommonColors: boolean = true,
  signal?: AbortSignal
): number[][] {
  return matchPixels(imageData, useCommonColors ? getCommonColors() : getAllColors(), undefined, signal)
}

/**
 * 统计马赛克中各颜色使用次数
 */
export function countColors(matrix: number[][]): Map<number, number> {
  const colorCount = new Map<number, number>()

  for (const row of matrix) {
    for (const colorId of row) {
      const count = colorCount.get(colorId) || 0
      colorCount.set(colorId, count + 1)
    }
  }

  return colorCount
}
