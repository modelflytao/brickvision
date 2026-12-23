import { generateBuildSteps, generateBuildSteps3D, validatePartsPerStep } from '@/lib/lego/step-builder'
import { gridFromLayers, inspectGrid } from '@/lib/compute/voxel-grid'
import type { PartListItem } from '@/types'
import { getDesignLayers, getDesignParts, getMatrixSize } from './design'

export const DEFAULT_PDF_PARTS_PER_STEP = 256
export const MAX_PDF_PAGES = 200

export interface PdfExportOptions {
  mosaicData: number[][]
  layers?: number[][][] | null
  partsList?: PartListItem[]
  projectName: string
  width?: number
  height?: number
  partsPerStep?: number
  maxPages?: number
}

export function createPdfPlan(options: PdfExportOptions) {
  const partsPerStep = options.partsPerStep ?? DEFAULT_PDF_PARTS_PER_STEP
  validatePartsPerStep(partsPerStep)
  const layers = getDesignLayers(options.mosaicData, options.layers)
  const size = getMatrixSize(layers[0])
  if (size.width === 0 || size.height === 0) throw new Error('没有可导出的设计')
  const parts = getDesignParts(inspectGrid(gridFromLayers(layers), { allowHoles: true }))
  if (!parts.length) throw new Error('没有可导出的零件')
  const steps = options.layers?.length ? generateBuildSteps3D(layers, partsPerStep) : generateBuildSteps(layers[0], partsPerStep)
  const pages = 1 + Math.ceil(parts.length / 38) + steps.reduce((sum, step) =>
    sum + 1 + Math.ceil(Math.max(0, step.parts.length - 108) / 38), 0)
  return { layers, size, parts, steps, pages }
}

export function estimatePdfPages(options: PdfExportOptions): number {
  return createPdfPlan(options).pages
}
