import { loadKernel } from './kernel'
import type { GridJob, GridResult, KernelJob, LDrawJob, WorkerInput } from './protocol'
import { isVoxelGrid } from './voxel-grid'

export interface KernelJobOptions {
  signal?: AbortSignal
  onProgress?: (value: number) => void
  /** Limits the computation; loading the kernel has its own limit. */
  timeoutMs?: number
  /** Stop waiting for the kernel after this time. Its download continues for later jobs. */
  kernelTimeoutMs?: number
  cancelMessage: string
  timeoutMessage: string
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** Run one job that produces a grid. */
export function runKernelJob(job: GridJob, transfer: Transferable[], options: KernelJobOptions): Promise<GridResult> {
  return run(job, transfer, options, result => result.kind === 'grid' && isVoxelGrid(result.grid) ? { kind: 'grid', grid: result.grid } : null)
}

/** Run one job that produces a file. */
export function runByteJob(job: LDrawJob, transfer: Transferable[], options: KernelJobOptions): Promise<Uint8Array<ArrayBuffer>> {
  return run(job, transfer, options, result => result.kind === 'bytes' && isByteArray(result.bytes) ? result.bytes : null)
}

const isByteArray = (value: unknown): value is Uint8Array<ArrayBuffer> => value instanceof Uint8Array && value.buffer instanceof ArrayBuffer

/** Every job has its own worker, which is terminated as soon as the promise settles. */
function run<T>(job: KernelJob, transfer: Transferable[], options: KernelJobOptions, read: (result: Record<string, unknown>) => T | null): Promise<T> {
  return new Promise((resolve, reject) => {
    const { signal, onProgress, timeoutMs = 30_000, kernelTimeoutMs } = options
    const cancelled = () => new DOMException(options.cancelMessage, 'AbortError')
    if (signal?.aborted) { reject(cancelled()); return }
    const worker = new Worker(new URL('./compute.worker.ts', import.meta.url), { type: 'module' })
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const settle = (finish: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
      worker.terminate()
      finish()
    }
    const fail = (error: unknown) => settle(() => reject(error))
    const abort = () => fail(cancelled())
    const post = (message: WorkerInput, list: Transferable[] = []) => {
      try { worker.postMessage(message, list) } catch (error) { fail(error) }
    }

    signal?.addEventListener('abort', abort, { once: true })
    worker.onerror = event => fail(new Error(event.message || 'Worker 运行失败'))
    worker.onmessageerror = () => fail(new Error('Worker 消息无法读取'))
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (settled) return
      if (isRecord(data)) {
        if (data.type === 'progress' && typeof data.progress === 'number' && Number.isFinite(data.progress)) {
          try { onProgress?.(Math.max(0, Math.min(100, data.progress))) } catch (error) { fail(error) }
          return
        }
        if (data.type === 'error' && typeof data.error === 'string') { fail(new Error(data.error)); return }
        const result = data.type === 'complete' && isRecord(data.result) ? read(data.result) : null
        if (result) { settle(() => resolve(result)); return }
      }
      fail(new Error('Worker 返回格式无效'))
    }

    // The worker starts and receives its input while the kernel is still loading.
    post({ type: 'job', job }, transfer)
    if (settled) return
    if (kernelTimeoutMs !== undefined) timer = setTimeout(() => fail(new Error('计算内核加载超时')), kernelTimeoutMs)
    loadKernel().then(module => {
      if (settled) return
      clearTimeout(timer)
      timer = setTimeout(() => fail(new Error(options.timeoutMessage)), timeoutMs)
      post({ type: 'kernel', module })
    }, fail)
  })
}
