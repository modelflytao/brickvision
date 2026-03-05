'use client'

import { useCallback, useState } from 'react'
import { resizeImage } from '@/lib/image-processing/resize'
import { imageToMosaic, countColors } from '@/lib/image-processing/color-match'
import { getColorById } from '@/lib/lego/colors'
import { useProjectStore } from '@/stores/projectStore'
import type { PartListItem } from '@/types'

/** 直接从 URL（blob:、data:、http: 均可）加载图片 */
function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败，请重新上传'))
    img.src = url
  })
}

interface GenerateOptions {
  imageUrl: string
  width: number
  height: number
  colorMode: 'precise' | 'common'
}

interface GeneratorState {
  isProcessing: boolean
  progress: number // 0-100
  error: string | null
}

export function useMosaicGenerator() {
  const [state, setState] = useState<GeneratorState>({
    isProcessing: false,
    progress: 0,
    error: null,
  })

  const { setMosaicData, setPartsList } = useProjectStore()

  const generate = useCallback(
    async (options: GenerateOptions) => {
      const { imageUrl, width, height, colorMode } = options

      setState({ isProcessing: true, progress: 0, error: null })

      try {
        // Step 1: 直接从 URL（blob: 或 data:）加载图片 (0-30%)
        setState((s) => ({ ...s, progress: 10 }))
        const img = await loadImageFromUrl(imageUrl)

        // Step 2: 缩放到目标尺寸 (20-40%)
        setState((s) => ({ ...s, progress: 30 }))
        const imageData = resizeImage(img, width, height)

        // Step 3: 颜色匹配 — 优先 Worker，回退同步 (40-80%)
        setState((s) => ({ ...s, progress: 40 }))
        const useCommonColors = colorMode === 'common'

        let matrix: number[][]
        try {
          // 尝试 Web Worker 异步计算
          const { generateMosaicAsync } = await import('@/lib/image-processing/worker-bridge')
          matrix = await generateMosaicAsync({
            imageData,
            useCommonColors,
            onProgress: (p) => setState((s) => ({ ...s, progress: 40 + Math.round(p * 0.4) })),
          })
        } catch {
          // Worker 不可用时回退到同步模式
          matrix = imageToMosaic(imageData, useCommonColors)
        }

        setState((s) => ({ ...s, progress: 80 }))
        const colorCounts = countColors(matrix)
        const partsList = buildPartsList(colorCounts)

        // Step 5: 更新 store
        setMosaicData(matrix)
        setPartsList(partsList)

        setState({ isProcessing: false, progress: 100, error: null })
      } catch (err) {
        const message = err instanceof Error ? err.message : '处理图片时发生错误'
        setState({ isProcessing: false, progress: 0, error: message })
      }
    },
    [setMosaicData, setPartsList]
  )

  const reset = useCallback(() => {
    setState({ isProcessing: false, progress: 0, error: null })
  }, [])

  return {
    ...state,
    generate,
    reset,
  }
}

/**
 * 根据颜色统计构建零件清单
 * 1×1 圆柱平板（part 3024）是 LEGO 马赛克标准零件
 */
function buildPartsList(colorCounts: Map<number, number>): PartListItem[] {
  const parts: PartListItem[] = []

  for (const [colorId, quantity] of colorCounts) {
    const color = getColorById(colorId)
    if (!color) continue

    parts.push({
      partNum: '3024', // 1×1 平板
      partName: 'Plate 1×1',
      colorId: color.id,
      colorName: color.name,
      quantity,
    })
  }

  // 按数量降序排列
  return parts.sort((a, b) => b.quantity - a.quantity)
}
