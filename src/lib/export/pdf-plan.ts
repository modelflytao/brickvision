import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { buildStepIndex, validatePartsPerStep } from '@/lib/lego/step-builder'
import { getDesignParts } from './design'

export const DEFAULT_PDF_PARTS_PER_STEP = 256
export const MAX_PDF_PAGES = 200

export interface PdfExportOptions {
  grid: VoxelGrid
  is3D: boolean
  projectName: string
  partsPerStep?: number
  maxPages?: number
}

export function createPdfPlan({ grid, is3D, partsPerStep = DEFAULT_PDF_PARTS_PER_STEP }: PdfExportOptions) {
  validatePartsPerStep(partsPerStep)
  const parts = getDesignParts(inspectGrid(grid, { allowHoles: true }))
  const steps = buildStepIndex(grid, is3D, partsPerStep)
  const pages = 1 + Math.ceil(parts.length / 38) + steps.ranges.reduce((sum, range) =>
    sum + 1 + Math.ceil(Math.max(0, range.colorCount - 108) / 38), 0)
  return { parts, steps, pages }
}

export function estimatePdfPages(options: PdfExportOptions): number {
  return createPdfPlan(options).pages
}
