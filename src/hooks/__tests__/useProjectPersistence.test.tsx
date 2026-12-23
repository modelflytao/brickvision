import 'fake-indexeddb/auto'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { createImageProject, projectToRecord } from '@/lib/project'
import { useProjectStore } from '@/stores/projectStore'
import { useProjectPersistence } from '../useProjectPersistence'
import { toast } from 'sonner'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
beforeEach(async () => {
  vi.clearAllMocks()
  await db.projects.clear()
  useProjectStore.setState({ currentProject: null, savedProjectIds: [], lastProjectId: null })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
afterAll(() => db.close())

describe('save and restore project workflow', () => {
  it('restores the last saved project after in-memory state is lost', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    useProjectStore.getState().setCurrentProject(project)
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect(await result.current.save()).toBe(true) })
    expect(useProjectStore.getState().lastProjectId).toBe(project.id)
    expect(useProjectStore.getState().savedProjectIds).toEqual([project.id])
    act(() => useProjectStore.getState().setCurrentProject(null))
    await act(async () => { expect((await result.current.restore())?.id).toBe(project.id) })
    expect(useProjectStore.getState().currentProject?.id).toBe(project.id)
  })

  it('clears the current project and remembered id after deletion', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    useProjectStore.getState().setCurrentProject(project)
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { await result.current.save(); expect(await result.current.remove(project.id)).toBe(true) })
    expect(useProjectStore.getState().currentProject).toBeNull()
    expect(useProjectStore.getState().lastProjectId).toBeNull()
    expect(useProjectStore.getState().savedProjectIds).toEqual([])
    expect(await db.projects.count()).toBe(0)
  })

  it('does not bring a project back when a save starts during its deletion', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    useProjectStore.getState().setCurrentProject(project)
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { await result.current.save() })
    await act(async () => {
      const removed = result.current.remove(project.id)
      const saved = result.current.save()
      expect(await removed).toBe(true)
      expect(await saved).toBe(false)
    })
    expect(await db.projects.count()).toBe(0)
    expect(useProjectStore.getState().savedProjectIds).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('still saves when the deletion it waited for fails', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    useProjectStore.getState().setCurrentProject(project)
    const { result } = renderHook(useProjectPersistence)
    vi.spyOn(db.projects, 'delete').mockRejectedValueOnce(new Error('存储被占用'))
    await act(async () => {
      const removed = result.current.remove(project.id)
      const saved = result.current.save()
      expect(await removed).toBe(false)
      expect(await saved).toBe(true)
    })
    expect(await db.projects.count()).toBe(1)
  })

  it('makes a corrupt project load visible to the UI', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    await db.projects.put({ ...projectToRecord(project), mosaicData: [[999999]] })
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect(await result.current.load(project.id)).toBeNull() })
    expect(result.current.error).toBeTruthy()
    expect(useProjectStore.getState().currentProject).toBeNull()
  })

  it('restores the most recently saved project if the remembered id is missing', async () => {
    const older = createImageProject('older', 'data:image/png;base64,eA==', 32, 32)
    const latest = createImageProject('latest', 'data:image/png;base64,eA==', 32, 32)
    older.updatedAt = new Date('2025-01-01')
    latest.updatedAt = new Date('2026-01-01')
    await db.projects.bulkPut([older, latest].map(projectToRecord))
    useProjectStore.setState({ lastProjectId: 'removed-project' })
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect((await result.current.restore())?.id).toBe(latest.id) })
    expect(useProjectStore.getState().lastProjectId).toBe(latest.id)
  })

  it('never replaces a project created while startup restoration is pending', async () => {
    const saved = createImageProject('saved', 'data:image/png;base64,eA==', 32, 32)
    const newlyCreated = createImageProject('new', 'data:image/png;base64,eA==', 32, 32)
    await db.projects.put(projectToRecord(saved))
    const { result } = renderHook(useProjectPersistence)
    await act(async () => {
      const task = result.current.restore()
      useProjectStore.getState().setCurrentProject(newlyCreated)
      expect(await task).toBeNull()
    })
    expect(useProjectStore.getState().currentProject?.id).toBe(newlyCreated.id)
  })

  it('reports corrupt list entries while keeping valid projects available and raw records intact', async () => {
    const good = createImageProject('good', 'data:image/png;base64,eA==', 32, 32)
    const broken = { ...projectToRecord(createImageProject('broken', 'data:image/png;base64,eA==', 32, 32)), createdAt: new Date(NaN) }
    await db.projects.bulkPut([projectToRecord(good), broken])
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect((await result.current.listAll()).map(project => project.id)).toEqual([good.id]) })
    expect(result.current.corruptProjects).toEqual([expect.objectContaining({ id: broken.id, name: 'broken' })])
    expect(result.current.error).toContain('损坏')
    expect(toast.error).not.toHaveBeenCalled()
    expect(await db.projects.count()).toBe(2)
    expect((await db.projects.get(broken.id))?.createdAt.getTime()).toBeNaN()
    expect(result.current.isLoading).toBe(false)
  })

  it('restores the newest valid project when the remembered project is corrupt', async () => {
    const older = createImageProject('older', 'data:image/png;base64,eA==', 32, 32)
    const latest = createImageProject('latest', 'data:image/png;base64,eA==', 32, 32)
    older.updatedAt = new Date('2025-01-01')
    latest.updatedAt = new Date('2026-01-01')
    const broken = { ...projectToRecord(createImageProject('broken', 'data:image/png;base64,eA==', 32, 32)), mosaicData: [[999999]] }
    await db.projects.bulkPut([...[older, latest].map(projectToRecord), broken])
    useProjectStore.setState({ lastProjectId: broken.id })
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect((await result.current.restore())?.id).toBe(latest.id) })
    expect(useProjectStore.getState().currentProject?.id).toBe(latest.id)
    expect(useProjectStore.getState().lastProjectId).toBe(latest.id)
    expect(result.current.error).toContain('损坏')
    expect(result.current.corruptProjects[0].id).toBe(broken.id)
    expect(toast.error).not.toHaveBeenCalled()
    expect(await db.projects.get(broken.id)).toEqual(broken)
  })

  it('can delete a reported corrupt record without deleting valid projects', async () => {
    const good = createImageProject('good', 'data:image/png;base64,eA==', 32, 32)
    const broken = { ...projectToRecord(createImageProject('broken', 'data:image/png;base64,eA==', 32, 32)), mosaicData: [[999999]] }
    await db.projects.bulkPut([projectToRecord(good), broken])
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { await result.current.listAll() })
    await act(async () => { expect(await result.current.remove(broken.id)).toBe(true); await result.current.listAll() })
    expect(result.current.corruptProjects).toEqual([])
    expect(result.current.error).toBeNull()
    expect((await db.projects.toArray()).map(project => project.id)).toEqual([good.id])
  })

  it('keeps real database read errors visible and clears the pending state', async () => {
    vi.spyOn(db.projects, 'toArray').mockRejectedValueOnce(new Error('database unavailable'))
    const { result } = renderHook(useProjectPersistence)
    await act(async () => { expect(await result.current.listAll()).toEqual([]) })
    expect(result.current.error).toBe('database unavailable')
    expect(toast.error).toHaveBeenCalledWith('database unavailable')
    expect(result.current.isLoading).toBe(false)
  })
})
