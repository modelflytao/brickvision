'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { buildStepIndex, readStep } from '@/lib/lego/step-builder'
import type { VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from '@/lib/lego/colors'
import { StepCanvas } from './StepCanvas'

interface StepGuideProps {
  grid: VoxelGrid
  is3D: boolean
  partsPerStep?: number
}

export function StepGuide({ grid, is3D, partsPerStep = 64 }: StepGuideProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const steps = useMemo(() => buildStepIndex(grid, is3D, partsPerStep), [grid, is3D, partsPerStep])
  const total = steps.ranges.length
  const index = Math.max(0, Math.min(currentIndex, total - 1))
  const range = steps.ranges[index]
  const step = useMemo(() => range ? readStep(steps, index) : null, [steps, range, index])
  if (!step) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>搭建指南 {is3D ? `（第 ${range.layerIndex + 1} / ${grid.layers} 层）` : ''}</span>
          <span className="text-sm font-normal text-muted-foreground">第 {step.stepNumber} 步 / 共 {step.totalSteps} 步</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={((index + 1) / total) * 100} aria-label="搭建步骤进度" className="h-2" />
        <div className="flex justify-center overflow-auto">
          <StepCanvas grid={grid} range={range} stepNumber={step.stepNumber} />
        </div>
        <p className="text-xs text-muted-foreground">红框为本步，淡色为已完成，灰色为待搭建。行、列从 1 开始。</p>
        {is3D ? <p className="text-xs text-muted-foreground">当前显示本层俯视图；较低层已完成。</p> : null}
        <div className="space-y-2">
          <p className="text-sm font-medium">本步需要：</p>
          {step.parts.map(part => {
            const color = getColorById(part.colorId)
            return (
              <details key={part.colorId} className="text-sm">
                <summary className="cursor-pointer">
                  <span className="mr-2 inline-block h-3 w-3 rounded border" style={{ backgroundColor: color?.hex ?? '#ccc' }} />
                  {color?.name ?? '未知'} × {part.positions.length}（展开查看行、列）
                </summary>
                <p className="mt-1 break-words text-xs text-muted-foreground">
                  {part.positions.map(position => `(${position.y + 1}, ${position.x + 1})`).join('、')}
                </p>
              </details>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button aria-label="第一步" variant="outline" size="icon" onClick={() => setCurrentIndex(0)} disabled={index === 0}><ChevronsLeft className="h-4 w-4" /></Button>
          <Button aria-label="上一步" variant="outline" size="icon" onClick={() => setCurrentIndex(Math.max(0, index - 1))} disabled={index === 0}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-16 text-center text-sm">{index + 1} / {total}</span>
          <Button aria-label="下一步" variant="outline" size="icon" onClick={() => setCurrentIndex(Math.min(total - 1, index + 1))} disabled={index === total - 1}><ChevronRight className="h-4 w-4" /></Button>
          <Button aria-label="最后一步" variant="outline" size="icon" onClick={() => setCurrentIndex(total - 1)} disabled={index === total - 1}><ChevronsRight className="h-4 w-4" /></Button>
        </div>
      </CardContent>
    </Card>
  )
}
