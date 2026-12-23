export const VOXEL_LIMITS = { width: 128, depth: 128, layers: 64, cells: 262144, objBytes: 8 * 1024 * 1024 } as const

export function integerWithin(value: number, max: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`${label}必须是 1–${max} 的整数`)
}

export function validateSize(width: number, depth: number, layers: number): void {
  integerWithin(width, VOXEL_LIMITS.width, '宽度')
  integerWithin(depth, VOXEL_LIMITS.depth, '深度')
  integerWithin(layers, VOXEL_LIMITS.layers, '层数')
  if (width * depth * layers > VOXEL_LIMITS.cells) throw new Error(`体素网格不能超过 ${VOXEL_LIMITS.cells} 格`)
}
