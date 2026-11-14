'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { generateBuildSteps, generateBuildSteps3D } from '@/lib/lego/step-builder'
import { getColorById } from '@/lib/lego/colors'
import { StepCanvas } from './StepCanvas'

interface StepGuideProps {
  mosaicData: number[][]
  layers?: number[][][] | null
  width?: number
  height?: number
  partsPerStep?: number
}

export function StepGuide({ mosaicData, layers, partsPerStep = 64 }: StepGuideProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const steps = useMemo(() => layers?.length
    ? generateBuildSteps3D(layers, partsPerStep)
    : generateBuildSteps(mosaicData, partsPerStep), [mosaicData, layers, partsPerStep])
  const index = Math.max(0, Math.min(currentIndex, steps.length - 1))
  const step = steps[index]
  const matrix = layers?.length ? layers[step?.layerIndex ?? 0] : mosaicData
  const completedSteps = useMemo(() => steps.slice(0, index).filter(previous => previous.layerIndex === step?.layerIndex), [steps, index, step])
  if (!step) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>搭建指南 {layers?.length ? `（第 ${(step.layerIndex ?? 0) + 1} / ${layers.length} 层）` : ''}</span>
          <span className="text-sm font-normal text-muted-foreground">第 {step.stepNumber} 步 / 共 {step.totalSteps} 步</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={((index + 1) / steps.length) * 100} aria-label="搭建步骤进度" className="h-2" />
        <div className="flex justify-center overflow-auto">
          <StepCanvas matrix={matrix} currentStep={step} completedSteps={completedSteps} />
        </div>
        <p className="text-xs text-muted-foreground">红框为本步，淡色为已完成，灰色为待搭建。行、列从 1 开始。</p>
        {layers?.length ? <p className="text-xs text-muted-foreground">当前显示本层俯视图；较低层已完成。</p> : null}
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
          <span className="min-w-16 text-center text-sm">{index + 1} / {steps.length}</span>
          <Button aria-label="下一步" variant="outline" size="icon" onClick={() => setCurrentIndex(Math.min(steps.length - 1, index + 1))} disabled={index === steps.length - 1}><ChevronRight className="h-4 w-4" /></Button>
          <Button aria-label="最后一步" variant="outline" size="icon" onClick={() => setCurrentIndex(steps.length - 1)} disabled={index === steps.length - 1}><ChevronsRight className="h-4 w-4" /></Button>
        </div>
      </CardContent>
    </Card>
  )
}
