import { depth_to_voxels, DepthRange, match_pixels, obj_to_voxels, type KernelGrid } from '@/wasm/brickvision'
import { kernelErrorMessage } from './kernel-errors'
import type { DepthJob, KernelJob, KernelResult } from './protocol'

function takeGrid(source: KernelGrid): KernelResult {
  const { width, depth, layers } = source
  return { kind: 'grid', grid: { width, depth, layers, cells: source.take_cells() } }
}

/** Bytes per scan step: small enough for the processor cache, a multiple of the pixel size. */
const SCAN_BYTES = 128 * 1024

/** The RGBA pixel at the center of every target cell. */
function sampleImage(image: Uint8Array, { imageWidth, imageHeight, width, height }: DepthJob): Uint8Array {
  const samples = new Uint8Array(width * height * 4)
  let offset = 0
  for (let z = 0; z < height; z++) {
    const sourceZ = Math.min(imageHeight - 1, Math.floor((z + 0.5) * imageHeight / height))
    for (let x = 0; x < width; x++) {
      const sourceX = Math.min(imageWidth - 1, Math.floor((x + 0.5) * imageWidth / width))
      const source = (sourceZ * imageWidth + sourceX) * 4
      for (let channel = 0; channel < 4; channel++) samples[offset++] = image[source + channel]
    }
  }
  return samples
}

function depthToVoxels(job: DepthJob, onProgress: (progress: number) => void): KernelResult {
  const { rgb, depth, width, height, maxLayers, ids, paletteRgb } = job
  const range = new DepthRange()
  try {
    for (let start = 0; start < depth.length; start += SCAN_BYTES) {
      if (range.scan(rgb.subarray(start, start + SCAN_BYTES), depth.subarray(start, start + SCAN_BYTES))) break
    }
    onProgress(5)
    return takeGrid(depth_to_voxels(sampleImage(rgb, job), sampleImage(depth, job), width, height, maxLayers, range, ids, paletteRgb, onProgress))
  } finally {
    range.free()
  }
}

function dispatch(job: KernelJob, onProgress: (progress: number) => void): KernelResult {
  switch (job.kind) {
    case 'match':
      return { kind: 'grid', grid: { width: job.width, depth: job.height, layers: 1, cells: match_pixels(job.rgba, job.width, job.height, job.ids, job.rgb, onProgress) } }
    case 'obj':
      return takeGrid(obj_to_voxels(job.content, job.width, job.depth, job.maxLayers, job.colorId, onProgress))
    case 'depth':
      return depthToVoxels(job, onProgress)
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
