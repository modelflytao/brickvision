'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from '@/lib/lego/colors'

interface MosaicPreviewProps {
  grid: VoxelGrid | null
  showGrid?: boolean
}

export function MosaicPreview({
  grid,
  showGrid = true,
}: MosaicPreviewProps) {
  const { width, depth: height } = grid ?? { width: 0, depth: 0 }
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const studSize = useMemo(() => {
    if (width === 0 || height === 0) return 10
    const maxCanvasWidth = 600
    const maxCanvasHeight = 600
    return Math.max(1, Math.floor(Math.min(maxCanvasWidth / width, maxCanvasHeight / height, 20)))
  }, [width, height])

  const canvasWidth = width * studSize
  const canvasHeight = height * studSize

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !grid) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvasWidth, canvasHeight)

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const colorId = grid.cells[y * width + x]
        const color = getColorById(colorId)

        if (!color) continue

        // 填充格子
        ctx.fillStyle = color.hex
        ctx.fillRect(x * studSize, y * studSize, studSize, studSize)

        // 网格线
        if (showGrid && studSize >= 4) {
          ctx.strokeStyle = 'rgba(0,0,0,0.1)'
          ctx.lineWidth = 0.5
          ctx.strokeRect(x * studSize, y * studSize, studSize, studSize)
        }

        // Stud 圆点
        if (studSize >= 8) {
          const centerX = x * studSize + studSize / 2
          const centerY = y * studSize + studSize / 2
          const radius = studSize * 0.25

          ctx.beginPath()
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255,255,255,0.3)'
          ctx.fill()

          ctx.beginPath()
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(0,0,0,0.15)'
          ctx.lineWidth = 1
          ctx.stroke()
        }
      }
    }
  }, [grid, width, height, canvasWidth, canvasHeight, studSize, showGrid])

  if (!grid) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>马赛克预览</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-64 items-center justify-center rounded-lg bg-muted">
            <p className="text-muted-foreground">
              配置参数后点击&quot;生成马赛克&quot;
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>马赛克预览</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex justify-center overflow-auto">
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            className="rounded border border-border"
            style={{
              imageRendering: 'pixelated',
              maxWidth: '100%',
              height: 'auto',
            }}
          />
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {width} × {height} studs
        </p>
      </CardContent>
    </Card>
  )
}
