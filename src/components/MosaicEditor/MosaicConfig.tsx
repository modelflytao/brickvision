'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { calculateTargetSize } from '@/lib/image-processing/resize'
import { getAllColors, getCommonColors } from '@/lib/lego/colors'

export interface MosaicSettings {
  width: number
  height: number
  colorMode: 'precise' | 'common'
  maintainAspectRatio: boolean
}

interface MosaicConfigProps {
  originalWidth: number
  originalHeight: number
  onSettingsChange: (settings: MosaicSettings) => void
  onGenerate: () => void
  isProcessing?: boolean
  initialSettings?: Partial<MosaicSettings>
}

export function MosaicConfig({
  originalWidth,
  originalHeight,
  onSettingsChange,
  onGenerate,
  isProcessing = false,
  initialSettings,
}: MosaicConfigProps) {
  // 根据原图尺寸计算默认宽高
  const defaultSize = useMemo(() => {
    if (originalWidth > 0 && originalHeight > 0) {
      return calculateTargetSize(originalWidth, originalHeight, 32)
    }
    return { width: 32, height: 32 }
  }, [originalWidth, originalHeight])

  const [width, setWidth] = useState(initialSettings?.width ?? defaultSize.width)
  const [height, setHeight] = useState(initialSettings?.height ?? defaultSize.height)
  const [colorMode, setColorMode] = useState<'precise' | 'common'>(initialSettings?.colorMode ?? 'common')
  const [maintainAspectRatio, setMaintainAspectRatio] = useState(true)

  const handleWidthChange = (newWidth: number) => {
    const clamped = Math.max(1, Math.min(128, Math.round(Number.isFinite(newWidth) ? newWidth : 1)))
    if (maintainAspectRatio && originalWidth > 0) {
      const ratio = originalHeight / originalWidth
      const h = Math.min(128, Math.max(1, Math.round(clamped * ratio)))
      setWidth(Math.max(1, Math.min(clamped, Math.round(h / ratio))))
      setHeight(h)
    } else setWidth(clamped)
  }

  const handleHeightChange = (newHeight: number) => {
    const clamped = Math.max(1, Math.min(128, Math.round(Number.isFinite(newHeight) ? newHeight : 1)))
    if (maintainAspectRatio && originalHeight > 0) {
      const ratio = originalWidth / originalHeight
      const w = Math.min(128, Math.max(1, Math.round(clamped * ratio)))
      setWidth(w)
      setHeight(Math.max(1, Math.min(clamped, Math.round(w / ratio))))
    } else setHeight(clamped)
  }

  const handleColorModeChange = (value: string) => {
    if (value === 'precise' || value === 'common') setColorMode(value)
  }

  // 通知父组件
  useEffect(() => {
    onSettingsChange({ width, height, colorMode, maintainAspectRatio })
  }, [width, height, colorMode, maintainAspectRatio, onSettingsChange])

  const totalStuds = width * height

  return (
    <Card>
      <CardHeader>
        <CardTitle>马赛克配置</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 宽度 */}
        <div className="space-y-2">
          <Label htmlFor="mosaic-width">宽度 (studs)</Label>
          <div className="flex items-center gap-3">
            <Slider
              aria-label="宽度滑块"
              min={1}
              max={128}
              step={1}
              value={[width]}
              onValueChange={([v]) => handleWidthChange(v)}
              className="flex-1"
              disabled={isProcessing}
            />
            <Input
              type="number"
              id="mosaic-width"
              value={width}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              className="w-16 text-center"
              min={1}
              max={128}
              disabled={isProcessing}
            />
          </div>
        </div>

        {/* 高度 */}
        <div className="space-y-2">
          <Label htmlFor="mosaic-height">高度 (studs)</Label>
          <div className="flex items-center gap-3">
            <Slider
              aria-label="高度滑块"
              min={1}
              max={128}
              step={1}
              value={[height]}
              onValueChange={([v]) => handleHeightChange(v)}
              className="flex-1"
              disabled={isProcessing}
            />
            <Input
              type="number"
              id="mosaic-height"
              value={height}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              className="w-16 text-center"
              min={1}
              max={128}
              disabled={isProcessing}
            />
          </div>
        </div>

        {/* 保持比例 */}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="aspectRatio"
            checked={maintainAspectRatio}
            onChange={(e) => setMaintainAspectRatio(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          <Label htmlFor="aspectRatio" className="cursor-pointer text-sm">
            保持原图比例
          </Label>
        </div>

        {/* 颜色模式 */}
        <div className="space-y-2">
          <Label>颜色模式</Label>
          <Select value={colorMode} onValueChange={handleColorModeChange}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="common">精选色模式 ({getCommonColors().length} 色)</SelectItem>
              <SelectItem value="precise">扩展色模式 ({getAllColors().length} 色)</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {colorMode === 'common'
              ? '使用本地精选不透明颜色；购买前请核对零件与颜色组合。'
              : '使用本地 LDraw 不透明实体色目录，不代表全部 LEGO 颜色或库存。'}
          </p>
        </div>

        {/* 预估信息 */}
        <div className="rounded-lg bg-muted p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">尺寸</span>
            <span className="font-medium">
              {width} × {height} studs
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">预估零件数</span>
            <span className="font-medium">{totalStuds.toLocaleString()} 个</span>
          </div>
        </div>

        {/* 生成按钮 */}
        <Button
          className="w-full"
          size="lg"
          onClick={onGenerate}
          disabled={isProcessing}
        >
          {isProcessing ? '处理中...' : '生成马赛克'}
        </Button>
      </CardContent>
    </Card>
  )
}
