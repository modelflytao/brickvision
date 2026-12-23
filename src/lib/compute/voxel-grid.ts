/** Color ids in `(y * depth + z) * width + x` order; -1 is an empty cell. */
export interface VoxelGrid {
  readonly width: number
  readonly depth: number
  readonly layers: number
  readonly cells: Int32Array
}

/** Structural check for data that crossed a worker boundary. Colors are validated separately. */
export function isVoxelGrid(value: unknown): value is VoxelGrid {
  if (typeof value !== 'object' || value === null) return false
  const { width, depth, layers, cells } = value as Partial<Record<keyof VoxelGrid, unknown>>
  if (![width, depth, layers].every(size => Number.isSafeInteger(size) && Number(size) > 0)) return false
  return cells instanceof Int32Array && cells.length === Number(width) * Number(depth) * Number(layers)
}

export function gridFromLayers(source: number[][][]): VoxelGrid {
  const layers = source.length, depth = source[0]?.length ?? 0, width = source[0]?.[0]?.length ?? 0
  if (!width || !depth) throw new Error('颜色矩阵为空')
  const cells = new Int32Array(width * depth * layers)
  let offset = 0
  for (const layer of source) {
    if (layer.length !== depth) throw new Error('所有层的尺寸必须一致')
    for (const row of layer) {
      if (row.length !== width) throw new Error('颜色矩阵每行宽度必须一致')
      cells.set(row, offset)
      offset += width
    }
  }
  return { width, depth, layers, cells }
}

export function gridToLayers({ width, depth, layers, cells }: VoxelGrid): number[][][] {
  return Array.from({ length: layers }, (_, y) => Array.from({ length: depth }, (_, z) => {
    const start = (y * depth + z) * width
    return Array.from(cells.subarray(start, start + width))
  }))
}
