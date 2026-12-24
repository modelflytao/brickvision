import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { outputFingerprint } from '../../../../scripts/wasm-fingerprint.mjs'

let copy = ''
beforeEach(async () => {
  copy = await mkdtemp(path.join(os.tmpdir(), 'brickvision-wasm-'))
  await cp('src/wasm', copy, { recursive: true })
})
afterEach(() => rm(copy, { recursive: true, force: true }))

describe('committed kernel files', () => {
  it('match the fingerprint written by the build', async () => {
    expect(await outputFingerprint('src/wasm')).toBe((await readFile('src/wasm/output-fingerprint.txt', 'utf8')).trim())
  })

  it.each(['brickvision_bg.wasm', 'brickvision.js', 'brickvision.d.ts', 'brickvision_bg.wasm.d.ts'])('a changed %s is detected', async name => {
    const file = path.join(copy, name), bytes = await readFile(file)
    bytes[bytes.length - 2] ^= 1
    await writeFile(file, bytes)
    expect(await outputFingerprint(copy)).not.toBe(await outputFingerprint('src/wasm'))
  })

  it('contain no path of the computer that built them', async () => {
    expect((await readFile('src/wasm/brickvision_bg.wasm')).toString('latin1')).not.toMatch(/[a-z]:[\\/]|\/(?:home|Users)\//i)
  })

  it('ignores the line endings of text files', async () => {
    const file = path.join(copy, 'brickvision.js')
    await writeFile(file, (await readFile(file, 'utf8')).replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'))
    expect(await outputFingerprint(copy)).toBe(await outputFingerprint('src/wasm'))
  })
})
