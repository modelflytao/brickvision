import { test, expect } from './fixtures'
import { checkViewer, configureMosaic, delayWorkerPosts, generateMosaic, openHistory, openHome, png, readSavedProjects, saveAndRead, uploadImage, verifyAllExports } from './helpers'

for (const [width, height] of [[32, 32], [64, 16], [16, 64]]) {
  test(`image ${width}x${height}: every tab and all four exports preserve the design`, async ({ page }, testInfo) => {
    await openHome(page)
    const name = `shape-${width}x${height}`
    await uploadImage(page, `${name}.png`)
    await generateMosaic(page, width, height)
    const saved = await saveAndRead(page, name)
    expect([saved.width, saved.height]).toEqual([width, height])
    expect(saved.mosaicData).toHaveLength(height)
    expect(saved.mosaicData.every(row => row.length === width)).toBe(true)
    expect(saved.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(width * height)
    await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
    await checkViewer(page)
    await page.getByRole('button', { name: '放大', exact: true }).click()
    await page.getByRole('button', { name: '缩小', exact: true }).click()
    await page.getByRole('button', { name: '重置视角', exact: true }).click()
    await testInfo.attach('viewer.png', { body: await page.screenshot(), contentType: 'image/png' })
    await page.getByRole('tab', { name: '零件清单', exact: true }).click()
    await expect(page.getByRole('tabpanel')).toContainText(`共 ${(width * height).toLocaleString()} 个`)
    await page.getByPlaceholder('搜索颜色或零件...').fill('no-such-color')
    await expect(page.getByText('未找到匹配的零件')).toBeVisible()
    await page.getByRole('tab', { name: '搭建指南', exact: true }).click()
    await page.getByRole('button', { name: '最后一步', exact: true }).click()
    const lastStep = Math.ceil(width * height / 64)
    await expect(page.getByText(`第 ${lastStep} 步 / 共 ${lastStep} 步`, { exact: true })).toBeVisible()
    for (const summary of await page.getByRole('tabpanel').locator('details > summary').all()) await summary.click()
    await expect(page.getByRole('tabpanel')).toContainText(`(${height}, ${width})`)
    await verifyAllExports(page, testInfo, width, height, width * height)
    await page.getByRole('tab', { name: '编辑器', exact: true }).click()
    await expect(page.locator('#mosaic-width')).toHaveValue(String(width))
    await expect(page.locator('#mosaic-height')).toHaveValue(String(height))
  })
}

test('extended palette produces a color excluded from the selected palette', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'salmon.png', png(8, 8, () => [240, 109, 97, 255]))
  await generateMosaic(page, 8, 8)
  const common = await saveAndRead(page, 'salmon')
  expect(common.colorMode).toBe('common')
  expect(common.mosaicData[0][0]).not.toBe(100012)
  await page.getByRole('combobox').click()
  await page.getByRole('option', { name: /扩展色模式/ }).click()
  await generateMosaic(page, 8, 8)
  await page.getByRole('button', { name: '保存项目', exact: true }).click()
  await expect.poll(async () => (await readSavedProjects(page))[0]?.colorMode).toBe('precise')
  const precise = (await readSavedProjects(page))[0]
  expect(precise.mosaicData.flat().every(id => id === 100012)).toBe(true)
})

for (const [width, height, expectedWidth, expectedHeight] of [[10000, 10, 32, 1], [10, 10000, 1, 32]]) {
  test(`extreme input ${width}x${height} generates finite nonzero dimensions`, async ({ page }) => {
    await openHome(page)
    await uploadImage(page, 'panorama.png', png(width, height))
    await expect(page.locator('#mosaic-width')).toHaveValue(String(expectedWidth))
    await expect(page.locator('#mosaic-height')).toHaveValue(String(expectedHeight))
    await page.getByRole('button', { name: '生成马赛克', exact: true }).click()
    await expect(page.getByRole('tab', { name: '3D 预览', exact: true })).toBeEnabled()
    const project = await saveAndRead(page, 'panorama')
    expect([project.width, project.height]).toEqual([expectedWidth, expectedHeight])
    expect(project.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(32)
  })
}

test('a broken PNG shows an error and allows a valid replacement', async ({ page }) => {
  await openHome(page)
  await page.getByLabel('上传图片文件').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not an image') })
  await expect(page.getByRole('main').getByRole('alert')).toContainText(/无法解码|无法读取/)
  await expect(page.getByRole('button', { name: '开始处理', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '重新选择', exact: true }).click()
  await uploadImage(page, 'recovered.png')
  await generateMosaic(page, 16, 16)
})

test('saved projects survive reload, can be reopened and deleted, and new projects reset the editor', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'first.png')
  await generateMosaic(page, 64, 16)
  await saveAndRead(page, 'first')
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await uploadImage(page, 'second.png')
  await generateMosaic(page, 16, 64)
  await saveAndRead(page, 'second')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'second', exact: true })).toBeVisible()
  await expect(page.locator('#mosaic-width')).toHaveValue('16')
  await expect(page.locator('#mosaic-height')).toHaveValue('64')
  await openHistory(page)
  await page.getByRole('button', { name: '打开项目 first', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'first', exact: true })).toBeVisible()
  await expect(page.locator('#mosaic-width')).toHaveValue('64')
  await page.getByRole('button', { name: '删除项目 first', exact: true }).click()
  await expect(page.getByLabel('上传图片文件')).toBeVisible()
  await expect.poll(async () => (await readSavedProjects(page)).map(project => project.name)).toEqual(['second'])
  await openHistory(page)
  await page.getByRole('button', { name: '打开项目 second', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'second', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await expect(page.getByLabel('上传图片文件')).toBeVisible()
  expect((await readSavedProjects(page)).map(project => project.name)).toEqual(['second'])
})

