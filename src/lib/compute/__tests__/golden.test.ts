import { describe, expect, it } from 'vitest'
import golden from '../../../../tests/fixtures/golden.json'
import { runGoldenCases } from '../../../../tests/fixtures/golden-cases.mjs'
import { kernelAdapter } from '../../../../bench/golden-kernel.mjs'
import { legacyAdapter } from '../../../../bench/golden-legacy.mjs'

describe('pinned outputs', () => {
  // kernel-parity.test.ts covers the kernel, including the LDraw files.
  it('reproduces every golden output', async () => {
    const filter = (name: string) => !name.startsWith('ldraw/')
    const pinned = Object.fromEntries(Object.entries(golden).filter(([name]) => filter(name)))
    expect(await runGoldenCases({ ...legacyAdapter, csv: kernelAdapter.csv, pdf: kernelAdapter.pdf }, filter)).toEqual(pinned)
  }, 30_000)
})
