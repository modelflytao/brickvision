// Pins the outputs of the original implementation. Usage: node bench/generate-golden.mjs --root <46f5342 checkout>
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { readOptions, repo, startServer } from './harness.mjs'
import { runGoldenCases } from '../tests/fixtures/golden-cases.mjs'

const options = readOptions()
if (options.cases !== 'legacy' || !existsSync(path.join(options.root, 'src/lib/lego/voxelizer.ts'))) throw new Error('Golden outputs must come from the original implementation; pass --root <46f5342 checkout>')
const server = await startServer(options)
try {
  const { legacyAdapter } = await server.ssrLoadModule('/bench/golden-legacy.mjs')
  const results = await runGoldenCases(legacyAdapter)
  await writeFile(path.join(repo, 'tests/fixtures/golden.json'), `${JSON.stringify(results, null, 2)}\n`)
  console.log(`${Object.keys(results).length} golden cases, ${Object.values(results).filter(item => item.error).length} rejected`)
} finally {
  await server.close()
}
