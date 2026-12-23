// Measures whole user operations against the production build in --root (default: this checkout).
// Usage: node bench/ui-timings.mjs [--root <built checkout>] [--merge <results.json>]. Opens a visible browser to use the real GPU.
import { spawn } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { browserExecutable, repo } from './harness.mjs'
import { summarize } from './sampling.mjs'
import { png } from '../tests/e2e/helpers.ts'
import { createRandom, sphereObj } from '../tests/fixtures/kernel-inputs.mjs'

const RUNS = 5
const url = 'http://127.0.0.1:3100'
const { values } = parseArgs({ options: { root: { type: 'string', default: repo }, merge: { type: 'string' } } })
const button = name => `button:text-is("${name}")`

const random = createRandom(9)
const noisePng = size => png(size, size, () => [random() * 256, random() * 256, random() * 256, 255])
const photo = { name: 'photo.png', mimeType: 'image/png', buffer: noisePng(512) }
const depth = { name: 'depth.png', mimeType: 'image/png', buffer: noisePng(512) }
const model = { name: 'sphere.obj', mimeType: 'text/plain', buffer: Buffer.from(sphereObj(100, 100, 0.4)) }

if (await fetch(url).then(() => true, () => false)) throw new Error('Port 3100 is in use')
const server = spawn(process.execPath, [path.join(repo, 'node_modules/next/dist/bin/next'), 'start', '-p', '3100'], { cwd: path.resolve(values.root), stdio: 'ignore' })
const browser = await chromium.launch({ headless: false, executablePath: browserExecutable(chromium) })
const times = new Map()
const record = (id, value) => times.set(id, [...(times.get(id) ?? []), value])

/** Click inside the page and wait, frame by frame, until `done` holds. */
const clickUntil = (page, selector, done) => page.locator(selector).evaluate((element, source) => new Promise((resolve, reject) => {
  const isDone = new Function(`return (${source})()`)
  const start = performance.now()
  const check = () => {
    if (isDone()) resolve(performance.now() - start)
    else if (performance.now() - start > 60_000) reject(new Error('operation timed out'))
    else requestAnimationFrame(check)
  }
  element.click()
  requestAnimationFrame(check)
}), done.toString())

const exportsEnabled = () => [...document.querySelectorAll('[role=tab]')].some(tab => tab.textContent === '导出' && !tab.disabled)
  && ![...document.querySelectorAll('button')].some(item => item.textContent === '取消生成')
const download = async (page, selector) => {
  const event = page.waitForEvent('download')
  const start = performance.now()
  await page.locator(selector).click()
  await (await event).path()
  return performance.now() - start
}

async function openModels(page) {
  await page.goto(url)
  await page.locator(button('深度图 / OBJ')).click()
}
async function setModelSize(page) {
  for (const id of ['model-width', 'model-depth', 'model-layers']) await page.locator(`#${id}`).fill('64')
}

try {
  for (let attempt = 0; attempt < 120 && !await fetch(url).then(response => response.ok, () => false); attempt++) await new Promise(resolve => setTimeout(resolve, 250))
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(url)
    await page.getByLabel('上传图片文件').setInputFiles(photo)
    await page.locator(button('开始处理')).click()
    await page.getByLabel('保持原图比例').uncheck()
    await page.locator('#mosaic-width').fill('128')
    await page.locator('#mosaic-height').fill('128')
    record('photo-128', await clickUntil(page, button('生成马赛克'), exportsEnabled))

    await openModels(page)
    await page.locator('#obj-file').setInputFiles(model)
    await setModelSize(page)
    record('obj-64', await clickUntil(page, button('生成三维结构'), exportsEnabled))

    await openModels(page)
    await page.locator(button('彩色图 + 深度图')).click()
    await page.locator('#rgb-file').setInputFiles(photo)
    await page.locator('#depth-file').setInputFiles(depth)
    await setModelSize(page)
    record('depth-64', await clickUntil(page, button('生成三维结构'), exportsEnabled))
    record('guide-tab', await (async () => {
      const start = performance.now()
      await page.getByRole('tab', { name: '搭建指南', exact: true }).click()
      await page.getByText('本步需要：').waitFor()
      return performance.now() - start
    })())
    record('viewer-tab', await (async () => {
      const start = performance.now()
      await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
      await page.locator('[role=tabpanel] canvas').waitFor()
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      return performance.now() - start
    })())
    record('save', await clickUntil(page, button('保存项目'), () => [...document.querySelectorAll('[data-sonner-toast]')].some(toast => toast.textContent.includes('项目已保存'))))
    await page.getByRole('tab', { name: '导出', exact: true }).click()
    record('ldraw-download', await download(page, 'button:has-text("下载 LDraw 文件")'))
    await page.locator('#pdf-step-size').click()
    await page.getByRole('option', { name: '1024 件', exact: true }).click()
    const pdf = page.locator('button:has-text("下载 PDF 指南")')
    if (await pdf.isEnabled()) record('pdf-download', await download(page, 'button:has-text("下载 PDF 指南")'))
    await context.close()
  }
  const ui = [...times].map(([id, list]) => summarize(id, list))
  console.table(ui)
  if (values.merge) {
    const file = path.resolve(values.merge)
    await writeFile(file, `${JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), ui }, null, 2)}\n`)
  }
} finally {
  await browser.close()
  server.kill()
}
