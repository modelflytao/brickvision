import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateMosaicAsync } from '../worker-bridge'

class ControlledWorker {
  static last: ControlledWorker
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: (() => void) | null = null
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() { ControlledWorker.last = this }
}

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
    expect(message.payload.imageData.data).toBeInstanceOf(Uint8ClampedArray)
    expect(transfer).toHaveLength(1)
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

  it('validates worker results before resolving', async () => {
    vi.stubGlobal('Worker', ControlledWorker)
    const task = generateMosaicAsync({ imageData: image(), useCommonColors: true })
    ControlledWorker.last.onmessage?.(new MessageEvent('message', { data: { type: 'complete', matrix: [[999999]] } }))
    await expect(task).rejects.toThrow(/颜色/)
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
