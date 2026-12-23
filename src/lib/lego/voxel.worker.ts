import { depthToLayers } from './voxelizer'
import type { VoxelJob } from './voxel-worker-bridge'

self.onmessage = (event: MessageEvent<Extract<VoxelJob, { type: 'depth' }>>) => {
  try {
    const job = event.data
    const layers = depthToLayers(job.rgbData, job.depthData, job.imageWidth, job.imageHeight, job.width, job.maxLayers, job.colorMode, {
      targetHeight: job.height, onProgress: progress => self.postMessage({ type: 'progress', progress }),
    })
    self.postMessage({ type: 'complete', layers })
  } catch (error) {
    self.postMessage({ type: 'error', error: error instanceof Error ? error.message : '3D 生成失败' })
  }
}
