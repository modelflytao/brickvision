import { afterEach, describe, expect, it, vi } from 'vitest'
import { ControlledWorker } from '@/test/controlled-worker'
import { generateMosaicAsync } from '../worker-bridge'

const kernel = vi.hoisted(() => ({ load: (): Promise<WebAssembly.Module> => Promise.resolve(new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))) }))
vi.mock('@/lib/compute/kernel', () => ({ loadKernel: () => kernel.load() }))

const image = () => ({ width: 1, height: 1, colorSpace: 'srgb' as const, data: new Uint8ClampedArray([255, 255, 255, 255]) })

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('worker lifecycle', () => {
  it('cancels a pending worker without consuming the input pixels', async () => {
    vi.stubGlobal('Worker', ControlledWorker)
    const controller = new AbortController()
    const imageData = image()
    const task = generateMosaicAsync({ imageData, useCommonColors: true, signal: controller.signal })
    const assertion = expect(task).rejects.toMatchObject({ name: 'AbortError' })
    controller.abort()
    await assertion
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
    expect(imageData.data.byteLength).toBe(4)
    const [message, transfer] = ControlledWorker.last.postMessage.mock.calls[0]
    expect(message).toMatchObject({ type: 'job', job: { kind: 'match', width: 1, height: 1, rgba: Uint8Array.of(255, 255, 255, 255) } })
    expect(transfer).toEqual([message.job.rgba.buffer])
  })

  it('rejects and terminates a hung worker at the deadline', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', ControlledWorker)
    const task = generateMosaicAsync({ imageData: image(), useCommonColors: true, timeoutMs: 20 })
    const assertion = expect(task).rejects.toThrow(/超时/)
    await vi.advanceTimersByTimeAsync(20)
    await assertion
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('waits only three seconds for the kernel, because photos have a fallback', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('Worker', ControlledWorker)
    const load = vi.spyOn(kernel, 'load').mockReturnValue(new Promise(() => {}))
    const task = generateMosaicAsync({ imageData: image(), useCommonColors: true })
    const assertion = expect(task).rejects.toThrow('计算内核加载超时')
    await vi.advanceTimersByTimeAsync(3000)
    await assertion
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
    load.mockRestore()
  })

  it('validates worker results before resolving', async () => {
    vi.stubGlobal('Worker', ControlledWorker)
    const task = generateMosaicAsync({ imageData: image(), useCommonColors: true })
    ControlledWorker.last.complete({ width: 1, depth: 1, layers: 1, cells: Int32Array.of(999999) })
    await expect(task).rejects.toThrow(/颜色/)
  })

  it('rejects empty cells and sizes other than the requested one', async () => {
    vi.stubGlobal('Worker', ControlledWorker)
    const empty = generateMosaicAsync({ imageData: image(), useCommonColors: true })
    ControlledWorker.last.complete({ width: 1, depth: 1, layers: 1, cells: Int32Array.of(-1) })
    await expect(empty).rejects.toThrow(/颜色/)
    const wide = generateMosaicAsync({ imageData: image(), useCommonColors: true })
    ControlledWorker.last.complete({ width: 2, depth: 1, layers: 1, cells: Int32Array.of(1, 1) })
    await expect(wide).rejects.toThrow(/尺寸/)
  })

  it('cleans up the worker if posting input fails', async () => {
    class ThrowingWorker extends ControlledWorker {
      postMessage = vi.fn(() => { throw new Error('cannot clone pixels') })
    }
    vi.stubGlobal('Worker', ThrowingWorker)
    await expect(generateMosaicAsync({ imageData: image(), useCommonColors: true })).rejects.toThrow('cannot clone pixels')
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
  })

  it('does not start a worker for an already aborted request', async () => {
    const constructor = vi.fn()
    vi.stubGlobal('Worker', constructor)
    const controller = new AbortController()
    controller.abort()
    await expect(generateMosaicAsync({ imageData: image(), useCommonColors: true, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(constructor).not.toHaveBeenCalled()
  })
})
