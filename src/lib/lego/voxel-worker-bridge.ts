import { runKernelJob } from '@/lib/compute/compute-client'
import { validateSize, VOXEL_LIMITS } from '@/lib/compute/limits'
import { gridToLayers } from '@/lib/compute/voxel-grid'
import { validateLayers } from '@/lib/project'
import { getColorById } from './colors'

interface VoxelJobOptions {
  width: number
  height: number
  maxLayers: number
  colorMode: 'precise' | 'common'
}
export type VoxelJob = VoxelJobOptions & (
  | { type: 'obj'; content: string; colorId?: number }
  | { type: 'depth'; rgbData: Uint8ClampedArray; depthData: Uint8ClampedArray; imageWidth: number; imageHeight: number }
)
export interface VoxelWorkerOptions {
  signal?: AbortSignal
  onProgress?: (progress: number) => void
  timeoutMs?: number
}
function readLayers(value: unknown): number[][][] {
  validateLayers(value)
  if (!Array.isArray(value)) throw new Error('无效层数据')
  return value.map((layer: unknown) => {
    if (!Array.isArray(layer)) throw new Error('无效层数据')
    return layer.map((row: unknown) => {
      if (!Array.isArray(row)) throw new Error('无效行数据')
      return row.map((color: unknown) => {
        if (typeof color !== 'number') throw new Error('无效颜色数据')
        return color
      })
    })
  })
}

type ObjJob = Extract<VoxelJob, { type: 'obj' }>
type DepthJob = Extract<VoxelJob, { type: 'depth' }>

const CANCEL_MESSAGE = '生成已取消'
const TIMEOUT_MESSAGE = '3D 计算超时，请降低尺寸或简化模型'

async function generateFromObj({ content, width, height, maxLayers, colorId = 1 }: ObjJob, options: VoxelWorkerOptions): Promise<number[][][]> {
  validateSize(width, height, maxLayers)
  if (!getColorById(colorId)) throw new Error('无效 LEGO 颜色')
  if (content.length === 0 || content.length > VOXEL_LIMITS.objBytes) throw new Error('OBJ 文件为空或超过 8 MB')
  const { grid } = await runKernelJob(
    { kind: 'obj', content, width, depth: height, maxLayers, colorId }, [],
    { ...options, cancelMessage: CANCEL_MESSAGE, timeoutMessage: TIMEOUT_MESSAGE },
  )
  const layers = gridToLayers(grid)
  validateLayers(layers)
  return layers
}

export async function generateVoxelAsync(job: VoxelJob, options: VoxelWorkerOptions = {}): Promise<number[][][]> {
  if (options.signal?.aborted) throw new DOMException(CANCEL_MESSAGE, 'AbortError')
  const { timeoutMs = 30_000 } = options
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120_000) throw new Error('无效计算超时')
  if (typeof Worker === 'undefined') throw new Error('浏览器不支持 Web Worker，无法生成 3D 模型')
  return job.type === 'obj' ? generateFromObj(job, options) : generateFromDepth(job, options, timeoutMs)
}

function generateFromDepth(job: DepthJob, options: VoxelWorkerOptions, timeoutMs: number): Promise<number[][][]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./voxel.worker.ts', import.meta.url), { type: 'module' })
    let settled = false
    const cleanup = () => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
      worker.terminate()
    }
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }
    const onAbort = () => fail(new DOMException(CANCEL_MESSAGE, 'AbortError'))
    const timer = setTimeout(() => fail(new Error(TIMEOUT_MESSAGE)), timeoutMs)
    options.signal?.addEventListener('abort', onAbort, { once: true })
    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (settled) return
      const message = event.data
      if (typeof message !== 'object' || message === null || !('type' in message)) { fail(new Error('Worker 返回格式无效')); return }
      if (message.type === 'progress' && 'progress' in message && typeof message.progress === 'number' && Number.isFinite(message.progress)) {
        options.onProgress?.(Math.max(0, Math.min(100, message.progress)))
      } else if (message.type === 'complete' && 'layers' in message) {
        try {
          const layers = readLayers(message.layers)
          settled = true
          cleanup()
          resolve(layers)
        } catch (error) { fail(error instanceof Error ? error : new Error('生成数据无效')) }
      } else if (message.type === 'error' && 'error' in message && typeof message.error === 'string') {
        fail(new Error(message.error))
      } else fail(new Error('Worker 返回格式无效'))
    }
    worker.onerror = event => fail(new Error(event.message || '3D Worker 执行失败'))
    worker.onmessageerror = () => fail(new Error('无法读取 3D Worker 数据'))
    try {
      const rgbData = job.rgbData.slice(), depthData = job.depthData.slice()
      worker.postMessage({ ...job, rgbData, depthData }, [rgbData.buffer, depthData.buffer])
    } catch (error) { fail(error instanceof Error ? error : new Error('无法启动 3D 计算')) }
  })
}
