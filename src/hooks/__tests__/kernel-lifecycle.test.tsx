import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KernelUnsupportedError } from '@/lib/compute/kernel'
import { useProjectStore } from '@/stores/projectStore'
import { ControlledWorker } from '@/test/controlled-worker'
import { useMosaicGenerator } from '../useMosaicGenerator'
import { useVoxelGenerator } from '../useVoxelGenerator'

const mocks = vi.hoisted(() => ({ loadKernel: vi.fn(), resize: vi.fn() }))
vi.mock('@/lib/compute/kernel', async original => ({ ...await original<typeof import('@/lib/compute/kernel')>(), loadKernel: mocks.loadKernel }))
vi.mock('@/lib/image-processing/resize', () => ({ resizeImage: mocks.resize }))

class LoadedImage {
  onload: (() => void) | null = null
  set src(_value: string) { queueMicrotask(() => this.onload?.()) }
}
const options = { width: 4, height: 4, maxLayers: 4, colorMode: 'common' as const }
const project = () => useProjectStore.getState().currentProject

beforeEach(() => {
  ControlledWorker.instances = []
  vi.stubGlobal('Worker', ControlledWorker)
  vi.stubGlobal('Image', LoadedImage)
  mocks.loadKernel.mockReset()
  mocks.resize.mockReturnValue({ width: 1, height: 1, data: Uint8ClampedArray.of(255, 255, 255, 255) })
  useProjectStore.setState({ currentProject: { id: 'a', name: 'A', createdAt: new Date(), updatedAt: new Date(), originalImage: 'data:image/png;base64,eA==', width: 32, height: 32, colorMode: 'common', mosaicData: [], partsList: [] } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('generation while the kernel is unavailable', () => {
  it('uses the TypeScript matcher when the kernel is unsupported', async () => {
    mocks.loadKernel.mockRejectedValue(new KernelUnsupportedError())
    const { result } = renderHook(useMosaicGenerator)
    await act(async () => { await result.current.generate({ imageUrl: 'data:', width: 1, height: 1, colorMode: 'common' }) })
    expect(result.current.error).toBeNull()
    expect(project()?.mosaicData.flat()).toHaveLength(1)
  })

  it('reports an outdated browser for OBJ jobs without SIMD', async () => {
    mocks.loadKernel.mockRejectedValue(new KernelUnsupportedError())
    const { result } = renderHook(useVoxelGenerator)
    await act(async () => { await result.current.generateFromObj('fixture', options).catch(() => {}) })
    expect(result.current).toMatchObject({ isProcessing: false, error: '当前浏览器版本过低，无法使用此功能，请升级浏览器' })
    expect(project()?.mosaicData).toEqual([])
  })

  it('does not commit when the project changes while the kernel loads', async () => {
    let finish: (module: WebAssembly.Module) => void = () => {}
    mocks.loadKernel.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const { result } = renderHook(useVoxelGenerator)
    let pending: Promise<unknown> | undefined
    act(() => { pending = result.current.generateFromObj('fixture', options).catch((error: unknown) => error) })
    act(() => { useProjectStore.setState(state => ({ currentProject: state.currentProject && { ...state.currentProject, id: 'b' } })) })
    await act(async () => { finish(new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))); await pending })
    await waitFor(() => expect(result.current.isProcessing).toBe(false))
    expect(ControlledWorker.last.sent).toEqual(['job'])
    expect(ControlledWorker.last.terminate).toHaveBeenCalledOnce()
    expect(project()).toMatchObject({ id: 'b', mosaicData: [] })
    expect(result.current.error).toBeNull()
  })
})
