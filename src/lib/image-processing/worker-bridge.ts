import { runKernelJob } from '@/lib/compute/compute-client'
import { packPalette } from '@/lib/compute/palette'
import { inspectGrid, type GridSummary, type VoxelGrid } from '@/lib/compute/voxel-grid'
import { assertDimensions } from '@/lib/project'

/** Photos have a fallback, so a stalled kernel download must not hold them up for long. */
const KERNEL_TIMEOUT_MS = 3000

interface WorkerGenerateOptions {
  imageData: ImageData
  useCommonColors: boolean
  onProgress?: (progress: number) => void
  signal?: AbortSignal
  timeoutMs?: number
}

export async function generateMosaicAsync({ imageData, useCommonColors, ...options }: WorkerGenerateOptions): Promise<{ grid: VoxelGrid; summary: GridSummary }> {
  const { width, height } = imageData
  assertDimensions(width, height)
  // Transfer a copy, preserving the caller's pixels for a synchronous fallback.
  const rgba = new Uint8Array(imageData.data)
  const { grid } = await runKernelJob(
    { kind: 'match', rgba, width, height, ...packPalette(useCommonColors ? 'common' : 'precise') },
    [rgba.buffer],
    { ...options, kernelTimeoutMs: KERNEL_TIMEOUT_MS, cancelMessage: '处理已取消', timeoutMessage: '图像处理超时' },
  )
  if (grid.width !== width || grid.depth !== height || grid.layers !== 1) throw new Error('Worker 返回的尺寸不一致')
  return { grid, summary: inspectGrid(grid, { allowHoles: false }) }
}
