import Dexie, { type Table } from 'dexie'
import { MosaicProject } from '@/types'
import { normalizeProject } from '@/lib/project'

export class BrickVisionDB extends Dexie {
  projects!: Table<MosaicProject, string>

  constructor() {
    super('BrickVisionDB')
    this.version(1).stores({
      projects: 'id, name, createdAt, updatedAt',
    })
  }
}

export const db = new BrickVisionDB()

export interface CorruptProject {
  id: string
  name: string
  error: string
}

export interface ProjectRecords {
  projects: MosaicProject[]
  corruptProjects: CorruptProject[]
}

// 辅助函数
export async function saveProject(project: MosaicProject) {
  return await db.projects.put(normalizeProject(project))
}

export async function getProject(id: string) {
  const project = await db.projects.get(id)
  return project ? normalizeProject(project) : undefined
}

export async function listProjectRecords(): Promise<ProjectRecords> {
  // A failed database read must reject; validation failures are isolated per record.
  const records = await db.projects.toArray()
  const projects: MosaicProject[] = []
  const corruptProjects: CorruptProject[] = []
  for (const record of records) {
    try {
      projects.push(normalizeProject(record))
    } catch (cause) {
      corruptProjects.push({
        id: record.id,
        name: typeof record.name === 'string' && record.name.trim() ? record.name : '未命名损坏项目',
        error: cause instanceof Error ? cause.message : '项目记录无效',
      })
    }
  }
  projects.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  return { projects, corruptProjects }
}

export async function getAllProjects(): Promise<MosaicProject[]> {
  return (await listProjectRecords()).projects
}

export async function deleteProject(id: string) {
  return await db.projects.delete(id)
}
