'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, Download, FileImage, FileText, FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { exportMosaicAsPng, exportPartsListAsCsv } from '@/lib/export/image'
import { downloadLDraw } from '@/lib/export/ldraw'
import { getDesignParts } from '@/lib/export/design'
import { inspectGrid, topView, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { DEFAULT_PDF_PARTS_PER_STEP, estimatePdfPages, MAX_PDF_PAGES } from '@/lib/export/pdf-plan'

interface ExportPanelProps {
  grid: VoxelGrid | null
  is3D: boolean
  projectName?: string
}

export function ExportPanel({ grid, is3D, projectName = 'mosaic' }: ExportPanelProps) {
  const [studSize, setStudSize] = useState('20')
  const [showGrid, setShowGrid] = useState(false)
  const [partsPerStep, setPartsPerStep] = useState(DEFAULT_PDF_PARTS_PER_STEP)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState<'ldraw' | 'pdf' | null>(null)
  const controller = useRef<AbortController | null>(null)
  const cancelExport = () => controller.current?.abort()
  // An export belongs to the design it started with; closing that design or the panel ends it.
  useEffect(() => () => controller.current?.abort(), [grid])
  const design = useMemo(() => {
    const empty = { parts: [], preview: null, error: null }
    if (!grid) return empty
    try {
      return { parts: getDesignParts(inspectGrid(grid, { allowHoles: is3D })), preview: topView(grid), error: null }
    } catch (cause) {
      return { ...empty, error: cause instanceof Error ? cause.message : '设计数据无效' }
    }
  }, [grid, is3D])
  const pdfOptions = useMemo(() => grid && { grid, is3D, projectName, partsPerStep }, [grid, is3D, projectName, partsPerStep])
  const pages = useMemo(() => {
    if (!pdfOptions || !design.parts.length) return 0
    return estimatePdfPages(pdfOptions)
  }, [pdfOptions, design.parts.length])
  const disabled = design.parts.length === 0 || exporting !== null
  const runExport = (action: () => void) => {
    setError(null)
    try { action() } catch (cause) { setError(cause instanceof Error ? cause.message : '导出失败') }
  }
  const runAsyncExport = async (kind: 'ldraw' | 'pdf', action: (signal: AbortSignal) => Promise<void>) => {
    const { signal } = controller.current = new AbortController()
    setError(null)
    setExporting(kind)
    try {
      await action(signal)
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : `${kind === 'pdf' ? 'PDF' : 'LDraw'} 导出失败`)
    } finally {
      setExporting(null)
    }
  }
  const handleExportLDraw = () => runAsyncExport('ldraw', async signal => { if (grid) await downloadLDraw(grid, projectName, { signal }) })
  const handleExportPdf = () => runAsyncExport('pdf', async signal => {
    const { exportToPdf } = await import('@/lib/export/pdf')
    if (pdfOptions && !signal.aborted) exportToPdf(pdfOptions)
  })
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Download className="h-5 w-5" />导出</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {(error || design.error) && <p role="alert" className="text-sm text-destructive">{error || design.error}</p>}
        <div className="space-y-3">
          <p className="text-sm font-medium">导出图片 (PNG)</p>
          {is3D && <p className="text-xs text-muted-foreground">PNG 仅导出最上方可见积木的俯视图；完整层级请使用 LDraw 或 PDF。</p>}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="export-pixels">每格像素</Label>
              <Select value={studSize} onValueChange={setStudSize}>
                <SelectTrigger id="export-pixels"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="10">10px（小图）</SelectItem><SelectItem value="20">20px（标准）</SelectItem><SelectItem value="40">40px（高清）</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pb-2"><input id="export-grid" type="checkbox" checked={showGrid} onChange={event => setShowGrid(event.target.checked)} /><Label htmlFor="export-grid">显示网格</Label></div>
          </div>
          <Button variant="outline" className="w-full" disabled={disabled} onClick={() => runExport(() => { if (design.preview) exportMosaicAsPng(design.preview, `${projectName}${is3D ? '-top-view' : ''}.png`, Number(studSize), showGrid) })}><FileImage className="mr-2 h-4 w-4" />下载 PNG</Button>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-medium">导出零件清单 (CSV)</p>
          <p className="text-xs text-muted-foreground">按实际设计统计全部层的颜色与数量。</p>
          <Button variant="outline" className="w-full" disabled={disabled} onClick={() => runExport(() => exportPartsListAsCsv(design.parts, `${projectName}-parts.csv`))}><FileText className="mr-2 h-4 w-4" />下载零件清单</Button>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-medium">导出完整模型 (LDraw)</p>
          <p className="text-xs text-muted-foreground">可用 BrickLink Studio 等兼容软件打开。</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" disabled={disabled} onClick={handleExportLDraw}><Boxes className="mr-2 h-4 w-4" />{exporting === 'ldraw' ? '正在生成 LDraw…' : '下载 LDraw 文件 (.ldr)'}</Button>
            {exporting === 'ldraw' && <Button variant="outline" onClick={cancelExport}>取消导出</Button>}
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-medium">导出搭建指南 (PDF)</p>
          <Label htmlFor="pdf-step-size">每步零件数</Label>
          <Select value={String(partsPerStep)} onValueChange={value => setPartsPerStep(Number(value))}>
            <SelectTrigger id="pdf-step-size"><SelectValue /></SelectTrigger>
            <SelectContent>{[64, 128, 256, 512, 1024].map(size => <SelectItem key={size} value={String(size)}>{size} 件</SelectItem>)}</SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">预计 {pages} 页，上限 {MAX_PDF_PAGES} 页。包含完整分层说明、行列坐标与零件清单。</p>
          <p className="text-xs text-muted-foreground">PDF 使用兼容的英文正文；中文项目标题以 BrickVision Mosaic 显示，下载文件名保留原名。</p>
          {pages > MAX_PDF_PAGES && <p role="alert" className="text-sm text-destructive">页数超过上限，请增加每步零件数。</p>}
          <Button variant="outline" className="w-full" disabled={disabled || pages > MAX_PDF_PAGES} onClick={handleExportPdf}><FileDown className="mr-2 h-4 w-4" />{exporting === 'pdf' ? '正在生成 PDF…' : '下载 PDF 指南'}</Button>
        </div>
        {!design.parts.length && <p className="text-center text-xs text-muted-foreground">生成马赛克后可导出</p>}
      </CardContent>
    </Card>
  )
}
