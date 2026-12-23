'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { Blocks } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { ImageUploader } from '@/components/ImageUploader'
import { MosaicEditor } from '@/components/MosaicEditor'
import { PartList } from '@/components/PartList'
import { ExportPanel } from '@/components/ExportPanel'
import { StepGuide } from '@/components/StepGuide'
import { VoxelImporter } from '@/components/VoxelImporter'
import { useProjectStore } from '@/stores/projectStore'
import { useProjectPersistence } from '@/hooks/useProjectPersistence'
import { preloadKernel } from '@/lib/compute/kernel'
import { createImageProject } from '@/lib/project'
import { calculateTargetSize } from '@/lib/image-processing/resize'
import type { MosaicProject } from '@/types'

const Viewer3D = dynamic(() => import('@/components/Viewer3D').then(module => module.Viewer3D), {
  ssr: false, loading: () => <p role="status">加载 3D 场景...</p>,
})

export default function Home() {
  const project = useProjectStore(s => s.currentProject)
  const { save, load, listAll, restore, remove, corruptProjects = [], error: storageError, isLoading } = useProjectPersistence()
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<'image' | 'model'>('image')
  const [saved, setSaved] = useState<MosaicProject[]>([])
  const [dimensions, setDimensions] = useState<{ id: string; width: number; height: number } | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const hasMosaic = Boolean(project?.mosaicData.length)
  const refreshList = useCallback(async () => setSaved(await listAll()), [listAll])

  useEffect(() => {
    let active = true
    restore().then(() => listAll()).then(projects => {
      if (active) { setSaved(projects); setReady(true) }
    })
    return () => { active = false }
  }, [restore, listAll])

  useEffect(() => {
    if (!ready) return
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = setTimeout(preloadKernel, 200)
      return () => clearTimeout(timer)
    }
    const handle = window.requestIdleCallback(preloadKernel)
    return () => window.cancelIdleCallback(handle)
  }, [ready])

  useEffect(() => {
    if (!project?.originalImage) return
    const image = new Image(), id = project.id
    let active = true
    image.onload = () => { if (active) setDimensions({ id, width: image.naturalWidth || image.width, height: image.naturalHeight || image.height }) }
    image.src = project.originalImage
    return () => { active = false; image.onload = null }
  }, [project?.id, project?.originalImage])

  useEffect(() => {
    if (!hasMosaic) return
    const timer = setTimeout(() => { void save().then(success => { if (success) void refreshList() }) }, 800)
    return () => clearTimeout(timer)
  }, [project, hasMosaic, save, refreshList])

  const handleImageConfirm = (file: File, url: string) => {
    setImageError(null)
    const image = new Image()
    image.onerror = () => setImageError('图片无法读取，请重新选择')
    image.onload = () => {
      const size = calculateTargetSize(image.naturalWidth || image.width, image.naturalHeight || image.height, 32)
      const next = createImageProject(file.name.replace(/\.[^.]+$/, '') || '未命名项目', url, size.width, size.height)
      useProjectStore.getState().setCurrentProject(next)
      setDimensions({ id: next.id, width: image.naturalWidth || image.width, height: image.naturalHeight || image.height })
    }
    image.src = url
  }
  const preserveCurrent = async () => {
    if (!useProjectStore.getState().currentProject?.mosaicData.length) return true
    const success = await save()
    if (success) await refreshList()
    return success
  }
  const newProject = async () => {
    if (!await preserveCurrent()) return
    useProjectStore.getState().setCurrentProject(null); setMode('image'); setImageError(null)
  }
  const openProject = async (id: string) => {
    if (!await preserveCurrent()) return
    await load(id)
  }
  const originalSize = dimensions?.id === project?.id ? dimensions : null
  const showImporter = !hasMosaic && (project ? project.sourceType === 'obj' || project.sourceType === 'depth' : mode === 'model')

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-4">
          <Blocks className="h-7 w-7 text-primary" /><h1 className="text-xl font-bold tracking-tight">BrickVision</h1>
          <span className="mr-auto hidden text-sm text-muted-foreground sm:block">LEGO 马赛克与三维结构</span>
          <Button variant="outline" disabled={!ready || isLoading} onClick={newProject}>新建项目</Button>
          {project && <Button disabled={!ready || isLoading || (!hasMosaic && (project.sourceType === 'obj' || project.sourceType === 'depth'))} onClick={() => void save().then(success => { if (success) void refreshList() })}>保存项目</Button>}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        {(storageError || imageError) && <p role="alert" className="rounded border border-destructive p-3 text-destructive">{storageError || imageError}</p>}
        {!ready ? <p role="status">正在恢复本地项目...</p> : <>
          {saved.length > 0 && <details><summary className="cursor-pointer">已保存项目（{saved.length}）</summary><ul className="mt-3 space-y-2">{saved.map(item => <li key={item.id} className="flex flex-wrap items-center gap-3"><span className="mr-auto">{item.name} · {item.width} × {item.height}{item.is3D ? ` · ${item.layers?.length} 层` : ''}</span><Button size="sm" variant="outline" disabled={isLoading} aria-label={`打开项目 ${item.name}`} onClick={() => void openProject(item.id)}>打开</Button><Button size="sm" variant="outline" disabled={isLoading} aria-label={`删除项目 ${item.name}`} onClick={() => void remove(item.id).then(success => { if (success) void refreshList() })}>删除</Button></li>)}</ul></details>}
          {corruptProjects.length > 0 && <details open><summary>无法读取的本地项目（{corruptProjects.length}）</summary><ul className="mt-2 space-y-2">{corruptProjects.map(item => <li key={item.id} className="flex flex-wrap items-center gap-2"><span className="mr-auto">{item.name} · {item.error}</span><Button size="sm" variant="outline" disabled={isLoading} aria-label={`删除损坏项目 ${item.name}`} onClick={() => void remove(item.id).then(success => { if (success) void refreshList() })}>删除损坏记录</Button></li>)}</ul></details>}
          {(!project || showImporter) ? <div className="mx-auto max-w-2xl space-y-5">
            <h2 className="text-2xl font-bold">将照片或模型转换为 LEGO 设计</h2>
            <div className="flex gap-3"><Button variant={mode === 'image' && !showImporter ? 'default' : 'outline'} onClick={() => { useProjectStore.getState().setCurrentProject(null); setMode('image') }}>照片马赛克</Button><Button variant={showImporter ? 'default' : 'outline'} onClick={() => setMode('model')}>深度图 / OBJ</Button></div>
            {showImporter ? <VoxelImporter /> : <ImageUploader onImageConfirm={handleImageConfirm} />}
          </div> : <Tabs key={project.id} defaultValue={project.is3D ? '3d' : 'editor'}>
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div><h2 className="text-xl font-semibold">{project.name}</h2><p className="text-sm text-muted-foreground">{project.width} × {project.height} studs{project.is3D ? ` · ${project.layers?.length} 层` : ''}</p></div>
              <TabsList className="h-auto flex-wrap">
                {!project.is3D && <TabsTrigger value="editor">编辑器</TabsTrigger>}
                <TabsTrigger value="3d" disabled={!hasMosaic}>3D 预览</TabsTrigger>
                <TabsTrigger value="parts" disabled={!hasMosaic}>零件清单</TabsTrigger>
                <TabsTrigger value="guide" disabled={!hasMosaic}>搭建指南</TabsTrigger>
                <TabsTrigger value="export" disabled={!hasMosaic}>导出</TabsTrigger>
              </TabsList>
            </div>
            {!project.is3D && <TabsContent value="editor"><MosaicEditor imageUrl={project.originalImage} imageWidth={originalSize?.width ?? project.width} imageHeight={originalSize?.height ?? project.height} /></TabsContent>}
            <TabsContent value="3d"><Viewer3D mosaicData={project.mosaicData} layers={project.layers} width={project.width} height={project.height} /></TabsContent>
            <TabsContent value="parts"><PartList parts={project.partsList} /></TabsContent>
            <TabsContent value="guide"><StepGuide mosaicData={project.mosaicData} layers={project.layers} width={project.width} height={project.height} /></TabsContent>
            <TabsContent value="export"><ExportPanel mosaicData={project.mosaicData} layers={project.layers} parts={project.partsList} projectName={project.name} width={project.width} height={project.height} /></TabsContent>
          </Tabs>}
          {hasMosaic && <p className="text-xs text-muted-foreground">生成结果会自动保存到此浏览器；可通过“保存项目”立即保存。清除浏览器数据会移除本地项目，请同时保留导出文件。</p>}
        </>}
      </main>
    </div>
  )
}
