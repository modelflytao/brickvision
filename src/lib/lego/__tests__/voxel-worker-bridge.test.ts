import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ControlledWorker } from '@/test/controlled-worker'
import { generateVoxelAsync } from '../voxel-worker-bridge'

vi.mock('@/lib/compute/kernel', () => ({ loadKernel: () => Promise.resolve(new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))) }))

const job = { type: 'obj' as const, content: 'fixture', width: 4, height: 4, maxLayers: 10, colorMode: 'common' as const }

describe('voxel worker lifecycle', () => {
  beforeEach(() => { ControlledWorker.instances = []; vi.stubGlobal('Worker', ControlledWorker) })
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  it('reports progress, validates output, and terminates on completion', async () => {
    const onProgress = vi.fn()
    const pending = generateVoxelAsync(job, { onProgress })
    const worker = ControlledWorker.instances[0]
    worker.reply({ type: 'progress', progress: 50 })
    const grid = { width: 2, depth: 1, layers: 1, cells: Int32Array.of(1, -1) }
    worker.complete(grid)
    await expect(pending).resolves.toEqual({ grid, summary: { occupied: 1, counts: new Map([[1, 1]]) } })
    expect(onProgress).toHaveBeenCalledWith(50)
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
  it('rejects pre-aborted requests before creating a worker', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(generateVoxelAsync(job, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(ControlledWorker.instances).toHaveLength(0)
  })
  it('terminates on cancellation and ignores late messages', async () => {
    const controller = new AbortController()
    const onProgress = vi.fn()
    const pending = generateVoxelAsync(job, { signal: controller.signal, onProgress })
    const worker = ControlledWorker.instances[0]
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
    expect(ControlledWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
  it('rejects malformed results instead of committing invalid data', async () => {
    const pending = generateVoxelAsync(job)
    ControlledWorker.instances[0].complete({ width: 1, depth: 1, layers: 1, cells: Int32Array.of(999999) })
    await expect(pending).rejects.toThrow()
    expect(ControlledWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
  it('turns worker failures into a rejection and releases resources', async () => {
    const pending = generateVoxelAsync(job)
    ControlledWorker.instances[0].onerror?.(new ErrorEvent('error', { message: 'GPU is irrelevant, parsing failed' }))
    await expect(pending).rejects.toThrow('parsing failed')
    expect(ControlledWorker.instances[0].terminate).toHaveBeenCalledOnce()
  })
  it.each([
    [{ width: 0 }, '宽度必须是 1–128 的整数'],
    [{ height: 129 }, '深度必须是 1–128 的整数'],
    [{ maxLayers: 1.5 }, '层数必须是 1–64 的整数'],
    [{ width: 128, height: 128, maxLayers: 17 }, '体素网格不能超过 262144 格'],
    [{ colorId: 999999 }, '无效 LEGO 颜色'],
    [{ content: '' }, 'OBJ 文件为空或超过 8 MB'],
    [{ content: 'x'.repeat(8 * 1024 * 1024 + 1) }, 'OBJ 文件为空或超过 8 MB'],
  ])('rejects invalid OBJ jobs before starting a worker (%#)', async (change, message) => {
    await expect(generateVoxelAsync({ ...job, ...change })).rejects.toThrow(message)
    expect(ControlledWorker.instances).toHaveLength(0)
  })
})
