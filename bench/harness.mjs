import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

export const repo = path.resolve(import.meta.dirname, '..')

export function readOptions() {
  const { values } = parseArgs({ options: {
    root: { type: 'string', default: repo },
    cases: { type: 'string' },
    out: { type: 'string' },
  } })
  const root = path.resolve(values.root)
  // The nested-array implementation has no compute directory.
  const cases = values.cases ?? (existsSync(path.join(root, 'src/lib/compute/voxel-grid.ts')) ? 'kernel' : 'legacy')
  return { root, cases, out: values.out && path.resolve(values.out) }
}

/** Serve one checkout's sources through Vite, which Vitest already installs. */
export async function startServer({ root, cases, listen = false, plugins = [], include = [] }) {
  const vitest = createRequire(createRequire(path.join(repo, 'package.json')).resolve('vitest/package.json'))
  const entry = path.join(path.dirname(vitest.resolve('vite/package.json')), 'dist/node/index.js')
  const { createServer } = await import(pathToFileURL(entry).href)
  const casesFile = path.join(repo, `bench/cases-${cases}.mjs`)
  const server = await createServer({
    root: repo, configFile: false, envFile: false, logLevel: 'error', appType: 'mpa', plugins,
    cacheDir: path.join(repo, 'output/bench-vite', `${cases}-${path.basename(root)}`),
    resolve: { alias: [
      { find: 'virtual:bench-cases', replacement: casesFile },
      { find: /^@\//, replacement: `${path.join(root, 'src').replaceAll('\\', '/')}/` },
      { find: /^jspdf$/, replacement: path.join(repo, 'node_modules/jspdf/dist/jspdf.es.js') },
    ] },
    ssr: { noExternal: ['jspdf'] },
    worker: { format: 'es' },
    optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'zustand', 'zustand/middleware', ...include] },
    server: {
      hmr: false, ws: false, watch: null, fs: { allow: [repo] }, host: '127.0.0.1', port: 0, middlewareMode: !listen,
      // Cross-origin isolation raises performance.now() resolution to 5 microseconds.
      headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
    },
  })
  if (listen) await server.listen()
  return server
}

export function browserExecutable(chromium) {
  const edge = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe')
  return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? (!existsSync(chromium.executablePath()) && existsSync(edge) ? edge : undefined)
}

export async function report({ root, cases, out }, runtime, results) {
  const commit = execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
  const machine = { cpu: os.cpus()[0].model.trim(), logicalCores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 2 ** 30), platform: `${os.type()} ${os.release()}` }
  const document = { machine, runtime, commit, implementation: cases, cases: results }
  if (cases === 'legacy') {
    const median = id => results.find(item => item.id === id)?.medianMs
    document.targets = Object.fromEntries(results.filter(item => /^B\d$/.test(item.id)).map(item => [item.id, Number((item.medianMs / 10).toFixed(3))]))
    if (median('COPY-128MB') > document.targets.B3) document.notes = ['Copying both 4096 x 4096 images into WebAssembly memory alone exceeds the B3 target.']
  }
  console.table(results)
  if (out) {
    await mkdir(path.dirname(out), { recursive: true })
    await writeFile(out, `${JSON.stringify(document, null, 2)}\n`)
  }
}
