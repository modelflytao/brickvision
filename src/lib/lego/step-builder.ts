// src/lib/lego/step-builder.ts
import type { BuildStep } from '@/types'

/**
 * 将马赛克矩阵拆分为分步搭建指南
 *
 * 策略：按行扫描，每步包含 partsPerStep 个零件。
 * 同一步内按颜色聚合 positions，方便用户一次拿一种颜色零件。
 */
export function generateBuildSteps(
  matrix: number[][],
  partsPerStep: number = 10
): BuildStep[] {
  const rows = matrix.length
  const cols = rows > 0 ? matrix[0].length : 0
  if (rows === 0 || cols === 0) return []

  // 收集所有零件位置，按行从上到下、列从左到右
  const allParts: { colorId: number; x: number; y: number }[] = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      allParts.push({ colorId: matrix[y][x], x, y })
    }
  }

  // 按 partsPerStep 切分
  const steps: BuildStep[] = []
  for (let i = 0; i < allParts.length; i += partsPerStep) {
    const chunk = allParts.slice(i, i + partsPerStep)

    // 按颜色聚合
    const colorGroups = new Map<number, { x: number; y: number }[]>()
    for (const p of chunk) {
      if (!colorGroups.has(p.colorId)) {
        colorGroups.set(p.colorId, [])
      }
      colorGroups.get(p.colorId)!.push({ x: p.x, y: p.y })
    }

    const parts = Array.from(colorGroups.entries()).map(([colorId, positions]) => ({
      partNum: '3024',
      colorId,
      positions,
    }))

    steps.push({
      stepNumber: steps.length + 1,
      totalSteps: 0, // 后面回填
      parts,
    })
  }

  // 回填 totalSteps
  for (const step of steps) {
    step.totalSteps = steps.length
  }

  return steps
}