test('new project immediately after generation preserves results before the autosave debounce', async ({ page }, testInfo) => {
  await openHome(page)
  await uploadImage(page, 'immediate-new.png')
  await configureMosaic(page, 32, 32)
  await page.getByRole('button', { name: '生成马赛克', exact: true }).click()
  await expect(page.getByRole('tab', { name: '3D 预览', exact: true })).toBeEnabled()
  const started = Date.now()
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  const elapsed = Date.now() - started
  testInfo.annotations.push({ type: 'new-project-latency', description: `${elapsed} ms after generation readiness; autosave debounce is 800 ms.` })
  expect(elapsed).toBeLessThan(800)
  await expect(page.getByLabel('上传图片文件')).toBeVisible()
  await expect.poll(async () => (await readSavedProjects(page)).map(project => project.name)).toEqual(['immediate-new'])
  expect((await readSavedProjects(page))[0].partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(1024)
})

test('opening an image draft from model mode returns to the image editor', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'image-draft.png')
  const draft = await saveAndRead(page, 'image-draft')
  expect(draft.mosaicData).toEqual([])
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await page.getByRole('button', { name: '深度图 / OBJ', exact: true }).click()
  await expect(page.getByLabel('OBJ 文件', { exact: true })).toBeVisible()
  await openHistory(page)
  await page.getByRole('button', { name: '打开项目 image-draft', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'image-draft', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '生成马赛克', exact: true })).toBeVisible()
  await expect(page.getByLabel('OBJ 文件', { exact: true })).toHaveCount(0)
})

test('one corrupt database record does not block valid recovery and can be removed in the UI', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'healthy.png')
  await generateMosaic(page, 16, 16)
  await saveAndRead(page, 'healthy')
  await page.evaluate(async () => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('BrickVisionDB')
    open.onerror = () => reject(new Error('cannot open project database'))
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction('projects', 'readwrite')
      const store = transaction.objectStore('projects')
      const records = store.getAll()
      records.onsuccess = () => {
        const healthy = records.result.find((project: { name: string }) => project.name === 'healthy')
        store.put({ ...healthy, id: 'corrupt-fixture', name: 'damaged-record', mosaicData: [[999999]], updatedAt: new Date(Date.now() + 1000) })
      }
      transaction.onerror = () => { database.close(); reject(new Error('cannot insert test corruption')) }
      transaction.oncomplete = () => {
        database.close()
        const saved: unknown = JSON.parse(localStorage.getItem('brick-vision-project') ?? '{}')
        if (typeof saved === 'object' && saved !== null && 'state' in saved && typeof saved.state === 'object' && saved.state !== null) {
          localStorage.setItem('brick-vision-project', JSON.stringify({ ...saved, state: { ...saved.state, lastProjectId: 'corrupt-fixture' } }))
        }
        resolve()
      }
    }
  }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'healthy', exact: true })).toBeVisible()
  await expect(page.getByText('无法读取的本地项目（1）', { exact: true })).toBeVisible()
  expect((await readSavedProjects(page)).map(project => project.name).sort()).toEqual(['damaged-record', 'healthy'])
  await page.getByRole('button', { name: '删除损坏项目 damaged-record', exact: true }).click()
  await expect.poll(async () => (await readSavedProjects(page)).map(project => project.name)).toEqual(['healthy'])
  await expect(page.getByRole('button', { name: '删除损坏项目 damaged-record', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'healthy', exact: true })).toBeVisible()
})

