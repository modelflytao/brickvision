import type { VoxelGrid } from './voxel-grid'

export type KernelJob =
  | { kind: 'match'; rgba: Uint8Array; width: number; height: number; ids: Int32Array; rgb: Uint8Array }
  | { kind: 'obj'; content: string; width: number; depth: number; maxLayers: number; colorId: number }

export type KernelResult = { kind: 'grid'; grid: VoxelGrid }

/** A worker runs one job: it needs one `job` and one `kernel` message, in either order. */
export type WorkerInput = { type: 'job'; job: KernelJob } | { type: 'kernel'; module: WebAssembly.Module }

export type WorkerOutput =
  | { type: 'progress'; progress: number }
  | { type: 'complete'; result: KernelResult }
  | { type: 'error'; error: string }
