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
