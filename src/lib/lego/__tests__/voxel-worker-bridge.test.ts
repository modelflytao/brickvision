import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateVoxelAsync } from '../voxel-worker-bridge'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: (() => void) | null = null
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() { FakeWorker.instances.push(this) }
  reply(data: unknown) { this.onmessage?.(new MessageEvent('message', { data })) }
}
const job = { type: 'obj' as const, content: 'fixture', width: 4, height: 4, maxLayers: 10, colorMode: 'common' as const }

describe('voxel worker lifecycle', () => {
  beforeEach(() => { FakeWorker.instances = []; vi.stubGlobal('Worker', FakeWorker) })
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  it('reports progress, validates output, and terminates on completion', async () => {
    const onProgress = vi.fn()
    const pending = generateVoxelAsync(job, { onProgress })
    const worker = FakeWorker.instances[0]
    worker.reply({ type: 'progress', progress: 50 })
    worker.reply({ type: 'complete', layers: [[[1, -1]]] })
    await expect(pending).resolves.toEqual([[[1, -1]]])
    expect(onProgress).toHaveBeenCalledWith(50)
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
  it('rejects pre-aborted requests before creating a worker', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(generateVoxelAsync(job, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(FakeWorker.instances).toHaveLength(0)
  })
  it('terminates on cancellation and ignores late messages', async () => {
    const controller = new AbortController()
    const onProgress = vi.fn()
    const pending = generateVoxelAsync(job, { signal: controller.signal, onProgress })
    const worker = FakeWorker.instances[0]
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    worker.reply({ type: 'progress', progress: 100 })
    expect(onProgress).not.toHaveBeenCalled()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
  it('terminates a stalled worker after timeout', async () => {
    vi.useFakeTimers()
    const pending = generateVoxelAsync(job, { timeoutMs: 50 })
    const rejection = expect(pending).rejects.toThrow(/超时/)
    await vi.advanceTimersByTimeAsync(51)
    await rejection
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
  it('rejects malformed results instead of committing invalid data', async () => {
    const pending = generateVoxelAsync(job)
    FakeWorker.instances[0].reply({ type: 'complete', layers: [[[999999]]] })
    await expect(pending).rejects.toThrow()
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
  it('turns worker failures into a rejection and releases resources', async () => {
    const pending = generateVoxelAsync(job)
    FakeWorker.instances[0].onerror?.(new ErrorEvent('error', { message: 'GPU is irrelevant, parsing failed' }))
    await expect(pending).rejects.toThrow('parsing failed')
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
})
