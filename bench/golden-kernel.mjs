// Runs the golden inputs directly on the Rust kernel. The caller initializes the module first.
import { match_pixels, obj_to_voxels } from '@/wasm/brickvision'
import { getAllColors, getCommonColors } from '@/lib/lego/colors'
import { kernelErrorMessage } from '@/lib/compute/kernel-errors'

export function packPalette(colors) {
  return {
    ids: Int32Array.from(colors, color => color.id),
    rgb: Uint8Array.from(colors.flatMap(({ hex }) => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16)))),
  }
}

const bytes = data => new Uint8Array(data.buffer, data.byteOffset, data.byteLength)

/** The kernel throws numeric codes; the application shows their wording. */
function call(run) {
  try { return run() } catch (error) {
    throw typeof error === 'number' ? new Error(kernelErrorMessage(error)) : error
  }
}

function takeGrid(grid) {
  const { width, depth, layers } = grid
  return { width, depth, layers, cells: grid.take_cells() }
}

export const kernelAdapter = {
  obj: (text, width, depth, layers, colorId) => takeGrid(call(() => obj_to_voxels(text, width, depth, layers, colorId, () => {}))),
  match: (data, width, height, mode) => {
    const { ids, rgb } = packPalette(mode === 'common' ? getCommonColors() : getAllColors())
    return { width, depth: height, layers: 1, cells: call(() => match_pixels(bytes(data), width, height, ids, rgb, () => {})) }
  },
}
