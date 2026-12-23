// Measures designs beyond the product limits. Usage: node bench/scale.mjs --out <results.json>
// The server raises the limits in memory only; no product file changes. Opens a visible browser to use the real GPU.
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import os from 'node:os'
import { browserExecutable, readOptions, repo, startServer } from './harness.mjs'

const SIZES = [[64, 64, 64], [128, 128, 64], [192, 192, 96], [256, 256, 128]]
const STEP_LIMIT_MS = 60_000
const LIMITS = "{ width: 128, depth: 128, layers: 64, cells: 262144,"

const { out } = readOptions()
const raiseLimits = {
  name: 'raise-limits',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/lib\/compute\/limits\.ts/.test(id)) return null
    if (!code.includes(LIMITS)) throw new Error('limits.ts has changed; update LIMITS')
    return code.replace(LIMITS, '{ width: 1024, depth: 1024, layers: 1024, cells: 2 ** 30,')
  },
}
const server = await startServer({
  root: repo, cases: 'kernel', listen: true, plugins: [raiseLimits],
  include: ['react/jsx-runtime', 'react/jsx-dev-runtime', 'three', '@react-three/fiber', '@react-three/drei', 'dexie', 'jspdf'],
})
const results = []
let version = ''

async function measure(size, content) {
  const row = { size, content }
  const browser = await chromium.launch({ headless: false, executablePath: browserExecutable(chromium) })
  version = browser.version()
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } })
    const crashed = new Promise((_, reject) => page.on('crash', () => reject(new Error('page crashed'))))
    crashed.catch(() => {})
    page.on('pageerror', error => console.error(error))
    await page.goto(`${server.resolvedUrls.local[0]}bench/page/scale.html`)
    await page.waitForFunction(() => window.scaleReady === true, undefined, { timeout: 60_000 })
    const devtools = await page.context().newCDPSession(page)
    const heapMb = async () => {
      await devtools.send('HeapProfiler.collectGarbage')
      const { usedSize, backingStorageSize = 0 } = await devtools.send('Runtime.getHeapUsage')
      return Math.round((usedSize + backingStorageSize) / 2 ** 20)
    }
    for (const [step, args] of [['generate', [...size, content]], ['viewer', []], ['storage', []], ['ldraw', []], ['pdf', []]]) {
      let timer
      const expired = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('longer than 60 seconds')), STEP_LIMIT_MS) })
      try {
        row[step] = await Promise.race([page.evaluate(([name, values]) => window.runStep(name, ...values), [step, args]), crashed, expired])
        if (step === 'viewer') row.pageMemoryMb = await heapMb()
      } catch (error) {
        row[step] = { error: error.message.split('\n')[0] }
        if (/crashed|longer than/.test(error.message)) { row.stopped = step; break }
      } finally {
        clearTimeout(timer)
      }
    }
  } finally {
    await browser.close()
  }
  return row
}

try {
  sizes: for (const size of SIZES) {
    for (const content of ['sphere', 'random']) {
      const row = await measure(size, content)
      results.push(row)
      console.log(JSON.stringify(row))
      if (row.stopped) break sizes
    }
  }
} finally {
  await server.close()
}
const machine = { cpu: os.cpus()[0].model.trim(), logicalCores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 2 ** 30), platform: `${os.type()} ${os.release()}` }
if (out) await writeFile(out, `${JSON.stringify({ machine, runtime: `Chromium ${version}`, results }, null, 2)}\n`)
