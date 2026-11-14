import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '@/stores/projectStore'
import { useMosaicGenerator } from '../useMosaicGenerator'

const mocks = vi.hoisted(() => ({ worker: vi.fn(), resize: vi.fn() }))
vi.mock('@/lib/image-processing/worker-bridge', () => ({ generateMosaicAsync: mocks.worker }))
vi.mock('@/lib/image-processing/resize', () => ({ resizeImage: mocks.resize }))

class LoadedImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_value: string) { queueMicrotask(() => this.onload?.()) }
}

beforeEach(() => {
  vi.stubGlobal('Image', LoadedImage)
  mocks.resize.mockReset().mockImplementation((_img, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }))
  mocks.worker.mockReset()
  useProjectStore.setState({ currentProject: { id: 'a', name: 'A', createdAt: new Date(), updatedAt: new Date(), originalImage: 'data:image/png;base64,eA==', width: 32, height: 32, colorMode: 'common', mosaicData: [], partsList: [] } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('mosaic generation lifecycle', () => {
  it('commits the generated dimensions and mode atomically', async () => {
    mocks.worker.mockResolvedValue([[15, 0]])
    const { result } = renderHook(useMosaicGenerator)
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 2, height: 1, colorMode: 'precise' }) })
    expect(useProjectStore.getState().currentProject).toMatchObject({ width: 2, height: 1, colorMode: 'precise', mosaicData: [[15, 0]] })
  })

  it('does not let an older request overwrite newer results', async () => {
    let resolveFirst: (matrix: number[][]) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementationOnce(() => new Promise<number[][]>(resolve => { resolveFirst = resolve })).mockResolvedValueOnce([[0]])
    const { result } = renderHook(useMosaicGenerator)
    let first: Promise<void> | undefined
    act(() => { first = result.current.generate({ imageUrl: 'data:', width: 2, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await act(async () => { resolveFirst([[15, 15]]); await first })
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([[0]])
  })

  it('aborts the worker on unmount and never commits its late response', async () => {
    let resolveWorker: (matrix: number[][]) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementation(() => new Promise<number[][]>(resolve => { resolveWorker = resolve }))
    const { result, unmount } = renderHook(useMosaicGenerator)
    let task: Promise<void> | undefined
    act(() => { task = result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    const signal: AbortSignal | undefined = mocks.worker.mock.calls[0][0].signal
    unmount()
    expect(signal?.aborted).toBe(true)
    await act(async () => { resolveWorker([[15]]); await task })
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([])
  })

  it('reset cancels processing and ignores its final response', async () => {
    let resolveWorker: (matrix: number[][]) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementation(() => new Promise<number[][]>(resolve => { resolveWorker = resolve }))
    const { result } = renderHook(useMosaicGenerator)
    let task: Promise<void> | undefined
    act(() => { task = result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    act(() => result.current.reset())
    await act(async () => { resolveWorker([[15]]); await task })
    expect(result.current.isProcessing).toBe(false)
    expect(result.current.error).toBeNull()
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([])
  })
})
