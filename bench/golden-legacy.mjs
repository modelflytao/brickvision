// Runs the golden inputs on the nested-array implementation (commit 46f5342).
import { matchPixels } from '@/lib/image-processing/match-core'
import { getAllColors, getCommonColors } from '@/lib/lego/colors'
import { depthToLayers, voxelizeObjModel } from '@/lib/lego/voxelizer'
import { exportLayersToLDraw } from '@/lib/export/ldraw'
import { buildPartsCsv } from '@/lib/export/image'
import { getDesignParts } from '@/lib/export/design'
import { buildPdfDocument } from '@/lib/export/pdf'

const toGrid = layers => ({ width: layers[0][0].length, depth: layers[0].length, layers: layers.length, cells: Int32Array.from(layers.flat(2)) })

export const legacyAdapter = {
  match: (data, width, height, mode) => toGrid([matchPixels({ data, width, height }, mode === 'common' ? getCommonColors() : getAllColors())]),
  depth: (rgb, depth, imageWidth, imageHeight, { width, height, layers, mode }) => toGrid(depthToLayers(rgb, depth, imageWidth, imageHeight, width, layers, mode, { targetHeight: height })),
  obj: (text, width, depth, layers, colorId) => toGrid(voxelizeObjModel(text, width, depth, layers, colorId)),
  ldraw: (layers, _is3D, name) => exportLayersToLDraw(layers, name),
  csv: layers => buildPartsCsv(getDesignParts(layers)),
  pdf: (layers, is3D, partsPerStep) => {
    const options = { mosaicData: layers[0], layers: is3D ? layers : undefined, projectName: 'golden', partsPerStep }
    return buildPdfDocument(options).internal.pages.flat().join('\n')
  },
}
