'use client'

import { useState } from 'react'
import { Boxes, Download, FileImage, FileText, FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { exportMosaicAsPng, exportPartsListAsCsv } from '@/lib/export/image'
import { downloadLDrawFile } from '@/lib/export/ldraw'
import { exportToPdf } from '@/lib/export/pdf'
import type { PartListItem } from '@/types'

interface ExportPanelProps {
  mosaicData: number[][] | null
  parts: PartListItem[]
  projectName?: string
  width?: number
  height?: number
}

export function ExportPanel({ mosaicData, parts, projectName = 'mosaic', width, height }: ExportPanelProps) {
  const [studSize, setStudSize] = useState<string>('20')
  const [showGrid, setShowGrid] = useState(false)

  const handleExportPng = () => {
    if (!mosaicData) return
    exportMosaicAsPng(mosaicData, `${projectName}.png`, Number(studSize), showGrid)
  }

  const handleExportCsv = () => {
    if (parts.length === 0) return
    exportPartsListAsCsv(parts, `${projectName}-parts.csv`)
  }

  const handleExportLDraw = () => {
    if (!mosaicData || mosaicData.length === 0) return
    downloadLDrawFile(mosaicData, projectName)
  }

  const handleExportPdf = () => {
    if (!mosaicData || mosaicData.length === 0) return
    if (!width || !height) return
    exportToPdf({
      mosaicData,
      partsList: parts,
      projectName,
      width,
      height,
    })
  }

  const disabled = !mosaicData

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="h-5 w-5" />
          导出
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* PNG 导出选项 */}
        <div className="space-y-3">
          <p className="text-sm font-medium">导出图片 (PNG)</p>

          <div className="flex items-center gap-3">
            <div className="flex-1 space-y-1">
              <Label className="text-xs text-muted-foreground">每格像素</Label>
              <Select value={studSize} onValueChange={setStudSize}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10px（小图）</SelectItem>
                  <SelectItem value="20">20px（标准）</SelectItem>
                  <SelectItem value="40">40px（高清）</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                id="showGrid"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
                className="h-4 w-4"
              />
              <Label htmlFor="showGrid" className="cursor-pointer text-sm">
                显示网格
              </Label>
            </div>
          </div>

          <Button
            onClick={handleExportPng}
            disabled={disabled}
            className="w-full"
            variant="outline"
          >
            <FileImage className="mr-2 h-4 w-4" />
            下载 PNG
          </Button>
        </div>

        {/* CSV 导出 */}
        <div className="space-y-3">
          <p className="text-sm font-medium">导出零件清单 (CSV)</p>
          <Button
            onClick={handleExportCsv}
            disabled={disabled || parts.length === 0}
            className="w-full"
            variant="outline"
          >
            <FileText className="mr-2 h-4 w-4" />
            下载零件清单
          </Button>
        </div>

        {/* LDraw 导出 */}
        <div className="space-y-3">
          <p className="text-sm font-medium">导出 3D 文件 (LDraw)</p>
          <p className="text-xs text-muted-foreground">
            可用 BrickLink Studio、LDraw Studio 等软件打开
          </p>
          <Button
            onClick={handleExportLDraw}
            disabled={disabled}
            className="w-full"
            variant="outline"
          >
            <Boxes className="mr-2 h-4 w-4" />
            下载 LDraw 文件 (.ldr)
          </Button>
        </div>

        {/* PDF 导出 */}
        <div className="space-y-3">
          <p className="text-sm font-medium">导出搭建指南 (PDF)</p>
          <p className="text-xs text-muted-foreground">
            包含分步搭建说明和零件清单
          </p>
          <Button
            onClick={handleExportPdf}
            disabled={disabled}
            className="w-full"
            variant="outline"
          >
            <FileDown className="mr-2 h-4 w-4" />
            下载 PDF 指南
          </Button>
        </div>

        {disabled && (
          <p className="text-center text-xs text-muted-foreground">生成马赛克后可导出</p>
        )}
      </CardContent>
    </Card>
  )
}
