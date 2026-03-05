// src/components/StepGuide/index.tsx
'use client'

import { useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { StepCanvas } from './StepCanvas'
import { generateBuildSteps } from '@/lib/lego/step-builder'
import { getColorById } from '@/lib/lego/colors'

interface StepGuideProps {
  mosaicData: number[][]
  width: number
  height: number
  partsPerStep?: number
}

export function StepGuide({ mosaicData, width, height, partsPerStep = 10 }: StepGuideProps) {
  const [currentIndex, setCurrentIndex] = useState(0)

  const steps = useMemo(
    () => generateBuildSteps(mosaicData, partsPerStep),
    [mosaicData, partsPerStep]
  )

  if (steps.length === 0) return null

  const step = steps[currentIndex]
  const progressPct = ((currentIndex + 1) / steps.length) * 100

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>搭建指南</span>
          <span className="text-sm font-normal text-muted-foreground">
            第 {step.stepNumber} 步 / 共 {step.totalSteps} 步
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={progressPct} className="h-2" />

        {/* 当前步骤预览 */}
        <div className="flex justify-center">
          <StepCanvas
            matrix={mosaicData}
            currentStep={step}
            width={width}
            height={height}
          />
        </div>

        {/* 本步所需零件 */}
        <div className="space-y-1">
          <p className="text-sm font-medium">本步需要：</p>
          {step.parts.map((part) => {
            const color = getColorById(part.colorId)
            return (
              <div key={part.colorId} className="flex items-center gap-2 text-sm">
                <div
                  className="w-4 h-4 rounded border"
                  style={{ backgroundColor: color?.hex || '#ccc' }}
                />
                <span>{color?.name || '未知'}</span>
                <span className="text-muted-foreground">× {part.positions.length}</span>
              </div>
            )
          })}
        </div>

        {/* 导航 */}
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline" size="icon"
            onClick={() => setCurrentIndex(0)}
            disabled={currentIndex === 0}
          >
            <ChevronsLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline" size="icon"
            onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
            disabled={currentIndex === 0}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-sm min-w-[80px] text-center">
            {currentIndex + 1} / {steps.length}
          </span>
          <Button
            variant="outline" size="icon"
            onClick={() => setCurrentIndex(Math.min(steps.length - 1, currentIndex + 1))}
            disabled={currentIndex === steps.length - 1}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
          <Button
            variant="outline" size="icon"
            onClick={() => setCurrentIndex(steps.length - 1)}
            disabled={currentIndex === steps.length - 1}
          >
            <ChevronsRight className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
