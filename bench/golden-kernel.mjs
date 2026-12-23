// Runs the golden inputs on the current implementation. The caller initializes the kernel first.
import { executeJob } from '@/lib/compute/execute-job'
import { packPalette } from '@/lib/compute/palette'
import { gridFromLayers, inspectGrid } from '@/lib/compute/voxel-grid'
import { getDesignParts } from '@/lib/export/design'
import { buildPartsCsv } from '@/lib/export/image'
import { ldrawFile, ldrawJob } from '@/lib/export/ldraw'
import { buildPdfDocument } from '@/lib/export/pdf'

const bytes = data => new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
const run = job => executeJob(job, () => {}).grid

export const kernelAdapter = {
  match: (data, width, height, mode) => run({ kind: 'match', rgba: bytes(data), width, height, ...packPalette(mode) }),
  depth: (rgb, depth, imageWidth, imageHeight, { width, height, layers, mode }) => {
    const { ids, rgb: paletteRgb } = packPalette(mode)
    return run({ kind: 'depth', rgb: bytes(rgb), depth: bytes(depth), imageWidth, imageHeight, width, height, maxLayers: layers, ids, paletteRgb })
  },
  obj: (content, width, depth, maxLayers, colorId) => run({ kind: 'obj', content, width, depth, maxLayers, colorId }),
  ldraw: (layers, _is3D, name) => {
    const { job, parts } = ldrawJob(gridFromLayers(layers))
    return Buffer.concat(ldrawFile(job, parts, name, executeJob(job, () => {}).bytes).map(part => Buffer.from(part)))
  },
  csv: layers => buildPartsCsv(getDesignParts(inspectGrid(gridFromLayers(layers), { allowHoles: true }))),
  pdf: (layers, is3D, partsPerStep) =>
    buildPdfDocument({ grid: gridFromLayers(layers), is3D, projectName: 'golden', partsPerStep }).internal.pages.flat().join('\n'),
}
