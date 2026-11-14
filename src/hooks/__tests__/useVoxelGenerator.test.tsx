import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '@/stores/projectStore'
import { useVoxelGenerator } from '../useVoxelGenerator'

const worker = vi.hoisted(() => vi.fn())
vi.mock('@/lib/lego/voxel-worker-bridge', () => ({ generateVoxelAsync: worker }))
const options = { width: 4, height: 2, maxLayers: 3, colorMode: 'precise' as const }
beforeEach(() => {
  worker.mockReset()
  useProjectStore.setState({ currentProject: { id: 'voxel-a', name: 'A', createdAt: new Date(), updatedAt: new Date(), originalImage: 'data:image/png;base64,eA==', width: 32, height: 32, colorMode: 'common', mosaicData: [], partsList: [] } })
})
afterEach(cleanup)

describe('voxel generation lifecycle', () => {
  it('starts against a draft created in the same event without accidental cancellation', async () => {
    worker.mockResolvedValue([[[1]]])
    const { result } = renderHook(useVoxelGenerator)
    await act(async () => {
      useProjectStore.setState(state => ({ currentProject: state.currentProject ? { ...state.currentProject, id: 'same-event-draft' } : null }))
      await result.current.generateFromObj('fixture', options)
    })
    expect(useProjectStore.getState().currentProject).toMatchObject({ id: 'same-event-draft', mosaicData: [[1]] })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    expect(signal.aborted).toBe(false)
  })
  it('atomically commits actual dimensions, projection and all-layer parts', async () => {
    const layers = [[[1, -1]], [[15, 0]]]
    worker.mockResolvedValue(layers)
    const { result } = renderHook(useVoxelGenerator)
    await act(async () => { await result.current.generateFromObj('fixture', options) })
    const project = useProjectStore.getState().currentProject
    expect(project).toMatchObject({ width: 2, height: 1, layers, mosaicData: [[15, 0]], colorMode: 'precise', is3D: true })
    expect(project?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(3)
  })
  it('cancels older requests and ignores their late results', async () => {
    let finishFirst: (layers: number[][][]) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementationOnce(() => new Promise<number[][][]>(resolve => { finishFirst = resolve })).mockResolvedValueOnce([[[0]]])
    const { result } = renderHook(useVoxelGenerator)
    let first: Promise<unknown> | undefined
    act(() => { first = result.current.generateFromObj('first', options).catch(error => error) })
    const firstSignal: AbortSignal = worker.mock.calls[0][1].signal
    await act(async () => { await result.current.generateFromObj('second', options) })
    expect(firstSignal.aborted).toBe(true)
    await act(async () => { finishFirst([[[15]]]); await first })
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([[0]])
  })
  it('aborts on project change and preserves the replacement project', async () => {
    let finish: (layers: number[][][]) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementation(() => new Promise<number[][][]>(resolve => { finish = resolve }))
    const { result } = renderHook(useVoxelGenerator)
    let pending: Promise<unknown> | undefined
    act(() => { pending = result.current.generateFromObj('fixture', options).catch(error => error) })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    act(() => { useProjectStore.setState(state => ({ currentProject: state.currentProject ? { ...state.currentProject, id: 'new-project' } : null })) })
    expect(signal.aborted).toBe(true)
    await act(async () => { finish([[[15]]]); await pending })
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([])
  })
  it('aborts on unmount without committing a response', async () => {
    let finish: (layers: number[][][]) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementation(() => new Promise<number[][][]>(resolve => { finish = resolve }))
    const { result, unmount } = renderHook(useVoxelGenerator)
    let pending: Promise<unknown> | undefined
    act(() => { pending = result.current.generateFromObj('fixture', options).catch(error => error) })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => { finish([[[15]]]); await pending })
    expect(useProjectStore.getState().currentProject?.mosaicData).toEqual([])
  })
})
