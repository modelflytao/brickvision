import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectGrid, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { useProjectStore } from '@/stores/projectStore'
import { useMosaicGenerator } from '../useMosaicGenerator'

const mocks = vi.hoisted(() => ({ worker: vi.fn(), resize: vi.fn() }))
vi.mock('@/lib/image-processing/worker-bridge', () => ({ generateMosaicAsync: mocks.worker }))
vi.mock('@/lib/image-processing/resize', () => ({ resizeImage: mocks.resize }))

interface Result { grid: VoxelGrid; summary: GridSummary }
const row = (...cells: number[]): Result => {
  const grid = { width: cells.length, depth: 1, layers: 1, cells: Int32Array.from(cells) }
  return { grid, summary: inspectGrid(grid, { allowHoles: false }) }
}
const grid = () => useProjectStore.getState().currentProject?.grid

class LoadedImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_value: string) { queueMicrotask(() => this.onload?.()) }
}

beforeEach(() => {
  vi.stubGlobal('Image', LoadedImage)
  mocks.resize.mockReset().mockImplementation((_img, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }))
  mocks.worker.mockReset()
  useProjectStore.setState({ currentProject: { id: 'a', name: 'A', createdAt: new Date(), updatedAt: new Date(), originalImage: 'data:image/png;base64,eA==', width: 32, height: 32, colorMode: 'common', grid: null, is3D: false, partsList: [] } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('mosaic generation lifecycle', () => {
  it('commits the generated dimensions and mode atomically', async () => {
    mocks.worker.mockResolvedValue(row(15, 0))
    const { result } = renderHook(useMosaicGenerator)
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 2, height: 1, colorMode: 'precise' }) })
    expect(useProjectStore.getState().currentProject).toMatchObject({ width: 2, height: 1, colorMode: 'precise', grid: row(15, 0).grid })
  })

  it('falls back to the TypeScript matcher when the worker fails', async () => {
    mocks.worker.mockRejectedValue(new Error('worker crashed'))
    const { result } = renderHook(useMosaicGenerator)
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 2, height: 1, colorMode: 'common' }) })
    expect(result.current.error).toBeNull()
    expect(grid()).toMatchObject({ width: 2, depth: 1, layers: 1 })
    expect(useProjectStore.getState().currentProject?.partsList[0].quantity).toBe(2)
  })

  it('does not let an older request overwrite newer results', async () => {
    let resolveFirst: (result: Result) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementationOnce(() => new Promise<Result>(resolve => { resolveFirst = resolve })).mockResolvedValueOnce(row(0))
    const { result } = renderHook(useMosaicGenerator)
    let first: Promise<void> | undefined
    act(() => { first = result.current.generate({ imageUrl: 'data:', width: 2, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await act(async () => { resolveFirst(row(15, 15)); await first })
    expect(grid()).toEqual(row(0).grid)
  })

  it('aborts the worker on unmount and never commits its late response', async () => {
    let resolveWorker: (result: Result) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementation(() => new Promise<Result>(resolve => { resolveWorker = resolve }))
    const { result, unmount } = renderHook(useMosaicGenerator)
    let task: Promise<void> | undefined
    act(() => { task = result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    const signal: AbortSignal | undefined = mocks.worker.mock.calls[0][0].signal
    unmount()
    expect(signal?.aborted).toBe(true)
    await act(async () => { resolveWorker(row(15)); await task })
    expect(grid()).toBeNull()
  })

  it('reset cancels processing and ignores its final response', async () => {
    let resolveWorker: (result: Result) => void = () => { throw new Error('not initialized') }
    mocks.worker.mockImplementation(() => new Promise<Result>(resolve => { resolveWorker = resolve }))
    const { result } = renderHook(useMosaicGenerator)
    let task: Promise<void> | undefined
    act(() => { task = result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    await waitFor(() => expect(mocks.worker).toHaveBeenCalledOnce())
    act(() => result.current.reset())
    await act(async () => { resolveWorker(row(15)); await task })
    expect(result.current.isProcessing).toBe(false)
    expect(result.current.error).toBeNull()
    expect(grid()).toBeNull()
  })
})
