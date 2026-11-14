'use client'

import { useState } from 'react'
import { MosaicConfig, type MosaicSettings } from './MosaicConfig'
import { MosaicPreview } from './MosaicPreview'
import { useMosaicGenerator } from '@/hooks/useMosaicGenerator'
import { useProjectStore } from '@/stores/projectStore'
import { Progress } from '@/components/ui/progress'
import { calculateTargetSize } from '@/lib/image-processing/resize'
import { Button } from '@/components/ui/button'

interface MosaicEditorProps {
  imageUrl: string
  imageWidth: number
  imageHeight: number
}

export function MosaicEditor({ imageUrl, imageWidth, imageHeight }: MosaicEditorProps) {
  const currentProject = useProjectStore(s => s.currentProject)
  const initialSize = calculateTargetSize(imageWidth, imageHeight, 32)
  const [settings, setSettings] = useState<MosaicSettings>({
    width: currentProject?.mosaicData.length ? currentProject.width : initialSize.width,
    height: currentProject?.mosaicData.length ? currentProject.height : initialSize.height,
    colorMode: currentProject?.colorMode ?? 'common',
    maintainAspectRatio: true,
  })

  const { isProcessing, progress, error, generate, reset } = useMosaicGenerator()

  const handleGenerate = async () => {
    await generate({
      imageUrl,
      width: settings.width,
      height: settings.height,
      colorMode: settings.colorMode,
    })
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 左侧：配置面板 */}
      <div className="space-y-4">
        <MosaicConfig
          originalWidth={imageWidth}
          originalHeight={imageHeight}
          onSettingsChange={setSettings}
          onGenerate={handleGenerate}
          isProcessing={isProcessing}
          initialSettings={settings}
        />

        {/* 进度条 */}
        {isProcessing && (
          <div className="space-y-2">
            <Progress value={progress} className="w-full" />
            <p className="text-center text-sm text-muted-foreground">
              处理中... {progress}%
            </p>
            <Button variant="outline" onClick={reset}>取消生成</Button>
          </div>
        )}

        {/* 错误提示 */}
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-3">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}
      </div>

      {/* 右侧：预览面板 */}
      <MosaicPreview
        mosaicData={currentProject?.mosaicData ?? null}
        width={currentProject?.width ?? settings.width}
        height={currentProject?.height ?? settings.height}
      />
    </div>
  )
}