test('cancellation and leaving the editor terminate real workers before the next generation', async ({ page }) => {
  // Only scheduling is delayed; computation and Worker transport remain genuine.
  await delayWorkerPosts(page)
  await openHome(page)
  await uploadImage(page, 'cancel.png')
  await generateMosaic(page, 32, 32)
  await configureMosaic(page, 128, 128)
  const firstWorker = page.waitForEvent('worker')
  await page.getByRole('button', { name: '生成马赛克', exact: true }).click()
  const worker = await firstWorker
  const closed = worker.waitForEvent('close')
  await page.getByRole('button', { name: '取消生成', exact: true }).click()
  await closed
  await expect(page.getByRole('button', { name: '生成马赛克', exact: true })).toBeEnabled()
  await configureMosaic(page, 64, 16)
  const secondWorker = page.waitForEvent('worker')
  await page.getByRole('button', { name: '生成马赛克', exact: true }).click()
  const pending = await secondWorker
  const pendingClosed = pending.waitForEvent('close')
  await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
  await pendingClosed
  await checkViewer(page)
  await page.getByRole('tab', { name: '编辑器', exact: true }).click()
  await generateMosaic(page, 16, 16)
  const saved = await saveAndRead(page, 'cancel')
  expect([saved.width, saved.height]).toEqual([16, 16])
  expect(saved.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(256)
})

test('moving the 3D camera reuses the shadows', async ({ page }) => {
  await page.addInitScript(() => {
    const draws = { shadow: 0, screen: 0 }
    Object.assign(window, { brickDraws: draws })
    const { bindFramebuffer, drawArraysInstanced } = WebGL2RenderingContext.prototype
    let offscreen = false
    WebGL2RenderingContext.prototype.bindFramebuffer = function (target, framebuffer) {
      offscreen = framebuffer !== null
      bindFramebuffer.call(this, target, framebuffer)
    }
    WebGL2RenderingContext.prototype.drawArraysInstanced = function (...args) {
      draws[offscreen ? 'shadow' : 'screen']++
      drawArraysInstanced.apply(this, args)
    }
  })
  const draws = () => page.evaluate(() => ({ ...(window as unknown as { brickDraws: { shadow: number; screen: number } }).brickDraws }))
  await openHome(page)
  await uploadImage(page, 'shadow.png')
  await generateMosaic(page, 16, 16)
  await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
  await checkViewer(page)
  await expect.poll(async () => (await draws()).shadow, 'shadows are drawn at least once').toBeGreaterThan(0)
  // The preview draws on demand, so equal counts mean that it has settled.
  let settled = await draws()
  await expect.poll(async () => {
    const previous = settled
    settled = await draws()
    return settled.screen === previous.screen
  }, { intervals: [500] }).toBe(true)
  await page.getByRole('button', { name: '放大', exact: true }).click()
  await page.getByRole('button', { name: '重置视角', exact: true }).click()
  await expect.poll(async () => (await draws()).screen).toBeGreaterThan(settled.screen)
  expect((await draws()).shadow).toBe(settled.shadow)
})

test('leaving the 3D preview while it is starting causes no errors', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'switch.png')
  await generateMosaic(page, 16, 16)
  await page.getByRole('tablist').evaluate(async list => {
    const open = (name: string) => [...list.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === name)?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    // The renderer starts asynchronously, so leave after a different delay each time.
    for (let delay = 0; delay < 200; delay += 10) {
      open('3D 预览')
      await new Promise(resolve => setTimeout(resolve, delay))
      open('零件清单')
      await new Promise(resolve => setTimeout(resolve, 50))
    }
  })
  await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
  await checkViewer(page)
  await expect(page.getByText('3D 预览暂不可用。请检查浏览器图形加速后重试。')).toHaveCount(0)
})

test('WebGL context loss presents a retry and leaves the design usable', async ({ page }) => {
  await openHome(page)
  await uploadImage(page, 'context.png')
  await generateMosaic(page, 16, 16)
  await page.getByRole('tab', { name: '3D 预览', exact: true }).click()
  await checkViewer(page)
  const canvas = page.locator('[role="tabpanel"] canvas').first()
  await expect.poll(() => canvas.evaluate(element => element instanceof HTMLCanvasElement && Boolean(element.getContext('webgl2')))).toBe(true)
  const previousCanvas = await canvas.elementHandle()
  const actualLoss = await canvas.evaluate(element => {
    if (!(element instanceof HTMLCanvasElement)) return false
    const extension = element.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    extension?.loseContext()
    return Boolean(extension)
  })
  expect(actualLoss, 'use the real WEBGL_lose_context extension').toBe(true)
  await expect(page.getByText('3D 预览暂不可用。请检查浏览器图形加速后重试。')).toBeVisible()
  await page.getByRole('button', { name: '重试 3D', exact: true }).click()
  await checkViewer(page)
  await expect.poll(() => canvas.evaluate(element => {
    if (!(element instanceof HTMLCanvasElement)) return false
    const context = element.getContext('webgl2')
    return Boolean(context && !context.isContextLost())
  })).toBe(true)
  expect(await previousCanvas?.evaluate(element => element.isConnected)).toBe(false)
  await expect(page.getByText('3D 预览暂不可用。请检查浏览器图形加速后重试。')).toHaveCount(0)
  await page.getByRole('tab', { name: '零件清单', exact: true }).click()
  await expect(page.getByRole('tabpanel')).toContainText('共 256 个')
})

test('all main controls remain reachable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)
  await uploadImage(page, 'mobile.png')
  await generateMosaic(page, 16, 16)
  for (const name of ['零件清单', '搭建指南', '导出', '编辑器']) {
    await page.getByRole('tab', { name, exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  }
  await expect(page.getByRole('button', { name: '保存项目', exact: true })).toBeVisible()
})
