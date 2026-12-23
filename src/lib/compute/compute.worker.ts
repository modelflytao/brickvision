import { initSync } from '@/wasm/brickvision'
import { executeJob } from './execute-job'
import type { KernelJob, WorkerInput, WorkerOutput } from './protocol'

const send = (message: WorkerOutput, transfer: Transferable[] = []) => self.postMessage(message, { transfer })
let job: KernelJob | null = null
let kernel: WebAssembly.Module | null = null

self.onmessage = ({ data }: MessageEvent<WorkerInput>) => {
  if (data.type === 'job') job = data.job
  else kernel = data.module
  if (!job || !kernel) return
  try {
    initSync({ module: kernel })
    const result = executeJob(job, progress => send({ type: 'progress', progress }))
    send({ type: 'complete', result }, [result.kind === 'grid' ? result.grid.cells.buffer : result.bytes.buffer])
  } catch (error) {
    send({ type: 'error', error: error instanceof Error ? error.message : '3D 生成失败' })
  }
}
