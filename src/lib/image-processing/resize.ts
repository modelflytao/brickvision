import { assertDimensions } from '@/lib/project'

/**
 * 将图片绘制到 Canvas 并获取 ImageData
 */
export function getImageData(img: HTMLImageElement, width: number, height: number): ImageData {
  assertDimensions(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法创建图像画布')

  // 使用 imageSmoothingEnabled 控制缩放质量
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // 绘制缩放后的图片
  ctx.drawImage(img, 0, 0, width, height)

  return ctx.getImageData(0, 0, width, height)
}

/**
 * 缩放图片到目标尺寸
 */
export function resizeImage(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number
): ImageData {
  return getImageData(img, targetWidth, targetHeight)
}

/**
 * 计算目标尺寸（保持宽高比）
 */
export function calculateTargetSize(
  originalWidth: number,
  originalHeight: number,
  maxStuds: number
): { width: number; height: number } {
  if (!Number.isFinite(originalWidth) || !Number.isFinite(originalHeight) || originalWidth <= 0 || originalHeight <= 0) throw new Error('原图尺寸无效')
  assertDimensions(maxStuds, maxStuds)
  const ratio = originalWidth / originalHeight

  if (ratio > 1) {
    // 宽图
    return {
      width: maxStuds,
      height: Math.max(1, Math.round(maxStuds / ratio)),
    }
  } else {
    // 高图或正方形
    return {
      width: Math.max(1, Math.round(maxStuds * ratio)),
      height: maxStuds,
    }
  }
}
