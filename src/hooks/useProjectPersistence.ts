'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { saveProject, getProject, listProjectRecords, deleteProject, type CorruptProject } from '@/db/index'
import { useProjectStore } from '@/stores/projectStore'
import type { MosaicProject } from '@/types'

export function useProjectPersistence() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(0)
  const [corruptProjects, setCorruptProjects] = useState<CorruptProject[]>([])
  const mounted = useRef(true)
  const request = useRef(0)
  /** Deletions in progress, by project id. */
  const removals = useRef(new Map<string, Promise<void>>())
  const invalidate = useCallback(() => { request.current++ }, [])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; invalidate() }
  }, [invalidate])

  const run = useCallback(async <T,>(operation: () => Promise<T>, fallback: T): Promise<T> => {
    if (mounted.current) { setError(null); setPending(value => value + 1) }
    try { return await operation() } catch (failure) {
      const message = failure instanceof Error ? failure.message : '项目操作失败'
      if (mounted.current) setError(message)
      toast.error(message)
      return fallback
    } finally { if (mounted.current) setPending(value => value - 1) }
  }, [])

  const reportCorruptProjects = useCallback((projects: CorruptProject[]) => {
    if (!mounted.current) return
    setCorruptProjects(projects)
    setError(projects.length ? `发现 ${projects.length} 个损坏项目，原始记录已保留；其他项目仍可使用。` : null)
  }, [])

  const save = useCallback((): Promise<boolean> => run(async () => {
    const current = useProjectStore.getState().currentProject
    if (!current) throw new Error('没有可保存的项目')
    // An autosave that starts during a deletion must not write the project back.
    const removal = removals.current.get(current.id)
    if (removal) {
      await removal.catch(() => {})
      if (useProjectStore.getState().currentProject !== current) return false
    }
    await saveProject({ ...current, updatedAt: new Date() })
    useProjectStore.getState().markSaved(current.id)
    toast.success('项目已保存')
    return true
  }, false), [run])

  const load = useCallback((id: string): Promise<MosaicProject | null> => {
    const token = ++request.current
    const before = useProjectStore.getState().currentProject
    return run(async () => {
      const project = await getProject(id)
      if (!project) throw new Error('项目不存在')
      if (!mounted.current || token !== request.current || useProjectStore.getState().currentProject !== before) return null
      useProjectStore.getState().setCurrentProject(project)
      useProjectStore.getState().markSaved(id)
      return project
    }, null)
  }, [run])

  const listAll = useCallback((): Promise<MosaicProject[]> => run(async () => {
    const { projects, corruptProjects } = await listProjectRecords()
    if (!mounted.current) return projects
    reportCorruptProjects(corruptProjects)
    useProjectStore.setState({ savedProjectIds: projects.map(project => project.id) })
    return projects
  }, []), [run, reportCorruptProjects])

  const restore = useCallback((): Promise<MosaicProject | null> => {
    const before = useProjectStore.getState().currentProject
    if (before) return Promise.resolve(before)
    const token = ++request.current
    return run(async () => {
      const lastId = useProjectStore.getState().lastProjectId
      const records = await listProjectRecords()
      if (!mounted.current || token !== request.current || useProjectStore.getState().currentProject !== before) return null
      reportCorruptProjects(records.corruptProjects)
      const project = records.projects.find(item => item.id === lastId) ?? records.projects[0]
      if (!project) {
        if (lastId) useProjectStore.getState().forgetSaved(lastId)
        return null
      }
      useProjectStore.getState().setCurrentProject(project)
      useProjectStore.getState().markSaved(project.id)
      return project
    }, null)
  }, [run, reportCorruptProjects])

  const remove = useCallback((id: string): Promise<boolean> => {
    request.current++
    return run(async () => {
      const removal = deleteProject(id).then(() => useProjectStore.getState().forgetSaved(id))
      removals.current.set(id, removal)
      try { await removal } finally { removals.current.delete(id) }
      toast.success('项目已删除')
      return true
    }, false)
  }, [run])

  return { save, load, listAll, restore, remove, error, corruptProjects, isLoading: pending > 0 }
}
