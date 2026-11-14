import { getCommonColors, getAllColors } from '@/lib/lego/colors'
import { assertDimensions, validateMatrix } from '@/lib/project'
import type { WorkerMessage, WorkerResult } from './worker-types'

interface WorkerGenerateOptions {
  imageData: ImageData
  useCommonColors: boolean
  onProgress?: (progress: number) => void
  signal?: AbortSignal
  timeoutMs?: number
}

export function generateMosaicAsync(options: WorkerGenerateOptions): Promise<number[][]> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) { reject(new DOMException('处理已取消', 'AbortError')); return }
    assertDimensions(options.imageData.width, options.imageData.height)
    const worker = new Worker(new URL('./mosaic.worker.ts', import.meta.url), { type: 'module' })
    let finished = false
    const timer = setTimeout(() => fail(new Error('图像处理超时')), options.timeoutMs ?? 30000)
    const cleanup = () => {
      worker.terminate()
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', abort)
    }
    const fail = (error: Error) => {
      if (finished) return
      finished = true
      cleanup()
      reject(error)
    }
    const abort = () => fail(new DOMException('处理已取消', 'AbortError'))
    worker.onmessage = (event: MessageEvent<WorkerResult>) => {
      if (finished) return
      try {
        const message = event.data
        switch (message.type) {
          case 'progress':
            if (Number.isFinite(message.progress)) options.onProgress?.(Math.max(0, Math.min(100, message.progress)))
            break
          case 'complete': {
            const size = validateMatrix(message.matrix)
            if (size.width !== options.imageData.width || size.height !== options.imageData.height) throw new Error('Worker 返回的尺寸不一致')
            finished = true
            cleanup()
            resolve(message.matrix)
            break
          }
          case 'error': fail(new Error(message.error)); break
          default: fail(new Error('Worker 返回了未知消息'))
        }
      } catch (error) { fail(error instanceof Error ? error : new Error('Worker 返回的数据无效')) }
    }
    worker.onerror = event => fail(new Error(event.message || 'Worker 运行失败'))
    worker.onmessageerror = () => fail(new Error('Worker 消息无法读取'))
    options.signal?.addEventListener('abort', abort, { once: true })
    try {
      // Transfer a copy, preserving the caller's pixels for a synchronous fallback.
      const data = new Uint8ClampedArray(options.imageData.data)
      const colors = options.useCommonColors ? getCommonColors() : getAllColors()
      const message: WorkerMessage = {
        type: 'generate',
        payload: { imageData: { data, width: options.imageData.width, height: options.imageData.height }, colors: colors.map(({ id, hex }) => ({ id, hex })) },
      }
      worker.postMessage(message, [data.buffer])
    } catch (error) { fail(error instanceof Error ? error : new Error('无法启动图像处理')) }
  })
}
