import jsPDF from 'jspdf'
import { getColorById } from '@/lib/lego/colors'
import type { BuildStep } from '@/types'
import { getTopView } from './image'
import { createPdfPlan, MAX_PDF_PAGES, type PdfExportOptions } from './pdf-plan'
export { estimatePdfPages } from './pdf-plan'
export type { PdfExportOptions } from './pdf-plan'

function setColor(doc: jsPDF, hex: string): void {
  doc.setFillColor(hex)
}

function drawColorRuns(doc: jsPDF, matrix: number[][], x: number, y: number, cell: number): void {
  matrix.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length;) {
      const id = row[col]
      let end = col + 1
      while (end < row.length && row[end] === id) end++
      const color = getColorById(id)
      if (color) {
        setColor(doc, color.hex)
        doc.rect(x + col * cell, y + rowIndex * cell, (end - col) * cell, cell, 'F')
      }
      col = end
    }
  })
}

function drawStep(doc: jsPDF, matrix: number[][], step: BuildStep, completed: Set<string>): void {
  const width = matrix[0].length
  const height = matrix.length
  const cell = Math.min(175 / width, 140 / height)
  const left = (210 - width * cell) / 2
  const top = 37
  setColor(doc, '#F3F4F6')
  doc.rect(left, top, width * cell, height * cell, 'F')
  // Merge adjacent cells with the same status; completed cells use a neutral tone.
  matrix.forEach((row, y) => {
    for (let x = 0; x < width;) {
      const status = row[x] < 0 ? 'hole' : completed.has(`${x},${y}`) ? 'done' : 'future'
      let end = x + 1
      while (end < width && (row[end] < 0 ? 'hole' : completed.has(`${end},${y}`) ? 'done' : 'future') === status) end++
      if (status !== 'future') {
        setColor(doc, status === 'hole' ? '#FFFFFF' : '#94A3B8')
        doc.rect(left + x * cell, top + y * cell, (end - x) * cell, cell, 'F')
      }
      x = end
    }
  })
  for (const part of step.parts) {
    const color = getColorById(part.colorId)
    if (!color) continue
    setColor(doc, color.hex)
    for (const pos of part.positions) doc.rect(left + pos.x * cell, top + pos.y * cell, cell, cell, 'F')
  }
  doc.setDrawColor('#CBD5E1')
  doc.setLineWidth(0.08)
  for (let x = 0; x <= width; x++) doc.line(left + x * cell, top, left + x * cell, top + height * cell)
  for (let y = 0; y <= height; y++) doc.line(left, top + y * cell, left + width * cell, top + y * cell)
  doc.setFontSize(6)
  doc.setTextColor(40)
  for (let x = 0; x < width; x += 8) doc.text(String(x + 1), left + (x + 0.5) * cell, top - 2, { align: 'center' })
  for (let y = 0; y < height; y += 8) doc.text(String(y + 1), left - 2, top + (y + 0.7) * cell, { align: 'right' })
  doc.setDrawColor('#DC2626')
  doc.setLineWidth(0.2)
  for (const part of step.parts) for (const pos of part.positions) {
    doc.rect(left + pos.x * cell, top + pos.y * cell, cell, cell, 'S')
  }
  doc.setFontSize(8)
  doc.text('Rows and columns start at 1. Current: color + red border; done: slate; pending: light gray.', 15, 189)
}

function drawStepParts(doc: jsPDF, parts: BuildStep['parts'], y: number, columns: number): void {
  doc.setFontSize(7)
  parts.forEach((part, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const x = 15 + column * (180 / columns)
    const lineY = y + row * (columns === 6 ? 4.3 : 5)
    const color = getColorById(part.colorId)
    setColor(doc, color?.hex ?? '#FFFFFF')
    doc.rect(x, lineY - 2.5, 3, 3, 'F')
    doc.setTextColor(0)
    const name = columns === 6 ? `C${color?.ldrawCode ?? part.colorId}` : color?.name ?? String(part.colorId)
    doc.text(`${name} x ${part.positions.length}`, x + 5, lineY, { maxWidth: 180 / columns - 7 })
  })
}

