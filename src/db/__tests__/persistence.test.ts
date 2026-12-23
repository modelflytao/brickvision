import 'fake-indexeddb/auto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getAllProjects, getProject, listProjectRecords, saveProject } from '../index'
import { createImageProject, projectToRecord } from '@/lib/project'

beforeEach(async () => { await db.projects.clear() })
afterAll(() => db.close())
afterEach(() => vi.restoreAllMocks())

describe('project persistence validation', () => {
  it('normalizes generated dimensions and parts through real IndexedDB', async () => {
    const project = { ...createImageProject('photo', 'data:image/png;base64,eA==', 32, 32), grid: { width: 2, depth: 1, layers: 1, cells: Int32Array.of(15, 0) } }
    await saveProject(project)
    const loaded = await getProject(project.id)
    expect(loaded).toMatchObject({ width: 2, height: 1, grid: project.grid })
    expect(await db.projects.get(project.id)).toMatchObject({ width: 2, height: 1, mosaicData: [[15, 0]] })
    expect(loaded?.updatedAt).toBeInstanceOf(Date)
    expect(loaded?.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(2)
  })

  it('rejects invalid source data before writing it', async () => {
    const project = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    await expect(saveProject({ ...project, originalImage: 'blob:expired' })).rejects.toThrow()
    expect(await db.projects.count()).toBe(0)
  })

  it('isolates a corrupt record without hiding valid projects or deleting source records', async () => {
    const good = createImageProject('good', 'data:image/png;base64,eA==', 32, 32)
    const broken = { ...projectToRecord(createImageProject('broken', 'data:image/png;base64,eA==', 32, 32)), mosaicData: [[999999]] }
    await db.projects.bulkPut([projectToRecord(good), broken])
    await expect(getProject(broken.id)).rejects.toThrow()
    const records = await listProjectRecords()
    expect(records.projects.map(project => project.id)).toEqual([good.id])
    expect(records.corruptProjects).toEqual([expect.objectContaining({ id: broken.id, name: 'broken', error: expect.any(String) })])
    expect(await getAllProjects()).toEqual([good])
    expect(await db.projects.get(broken.id)).toEqual(broken)
    expect(await db.projects.count()).toBe(2)
  })

  it('does not misclassify failed database reads as corrupt records', async () => {
    vi.spyOn(db.projects, 'toArray').mockRejectedValueOnce(new Error('database unavailable'))
    await expect(listProjectRecords()).rejects.toThrow('database unavailable')
    vi.spyOn(db.projects, 'toArray').mockRejectedValueOnce(new Error('database unavailable'))
    await expect(getAllProjects()).rejects.toThrow('database unavailable')
  })
})
