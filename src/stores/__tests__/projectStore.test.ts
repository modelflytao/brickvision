import { beforeEach, describe, expect, it } from 'vitest'
import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { useProjectStore } from '../projectStore'

const project = () => ({
  id: 'project-a', name: 'A', createdAt: new Date(), updatedAt: new Date(),
  originalImage: 'data:image/png;base64,eA==', width: 32, height: 32,
  colorMode: 'common' as const, grid: null, is3D: false, partsList: [],
})
const result = (cells: number[], layers = 1) => {
  const grid: VoxelGrid = { width: cells.length / layers, depth: 1, layers, cells: Int32Array.from(cells) }
  return { grid, summary: inspectGrid(grid, { allowHoles: layers > 1 }), is3D: layers > 1, colorMode: 'precise' as const }
}

describe('generation commits', () => {
  beforeEach(() => useProjectStore.setState({ currentProject: project(), savedProjectIds: [] }))

  it('exposes atomic generation commits', () => {
    expect(useProjectStore.getState()).toHaveProperty('commitGeneration')
  })

  it('commits geometry, config and parts in a single notification', () => {
    const snapshots: unknown[] = []
    const unsubscribe = useProjectStore.subscribe((state) => snapshots.push(state.currentProject))
    const generation = result([15, 0])
    expect(useProjectStore.getState().commitGeneration('project-a', generation)).toBe(true)
    unsubscribe()
    expect(snapshots).toHaveLength(1)
    expect(useProjectStore.getState().currentProject).toMatchObject({ width: 2, height: 1, colorMode: 'precise', is3D: false })
    expect(useProjectStore.getState().currentProject?.grid).toBe(generation.grid)
    expect(useProjectStore.getState().currentProject?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(2)
  })

  it('ignores results belonging to a previous project', () => {
    const before = useProjectStore.getState().currentProject
    expect(useProjectStore.getState().commitGeneration('old-project', result([15]))).toBe(false)
    expect(useProjectStore.getState().currentProject).toBe(before)
  })

  it('keeps dimensions, parts and price consistent with a new 3D result', () => {
    useProjectStore.setState({ currentProject: { ...project(), estimatedPrice: 9 } })
    useProjectStore.getState().commitGeneration('project-a', result([15, 0, 15, -1, 1, -1], 2))
    const current = useProjectStore.getState().currentProject
    expect(current).toMatchObject({ width: 3, height: 1, is3D: true })
    expect(current?.partsList.map(part => [part.colorId, part.quantity])).toEqual([[15, 2], [0, 1], [1, 1]])
    expect(current?.estimatedPrice).toBeUndefined()
  })

  it('does not restore invalid settings from localStorage', async () => {
    localStorage.setItem('brick-vision-project', JSON.stringify({ state: { settings: { defaultWidth: 999999, defaultHeight: 0, colorMode: 'broken' }, savedProjectIds: [null, 23], lastProjectId: 17 }, version: 0 }))
    await useProjectStore.persist.rehydrate()
    expect(useProjectStore.getState().settings.defaultWidth).toBe(32)
    expect(useProjectStore.getState().settings.defaultHeight).toBe(32)
    expect(useProjectStore.getState().settings.colorMode).toBe('common')
    expect(useProjectStore.getState().savedProjectIds).toEqual([])
    expect(useProjectStore.getState().lastProjectId).toBeNull()
  })
})
