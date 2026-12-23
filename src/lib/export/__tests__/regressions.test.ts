import { describe, expect, it } from 'vitest'
import { inflateSync } from 'node:zlib'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { buildPartsCsv } from '../image'
import { buildPdfDocument, estimatePdfPages } from '../pdf'
import { getAllColors } from '@/lib/lego/colors'

describe('export and guide regressions', () => {
  it('escapes CSV quotes, commas and line breaks', () => {
    const csv = buildPartsCsv([{ colorName: 'Blue,"light"', partNum: '3024', partName: 'Line\nBreak', quantity: 2 }])
    expect(csv).toContain('"Blue,""light""","3024","Line\nBreak",2')
  })

  it('keeps a default 128 square PDF under 100 pages and 9 MB', () => {
    const matrix = Array.from({ length: 128 }, (_, y) => Array.from({ length: 128 }, (_, x) => [0, 1, 4, 15][(x + y) % 4]))
    const options = { grid: gridFromLayers([matrix]), is3D: false, projectName: 'test' }
    const doc = buildPdfDocument(options)
    expect(doc.getNumberOfPages()).toBeLessThan(100)
    expect(doc.output('arraybuffer').byteLength).toBeLessThan(9_000_000)
    expect(doc.output()).toContain('128 x 128')
    expect(estimatePdfPages(options)).toBe(doc.getNumberOfPages())
  }, 30_000)

  it('exports 3D guide layers and rejects oversized page budgets', () => {
    const options = { grid: gridFromLayers([[[4]], [[1]]]), is3D: true, projectName: 'test', partsPerStep: 1 }
    const doc = buildPdfDocument(options)
    expect(doc.getNumberOfPages()).toBe(4)
    const streams = [...doc.output().matchAll(/stream\n([\s\S]*?)\nendstream/g)]
      .map(match => inflateSync(Buffer.from(match[1], 'latin1')).toString())
    expect(streams.join('\n')).toContain('Layer 2 / 2')
    expect(() => buildPdfDocument({ ...options, maxPages: 3 })).toThrow(/页|page/i)
  })

  it('keeps a full palette 128 square guide below 100 pages', () => {
    const colors = getAllColors()
    const matrix = Array.from({ length: 128 }, (_, y) => Array.from({ length: 128 }, (_, x) => colors[(x + y * 128) % colors.length].id))
    expect(estimatePdfPages({ grid: gridFromLayers([matrix]), is3D: false, projectName: 'full palette' })).toBeLessThan(100)
  })
})
