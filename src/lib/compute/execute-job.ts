import { match_pixels, obj_to_voxels, type KernelGrid } from '@/wasm/brickvision'
import { kernelErrorMessage } from './kernel-errors'
import type { KernelJob, KernelResult } from './protocol'

function takeGrid(source: KernelGrid): KernelResult {
  const { width, depth, layers } = source
  return { kind: 'grid', grid: { width, depth, layers, cells: source.take_cells() } }
}

function dispatch(job: KernelJob, onProgress: (progress: number) => void): KernelResult {
  switch (job.kind) {
    case 'match':
      return { kind: 'grid', grid: { width: job.width, depth: job.height, layers: 1, cells: match_pixels(job.rgba, job.width, job.height, job.ids, job.rgb, onProgress) } }
    case 'obj':
      return takeGrid(obj_to_voxels(job.content, job.width, job.depth, job.maxLayers, job.colorId, onProgress))
  }
}

/** Run one job on the initialized kernel. Failures carry the wording shown to the user. */
export function executeJob(job: KernelJob, onProgress: (progress: number) => void): KernelResult {
  try {
    return dispatch(job, onProgress)
  } catch (cause) {
    throw new Error(kernelErrorMessage(typeof cause === 'number' ? cause : 0), { cause })
  }
}
