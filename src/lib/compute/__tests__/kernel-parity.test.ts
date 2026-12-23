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
})
