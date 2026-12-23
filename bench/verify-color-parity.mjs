// Compares the kernel with the TypeScript matcher for all 2^24 opaque colors.
// Usage: node bench/verify-color-parity.mjs --palette common|precise
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { repo, startServer } from './harness.mjs'

const { values } = parseArgs({ options: { palette: { type: 'string', default: 'precise' } } })
if (!['common', 'precise'].includes(values.palette)) throw new Error('--palette must be common or precise')

const SIDE = 128
const TILE = SIDE * SIDE
const server = await startServer({ root: repo, cases: 'legacy' })
try {
  const { initSync, match_pixels } = await server.ssrLoadModule('/src/wasm/brickvision.js')
  const { matchPixels } = await server.ssrLoadModule('/src/lib/image-processing/match-core.ts')
  const { getAllColors, getCommonColors } = await server.ssrLoadModule('/src/lib/lego/colors.ts')
  const { packPalette } = await server.ssrLoadModule('/src/lib/compute/palette.ts')
  initSync({ module: await readFile(path.join(repo, 'src/wasm/brickvision_bg.wasm')) })
  const colors = values.palette === 'common' ? getCommonColors() : getAllColors()
  const { ids, rgb } = packPalette(values.palette)

  let differences = 0
  const data = new Uint8ClampedArray(TILE * 4)
  for (let tile = 0; tile < 2 ** 24 / TILE; tile++) {
    for (let index = 0; index < TILE; index++) {
      const color = tile * TILE + index
      data[index * 4] = color >> 16
      data[index * 4 + 1] = color >> 8 & 255
      data[index * 4 + 2] = color & 255
      data[index * 4 + 3] = 255
    }
    const actual = match_pixels(new Uint8Array(data.buffer), SIDE, SIDE, ids, rgb, () => {})
    const wanted = matchPixels({ data, width: SIDE, height: SIDE }, colors)
    for (let index = 0; index < TILE; index++) {
      const reference = wanted[Math.floor(index / SIDE)][index % SIDE]
      if (actual[index] === reference) continue
      if (differences++ < 20) console.log(`#${(tile * TILE + index).toString(16).padStart(6, '0')}: kernel ${actual[index]}, TypeScript ${reference}`)
    }
  }
  console.log(`${values.palette}: ${2 ** 24} colors, differences: ${differences}`)
  if (differences) process.exitCode = 1
} finally {
  await server.close()
}
