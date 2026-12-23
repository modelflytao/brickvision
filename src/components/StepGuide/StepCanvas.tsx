'use client'

import { useEffect, useRef } from 'react'
import { getColorById } from '@/lib/lego/colors'
import type { VoxelGrid } from '@/lib/compute/voxel-grid'
import type { StepRange } from '@/lib/lego/step-builder'

interface StepCanvasProps {
  grid: VoxelGrid
  range: StepRange
  stepNumber: number
}

export function StepCanvas({ grid, range, stepNumber }: StepCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { width, depth: height } = grid
  const padding = 22
  const studSize = Math.max(1, Math.min(20, 480 / Math.max(1, width, height)))
  const canvasW = width * studSize + padding * 2
  const canvasH = height * studSize + padding * 2
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvasW, canvasH)
    const layerStart = range.layerIndex * width * height
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = layerStart + y * width + x
      const colorId = grid.cells[index]
      if (colorId < 0) continue
      const isDone = index < range.start, isCurrent = !isDone && index < range.end
      ctx.globalAlpha = isDone ? 0.45 : 1
      ctx.fillStyle = isDone || isCurrent ? getColorById(colorId)?.hex ?? '#ccc' : '#E5E7EB'
      ctx.fillRect(padding + x * studSize, padding + y * studSize, studSize, studSize)
      ctx.globalAlpha = 1
      ctx.strokeStyle = isCurrent ? '#DC2626' : '#CBD5E1'
      ctx.lineWidth = isCurrent ? Math.min(2, studSize / 3) : 0.5
      ctx.strokeRect(padding + x * studSize, padding + y * studSize, studSize, studSize)
    }
    ctx.fillStyle = '#475569'
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'center'
    for (let x = 0; x < width; x += 8) ctx.fillText(String(x + 1), padding + (x + 0.5) * studSize, padding - 6)
    ctx.textAlign = 'right'
    for (let y = 0; y < height; y += 8) ctx.fillText(String(y + 1), padding - 5, padding + (y + 0.8) * studSize)
  }, [grid, range, canvasW, canvasH, width, height, studSize])
  return <canvas ref={canvasRef} width={canvasW} height={canvasH} role="img" aria-label={`第 ${stepNumber} 步搭建位置，${width} 列、${height} 行`} className="max-w-full rounded border border-border" style={{ height: 'auto' }} />
}
