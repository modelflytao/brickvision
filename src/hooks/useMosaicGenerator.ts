'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { resizeImage } from '@/lib/image-processing/resize'
import { imageToMosaic } from '@/lib/image-processing/color-match'
import { gridFromLayers, inspectGrid, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { assertDimensions } from '@/lib/project'
import { useProjectStore } from '@/stores/projectStore'

function loadImageFromUrl(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('处理已取消', 'AbortError')); return }
    const image = new Image()
    const cleanup = () => { image.onload = null; image.onerror = null; signal.removeEventListener('abort', abort) }
    const abort = () => { cleanup(); reject(new DOMException('处理已取消', 'AbortError')) }
    image.onload = () => { cleanup(); resolve(image) }
    image.onerror = () => { cleanup(); reject(new Error('图片加载失败，请重新上传')) }
    signal.addEventListener('abort', abort, { once: true })
    image.src = url
  })
}

interface GenerateOptions {
  imageUrl: string
  width: number
  height: number
  colorMode: 'precise' | 'common'
}

interface GeneratorState { isProcessing: boolean; progress: number; error: string | null }
const initialState: GeneratorState = { isProcessing: false, progress: 0, error: null }

export function useMosaicGenerator() {
  const [state, setState] = useState<GeneratorState>(initialState)
  const controller = useRef<AbortController | null>(null)
  const version = useRef(0)
  const mounted = useRef(true)
  const projectId = useProjectStore(state => state.currentProject?.id)
  const cancel = useCallback(() => { version.current++; controller.current?.abort() }, [])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; cancel() }
  }, [projectId, cancel])

  const generate = useCallback(async (options: GenerateOptions): Promise<void> => {
    controller.current?.abort()
    const active = new AbortController()
    controller.current = active
    const request = ++version.current
    const targetId = useProjectStore.getState().currentProject?.id
    const isCurrent = () => mounted.current && !active.signal.aborted && request === version.current && useProjectStore.getState().currentProject?.id === targetId
    const progress = (value: number) => { if (isCurrent()) setState(state => ({ ...state, progress: value })) }
    setState({ isProcessing: true, progress: 0, error: null })
    try {
      if (!targetId) throw new Error('请先创建项目')
      assertDimensions(options.width, options.height)
      progress(10)
      const image = await loadImageFromUrl(options.imageUrl, active.signal)
      if (!isCurrent()) return
      progress(30)
      const imageData = resizeImage(image, options.width, options.height)
      let result: { grid: VoxelGrid; summary: GridSummary }
      try {
        const { generateMosaicAsync } = await import('@/lib/image-processing/worker-bridge')
        if (!isCurrent()) return
        result = await generateMosaicAsync({ imageData, useCommonColors: options.colorMode === 'common', signal: active.signal, onProgress: value => progress(40 + Math.round(value * 0.4)) })
      } catch (error) {
        if (!isCurrent() || (error instanceof Error && error.name === 'AbortError')) return
        const grid = gridFromLayers([imageToMosaic(imageData, options.colorMode === 'common', active.signal)])
        result = { grid, summary: inspectGrid(grid, { allowHoles: false }) }
      }
      if (!isCurrent()) return
      progress(90)
      const committed = useProjectStore.getState().commitGeneration(targetId, { ...result, is3D: false, colorMode: options.colorMode })
      if (committed && isCurrent()) setState({ isProcessing: false, progress: 100, error: null })
    } catch (error) {
      if (!isCurrent()) return
      setState({ isProcessing: false, progress: 0, error: error instanceof Error ? error.message : '处理图片时发生错误' })
    }
  }, [])

  const reset = useCallback(() => {
    version.current++
    controller.current?.abort()
    setState(initialState)
  }, [])

  return { ...state, generate, reset }
}
