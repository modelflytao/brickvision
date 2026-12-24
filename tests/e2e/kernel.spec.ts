import { test as plain, type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { cubeObj, generateMosaic, openHome, uploadImage } from './helpers'

declare global {
  interface Window { workerReplies: string[] }
}

/** Record what real workers answer; a photo would otherwise hide a kernel failure behind its fallback. */
async function recordWorkers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.workerReplies = []
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', event => { window.workerReplies.push(event.data.type) })
      }
    }
  })
}
const outcomes = (page: Page) => page.evaluate(() => window.workerReplies.filter(type => type !== 'progress'))

async function selectCube(page: Page): Promise<void> {
  await page.getByRole('button', { name: '深度图 / OBJ', exact: true }).click()
  await page.getByLabel('OBJ 文件', { exact: true }).setInputFiles({ name: 'cube.obj', mimeType: 'text/plain', buffer: Buffer.from(cubeObj()) })
}
const generateModel = (page: Page) => page.getByRole('button', { name: '生成三维结构', exact: true }).click()

test('photos and models are computed by the kernel, which is downloaded once', async ({ page }) => {
  const statuses: number[] = []
  page.on('response', response => { if (new URL(response.url()).pathname.endsWith('.wasm')) statuses.push(response.status()) })
  await recordWorkers(page)
  await openHome(page)
  await uploadImage(page)
  await generateMosaic(page, 32, 32)
  expect(await outcomes(page)).toEqual(['complete'])
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await selectCube(page)
  await generateModel(page)
  await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
  expect(await outcomes(page)).toEqual(['complete', 'complete'])
  expect(statuses).toEqual([200])
})

test('browsers without the required WebAssembly features still convert photos', async ({ page }) => {
  await page.addInitScript(() => { WebAssembly.validate = () => false })
  await recordWorkers(page)
  await openHome(page)
  await uploadImage(page)
  await generateMosaic(page, 32, 32)
  expect(await outcomes(page)).toEqual([])
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await selectCube(page)
  await generateModel(page)
  await expect(page.getByRole('main').getByRole('alert')).toContainText('当前浏览器版本过低，无法使用此功能，请升级浏览器')
  await expect(page.getByRole('button', { name: '生成三维结构', exact: true })).toBeEnabled()
})

test('a stalled kernel download delays photos briefly and LDraw exports can be cancelled', async ({ page }) => {
  await page.route('**/*.wasm', () => {})
  await openHome(page)
  await uploadImage(page)
  await generateMosaic(page, 32, 32)
  await page.getByRole('tab', { name: '导出', exact: true }).click()
  const downloads: string[] = []
  page.on('download', download => downloads.push(download.suggestedFilename()))
  await page.getByRole('button', { name: /下载 LDraw 文件/ }).click()
  await expect(page.getByRole('button', { name: '正在生成 LDraw…', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '取消导出', exact: true }).click()
  await expect(page.getByRole('button', { name: /下载 LDraw 文件/ })).toBeEnabled()
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
  expect(downloads).toEqual([])
})

// The blocked request logs a console error on purpose, which the shared fixture would reject.
plain('a failed kernel download is reported and retried by the next generation', async ({ page }) => {
  await page.route('**/*.wasm', route => route.abort('internetdisconnected'))
  await openHome(page)
  await selectCube(page)
  await generateModel(page)
  await expect(page.getByRole('main').getByRole('alert')).toContainText('计算内核加载失败，请检查网络后重试')
  await page.unroute('**/*.wasm')
  await generateModel(page)
  await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
})
