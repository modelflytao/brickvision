// src/components/StepGuide/StepCanvas.tsx
'use client'

import { useEffect, useRef } from 'react'
import { getColorById } from '@/lib/lego/colors'
import type { BuildStep } from '@/types'

interface StepCanvasProps {
  matrix: number[][]
  currentStep: BuildStep
  width: number
  height: number
}

export function StepCanvas({ matrix, currentStep, width, height }: StepCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const maxCanvasWidth = 500
  const studSize = Math.floor(Math.min(maxCanvasWidth / width, 20))
  const canvasW = width * studSize
  const canvasH = height * studSize

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvasW, canvasH)

    // 已完成的步骤：正常颜色，半透明
    // 当前步骤之后的：灰色
    const currentPositions = new Set<string>()
    for (const part of currentStep.parts) {
      for (const pos of part.positions) {
        currentPositions.add(`${pos.x},${pos.y}`)
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const colorId = matrix[y][x]
        const color = getColorById(colorId)
        if (!color) continue

        const key = `${x},${y}`
        const isCurrent = currentPositions.has(key)

        if (isCurrent) {
          // 当前步骤：高亮显示
          ctx.fillStyle = color.hex
          ctx.fillRect(x * studSize, y * studSize, studSize, studSize)
          // 高亮边框
          ctx.strokeStyle = '#FF0000'
          ctx.lineWidth = 2
          ctx.strokeRect(x * studSize + 1, y * studSize + 1, studSize - 2, studSize - 2)
        } else {
          // 非当前步骤：半透明灰色
          ctx.fillStyle = '#E0E0E0'
          ctx.fillRect(x * studSize, y * studSize, studSize, studSize)
        }

        // 网格
        ctx.strokeStyle = 'rgba(0,0,0,0.08)'
        ctx.lineWidth = 0.5
        ctx.strokeRect(x * studSize, y * studSize, studSize, studSize)
      }
    }
  }, [matrix, currentStep, canvasW, canvasH, width, height, studSize])

  return (
    <canvas
      ref={canvasRef}
      width={canvasW}
      height={canvasH}
      className="border border-border rounded"
      style={{ maxWidth: '100%', height: 'auto' }}
    />
  )
}
