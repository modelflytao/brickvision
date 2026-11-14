import { describe, expect, it } from 'vitest'
import { inflateSync } from 'node:zlib'
import { exportLayersToLDraw, exportToLDraw } from '../ldraw'
import { buildPartsCsv, getTopView } from '../image'
import { buildPdfDocument, estimatePdfPages } from '../pdf'
import { generateBuildSteps, generateBuildSteps3D } from '@/lib/lego/step-builder'
import { getAllColors } from '@/lib/lego/colors'

describe('export and guide regressions', () => {
  it('keeps a 2D mosaic on the XZ plane with stud spacing', () => {
    const lines = exportToLDraw([[0, 15], [4, 1]]).split('\n').filter(line => line.startsWith('1 '))
    expect(lines.map(line => line.split(' ').slice(2, 5).map(Number))).toEqual([[0, 0, 0], [20, 0, 0], [0, 0, 20], [20, 0, 20]])
  })

  it('exports every 3D layer and skips holes', () => {
    const lines = exportLayersToLDraw([[[4, -1]], [[-1, 1]]]).split('\n').filter(line => line.startsWith('1 '))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('1 1 20 -8 0 ')
  })

  it('preserves blue and sand yellow LDraw identities', () => {
    expect(exportToLDraw([[22, 39]])).toContain('1 73 ')
    expect(exportToLDraw([[22, 39]])).toContain('1 28 ')
  })

  it('counts only nonempty cells in export headers', () => {
    expect(exportToLDraw([[0, -1]])).toContain('Total parts: 1')
  })

  it('escapes CSV quotes, commas and line breaks', () => {
    const csv = buildPartsCsv([{ colorName: 'Blue,"light"', partNum: '3024', partName: 'Line\nBreak', quantity: 2 }])
    expect(csv).toContain('"Blue,""light""","3024","Line\nBreak",2')
  })

  it('projects topmost occupied colors for a multilayer PNG', () => {
    expect(getTopView([[[4, 4]], [[-1, 1]]])).toEqual([[4, 1]])
  })

  it('omits holes from 2D build instructions', () => {
    expect(generateBuildSteps([[0, -1]], 1)).toHaveLength(1)
  })

  it('splits each 3D layer by the requested step size', () => {
    const steps = generateBuildSteps3D([[[0, 0], [0, 0]], [[1, -1], [-1, 1]]], 2)
    expect(steps).toHaveLength(3)
    expect(steps.map(step => step.layerIndex)).toEqual([0, 0, 1])
    expect(steps.every(step => step.parts.reduce((sum, part) => sum + part.positions.length, 0) <= 2)).toBe(true)
  })

  it('rejects noninteger step sizes', () => {
    expect(() => generateBuildSteps([[0]], 0.5)).toThrow()
    expect(() => generateBuildSteps3D([[[0]]], 0)).toThrow()
  })

  it('keeps a default 128 square PDF under 100 pages and 9 MB', () => {
    const matrix = Array.from({ length: 128 }, (_, y) => Array.from({ length: 128 }, (_, x) => [0, 1, 4, 15][(x + y) % 4]))
    const options = { mosaicData: matrix, partsList: [], projectName: 'test', width: 32, height: 32 }
    const doc = buildPdfDocument(options)
    expect(doc.getNumberOfPages()).toBeLessThan(100)
    expect(doc.output('arraybuffer').byteLength).toBeLessThan(9_000_000)
    expect(doc.output()).toContain('128 x 128')
    expect(estimatePdfPages(options)).toBe(doc.getNumberOfPages())
  })

  it('exports 3D guide layers and rejects oversized page budgets', () => {
    const options = { mosaicData: [[4]], layers: [[[4]], [[1]]], partsList: [], projectName: 'test', width: 1, height: 1, partsPerStep: 1 }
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
    expect(estimatePdfPages({ mosaicData: matrix, projectName: 'full palette' })).toBeLessThan(100)
  })
})
