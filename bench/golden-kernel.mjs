// Runs the golden inputs on the current implementation. The caller initializes the kernel first.
import { executeJob } from '@/lib/compute/execute-job'
import { packPalette } from '@/lib/compute/palette'
import { gridFromLayers, inspectGrid } from '@/lib/compute/voxel-grid'
import { getDesignParts } from '@/lib/export/design'
import { buildPartsCsv } from '@/lib/export/image'

const bytes = data => new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
const run = job => executeJob(job, () => {}).grid

export const kernelAdapter = {
  match: (data, width, height, mode) => run({ kind: 'match', rgba: bytes(data), width, height, ...packPalette(mode) }),
  depth: (rgb, depth, imageWidth, imageHeight, { width, height, layers, mode }) => {
    const { ids, rgb: paletteRgb } = packPalette(mode)
    return run({ kind: 'depth', rgb: bytes(rgb), depth: bytes(depth), imageWidth, imageHeight, width, height, maxLayers: layers, ids, paletteRgb })
  },
  obj: (content, width, depth, maxLayers, colorId) => run({ kind: 'obj', content, width, depth, maxLayers, colorId }),
  csv: layers => buildPartsCsv(getDesignParts(inspectGrid(gridFromLayers(layers), { allowHoles: true }))),
}
