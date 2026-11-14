import { test, expect } from './fixtures'
import { checkViewer, cubeObj, imageFile, openHome, png, saveAndRead, verifyAllExports } from './helpers'

async function openModels(page: import('@playwright/test').Page): Promise<void> {
  await openHome(page)
  await page.getByRole('button', { name: '深度图 / OBJ', exact: true }).click()
  await expect(page.getByLabel('OBJ 文件', { exact: true })).toBeVisible()
}

for (const variant of [
  { name: 'cube-negative-quads', content: cubeObj(1, 1, 1, true), width: 8, depth: 8, maxLayers: 8, actual: [4, 4, 8] },
  { name: 'rectangular-solid', content: cubeObj(4, 0.8, 2), width: 12, depth: 8, maxLayers: 8, actual: [12, 6, 6] },
]) {
  test(`closed OBJ ${variant.name} generates consistent layers, guide and exports`, async ({ page }, testInfo) => {
    await openModels(page)
    await page.getByLabel('OBJ 文件', { exact: true }).setInputFiles({ name: `${variant.name}.obj`, mimeType: 'text/plain', buffer: Buffer.from(variant.content) })
    await page.getByLabel('最大宽度', { exact: true }).fill(String(variant.width))
    await page.getByLabel('最大深度', { exact: true }).fill(String(variant.depth))
    await page.getByLabel('最大层数', { exact: true }).fill(String(variant.maxLayers))
    await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
    await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
    await checkViewer(page)
    const saved = await saveAndRead(page, variant.name)
    const [width, depth, count] = variant.actual
    expect([saved.width, saved.height, saved.layers?.length]).toEqual(variant.actual)
    expect(saved.sourceType).toBe('obj')
    const parts = width * depth * count
    expect(saved.layers?.flat(2).filter(id => id >= 0)).toHaveLength(parts)
    expect(saved.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(parts)
    await page.getByRole('tab', { name: '搭建指南', exact: true }).click()
    await page.getByRole('button', { name: '最后一步', exact: true }).click()
    await expect(page.getByRole('tabpanel')).toContainText(`第 ${count} / ${count} 层`)
    await verifyAllExports(page, testInfo, width, depth, parts, count)
  })
}

test('an open OBJ fails visibly and a closed replacement can be generated', async ({ page }) => {
  await openModels(page)
  await page.getByLabel('OBJ 文件', { exact: true }).setInputFiles({ name: 'open.obj', mimeType: 'text/plain', buffer: Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3') })
  await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(/封闭|闭合|流形/)
  await expect(page.getByRole('button', { name: '生成三维结构', exact: true })).toBeEnabled()
  await page.getByLabel('OBJ 文件', { exact: true }).setInputFiles({ name: 'repaired.obj', mimeType: 'text/plain', buffer: Buffer.from(cubeObj()) })
  await page.getByLabel('最大宽度', { exact: true }).fill('4')
  await page.getByLabel('最大深度', { exact: true }).fill('4')
  await page.getByLabel('最大层数', { exact: true }).fill('4')
  await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
  await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'repaired', exact: true })).toBeVisible()
})

test('RGB and depth retain empty cells, all layer quantities, and full 3D exports', async ({ page }, testInfo) => {
  await openModels(page)
  await page.getByRole('button', { name: '彩色图 + 深度图', exact: true }).click()
  const depthValues = [[0, 64, 128, 255], [64, 128, 255, 0]]
  await page.getByLabel('彩色图', { exact: true }).setInputFiles(imageFile('depth-color.png', png(4, 2, () => [180, 0, 0, 255])))
  await page.getByLabel('深度图', { exact: true }).setInputFiles(imageFile('height-map.png', png(4, 2, (x, y) => [depthValues[y][x], 0, 0, 255])))
  await page.getByLabel('最大宽度', { exact: true }).fill('4')
  await page.getByLabel('最大深度', { exact: true }).fill('2')
  await page.getByLabel('最大层数', { exact: true }).fill('3')
  await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
  await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
  await checkViewer(page)
  const saved = await saveAndRead(page, 'depth-color')
  expect([saved.width, saved.height, saved.layers?.length]).toEqual([4, 2, 3])
  expect(saved.sourceType).toBe('depth')
  expect(saved.layers?.map(layer => layer.flat().filter(id => id >= 0).length)).toEqual([6, 4, 2])
  expect(saved.mosaicData[0][0]).toBe(-1)
  expect(saved.mosaicData[1][3]).toBe(-1)
  expect(saved.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(12)
  await page.getByRole('tab', { name: '搭建指南', exact: true }).click()
  await page.getByRole('button', { name: '最后一步', exact: true }).click()
  await expect(page.getByRole('tabpanel')).toContainText('第 3 / 3 层')
  await verifyAllExports(page, testInfo, 4, 2, 12, 3)
})

test('mismatched depth image dimensions fail and permit correction', async ({ page }) => {
  await openModels(page)
  await page.getByRole('button', { name: '彩色图 + 深度图', exact: true }).click()
  await page.getByLabel('彩色图', { exact: true }).setInputFiles(imageFile('rgb.png', png(4, 2)))
  await page.getByLabel('深度图', { exact: true }).setInputFiles(imageFile('bad-depth.png', png(2, 2)))
  await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('彩色图与深度图尺寸必须相同')
  await page.getByLabel('深度图', { exact: true }).setInputFiles(imageFile('fixed-depth.png', png(4, 2)))
  await page.getByLabel('最大宽度', { exact: true }).fill('4')
  await page.getByLabel('最大深度', { exact: true }).fill('2')
  await page.getByLabel('最大层数', { exact: true }).fill('2')
  await page.getByRole('button', { name: '生成三维结构', exact: true }).click()
  await expect(page.getByRole('tab', { name: '导出', exact: true })).toBeEnabled()
})
