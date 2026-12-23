import { runKernelJob } from '@/lib/compute/compute-client'
import { integerWithin, validateSize, VOXEL_LIMITS } from '@/lib/compute/limits'
import { packPalette } from '@/lib/compute/palette'
import type { KernelJob } from '@/lib/compute/protocol'
import { inspectGrid, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { getColorById } from './colors'

interface VoxelJobOptions {
  width: number
  height: number
  maxLayers: number
  colorMode: 'precise' | 'common'
}
export type VoxelJob = VoxelJobOptions & (
  | { type: 'obj'; content: string; colorId?: number }
  | { type: 'depth'; rgbData: Uint8ClampedArray; depthData: Uint8ClampedArray; imageWidth: number; imageHeight: number }
)
export interface VoxelWorkerOptions {
  signal?: AbortSignal
  onProgress?: (progress: number) => void
  timeoutMs?: number
}
export interface VoxelResult {
  grid: VoxelGrid
  summary: GridSummary
}

type ObjJob = Extract<VoxelJob, { type: 'obj' }>
type DepthJob = Extract<VoxelJob, { type: 'depth' }>

const CANCEL_MESSAGE = '生成已取消'
const TIMEOUT_MESSAGE = '3D 计算超时，请降低尺寸或简化模型'

async function run(job: KernelJob, transfer: Transferable[], options: VoxelWorkerOptions): Promise<VoxelResult> {
  const { grid } = await runKernelJob(job, transfer, { ...options, cancelMessage: CANCEL_MESSAGE, timeoutMessage: TIMEOUT_MESSAGE })
  return { grid, summary: inspectGrid(grid, { allowHoles: true }) }
}

function generateFromObj({ content, width, height, maxLayers, colorId = 1 }: ObjJob, options: VoxelWorkerOptions): Promise<VoxelResult> {
  validateSize(width, height, maxLayers)
  if (!getColorById(colorId)) throw new Error('无效 LEGO 颜色')
  if (content.length === 0 || content.length > VOXEL_LIMITS.objBytes) throw new Error('OBJ 文件为空或超过 8 MB')
  return run({ kind: 'obj', content, width, depth: height, maxLayers, colorId }, [], options)
}

function generateFromDepth({ rgbData, depthData, imageWidth, imageHeight, width, height, maxLayers, colorMode }: DepthJob, options: VoxelWorkerOptions): Promise<VoxelResult> {
  integerWithin(imageWidth, 8192, '原图宽度')
  integerWithin(imageHeight, 8192, '原图高度')
  if (imageWidth * imageHeight > 16_777_216) throw new Error('输入图片不能超过 1600 万像素')
  if (rgbData.length !== imageWidth * imageHeight * 4 || depthData.length !== rgbData.length) throw new Error('RGB 图与深度图必须具有相同尺寸和完整 RGBA 数据')
  validateSize(width, height, maxLayers)
  // Transfer copies, preserving the caller's images.
  const rgb = new Uint8Array(rgbData), depth = new Uint8Array(depthData)
  const { ids, rgb: paletteRgb } = packPalette(colorMode)
  return run({ kind: 'depth', rgb, depth, imageWidth, imageHeight, width, height, maxLayers, ids, paletteRgb }, [rgb.buffer, depth.buffer], options)
}

export async function generateVoxelAsync(job: VoxelJob, options: VoxelWorkerOptions = {}): Promise<VoxelResult> {
  if (options.signal?.aborted) throw new DOMException(CANCEL_MESSAGE, 'AbortError')
  const { timeoutMs = 30_000 } = options
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120_000) throw new Error('无效计算超时')
  if (typeof Worker === 'undefined') throw new Error('浏览器不支持 Web Worker，无法生成 3D 模型')
  return job.type === 'obj' ? generateFromObj(job, options) : generateFromDepth(job, options)
}
