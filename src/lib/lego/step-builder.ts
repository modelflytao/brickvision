import type { BuildStep } from '@/types'

type PlacedPart = { colorId: number; x: number; y: number; z?: number }

export function validatePartsPerStep(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('每步零件数必须是正整数')
}

function splitLayer(matrix: number[][], size: number, layerIndex?: number, totalLayers?: number): BuildStep[] {
  const placed: PlacedPart[] = []
  matrix.forEach((row, y) => row.forEach((colorId, x) => {
    if (Number.isInteger(colorId) && colorId >= 0) placed.push({ colorId, x, y, ...(layerIndex === undefined ? {} : { z: layerIndex }) })
  }))
  const steps: BuildStep[] = []
  for (let start = 0; start < placed.length; start += size) {
    const groups = new Map<number, BuildStep['parts'][number]['positions']>()
    for (const { colorId, ...position } of placed.slice(start, start + size)) {
      const positions = groups.get(colorId) ?? []
      positions.push(position)
      groups.set(colorId, positions)
    }
    steps.push({ stepNumber: 0, totalSteps: 0,
      ...(layerIndex === undefined ? {} : { layerIndex, totalLayers }),
      parts: Array.from(groups, ([colorId, positions]) => ({ partNum: '3024', colorId, positions })),
    })
  }
  return steps
}

function numberSteps(steps: BuildStep[]): BuildStep[] {
  return steps.map((step, index) => ({ ...step, stepNumber: index + 1, totalSteps: steps.length }))
}

export function generateBuildSteps(matrix: number[][], partsPerStep = 10): BuildStep[] {
  validatePartsPerStep(partsPerStep)
  return numberSteps(splitLayer(matrix, partsPerStep))
}

export function generateBuildSteps3D(layers: number[][][], partsPerStep = 20): BuildStep[] {
  validatePartsPerStep(partsPerStep)
  return numberSteps(layers.flatMap((layer, index) => splitLayer(layer, partsPerStep, index, layers.length)))
}
