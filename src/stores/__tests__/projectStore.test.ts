import { beforeEach, describe, expect, it } from 'vitest'
import { useProjectStore } from '../projectStore'

const project = () => ({
  id: 'project-a', name: 'A', createdAt: new Date(), updatedAt: new Date(),
  originalImage: 'data:image/png;base64,eA==', width: 32, height: 32,
  colorMode: 'common' as const, mosaicData: [], partsList: [],
})

describe('generation commits', () => {
  beforeEach(() => useProjectStore.setState({ currentProject: project(), savedProjectIds: [] }))

  it('exposes atomic generation commits', () => {
    expect(useProjectStore.getState()).toHaveProperty('commitGeneration')
  })

  it('commits geometry, config and parts in a single notification', () => {
    const snapshots: unknown[] = []
    const unsubscribe = useProjectStore.subscribe((state) => snapshots.push(state.currentProject))
    const result = { width: 2, height: 1, colorMode: 'precise' as const, mosaicData: [[15, 0]], partsList: [] }
    expect(useProjectStore.getState().commitGeneration('project-a', result)).toBe(true)
    unsubscribe()
    expect(snapshots).toHaveLength(1)
    expect(useProjectStore.getState().currentProject).toMatchObject({ width: 2, height: 1, colorMode: 'precise', mosaicData: [[15, 0]], is3D: false })
    expect(useProjectStore.getState().currentProject?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(2)
  })

  it('ignores results belonging to a previous project', () => {
    const before = useProjectStore.getState().currentProject
    expect(useProjectStore.getState().commitGeneration('old-project', { width: 1, height: 1, colorMode: 'common', mosaicData: [[15]], partsList: [] })).toBe(false)
    expect(useProjectStore.getState().currentProject).toBe(before)
  })

  it('keeps legacy setters consistent with matrix dimensions and parts', () => {
    useProjectStore.getState().setMosaicData([[15, 0, 15]])
    expect(useProjectStore.getState().currentProject).toMatchObject({ width: 3, height: 1 })
    expect(useProjectStore.getState().currentProject?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(3)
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
