'use client'

import { useState } from 'react'
import { Blocks } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ImageUploader } from '@/components/ImageUploader'
import { MosaicEditor } from '@/components/MosaicEditor'
import { PartList } from '@/components/PartList'
import { ExportPanel } from '@/components/ExportPanel'
import { Viewer3D } from '@/components/Viewer3D'
import { StepGuide } from '@/components/StepGuide'
import { useProjectStore } from '@/stores/projectStore'

interface ImageInfo {
  url: string
  width: number
  height: number
}

export default function Home() {
  const [imageInfo, setImageInfo] = useState<ImageInfo | null>(null)
  const { currentProject, setCurrentProject } = useProjectStore()

  const handleImageConfirm = (file: File, imageUrl: string) => {
    // 读取图片尺寸
    const img = new Image()
    img.onload = () => {
      setImageInfo({ url: imageUrl, width: img.width, height: img.height })

      // 创建新项目（或重置）
      setCurrentProject({
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^.]+$/, ''),
        createdAt: new Date(),
        updatedAt: new Date(),
        originalImage: imageUrl,
        width: 32,
        height: 32,
        colorMode: 'common',
        mosaicData: [],
        partsList: [],
      })
    }
    img.src = imageUrl
  }

  const hasMosaic =
    currentProject?.mosaicData && currentProject.mosaicData.length > 0

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4">
          <Blocks className="h-7 w-7 text-primary" />
          <h1 className="text-xl font-bold tracking-tight">BrickVision</h1>
          <span className="hidden text-sm text-muted-foreground sm:block">
            LEGO 马赛克生成器
          </span>
        </div>
      </header>

      {/* Main */}
      <main className="mx-auto max-w-7xl px-4 py-8">
        {!imageInfo ? (
          /* 上传阶段 */
          <div className="mx-auto max-w-2xl">
            <div className="mb-8 text-center">
              <h2 className="text-3xl font-bold tracking-tight">
                将照片变成 LEGO 马赛克
              </h2>
              <p className="mt-3 text-muted-foreground">
                上传任意图片，自动匹配 LEGO 颜色并生成零件清单
              </p>
            </div>
            <ImageUploader onImageConfirm={handleImageConfirm} />
          </div>
        ) : (
          /* 编辑阶段 */
          <Tabs defaultValue="editor">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold">
                  {currentProject?.name ?? '未命名项目'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {imageInfo.width} × {imageInfo.height} px
                </p>
              </div>
              <TabsList>
                <TabsTrigger value="editor">编辑器</TabsTrigger>
                <TabsTrigger value="3d" disabled={!hasMosaic}>
                  3D 预览
                </TabsTrigger>
                <TabsTrigger value="parts" disabled={!hasMosaic}>
                  銰件清单
                </TabsTrigger>
                <TabsTrigger value="guide" disabled={!hasMosaic}>
                  搭建指南
                </TabsTrigger>
                <TabsTrigger value="export" disabled={!hasMosaic}>
                  导出
                </TabsTrigger>
                <TabsTrigger value="export" disabled={!hasMosaic}>
                  导出
                </TabsTrigger>
              </TabsList>
            </div>

            {/* 编辑器 Tab */}
            <TabsContent value="editor">
              <MosaicEditor
                imageUrl={imageInfo.url}
                imageWidth={imageInfo.width}
                imageHeight={imageInfo.height}
              />
            </TabsContent>

            {/* 3D 预览 Tab */}
            <TabsContent value="3d">
              <Viewer3D
                mosaicData={currentProject?.mosaicData ?? null}
                width={currentProject?.width ?? 32}
                height={currentProject?.height ?? 32}
              />
            </TabsContent>

            {/* 零件清单 Tab */}
            <TabsContent value="parts">
              <PartList parts={currentProject?.partsList ?? []} />
            </TabsContent>

            {/* 导出 Tab */}
            <TabsContent value="export">
              <ExportPanel
                mosaicData={currentProject?.mosaicData ?? null}
                parts={currentProject?.partsList ?? []}
                projectName={currentProject?.name}
                width={currentProject?.width}
                height={currentProject?.height}
              />
            </TabsContent>

            {/* 搭建指南 Tab */}
            <TabsContent value="guide">
              <StepGuide
                mosaicData={currentProject?.mosaicData ?? []}
                width={currentProject?.width ?? 32}
                height={currentProject?.height ?? 32}
              />
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  )
}
