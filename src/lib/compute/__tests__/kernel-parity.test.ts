import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import golden from '../../../../tests/fixtures/golden.json'
import { runGoldenCases } from '../../../../tests/fixtures/golden-cases.mjs'
import { imageToMosaic } from '@/lib/image-processing/color-match'
import { initSync } from '@/wasm/brickvision'
import { kernelAdapter } from '../../../../bench/golden-kernel.mjs'
import { gridFromLayers } from '../voxel-grid'

const GROUPS = { match: 14, depth: 10, obj: 15, 'obj-invalid': 24, ldraw: 5, csv: 5, pdf: 10 }
const pinned = (group: string) => Object.fromEntries(Object.entries(golden).filter(([name]) => name.startsWith(`${group}/`)))
const run = (adapter: typeof kernelAdapter, group: string) => runGoldenCases(adapter, (name: string) => name.startsWith(`${group}/`))

describe('outputs pinned from the original implementation', () => {
  beforeAll(() => {
    initSync({ module: readFileSync(path.resolve('src/wasm/brickvision_bg.wasm')) })
  })

  it('has a test for every pinned case', () => {
    expect(Object.values(GROUPS).reduce((sum, count) => sum + count, 0)).toBe(Object.keys(golden).length)
  })

  it.each(Object.entries(GROUPS))('reproduces every %s case', async (group, count) => {
    expect(Object.keys(pinned(group))).toHaveLength(count)
    expect(await run(kernelAdapter, group)).toEqual(pinned(group))
  }, 30_000)

  it('reproduces every match case without the kernel', async () => {
    const match = (data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number, mode: string) =>
      gridFromLayers([imageToMosaic({ data, width, height, colorSpace: 'srgb' } as ImageData, mode === 'common')])
    expect(await run({ ...kernelAdapter, match }, 'match')).toEqual(pinned('match'))
  }, 30_000)
})
