'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { generateVoxelAsync, type VoxelJob } from '@/lib/lego/voxel-worker-bridge'
import { buildPartsListFromLayers, projectLayersToMosaic, validateLayers } from '@/lib/project'
import { useProjectStore } from '@/stores/projectStore'

export interface UseVoxelGeneratorOptions {
  width: number
  height: number
  maxLayers: number
  colorMode: 'precise' | 'common'
}
const cancelled = () => new DOMException('生成已取消', 'AbortError')

export function useVoxelGenerator() {
  const [state, setState] = useState<{ isProcessing: boolean; progress: number; error: string | null }>({ isProcessing: false, progress: 0, error: null })
  const active = useRef<{ controller: AbortController; projectId: string; sequence: number } | null>(null)
  const sequence = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    const unsubscribe = useProjectStore.subscribe(next => {
      if (active.current && next.currentProject?.id !== active.current.projectId) active.current.controller.abort()
    })
    return () => {
      mounted.current = false
      active.current?.controller.abort()
      active.current = null
      unsubscribe()
    }
  }, [])

  const run = useCallback(async (job: VoxelJob): Promise<number[][][]> => {
    active.current?.controller.abort()
    const projectId = useProjectStore.getState().currentProject?.id
    if (!projectId) throw new Error('请先创建或打开一个项目')
    const requestSequence = ++sequence.current
    const controller = new AbortController()
    active.current = { controller, projectId, sequence: requestSequence }
    setState({ isProcessing: true, progress: 0, error: null })
    const isCurrent = () => mounted.current && sequence.current === requestSequence && !controller.signal.aborted
    try {
      const layers = await generateVoxelAsync(job, {
        signal: controller.signal,
        onProgress: progress => { if (isCurrent()) setState(current => ({ ...current, progress })) },
      })
      if (!isCurrent()) throw cancelled()
      const { width, height } = validateLayers(layers)
      const committed = useProjectStore.getState().commitGeneration(projectId, {
        mosaicData: projectLayersToMosaic(layers), layers, width, height,
        colorMode: job.colorMode, partsList: buildPartsListFromLayers(layers),
      })
      if (!committed) throw cancelled()
      if (isCurrent()) setState({ isProcessing: false, progress: 100, error: null })
      return layers
    } catch (error) {
      if (mounted.current && sequence.current === requestSequence) {
        const aborted = controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')
        setState({ isProcessing: false, progress: 0, error: aborted ? null : error instanceof Error ? error.message : '3D 生成失败' })
      }
      throw error
    } finally {
      if (active.current?.sequence === requestSequence) active.current = null
    }
  }, [])

  const generateFromObj = useCallback((content: string, options: UseVoxelGeneratorOptions) => run({ type: 'obj', content, ...options }), [run])
  const generateFromDepthImage = useCallback((rgbData: Uint8ClampedArray, depthData: Uint8ClampedArray, imageWidth: number, imageHeight: number, options: UseVoxelGeneratorOptions) => run({ type: 'depth', rgbData, depthData, imageWidth, imageHeight, ...options }), [run])
  const cancel = useCallback(() => {
    sequence.current++
    active.current?.controller.abort()
    active.current = null
    setState({ isProcessing: false, progress: 0, error: null })
  }, [])
  return { ...state, generateFromObj, generateFromDepthImage, cancel, reset: cancel }
}
