// 马赛克图片导出工具
// 在客户端 Canvas 完成，不涉及后端

import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from '@/lib/lego/colors'
import { getDesignLayers, getMatrixSize } from './design'

export function getTopView(layers: number[][][]): number[][] {
  const source = getDesignLayers([], layers)
  const { width, height } = getMatrixSize(source[0])
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
    for (let index = source.length - 1; index >= 0; index--) {
      if (source[index][y][x] >= 0) return source[index][y][x]
    }
    return -1
  }))
}

/**
 * 将单层设计渲染为 Canvas
 */
export function renderMosaicToCanvas(
  grid: VoxelGrid,
  studSize: number = 20,
  showGrid: boolean = false,
  showStuds: boolean = false
): HTMLCanvasElement {
  inspectGrid(grid, { allowHoles: true })
  const { width: cols, depth: rows, cells } = grid
  if (!Number.isFinite(studSize) || studSize < 1 || cols * rows * studSize * studSize > 32_000_000) {
    throw new Error('导出图片过大，请降低每格像素')
  }

  const canvas = document.createElement('canvas')
  canvas.width = cols * studSize
  canvas.height = rows * studSize

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 上下文')

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const colorId = cells[y * cols + x]
      const color = getColorById(colorId)
      if (!color) continue

      ctx.fillStyle = color.hex
      ctx.fillRect(x * studSize, y * studSize, studSize, studSize)

      if (showGrid) {
        ctx.strokeStyle = 'rgba(0,0,0,0.15)'
        ctx.lineWidth = 0.5
        ctx.strokeRect(x * studSize, y * studSize, studSize, studSize)
      }

      if (showStuds && studSize >= 8) {
        const cx = x * studSize + studSize / 2
        const cy = y * studSize + studSize / 2
        const r = studSize * 0.25

        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255,255,255,0.3)'
        ctx.fill()

        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(0,0,0,0.2)'
        ctx.lineWidth = 0.8
        ctx.stroke()
      }
    }
  }

  return canvas
}

/**
 * 导出马赛克为 PNG 文件
 */
export function exportMosaicAsPng(
  grid: VoxelGrid,
  filename: string = 'mosaic.png',
  studSize: number = 20,
  showGrid: boolean = false
): void {
  const canvas = renderMosaicToCanvas(grid, studSize, showGrid, false)
  const url = canvas.toDataURL('image/png')
  triggerDownload(url, filename)
}

/**
 * 导出零件清单为 CSV
 */
export function exportPartsListAsCsv(
  parts: { colorName: string; partNum: string; partName: string; quantity: number }[],
  filename: string = 'parts-list.csv'
): void {
  const csv = buildPartsCsv(parts)
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  triggerDownload(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function buildPartsCsv(parts: { colorName: string; partNum: string; partName: string; quantity: number }[]): string {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`
  return ['颜色,零件编号,零件名称,数量', ...parts.map(part =>
    [escape(part.colorName), escape(part.partNum), escape(part.partName), part.quantity].join(',')
  )].join('\r\n')
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}
