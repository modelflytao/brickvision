/* tslint:disable */
/* eslint-disable */

/**
 * The depth range of an image pair, collected piece by piece so that large images never have
 * to fit into kernel memory.
 */
export class DepthRange {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    /**
     * Returns true once further pixels cannot change the range.
     */
    scan(rgb: Uint8Array | number[], depth: Uint8Array | number[]): boolean;
}

/**
 * A voxel grid handed to JavaScript. `take_cells` moves the cells out, so call it once.
 */
export class KernelGrid {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    take_cells(): Int32Array;
    readonly depth: number;
    readonly layers: number;
    readonly width: number;
}

export function depth_to_voxels(rgb: Uint8Array | number[], depth: Uint8Array | number[], width: number, rows: number, layers: number, range: DepthRange, ids: Int32Array | number[], palette_rgb: Uint8Array | number[], progress: Function): KernelGrid;

/**
 * The part lines of an LDraw file; the caller adds the header and footer.
 */
export function export_ldraw(cells: Int32Array | number[], width: number, depth: number, layers: number, color_ids: Int32Array | number[], ldraw_codes: Int32Array | number[]): Uint8Array;

export function match_pixels(rgba: Uint8Array | number[], width: number, height: number, ids: Int32Array | number[], rgb: Uint8Array | number[], progress: Function): Int32Array;

export function obj_to_voxels(text: string, max_width: number, max_depth: number, max_layers: number, color_id: number, progress: Function): KernelGrid;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_depthrange_free: (a: number, b: number) => void;
    readonly __wbg_get_kernelgrid_depth: (a: number) => number;
    readonly __wbg_get_kernelgrid_layers: (a: number) => number;
    readonly __wbg_get_kernelgrid_width: (a: number) => number;
    readonly __wbg_kernelgrid_free: (a: number, b: number) => void;
    readonly depth_to_voxels: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: any) => [number, number, number];
    readonly depthrange_new: () => number;
    readonly depthrange_scan: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly export_ldraw: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly kernelgrid_take_cells: (a: number) => [number, number];
    readonly match_pixels: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: any) => [number, number, number, number];
    readonly obj_to_voxels: (a: number, b: number, c: number, d: number, e: number, f: number, g: any) => [number, number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
