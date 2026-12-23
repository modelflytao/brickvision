// Benchmarks for the nested-array implementation (commit 46f5342).
import { matchPixels } from '@/lib/image-processing/match-core'
import { getAllColors } from '@/lib/lego/colors'
import { depthToLayers, voxelizeObjModel } from '@/lib/lego/voxelizer'
import { buildPartsListFromLayers, projectLayersToMosaic, validateLayers } from '@/lib/project'
import { generateBuildSteps3D } from '@/lib/lego/step-builder'
import { exportLayersToLDraw } from '@/lib/export/ldraw'
import { useProjectStore } from '@/stores/projectStore'
import { midtoneRgba, noiseRgba, sphereObj } from '../tests/fixtures/kernel-inputs.mjs'

const SIZE = 64
const makeLayers = () => depthToLayers(noiseRgba(1024, 1024, 3), noiseRgba(1024, 1024, 4), 1024, 1024, SIZE, SIZE, 'precise')

export async function computeCases() {
  const colors = getAllColors().map(({ id, hex }) => ({ id, hex }))
  const photo = { data: noiseRgba(128, 128, 1), width: 128, height: 128 }
  const small = [noiseRgba(1024, 1024, 3), noiseRgba(1024, 1024, 4)]
  const large = [noiseRgba(4096, 4096, 5), noiseRgba(4096, 4096, 6)]
  const midtones = midtoneRgba(4096, 4096, 6)
  const obj = sphereObj(100, 100, 0.4)
  const colorId = colors[0].id
  const layers = makeLayers()
  return [
    { id: 'B1', run: () => matchPixels(photo, colors) },
    { id: 'B2', run: () => depthToLayers(...small, 1024, 1024, SIZE, SIZE, 'precise') },
    { id: 'B3', run: () => depthToLayers(...large, 4096, 4096, SIZE, SIZE, 'precise') },
    { id: 'B3-FULL', run: () => depthToLayers(large[0], midtones, 4096, 4096, SIZE, SIZE, 'precise') },
    { id: 'B4', run: () => voxelizeObjModel(obj, SIZE, SIZE, SIZE, colorId) },
    { id: 'B9', run: () => new TextEncoder().encode(exportLayersToLDraw(layers, 'bench')) },
  ]
}

/** Worker side of B5: returns a fresh message and its transfer list. */
export function createTransferSource() {
  const layers = makeLayers()
  return () => ({ message: layers, transfer: [] })
}

export async function mainCases() {
  const layers = makeLayers()
  const store = useProjectStore.getState()
  store.setCurrentProject({
    id: 'bench', name: 'bench', originalImage: '', sourceType: 'obj', width: 1, height: 1, colorMode: 'precise',
    createdAt: new Date(), updatedAt: new Date(), mosaicData: [], partsList: [],
  })
  return [
    { id: 'B6', run: () => {
      validateLayers(layers)
      const received = layers.map(layer => layer.map(row => row.map(color => color)))
      const { width, height } = validateLayers(received)
      useProjectStore.getState().commitGeneration('bench', {
        mosaicData: projectLayersToMosaic(received), layers: received, width, height,
        colorMode: 'precise', partsList: buildPartsListFromLayers(received),
      })
    } },
    { id: 'B7', run: () => buildPartsListFromLayers(layers) },
    { id: 'B8', run: () => generateBuildSteps3D(layers, 256)[0] },
    { id: 'B8-ALL', run: () => generateBuildSteps3D(layers, 256) },
  ]
}
