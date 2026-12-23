import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gridFromLayers, inspectGrid, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { useProjectStore } from '@/stores/projectStore'
import { useVoxelGenerator } from '../useVoxelGenerator'

const worker = vi.hoisted(() => vi.fn())
vi.mock('@/lib/lego/voxel-worker-bridge', () => ({ generateVoxelAsync: worker }))
interface Result { grid: VoxelGrid; summary: GridSummary }
const model = (layers: number[][][]): Result => {
  const grid = gridFromLayers(layers)
  return { grid, summary: inspectGrid(grid, { allowHoles: true }) }
}
const options = { width: 4, height: 2, maxLayers: 3, colorMode: 'precise' as const }
beforeEach(() => {
  worker.mockReset()
  useProjectStore.setState({ currentProject: { id: 'voxel-a', name: 'A', createdAt: new Date(), updatedAt: new Date(), originalImage: 'data:image/png;base64,eA==', width: 32, height: 32, colorMode: 'common', grid: null, is3D: false, partsList: [] } })
})
afterEach(cleanup)

describe('voxel generation lifecycle', () => {
  it('starts against a draft created in the same event without accidental cancellation', async () => {
    worker.mockResolvedValue(model([[[1]]]))
    const { result } = renderHook(useVoxelGenerator)
    await act(async () => {
      useProjectStore.setState(state => ({ currentProject: state.currentProject ? { ...state.currentProject, id: 'same-event-draft' } : null }))
      await result.current.generateFromObj('fixture', options)
    })
    expect(useProjectStore.getState().currentProject).toMatchObject({ id: 'same-event-draft', grid: model([[[1]]]).grid })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    expect(signal.aborted).toBe(false)
  })
  it('atomically commits actual dimensions and all-layer parts', async () => {
    const generated = model([[[1, -1]], [[15, 0]]])
    worker.mockResolvedValue(generated)
    const { result } = renderHook(useVoxelGenerator)
    await act(async () => { await result.current.generateFromObj('fixture', options) })
    const project = useProjectStore.getState().currentProject
    expect(project).toMatchObject({ width: 2, height: 1, grid: generated.grid, colorMode: 'precise', is3D: true })
    expect(project?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(3)
  })
  it('cancels older requests and ignores their late results', async () => {
    let finishFirst: (result: Result) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementationOnce(() => new Promise<Result>(resolve => { finishFirst = resolve })).mockResolvedValueOnce(model([[[0]]]))
    const { result } = renderHook(useVoxelGenerator)
    let first: Promise<unknown> | undefined
    act(() => { first = result.current.generateFromObj('first', options).catch(error => error) })
    const firstSignal: AbortSignal = worker.mock.calls[0][1].signal
    await act(async () => { await result.current.generateFromObj('second', options) })
    expect(firstSignal.aborted).toBe(true)
    await act(async () => { finishFirst(model([[[15]]])); await first })
    expect(useProjectStore.getState().currentProject?.grid).toEqual(model([[[0]]]).grid)
  })
  it('aborts on project change and preserves the replacement project', async () => {
    let finish: (result: Result) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementation(() => new Promise<Result>(resolve => { finish = resolve }))
    const { result } = renderHook(useVoxelGenerator)
    let pending: Promise<unknown> | undefined
    act(() => { pending = result.current.generateFromObj('fixture', options).catch(error => error) })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    act(() => { useProjectStore.setState(state => ({ currentProject: state.currentProject ? { ...state.currentProject, id: 'new-project' } : null })) })
    expect(signal.aborted).toBe(true)
    await act(async () => { finish(model([[[15]]])); await pending })
    expect(useProjectStore.getState().currentProject?.grid).toBeNull()
  })
  it('aborts on unmount without committing a response', async () => {
    let finish: (result: Result) => void = () => { throw new Error('uninitialized') }
    worker.mockImplementation(() => new Promise<Result>(resolve => { finish = resolve }))
    const { result, unmount } = renderHook(useVoxelGenerator)
    let pending: Promise<unknown> | undefined
    act(() => { pending = result.current.generateFromObj('fixture', options).catch(error => error) })
    const signal: AbortSignal = worker.mock.calls[0][1].signal
    unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => { finish(model([[[15]]])); await pending })
    expect(useProjectStore.getState().currentProject?.grid).toBeNull()
  })
})
