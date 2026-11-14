import { validateLayers } from '@/lib/project'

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

export function generateVoxelAsync(job: VoxelJob, options: VoxelWorkerOptions = {}): Promise<number[][][]> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) { reject(new DOMException('生成已取消', 'AbortError')); return }
    const timeoutMs = options.timeoutMs ?? 30_000
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120_000) { reject(new Error('无效计算超时')); return }
    if (typeof Worker === 'undefined') { reject(new Error('浏览器不支持 Web Worker，无法生成 3D 模型')); return }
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
    const onAbort = () => fail(new DOMException('生成已取消', 'AbortError'))
    const timer = setTimeout(() => fail(new Error('3D 计算超时，请降低尺寸或简化模型')), timeoutMs)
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
      if (job.type === 'depth') {
        const rgbData = job.rgbData.slice(), depthData = job.depthData.slice()
        worker.postMessage({ ...job, rgbData, depthData }, [rgbData.buffer, depthData.buffer])
      } else worker.postMessage(job)
    } catch (error) { fail(error instanceof Error ? error : new Error('无法启动 3D 计算')) }
  })
}
