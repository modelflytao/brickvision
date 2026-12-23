import { chromium } from '@playwright/test'
import { browserExecutable, readOptions, report, startServer } from './harness.mjs'

const options = readOptions()
const server = await startServer({ ...options, listen: true })
const browser = await chromium.launch({ executablePath: browserExecutable(chromium) })
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.error(error))
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()) })
  await page.goto(`${server.resolvedUrls.local[0]}bench/page/index.html`)
  await page.waitForFunction(() => window.benchReady === true, undefined, { timeout: 30_000 })
  const results = await page.evaluate(() => window.runBench())
  await report(options, `Chromium ${browser.version()}`, results)
} finally {
  await browser.close()
  await server.close()
}
