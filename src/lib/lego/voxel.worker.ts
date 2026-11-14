import { depthToLayers, voxelizeObjModel } from './voxelizer'
import type { VoxelJob } from './voxel-worker-bridge'

self.onmessage = (event: MessageEvent<VoxelJob>) => {
  try {
    const job = event.data
    const onProgress = (progress: number) => self.postMessage({ type: 'progress', progress })
    let layers: number[][][]
    if (job.type === 'depth') {
      layers = depthToLayers(job.rgbData, job.depthData, job.imageWidth, job.imageHeight, job.width, job.maxLayers, job.colorMode, { targetHeight: job.height, onProgress })
    } else if (job.type === 'obj') {
      layers = voxelizeObjModel(job.content, job.width, job.height, job.maxLayers, job.colorId ?? 1, { onProgress })
    } else throw new Error('无效 3D 计算任务')
    self.postMessage({ type: 'complete', layers })
  } catch (error) {
    self.postMessage({ type: 'error', error: error instanceof Error ? error.message : '3D 生成失败' })
  }
}
