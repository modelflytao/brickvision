// Benchmarks for the Rust kernel. Every timing includes copying data into and out of its memory.
import kernelUrl from '@/wasm/brickvision_bg.wasm?url'
import { initSync } from '@/wasm/brickvision'
import { executeJob } from '@/lib/compute/execute-job'
import { packPalette } from '@/lib/compute/palette'
import { noiseRgba, sphereObj } from '../tests/fixtures/kernel-inputs.mjs'

const SIZE = 64

async function compileKernel() {
  if (typeof window === 'undefined' && typeof process !== 'undefined') {
    const { readFile } = await import(/* @vite-ignore */ 'node:fs/promises')
    return WebAssembly.compile(await readFile('src/wasm/brickvision_bg.wasm'))
  }
  return WebAssembly.compile(await (await fetch(kernelUrl, { cache: 'no-store' })).arrayBuffer())
}

export async function computeCases() {
  initSync({ module: await compileKernel() })
  const palette = packPalette('precise')
  const photo = new Uint8Array(noiseRgba(128, 128, 1).buffer)
  const obj = sphereObj(100, 100, 0.4)
  const run = job => executeJob(job, () => {})
  return [
    { id: 'B1', run: () => run({ kind: 'match', rgba: photo, width: 128, height: 128, ...palette }) },
    { id: 'B4', run: () => run({ kind: 'obj', content: obj, width: SIZE, depth: SIZE, maxLayers: SIZE, colorId: palette.ids[0] }) },
  ]
}

export function createTransferSource() {
  return () => ({ message: 0, transfer: [] })
}

export async function mainCases() {
  return [{ id: 'KERNEL-LOAD', run: compileKernel }]
}
