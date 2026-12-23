import type { VoxelGrid } from './voxel-grid'

/** Two RGBA images of the same size, sampled to `width` x `height` columns. */
export interface DepthJob {
  kind: 'depth'
  rgb: Uint8Array
  depth: Uint8Array
  imageWidth: number
  imageHeight: number
  width: number
  height: number
  maxLayers: number
  ids: Int32Array
  paletteRgb: Uint8Array
}

/** The part lines of an LDraw file. `ldrawCodes` pairs with `colorIds`, which covers every color in use. */
export interface LDrawJob {
  kind: 'ldraw'
  cells: Int32Array
  width: number
  depth: number
  layers: number
  colorIds: Int32Array
  ldrawCodes: Int32Array
}

export type GridJob =
  | { kind: 'match'; rgba: Uint8Array; width: number; height: number; ids: Int32Array; rgb: Uint8Array }
  | { kind: 'obj'; content: string; width: number; depth: number; maxLayers: number; colorId: number }
  | DepthJob
export type KernelJob = GridJob | LDrawJob

export interface GridResult { kind: 'grid'; grid: VoxelGrid }
export interface ByteResult { kind: 'bytes'; bytes: Uint8Array }
export type KernelResult = GridResult | ByteResult

/** A worker runs one job: it needs one `job` and one `kernel` message, in either order. */
export type WorkerInput = { type: 'job'; job: KernelJob } | { type: 'kernel'; module: WebAssembly.Module }

export type WorkerOutput =
  | { type: 'progress'; progress: number }
  | { type: 'complete'; result: KernelResult }
  | { type: 'error'; error: string }
