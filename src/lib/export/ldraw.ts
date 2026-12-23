import { getAllColors, getColorById, LEGACY_COLOR_CODES } from '@/lib/lego/colors'
import { gridFromLayers, inspectGrid } from '@/lib/compute/voxel-grid'
import { getDesignLayers, getMatrixSize } from './design'

// Compatibility exports derive from the palette, which owns color identities.
export const LDRAW_COLOR_MAP: Record<number, number> = {
  ...Object.fromEntries(getAllColors().map(color => [color.id, color.ldrawCode])),
  ...LEGACY_COLOR_CODES,
}
export const LDRAW_TO_BRICKVISION: Record<number, number> = Object.fromEntries(
  Object.entries(LDRAW_COLOR_MAP).reverse().map(([id, code]) => [code, Number(id)])
)

export function exportLayersToLDraw(layers: number[][][], projectName = 'mosaic'): string {
  const source = getDesignLayers([], layers)
  const { width, height } = getMatrixSize(source[0])
  const name = projectName.replace(/[\r\n]/g, ' ')
  const total = inspectGrid(gridFromLayers(source), { allowHoles: true }).occupied
  const lines = [
    `0 ${name}`, `0 Name: ${name}.ldr`, '0 Author: BrickVision',
    '0 !LDRAW_ORG Unofficial_Model',
    '0 !LICENSE Redistributable under CCAL version 2.0 : see CAreadme.txt', '',
    `0 // Size: ${width}x${height} studs`, `0 // Layers: ${source.length}`,
    `0 // Total parts: ${total}`, '',
  ]
  source.forEach((layer, layerIndex) => {
    layer.forEach((row, y) => row.forEach((colorId, x) => {
      if (colorId < 0) return
      const code = getColorById(colorId)?.ldrawCode
      if (code === undefined) throw new Error(`颜色 ${colorId} 缺少 LDraw 映射`)
      lines.push(`1 ${code} ${x * 20} ${-layerIndex * 8} ${y * 20} 1 0 0 0 1 0 0 0 1 3024.dat`)
    }))
    if (layerIndex < source.length - 1) lines.push('0 STEP')
  })
  lines.push('', '0 // End of file')
  return lines.join('\r\n')
}

export function exportToLDraw(mosaicData: number[][], projectName = 'mosaic'): string {
  return exportLayersToLDraw([mosaicData], projectName)
}

export function downloadLDrawFile(mosaicData: number[][], filename = 'mosaic', layers?: number[][][] | null): void {
  const content = layers?.length ? exportLayersToLDraw(layers, filename) : exportToLDraw(mosaicData, filename)
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${filename}.ldr`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
