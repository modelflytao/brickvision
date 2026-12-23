// Benchmarks for the Rust kernel. Every timing includes copying data into and out of its memory.
import kernelUrl from '@/wasm/brickvision_bg.wasm?url'
import { initSync } from '@/wasm/brickvision'
import { executeJob } from '@/lib/compute/execute-job'
import { packPalette } from '@/lib/compute/palette'
import { inspectGrid, isVoxelGrid } from '@/lib/compute/voxel-grid'
import { ldrawJob } from '@/lib/export/ldraw'
import { estimatePdfPages } from '@/lib/export/pdf-plan'
import { buildStepIndex, readStep } from '@/lib/lego/step-builder'
import { partsFromSummary } from '@/lib/project'
import { useProjectStore } from '@/stores/projectStore'
import { midtoneRgba, noiseRgba, sphereObj } from '../tests/fixtures/kernel-inputs.mjs'

const SIZE = 64

async function compileKernel() {
  if (typeof window === 'undefined' && typeof process !== 'undefined') {
    const { readFile } = await import(/* @vite-ignore */ 'node:fs/promises')
    return WebAssembly.compile(await readFile('src/wasm/brickvision_bg.wasm'))
  }
  return WebAssembly.compile(await (await fetch(kernelUrl, { cache: 'no-store' })).arrayBuffer())
}

const run = job => executeJob(job, () => {})
const image = (size, seed) => new Uint8Array(noiseRgba(size, size, seed).buffer)

function depthJob(rgb, depth, imageSize) {
  const { ids, rgb: paletteRgb } = packPalette('precise')
  return { kind: 'depth', rgb, depth, imageWidth: imageSize, imageHeight: imageSize, width: SIZE, height: SIZE, maxLayers: SIZE, ids, paletteRgb }
}

/** The same design as in cases-legacy.mjs. */
async function makeGrid() {
  initSync({ module: await compileKernel() })
  return run(depthJob(image(1024, 3), image(1024, 4), 1024)).grid
}

export async function computeCases() {
  initSync({ module: await compileKernel() })
  const palette = packPalette('precise')
  const small = depthJob(image(1024, 3), image(1024, 4), 1024)
  const large = depthJob(image(4096, 5), image(4096, 6), 4096)
  const full = { ...large, depth: new Uint8Array(midtoneRgba(4096, 4096, 6).buffer) }
  const photo = new Uint8Array(noiseRgba(128, 128, 1).buffer)
  const obj = sphereObj(100, 100, 0.4)
  const { job: ldraw } = ldrawJob(run(small).grid)
  return [
    { id: 'B1', run: () => run({ kind: 'match', rgba: photo, width: 128, height: 128, ...palette }) },
    { id: 'B2', run: () => run(small) },
    { id: 'B3', run: () => run(large) },
    { id: 'B3-FULL', run: () => run(full) },
    { id: 'B4', run: () => run({ kind: 'obj', content: obj, width: SIZE, depth: SIZE, maxLayers: SIZE, colorId: palette.ids[0] }) },
    { id: 'B9', run: () => run(ldraw) },
  ]
}

/** Worker side of B5: returns a fresh message and its transfer list. */
export async function createTransferSource() {
  const grid = await makeGrid()
  return () => {
    const cells = grid.cells.slice()
    return { message: { ...grid, cells }, transfer: [cells.buffer] }
  }
}

export async function mainCases() {
  const grid = await makeGrid()
  const store = useProjectStore.getState()
  store.setCurrentProject({
    id: 'bench', name: 'bench', originalImage: '', sourceType: 'obj', width: 1, height: 1, colorMode: 'precise',
    createdAt: new Date(), updatedAt: new Date(), grid: null, is3D: false, partsList: [],
  })
  return [
    { id: 'B6', run: () => {
      if (!isVoxelGrid(grid)) throw new Error('invalid grid')
      const summary = inspectGrid(grid, { allowHoles: true })
      useProjectStore.getState().commitGeneration('bench', { grid, summary, is3D: true, colorMode: 'precise' })
    } },
    { id: 'B7', run: () => partsFromSummary(inspectGrid(grid, { allowHoles: true })) },
    { id: 'B8', run: () => readStep(buildStepIndex(grid, true, 256), 0) },
    { id: 'B8-ALL', run: () => {
      const index = buildStepIndex(grid, true, 256)
      return index.ranges.map((_, position) => readStep(index, position))
    } },
    { id: 'PDF-PAGES', run: () => estimatePdfPages({ grid, is3D: true, projectName: 'bench', partsPerStep: 256 }) },
    { id: 'KERNEL-LOAD', run: compileKernel },
  ]
}
