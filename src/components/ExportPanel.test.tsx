import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExportPanel } from './ExportPanel'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { exportMosaicAsPng, exportPartsListAsCsv } from '@/lib/export/image'

const { loadPdf } = vi.hoisted(() => ({ loadPdf: vi.fn() }))

vi.mock('@/lib/export/image', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/export/image')>(),
  exportMosaicAsPng: vi.fn(), exportPartsListAsCsv: vi.fn(),
}))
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
})
