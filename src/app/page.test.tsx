import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Home from './page'
import { useProjectStore } from '@/stores/projectStore'
import { createImageProject, createModelProject } from '@/lib/project'

vi.mock('next/dynamic', () => ({ default: () => () => <div>3D viewer</div> }))
vi.mock('@/components/Viewer3D', () => ({ Viewer3D: () => <div>3D viewer</div> }))
vi.mock('@/components/MosaicEditor', () => ({ MosaicEditor: () => <div>mosaic editor</div> }))
vi.mock('@/hooks/useProjectPersistence', () => ({ useProjectPersistence: () => persistence }))
const persistence = { save: vi.fn(async () => true), load: vi.fn(), listAll: vi.fn(async () => []), restore: vi.fn(async () => null), remove: vi.fn(), error: null, isLoading: false }
beforeEach(() => { vi.clearAllMocks(); useProjectStore.setState({ currentProject: null }) })
afterEach(cleanup)
describe('project lifecycle UI', () => {
  it('does not offer saving an unfinished model without its source or generated data', async () => {
    useProjectStore.getState().setCurrentProject(createModelProject('unfinished model'))
    render(<Home />)
    await waitFor(() => expect(screen.getByRole('button', { name: '新建项目' })).toBeEnabled())
    expect(screen.getByRole('button', { name: '保存项目' })).toBeDisabled()
  })
  it('renders an existing project directly instead of requiring a second upload', async () => {
    const project = createImageProject('restored', 'data:image/png;base64,AA==', 32, 16)
    useProjectStore.getState().setCurrentProject(project)
    render(<Home />)
    await waitFor(() => expect(screen.getByRole('button', { name: '保存项目' })).toBeEnabled())
    expect(screen.getByText('mosaic editor')).toBeVisible()
    expect(screen.getByRole('button', { name: '新建项目' })).toBeVisible()
  })
  it('provides an actual depth/OBJ import entry', async () => {
    render(<Home />)
    expect(await screen.findByRole('button', { name: '深度图 / OBJ' })).toBeVisible()
  })
  it('saves generated work before a new-project transition inside the autosave delay', async () => {
    const project = createImageProject('recent', 'data:image/png;base64,AA==', 1, 1)
    useProjectStore.getState().setCurrentProject({ ...project, grid: { width: 1, depth: 1, layers: 1, cells: Int32Array.of(0) } })
    render(<Home />)
    const button = await screen.findByRole('button', { name: '新建项目' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(persistence.save).toHaveBeenCalled()
    await waitFor(() => expect(useProjectStore.getState().currentProject).toBeNull())
  })
  it('opens photo drafts according to project source after model mode was selected', async () => {
    render(<Home />)
    fireEvent.click(await screen.findByRole('button', { name: '深度图 / OBJ' }))
    act(() => useProjectStore.getState().setCurrentProject(createImageProject('photo draft', 'data:image/png;base64,AA==', 1, 1)))
    expect(screen.getByText('mosaic editor')).toBeVisible()
  })
})
