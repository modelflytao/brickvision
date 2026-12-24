import { getAllColors, getColorById, LEGACY_COLOR_CODES } from '@/lib/lego/colors'
import { runByteJob } from '@/lib/compute/compute-client'
import type { LDrawJob } from '@/lib/compute/protocol'
import { inspectGrid, type VoxelGrid } from '@/lib/compute/voxel-grid'

// Compatibility exports derive from the palette, which owns color identities.
export const LDRAW_COLOR_MAP: Record<number, number> = {
  ...Object.fromEntries(getAllColors().map(color => [color.id, color.ldrawCode])),
  ...LEGACY_COLOR_CODES,
}
export const LDRAW_TO_BRICKVISION: Record<number, number> = Object.fromEntries(
  Object.entries(LDRAW_COLOR_MAP).reverse().map(([id, code]) => [code, Number(id)])
)

export function ldrawJob(grid: VoxelGrid): { job: LDrawJob; parts: number } {
  const { width, depth, layers, cells } = grid
  const { counts, occupied } = inspectGrid(grid, { allowHoles: true })
  const colorIds = Int32Array.from(counts.keys())
  const ldrawCodes = colorIds.map(id => {
    const code = getColorById(id)?.ldrawCode
    if (code === undefined) throw new Error(`颜色 ${id} 缺少 LDraw 映射`)
    return code
  })
  return { job: { kind: 'ldraw', cells, width, depth, layers, colorIds, ldrawCodes }, parts: occupied }
}

/** The pieces of the finished file around the part lines written by the kernel. */
export function ldrawFile({ width, depth, layers }: LDrawJob, parts: number, projectName: string, lines: Uint8Array<ArrayBuffer>) {
  const name = projectName.replace(/[\r\n]/g, ' ')
  const header = [
    `0 ${name}`, `0 Name: ${name}.ldr`, '0 Author: BrickVision',
    '0 !LDRAW_ORG Unofficial_Model',
    '0 !LICENSE Redistributable under CCAL version 2.0 : see CAreadme.txt', '',
    `0 // Size: ${width}x${depth} studs`, `0 // Layers: ${layers}`,
    `0 // Total parts: ${parts}`, '', '',
  ]
  return [header.join('\r\n'), lines, '\r\n\r\n0 // End of file']
}

export async function buildLDraw(grid: VoxelGrid, projectName: string, { signal }: { signal?: AbortSignal } = {}): Promise<Blob> {
  const { job, parts } = ldrawJob(grid)
  // The cells are copied, not transferred: the page keeps using them.
  const lines = await runByteJob(job, [], { signal, cancelMessage: '导出已取消', timeoutMessage: 'LDraw 导出超时，请重试' })
  return new Blob(ldrawFile(job, parts, projectName, lines), { type: 'text/plain;charset=utf-8' })
}

export async function downloadLDraw(grid: VoxelGrid, filename: string, options: { signal?: AbortSignal } = {}): Promise<void> {
  const url = URL.createObjectURL(await buildLDraw(grid, filename, options))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${filename}.ldr`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
