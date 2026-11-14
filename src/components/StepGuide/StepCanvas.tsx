'use client'

import { useEffect, useRef } from 'react'
import { getColorById } from '@/lib/lego/colors'
import type { BuildStep } from '@/types'

interface StepCanvasProps {
  matrix: number[][]
  currentStep: BuildStep
  completedSteps?: BuildStep[]
  width?: number
  height?: number
}

export function StepCanvas({ matrix, currentStep, completedSteps }: StepCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const width = matrix[0]?.length ?? 0
  const height = matrix.length
  const padding = 22
  const studSize = Math.max(1, Math.min(20, 480 / Math.max(1, width, height)))
  const canvasW = width * studSize + padding * 2
  const canvasH = height * studSize + padding * 2
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvasW, canvasH)
    const current = new Map<string, number>()
    const done = new Set<string>()
    for (const previous of completedSteps ?? []) for (const part of previous.parts) for (const position of part.positions) done.add(`${position.x},${position.y}`)
    for (const part of currentStep.parts) for (const position of part.positions) current.set(`${position.x},${position.y}`, part.colorId)
    matrix.forEach((row, y) => row.forEach((colorId, x) => {
      if (colorId < 0) return
      const key = `${x},${y}`
      const currentId = current.get(key)
      const color = getColorById(currentId ?? colorId)
      ctx.globalAlpha = currentId !== undefined ? 1 : done.has(key) ? 0.45 : 1
      ctx.fillStyle = currentId !== undefined || done.has(key) ? color?.hex ?? '#ccc' : '#E5E7EB'
      ctx.fillRect(padding + x * studSize, padding + y * studSize, studSize, studSize)
      ctx.globalAlpha = 1
      ctx.strokeStyle = currentId !== undefined ? '#DC2626' : '#CBD5E1'
      ctx.lineWidth = currentId !== undefined ? Math.min(2, studSize / 3) : 0.5
      ctx.strokeRect(padding + x * studSize, padding + y * studSize, studSize, studSize)
    }))
    ctx.fillStyle = '#475569'
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'center'
    for (let x = 0; x < width; x += 8) ctx.fillText(String(x + 1), padding + (x + 0.5) * studSize, padding - 6)
    ctx.textAlign = 'right'
    for (let y = 0; y < height; y += 8) ctx.fillText(String(y + 1), padding - 5, padding + (y + 0.8) * studSize)
  }, [matrix, currentStep, completedSteps, canvasW, canvasH, width, height, studSize])
  return <canvas ref={canvasRef} width={canvasW} height={canvasH} role="img" aria-label={`第 ${currentStep.stepNumber} 步搭建位置，${width} 列、${height} 行`} className="max-w-full rounded border border-border" style={{ height: 'auto' }} />
}