export function buildPdfDocument(options: PdfExportOptions): jsPDF {
  const plan = createPdfPlan(options)
  const maxPages = Math.min(options.maxPages ?? MAX_PDF_PAGES, MAX_PDF_PAGES)
  if (!Number.isInteger(maxPages) || maxPages < 1 || plan.pages > maxPages) {
    throw new Error(`预计 ${plan.pages} 页，超过上限 ${maxPages} 页，请增加每步零件数`)
  }
  const { width, height } = plan.size
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true, precision: 2 })
  doc.setProperties({ title: options.projectName, subject: `${width} x ${height} studs; ${plan.layers.length} layers`, author: 'BrickVision' })
  const title = /^[\x20-\x7E]+$/.test(options.projectName) ? options.projectName : 'BrickVision Mosaic'
  doc.setFontSize(20)
  doc.text(title.slice(0, 70), 105, 30, { align: 'center', maxWidth: 180 })
  doc.setFontSize(11)
  doc.text(`${width} x ${height} studs | ${plan.layers.length} layer(s)`, 105, 45, { align: 'center' })
  doc.text(`${plan.parts.reduce((sum, part) => sum + part.quantity, 0)} parts | ${plan.parts.length} colors`, 105, 53, { align: 'center' })
  doc.setFontSize(8)
  doc.text('Top view. Original project name is preserved in the download filename.', 15, 63)
  const preview = getTopView(plan.layers)
  const previewCell = Math.min(180 / width, 150 / height)
  drawColorRuns(doc, preview, (210 - width * previewCell) / 2, 75, previewCell)

  for (let start = 0; start < plan.parts.length; start += 38) {
    doc.addPage()
    doc.setFontSize(16)
    doc.text('Parts list - all layers', 15, 20)
    doc.setFontSize(9)
    plan.parts.slice(start, start + 38).forEach((part, index) => {
      const y = 32 + index * 6
      setColor(doc, getColorById(part.colorId)?.hex ?? '#FFFFFF')
      doc.rect(15, y - 3, 4, 4, 'F')
      doc.setTextColor(0)
      doc.text(`${part.colorName} | C${getColorById(part.colorId)?.ldrawCode ?? part.colorId} | #${part.partNum} | x ${part.quantity}`, 22, y)
    })
  }
  let previousLayer: number | undefined
  let completed = new Set<string>()
  for (const step of plan.steps) {
    if (step.layerIndex !== previousLayer) completed = new Set()
    previousLayer = step.layerIndex
    const matrix = plan.layers[step.layerIndex ?? 0]
    doc.addPage()
    doc.setFontSize(13)
    doc.text(`Step ${step.stepNumber} / ${step.totalSteps}`, 15, 16)
    doc.setFontSize(9)
    const layerHint = (step.layerIndex ?? 0) > 0 ? 'lower layers already built' : 'start at the base layer'
    doc.text(`Layer ${(step.layerIndex ?? 0) + 1} / ${plan.layers.length} | ${layerHint}`, 15, 24)
    drawStep(doc, matrix, step, completed)
    doc.setFontSize(8)
    doc.text('Parts for this step (C = LDraw color code; names in parts list):', 15, 197)
    drawStepParts(doc, step.parts.slice(0, 108), 204, 6)
    for (let start = 108; start < step.parts.length; start += 38) {
      doc.addPage()
      doc.setFontSize(13)
      doc.text(`Step ${step.stepNumber} - parts continued`, 15, 20)
      drawStepParts(doc, step.parts.slice(start, start + 38), 35, 1)
    }
    for (const part of step.parts) for (const pos of part.positions) completed.add(`${pos.x},${pos.y}`)
  }
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFontSize(7)
    doc.setTextColor(100)
    doc.text(`${page} / ${pages}`, 195, 290, { align: 'right' })
  }
  return doc
}

export function exportToPdf(options: PdfExportOptions): void {
  buildPdfDocument(options).save(`${options.projectName}-guide.pdf`)
}
