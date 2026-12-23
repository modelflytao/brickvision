import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import golden from '../../../../tests/fixtures/golden.json'
import { runGoldenCases } from '../../../../tests/fixtures/golden-cases.mjs'
import { initSync } from '@/wasm/brickvision'
import { kernelAdapter } from '../../../../bench/golden-kernel.mjs'

const expected = (filter: (name: string) => boolean) =>
  Object.fromEntries(Object.entries(golden).filter(([name]) => filter(name)))

describe('Rust kernel', () => {
  beforeAll(() => {
    initSync({ module: readFileSync(path.resolve('src/wasm/brickvision_bg.wasm')) })
  })

  it('matches every golden color case', async () => {
    const filter = (name: string) => name.startsWith('match/')
    const pinned = expected(filter)
    expect(Object.keys(pinned)).toHaveLength(14)
    expect(await runGoldenCases(kernelAdapter, filter)).toEqual(pinned)
  }, 30_000)

  it('matches every golden depth map', async () => {
    const filter = (name: string) => name.startsWith('depth/')
    const pinned = expected(filter)
    expect(Object.keys(pinned)).toHaveLength(10)
    expect(await runGoldenCases(kernelAdapter, filter)).toEqual(pinned)
  }, 30_000)

  it('matches every golden OBJ model', async () => {
    const filter = (name: string) => name.startsWith('obj/')
    const pinned = expected(filter)
    expect(Object.keys(pinned)).toHaveLength(15)
    expect(await runGoldenCases(kernelAdapter, filter)).toEqual(pinned)
  }, 30_000)

  it('matches every golden LDraw file', async () => {
    const filter = (name: string) => name.startsWith('ldraw/')
    const pinned = expected(filter)
    expect(Object.keys(pinned)).toHaveLength(5)
    expect(await runGoldenCases(kernelAdapter, filter)).toEqual(pinned)
  })

  it('reports the original message for every invalid OBJ model', async () => {
    const filter = (name: string) => name.startsWith('obj-invalid/')
    const pinned = expected(filter)
    expect(Object.keys(pinned)).toHaveLength(24)
    expect(await runGoldenCases(kernelAdapter, filter)).toEqual(pinned)
  })
})
