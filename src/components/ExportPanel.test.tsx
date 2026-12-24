import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExportPanel } from './ExportPanel'
import { KernelUnsupportedError } from '@/lib/compute/kernel'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { exportMosaicAsPng, exportPartsListAsCsv } from '@/lib/export/image'

const { loadPdf, downloadLDraw } = vi.hoisted(() => ({ loadPdf: vi.fn(), downloadLDraw: vi.fn() }))

vi.mock('@/lib/export/image', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/export/image')>(),
  exportMosaicAsPng: vi.fn(), exportPartsListAsCsv: vi.fn(),
}))
vi.mock('@/lib/export/ldraw', () => ({ downloadLDraw }))
vi.mock('@/lib/export/pdf', () => {
  loadPdf()
  return { exportToPdf: () => { throw new Error('PDF failed') } }
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ExportPanel source data', () => {
  it('exports a top view PNG and counts the entire volume for CSV', () => {
    render(<ExportPanel grid={gridFromLayers([[[4]], [[1]]])} is3D projectName="test" />)
    expect(loadPdf).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '下载 PNG' }))
    expect(exportMosaicAsPng).toHaveBeenCalledWith(gridFromLayers([[[1]]]), 'test-top-view.png', 20, false)
    fireEvent.click(screen.getByRole('button', { name: '下载零件清单' }))
    expect(exportPartsListAsCsv).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ colorId: 4, quantity: 1 }), expect.objectContaining({ colorId: 1, quantity: 1 }),
    ]), 'test-parts.csv')
  })

  it('reports PDF errors instead of silently failing', async () => {
    render(<ExportPanel grid={gridFromLayers([[[4]]])} is3D={false} projectName="test" />)
    fireEvent.click(screen.getByRole('button', { name: '下载 PDF 指南' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('PDF failed'))
  })

  it('disables exports while LDraw is being created', async () => {
    let finish = () => {}
    downloadLDraw.mockReturnValue(new Promise<void>(resolve => { finish = resolve }))
    const grid = gridFromLayers([[[4]]])
    render(<ExportPanel grid={grid} is3D={false} projectName="test" />)
    fireEvent.click(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' }))
    expect(downloadLDraw).toHaveBeenCalledExactlyOnceWith(grid, 'test', { signal: expect.any(AbortSignal) })
    for (const name of ['下载 PNG', '下载零件清单', '正在生成 LDraw…', '下载 PDF 指南']) expect(screen.getByRole('button', { name })).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  /** Stays pending until the panel cancels it, like the real export. */
  const pendingLDraw = () => {
    const signals: AbortSignal[] = []
    downloadLDraw.mockImplementation((_grid, _name, { signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      signals.push(signal)
      signal.addEventListener('abort', () => reject(new DOMException('导出已取消', 'AbortError')))
    }))
    return signals
  }

  it('lets the user cancel an LDraw export without showing an error', async () => {
    const signals = pendingLDraw()
    render(<ExportPanel grid={gridFromLayers([[[4]]])} is3D={false} projectName="test" />)
    expect(screen.queryByRole('button', { name: '取消导出' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' }))
    fireEvent.click(screen.getByRole('button', { name: '取消导出' }))
    expect(signals[0].aborted).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' })).toBeEnabled())
    expect(screen.queryByRole('button', { name: '取消导出' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('cancels the export of a design that is no longer open', async () => {
    const signals = pendingLDraw()
    const view = render(<ExportPanel grid={gridFromLayers([[[4]]])} is3D={false} projectName="first" />)
    fireEvent.click(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' }))
    view.rerender(<ExportPanel grid={gridFromLayers([[[1]]])} is3D={false} projectName="second" />)
    expect(signals[0].aborted).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' }))
    expect(signals[1].aborted).toBe(false)
    view.unmount()
    expect(signals[1].aborted).toBe(true)
  })

  it('does not create a PDF for a design closed while the PDF code loads', async () => {
    const view = render(<ExportPanel grid={gridFromLayers([[[4]]])} is3D={false} projectName="first" />)
    fireEvent.click(screen.getByRole('button', { name: '下载 PDF 指南' }))
    view.rerender(<ExportPanel grid={gridFromLayers([[[1]]])} is3D={false} projectName="second" />)
    await waitFor(() => expect(screen.getByRole('button', { name: '下载 PDF 指南' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows an error when the kernel is unavailable', async () => {
    downloadLDraw.mockRejectedValue(new KernelUnsupportedError())
    render(<ExportPanel grid={gridFromLayers([[[4]]])} is3D={false} projectName="test" />)
    fireEvent.click(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('当前浏览器版本过低，无法使用此功能，请升级浏览器'))
    expect(screen.getByRole('button', { name: '下载 LDraw 文件 (.ldr)' })).toBeEnabled()
  })
})
