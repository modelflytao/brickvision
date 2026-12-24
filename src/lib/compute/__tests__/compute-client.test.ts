import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ControlledWorker } from '@/test/controlled-worker'
import { runByteJob, runKernelJob } from '../compute-client'
import type { KernelJob } from '../protocol'

const loadKernel = vi.hoisted(() => vi.fn())
vi.mock('../kernel', () => ({ loadKernel }))

const kernel = new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))
const job: KernelJob = { kind: 'obj', content: 'fixture', width: 2, depth: 1, maxLayers: 1, colorId: 1 }
const messages = { cancelMessage: '已取消', timeoutMessage: '超时了' }
const grid = { width: 2, depth: 1, layers: 1, cells: Int32Array.of(1, -1) }
const settle = () => new Promise(resolve => setTimeout(resolve))

beforeEach(() => {
  ControlledWorker.instances = []
  vi.stubGlobal('Worker', ControlledWorker)
  loadKernel.mockReset().mockResolvedValue(kernel)
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('kernel job lifecycle', () => {
  it('posts the job before the kernel finishes loading', async () => {
    let finish: (module: WebAssembly.Module) => void = () => {}
    loadKernel.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const buffer = new ArrayBuffer(4)
    const pending = runKernelJob(job, [buffer], messages)
    const worker = ControlledWorker.last
    expect(worker.postMessage.mock.calls).toEqual([[{ type: 'job', job }, [buffer]]])
    finish(kernel)
    await settle()
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'kernel', module: kernel }, [])
    worker.complete(grid)
    await expect(pending).resolves.toEqual({ kind: 'grid', grid })
  })

  it('cancels while the kernel is loading and never posts the module', async () => {
    let finish: (module: WebAssembly.Module) => void = () => {}
    loadKernel.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const controller = new AbortController()
    const pending = runKernelJob(job, [], { ...messages, signal: controller.signal })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError', message: '已取消' })
    finish(kernel)
    await settle()
    expect(ControlledWorker.last.sent).toEqual(['job'])
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('starts the timeout only after the kernel is posted', async () => {
    vi.useFakeTimers()
    let finish: (module: WebAssembly.Module) => void = () => {}
    loadKernel.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const failed = vi.fn()
    runKernelJob(job, [], { ...messages, timeoutMs: 50 }).catch(failed)
    await vi.advanceTimersByTimeAsync(500)
    expect(failed).not.toHaveBeenCalled()
    finish(kernel)
    await vi.advanceTimersByTimeAsync(49)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2)
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message: '超时了' }))
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('stops waiting for a kernel that does not load in time', async () => {
    vi.useFakeTimers()
    loadKernel.mockReturnValue(new Promise(() => {}))
    const failed = vi.fn()
    runKernelJob(job, [], { ...messages, kernelTimeoutMs: 100 }).catch(failed)
    await vi.advanceTimersByTimeAsync(99)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message: '计算内核加载超时' }))
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('gives the computation its full time after the kernel loads', async () => {
    vi.useFakeTimers()
    const pending = runKernelJob(job, [], { ...messages, kernelTimeoutMs: 100, timeoutMs: 1000 })
    await vi.advanceTimersByTimeAsync(500)
    ControlledWorker.last.complete(grid)
    await expect(pending).resolves.toEqual({ kind: 'grid', grid })
  })

  it('rejects a result whose dimensions do not match its cells', async () => {
    const pending = runKernelJob(job, [], messages)
    ControlledWorker.last.complete({ ...grid, width: 3 })
    await expect(pending).rejects.toThrow('Worker 返回格式无效')
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it.each([null, 'text', {}, { type: 'other' }, { type: 'complete' }, { type: 'progress', progress: NaN }, { type: 'error' }])('rejects the malformed message %j', async message => {
    const pending = runKernelJob(job, [], messages)
    ControlledWorker.last.reply(message)
    await expect(pending).rejects.toThrow('Worker 返回格式无效')
  })

  it('terminates once on completion, error, timeout and cancellation', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const finishes: ((worker: ControlledWorker) => unknown)[] = [
      worker => worker.complete(grid),
      worker => worker.reply({ type: 'error', error: '失败' }),
      worker => worker.onerror?.(new ErrorEvent('error', { message: 'crashed' })),
      worker => worker.onmessageerror?.(),
      () => vi.advanceTimersByTimeAsync(50),
      () => controller.abort(),
    ]
    for (const finish of finishes) {
      const pending = runKernelJob(job, [], { ...messages, signal: controller.signal, timeoutMs: 50 }).catch((error: unknown) => error)
      const worker = ControlledWorker.last
      const late = worker.onmessage
      await vi.advanceTimersByTimeAsync(0)
      await finish(worker)
      await pending
      late?.(new MessageEvent('message', { data: { type: 'error', error: 'late' } }))
      await vi.advanceTimersByTimeAsync(100)
      expect(worker.terminate).toHaveBeenCalledOnce()
    }
    expect(ControlledWorker.instances).toHaveLength(finishes.length)
  })

  it('stops waiting when the kernel fails to load', async () => {
    loadKernel.mockRejectedValue(new Error('加载失败'))
    await expect(runKernelJob(job, [], messages)).rejects.toThrow('加载失败')
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('reports clamped progress and survives a failing listener', async () => {
    const onProgress = vi.fn()
    const pending = runKernelJob(job, [], { ...messages, onProgress })
    ControlledWorker.last.reply({ type: 'progress', progress: 140 })
    expect(onProgress).toHaveBeenCalledWith(100)
    onProgress.mockImplementation(() => { throw new Error('listener') })
    ControlledWorker.last.reply({ type: 'progress', progress: 1 })
    await expect(pending).rejects.toThrow('listener')
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('returns bytes only for jobs that produce them', async () => {
    const ldraw = { kind: 'ldraw' as const, cells: Int32Array.of(1), width: 1, depth: 1, layers: 1, colorIds: Int32Array.of(1), ldrawCodes: Int32Array.of(1) }
    const bytes = Uint8Array.of(1, 2)
    const exported = runByteJob(ldraw, [], messages)
    ControlledWorker.last.reply({ type: 'complete', result: { kind: 'bytes', bytes } })
    await expect(exported).resolves.toBe(bytes)
    const mismatched = runByteJob(ldraw, [], messages)
    ControlledWorker.last.complete(grid)
    await expect(mismatched).rejects.toThrow('Worker 返回格式无效')
    const text = runByteJob(ldraw, [], messages)
    ControlledWorker.last.reply({ type: 'complete', result: { kind: 'bytes', bytes: 'text' } })
    await expect(text).rejects.toThrow('Worker 返回格式无效')
  })
})
