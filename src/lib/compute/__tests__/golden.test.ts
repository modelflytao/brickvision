import { describe, expect, it } from 'vitest'
import golden from '../../../../tests/fixtures/golden.json'
import { runGoldenCases } from '../../../../tests/fixtures/golden-cases.mjs'
import { legacyAdapter } from '../../../../bench/golden-legacy.mjs'

describe('pinned outputs', () => {
  it('reproduces every golden output', async () => {
    expect(await runGoldenCases(legacyAdapter)).toEqual(golden)
  }, 30_000)
})
