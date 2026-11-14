import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const source = new URL('../docs/sources/LDConfig.ldr', import.meta.url)
const target = new URL('../src/lib/lego/color-catalog.json', import.meta.url)
const data = await readFile(source)
const colors = [], seen = new Set()
for (const line of data.toString('utf8').split(/\r?\n/)) {
  const match = /^0 !COLOUR (\S+)\s+CODE\s+(\d+)\s+VALUE (#[0-9A-Fa-f]{6})\s+EDGE/.exec(line)
  if (!match || /ALPHA|CHROME|PEARLESCENT|RUBBER|METAL|MATERIAL/.test(line)) continue
  const [, name, value, hex] = match, code = Number(value)
  if (code >= 10000 || code === 16 || code === 24 || name.includes('Ink') || seen.has(hex)) continue
  seen.add(hex)
  colors.push({ code, name: name.replaceAll('_', ' ').replaceAll('Grey', 'Gray'), hex })
}
if (colors.length < 50) throw new Error('Color source is incomplete')
await writeFile(target, JSON.stringify({
  source: 'https://library.ldraw.org/library/official/LDConfig.ldr',
  retrieved: '2026-11-14',
  sha256: createHash('sha256').update(data).digest('hex'),
  scope: 'Opaque solid conventional LEGO colors; excludes effects, inks, Modulex, reserved codes 16/24 and duplicate RGB entries. Does not imply part availability.',
  colors,
}, null, 2) + '\n')
console.log(`Generated ${colors.length} colors from the local official source snapshot.`)
