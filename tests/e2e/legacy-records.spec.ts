import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { downloadBytes, openHistory, openHome, parseLDraw, png, readSavedProjects } from './helpers'

const IMAGE = `data:image/png;base64,${png(2, 2).toString('base64')}`
const part = (colorId: number, colorName: string, quantity: number) => ({ partNum: '3024', partName: 'Plate 1×1', colorId, colorName, quantity })
const base = { originalImage: IMAGE, colorMode: 'common', is3D: false }
/** Records as the TypeScript-only release wrote them; dates are added in the browser. */
const RECORDS = [
  { ...base, id: 'old-flat', name: '旧平面', sourceType: 'image', width: 2, height: 2, mosaicData: [[4, 15], [22, 4]], partsList: [part(4, 'Red', 2), part(15, 'White', 1), part(22, 'Medium Blue', 1)] },
  { ...base, id: 'old-model', name: '旧单层模型', sourceType: 'obj', originalImage: '', width: 2, height: 2, is3D: true, mosaicData: [[4, -1], [-1, 4]], layers: [[[4, -1], [-1, 4]]], partsList: [part(4, 'Red', 2)] },
  { ...base, id: 'old-draft', name: '旧草稿', sourceType: 'image', width: 2, height: 2, mosaicData: [], partsList: [] },
]

async function insertRecords(page: Page): Promise<void> {
  await page.evaluate(async records => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('BrickVisionDB')
    open.onerror = () => reject(new Error('cannot open project database'))
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction('projects', 'readwrite')
      records.forEach((record, index) => {
        const date = new Date(Date.UTC(2026, 2, 5, 0, records.length - index))
        transaction.objectStore('projects').put({ ...record, createdAt: date, updatedAt: date })
      })
      transaction.onerror = () => { database.close(); reject(new Error('cannot insert records')) }
      transaction.oncomplete = () => { database.close(); resolve() }
    }
  }), RECORDS)
}

const stored = async (page: Page, id: string) => {
  const record = (await readSavedProjects(page)).find(project => project.id === id)
  return record && { ...record, updatedAt: null }
}

test('projects saved by earlier releases open, export and save without losing data', async ({ page }, testInfo) => {
  await openHome(page)
  await insertRecords(page)
  const before = Object.fromEntries(await Promise.all(RECORDS.map(async ({ id }) => [id, await stored(page, id)])))
  await page.reload()
  await expect(page.getByRole('heading', { name: '旧平面', exact: true })).toBeVisible()

  for (const { id, name, partsList } of RECORDS) {
    await openHistory(page)
    await page.getByRole('button', { name: `打开项目 ${name}`, exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    if (partsList.length) {
      await page.getByRole('tab', { name: '导出', exact: true }).click()
      const bricks = parseLDraw(await downloadBytes(page, /下载 LDraw 文件/, testInfo))
      expect(bricks.map(({ code, x, z }) => [code, x, z])).toEqual(id === 'old-flat' ? [[4, 0, 0], [15, 20, 0], [73, 0, 20], [4, 20, 20]] : [[4, 0, 0], [4, 20, 20]])
    }
    await page.getByRole('button', { name: '保存项目', exact: true }).click()
    await expect(page.getByText('项目已保存').first()).toBeVisible()
    await expect(page.getByRole('button', { name: '保存项目', exact: true })).toBeEnabled()
    expect(await stored(page, id)).toEqual(before[id])
  }
  await expect(page.getByText(/无法读取的本地项目/)).toHaveCount(0)
})
