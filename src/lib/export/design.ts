import { getColorById } from '@/lib/lego/colors'
import type { PartListItem } from '@/types'

export function getMatrixSize(matrix: number[][]): { width: number; height: number } {
  const width = matrix[0]?.length ?? 0
  if (matrix.some(row => row.length !== width)) throw new Error('颜色矩阵每行宽度必须一致')
  return { width, height: matrix.length }
}

export function getDesignLayers(matrix: number[][], layers?: number[][][] | null): number[][][] {
  const source = layers?.length ? layers : [matrix]
  const size = getMatrixSize(source[0])
  for (const layer of source) {
    const current = getMatrixSize(layer)
    if (current.width !== size.width || current.height !== size.height) throw new Error('每层尺寸必须一致')
    for (const row of layer) for (const colorId of row) {
      if (!Number.isInteger(colorId) || colorId < -1 || (colorId >= 0 && !getColorById(colorId))) {
        throw new Error(`无效颜色编号：${colorId}`)
      }
    }
  }
  return source
}

export function getDesignParts(layers: number[][][]): PartListItem[] {
  const counts = new Map<number, number>()
  for (const layer of layers) for (const row of layer) for (const id of row) {
    if (id >= 0) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return Array.from(counts, ([colorId, quantity]) => ({
    partNum: '3024', partName: '1 x 1 Plate', colorId,
    colorName: getColorById(colorId)?.name ?? `Color ${colorId}`, quantity,
  })).sort((a, b) => b.quantity - a.quantity)
}
