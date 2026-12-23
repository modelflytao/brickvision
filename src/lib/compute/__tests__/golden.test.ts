import { describe, expect, it } from 'vitest'
import golden from '../../../../tests/fixtures/golden.json'
import { runGoldenCases } from '../../../../tests/fixtures/golden-cases.mjs'
import { kernelAdapter } from '../../../../bench/golden-kernel.mjs'
import { legacyAdapter } from '../../../../bench/golden-legacy.mjs'

describe('pinned outputs', () => {
  it('reproduces every golden output', async () => {
    expect(await runGoldenCases({ ...legacyAdapter, csv: kernelAdapter.csv })).toEqual(golden)
  }, 30_000)
})
