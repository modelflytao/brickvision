import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const sources = process.argv.slice(2)
if (!sources.length) sources.push('output/playwright/results.json')
const destination = path.resolve('output/playwright')
await mkdir(path.join(destination, 'snapshots'), { recursive: true })
const latestCases = new Map()
const runs = []

for (const source of sources) {
  const result = JSON.parse(await readFile(source, 'utf8'))
  runs.push({ source, stats: result.stats })
  async function walk(suites) {
    for (const suite of suites) {
      for (const spec of suite.specs ?? []) for (const item of spec.tests ?? []) {
        const attempt = item.results.at(-1)
        const key = JSON.stringify([item.projectName, spec.title])
        const timestamp = Date.parse(attempt?.startTime ?? result.stats?.startTime ?? '') || 0
        const previous = latestCases.get(key)
        if (previous && timestamp < previous.timestamp) continue
        const artifacts = []
        for (const attachment of attempt?.attachments ?? []) {
          if (attachment.name === 'viewer.png' && attachment.body) {
            const filename = `${item.projectName}-${spec.title.replace(/[^a-zA-Z0-9.-]+/g, '-').slice(0, 65)}.png`
            const screenshot = path.join(destination, 'snapshots', filename)
            await writeFile(screenshot, Buffer.from(attachment.body, 'base64'))
            artifacts.push({ name: 'viewer.png', path: path.relative(process.cwd(), screenshot) })
          } else if (attachment.path) {
            const info = await stat(attachment.path).catch(() => null)
            artifacts.push({ name: attachment.name, path: path.relative(process.cwd(), attachment.path), bytes: info?.size })
          } else if (attachment.name === 'browser-console-errors.txt' && attachment.body) {
            artifacts.push({ name: attachment.name, content: Buffer.from(attachment.body, 'base64').toString('utf8') })
          }
        }
        const entry = {
          title: spec.title, project: item.projectName, source, status: item.status,
          durationMs: attempt?.duration, annotations: item.annotations ?? [],
          errors: (attempt?.errors ?? []).map(error => error.message), artifacts,
        }
        latestCases.set(key, { timestamp, entry })
      }
      await walk(suite.suites ?? [])
    }
  }
  await walk(result.suites ?? [])
}

const cases = [...latestCases.values()].map(value => value.entry)
const summary = {
  generatedAt: new Date().toISOString(), runs,
  totals: { cases: cases.length, passed: cases.filter(item => item.status === 'expected').length, failed: cases.filter(item => item.status === 'unexpected').length, skipped: cases.filter(item => item.status === 'skipped').length },
  downloads: cases.flatMap(item => item.artifacts.filter(artifact => /\.(?:png|csv|ldr|pdf)$/.test(artifact.name) && artifact.name !== 'viewer.png')).length,
  cases,
}
await writeFile(path.join(destination, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({ ...summary.totals, verifiedDownloads: summary.downloads, summary: path.join(destination, 'summary.json') }))
