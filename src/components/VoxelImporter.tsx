'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { useVoxelGenerator } from '@/hooks/useVoxelGenerator'
import { useProjectStore } from '@/stores/projectStore'
import { createImageProject, createModelProject } from '@/lib/project'
import { imagePixels, loadImageFile } from '@/lib/image-file'

export function VoxelImporter() {
  const [kind, setKind] = useState<'obj' | 'depth'>('obj')
  const [obj, setObj] = useState<File | null>(null)
  const [rgb, setRgb] = useState<File | null>(null)
  const [depth, setDepth] = useState<File | null>(null)
  const [width, setWidth] = useState(32)
  const [height, setHeight] = useState(32)
  const [layers, setLayers] = useState(32)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reader = useRef<AbortController | null>(null)
  useEffect(() => () => reader.current?.abort(), [])
  const generator = useVoxelGenerator()
  const busy = reading || generator.isProcessing
  const start = async () => {
    setError(null); setReading(true)
    const controller = new AbortController(); reader.current = controller
    try {
      const options = { width, height, maxLayers: layers, colorMode: 'common' as const }
      if (kind === 'obj') {
        if (!obj || !/\.obj$/i.test(obj.name) || obj.size > 10 * 1024 * 1024 || obj.size === 0) throw new Error('请选择不超过 10MB 的非空 OBJ 文件')
        const content = await obj.text()
        if (controller.signal.aborted) return
        useProjectStore.getState().setCurrentProject(createModelProject(obj.name.replace(/\.obj$/i, '')))
        setReading(false)
        await generator.generateFromObj(content, options)
      } else {
        if (!rgb || !depth) throw new Error('请选择彩色图和对应深度图')
        const [colorImage, depthImage] = await Promise.all([loadImageFile(rgb, controller.signal), loadImageFile(depth, controller.signal)])
        if (colorImage.width !== depthImage.width || colorImage.height !== depthImage.height) throw new Error('彩色图与深度图尺寸必须相同')
        const colorPixels = imagePixels(colorImage), depthPixels = imagePixels(depthImage)
        if (controller.signal.aborted) return
        const project = createImageProject(rgb.name.replace(/\.[^.]+$/, ''), colorImage.dataUrl, width, height)
        useProjectStore.getState().setCurrentProject({ ...project, sourceType: 'depth' })
        setReading(false)
        await generator.generateFromDepthImage(colorPixels.data, depthPixels.data, colorImage.width, colorImage.height, options)
      }
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : '导入失败')
    } finally {
      setReading(false)
    }
  }
  const cancel = () => { reader.current?.abort(); generator.cancel(); setReading(false) }
  const dimension = (value: string, max: number) => Math.min(max, Math.max(1, Math.round(Number(value) || 1)))
  return (
    <Card>
      <CardHeader><CardTitle>导入三维结构</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2"><Button variant={kind === 'obj' ? 'default' : 'outline'} disabled={busy} onClick={() => setKind('obj')}>OBJ 模型</Button><Button variant={kind === 'depth' ? 'default' : 'outline'} disabled={busy} onClick={() => setKind('depth')}>彩色图 + 深度图</Button></div>
        {kind === 'obj' ? <div><Label htmlFor="obj-file">OBJ 文件</Label><Input id="obj-file" type="file" accept=".obj" disabled={busy} onChange={e => setObj(e.target.files?.[0] ?? null)} /><p className="text-sm text-muted-foreground">支持闭合实体和正、负索引多边形。按最大尺寸等比例缩放，不读取材质；默认使用蓝色。最多 20000 个三角面。</p></div> : <>
          <div><Label htmlFor="rgb-file">彩色图</Label><Input id="rgb-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => setRgb(e.target.files?.[0] ?? null)} /></div>
          <div><Label htmlFor="depth-file">深度图</Label><Input id="depth-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => setDepth(e.target.files?.[0] ?? null)} /></div>
          <p className="text-sm text-muted-foreground">两图尺寸须相同。深度图红色通道为高度；0 或透明像素为空，正值至少一层，越亮越高。恒定正值填满所选层数。</p>
        </>}
        <div className="grid grid-cols-3 gap-3">
          <div><Label htmlFor="model-width">最大宽度</Label><Input id="model-width" type="number" min={1} max={128} value={width} disabled={busy} onChange={e => setWidth(dimension(e.target.value, 128))} /></div>
          <div><Label htmlFor="model-depth">最大深度</Label><Input id="model-depth" type="number" min={1} max={128} value={height} disabled={busy} onChange={e => setHeight(dimension(e.target.value, 128))} /></div>
          <div><Label htmlFor="model-layers">最大层数</Label><Input id="model-layers" type="number" min={1} max={64} value={layers} disabled={busy} onChange={e => setLayers(dimension(e.target.value, 64))} /></div>
        </div>
        <p className="text-sm text-muted-foreground">最多 262144 个网格位置。深度图按所选宽、深采样；OBJ 输出实际尺寸可能小于上限。</p>
        {(error || generator.error) && <p role="alert" className="text-destructive">{error || generator.error}</p>}
        {busy && <Progress aria-label="三维生成进度" value={generator.progress} />}
        <div className="flex gap-2"><Button disabled={busy} onClick={() => void start()}>生成三维结构</Button>{busy && <Button variant="outline" onClick={cancel}>取消生成</Button>}</div>
      </CardContent>
    </Card>
  )
}
