import { deflateSync, inflateSync } from 'node:zlib'
import { readFile } from 'node:fs/promises'
import { expect, type Download, type Page, type TestInfo } from '@playwright/test'

export interface SavedProject {
  id: string
  name: string
  width: number
  height: number
  colorMode: 'common' | 'precise'
  sourceType?: 'image' | 'obj' | 'depth'
  mosaicData: number[][]
  layers?: number[][][]
  partsList: { colorId: number; quantity: number }[]
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (const value of buffer) {
    crc ^= value
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(kind: string, content: Buffer): Buffer {
  const name = Buffer.from(kind)
  const size = Buffer.alloc(4)
  size.writeUInt32BE(content.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([name, content])))
  return Buffer.concat([size, name, content, checksum])
}

export function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number] = () => [244, 244, 244, 255]): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const rows = Buffer.alloc(height * (width * 4 + 1))
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = y * (width * 4 + 1) + 1 + x * 4
    rows.set(pixel(x, y), offset)
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

export const imageFile = (name: string, buffer = png(64, 64, (x, y) => (x + y) % 2 ? [180, 0, 0, 255] : [244, 244, 244, 255])) => ({ name, mimeType: 'image/png', buffer })

export async function openHome(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '新建项目', exact: true })).toBeEnabled()
}

export async function uploadImage(page: Page, name = 'mosaic.png', buffer?: Buffer): Promise<void> {
  await page.getByLabel('上传图片文件').setInputFiles(imageFile(name, buffer))
  await expect(page.getByRole('button', { name: '开始处理', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '开始处理', exact: true }).click()
  await expect(page.getByRole('button', { name: '生成马赛克', exact: true })).toBeVisible()
}

export async function configureMosaic(page: Page, width: number, height: number): Promise<void> {
  await page.getByLabel('保持原图比例').uncheck()
  await page.locator('#mosaic-width').fill(String(width))
  await page.locator('#mosaic-height').fill(String(height))
}

export async function generateMosaic(page: Page, width: number, height: number): Promise<void> {
  await configureMosaic(page, width, height)
  await page.getByRole('button', { name: '生成马赛克', exact: true }).click()
  await expect(page.getByRole('tab', { name: '3D 预览', exact: true })).toBeEnabled()
  await expect(page.getByText(`${width} × ${height} studs`, { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '取消生成', exact: true })).toHaveCount(0)
}

export async function readSavedProjects(page: Page): Promise<SavedProject[]> {
  return page.evaluate(async () => new Promise<SavedProject[]>((resolve, reject) => {
    const open = indexedDB.open('BrickVisionDB')
    open.onerror = () => reject(new Error('cannot open project database'))
    open.onsuccess = () => {
      const database = open.result
      const request: IDBRequest<SavedProject[]> = database.transaction('projects').objectStore('projects').getAll()
      request.onerror = () => { database.close(); reject(new Error('cannot read saved projects')) }
      request.onsuccess = () => { database.close(); resolve(request.result) }
    }
  }))
}

export async function saveAndRead(page: Page, name: string): Promise<SavedProject> {
  await page.getByRole('button', { name: '保存项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存项目', exact: true })).toBeEnabled()
  await expect.poll(async () => (await readSavedProjects(page)).some(project => project.name === name)).toBe(true)
  const project = (await readSavedProjects(page)).find(project => project.name === name)
  if (!project) throw new Error(`Saved project ${name} missing`)
  return project
}

export async function checkViewer(page: Page): Promise<void> {
  await expect.poll(async () => await page.locator('[role="tabpanel"] canvas').count() > 0 || await page.getByText(/3D 预览暂不可用|设备不支持 WebGL/).count() > 0).toBe(true)
  await expect(page.getByRole('button', { name: '重置视角', exact: true })).toBeVisible()
}

export async function openHistory(page: Page): Promise<void> {
  const details = page.locator('details').filter({ hasText: '已保存项目' }).first()
  await expect(details).toBeVisible()
  if (await details.getAttribute('open') === null) await details.locator('summary').first().click()
}

export async function downloadBytes(page: Page, button: string | RegExp, testInfo: TestInfo): Promise<Buffer> {
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: button, exact: typeof button === 'string' }).click()
  const download: Download = await event
  const destination = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(destination)
  await testInfo.attach(download.suggestedFilename(), { path: destination })
  return readFile(destination)
}

export function parseCsv(buffer: Buffer): { quantity: number; fields: string[] }[] {
  const lines = buffer.toString('utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  expect(lines.shift()).toBe('颜色,零件编号,零件名称,数量')
  return lines.map(line => {
    const fields = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(match => (match[1] ?? match[2]).replace(/""/g, '"'))
    expect(fields).toHaveLength(4)
    expect(fields[1]).toBe('3024')
    const quantity = Number(fields[3])
    expect(Number.isSafeInteger(quantity) && quantity > 0).toBe(true)
    return { quantity, fields }
  })
}

export function parseLDraw(buffer: Buffer): { x: number; y: number; z: number; code: number }[] {
  return buffer.toString('utf8').split(/\r?\n/).filter(line => line.startsWith('1 ')).map(line => {
    const fields = line.trim().split(/\s+/)
    expect(fields).toHaveLength(15)
    expect(fields.slice(5, 14)).toEqual(['1', '0', '0', '0', '1', '0', '0', '0', '1'])
    expect(fields[14]).toBe('3024.dat')
    const [code, x, y, z] = fields.slice(1, 5).map(Number)
    expect([code, x, y, z].every(Number.isFinite)).toBe(true)
    return { code, x, y, z }
  })
}

export function pdfContent(buffer: Buffer): string {
  const raw = buffer.toString('latin1')
  expect(raw.startsWith('%PDF-')).toBe(true)
  expect(raw).toContain('%%EOF')
  const streams: string[] = []
  for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const dictionary = raw.slice(Math.max(0, (match.index ?? 0) - 180), match.index)
    if (dictionary.includes('/FlateDecode')) streams.push(inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1'))
    else streams.push(match[1])
  }
  return [raw, ...streams].join('\n')
}

export async function verifyAllExports(page: Page, testInfo: TestInfo, width: number, height: number, parts: number, layers = 1): Promise<void> {
  await page.getByRole('tab', { name: '导出', exact: true }).click()
  const pngData = await downloadBytes(page, '下载 PNG', testInfo)
  expect(pngData.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect([pngData.readUInt32BE(16), pngData.readUInt32BE(20)]).toEqual([width * 20, height * 20])
  const csv = parseCsv(await downloadBytes(page, '下载零件清单', testInfo))
  expect(csv.reduce((sum, row) => sum + row.quantity, 0)).toBe(parts)
  const ldraw = parseLDraw(await downloadBytes(page, /下载 LDraw 文件/, testInfo))
  expect(ldraw).toHaveLength(parts)
  expect(new Set(ldraw.map(part => `${part.x},${part.y},${part.z}`)).size).toBe(parts)
  expect(Math.min(...ldraw.map(part => part.x))).toBe(0)
  expect(Math.max(...ldraw.map(part => part.x))).toBe((width - 1) * 20)
  expect(Math.min(...ldraw.map(part => part.z))).toBe(0)
  expect(Math.max(...ldraw.map(part => part.z))).toBe((height - 1) * 20)
  expect(new Set(ldraw.map(part => part.y)).size).toBe(layers)
  expect(Math.min(...ldraw.map(part => part.y))).toBe(layers === 1 ? 0 : -(layers - 1) * 8)
  expect(ldraw.every(part => part.x % 20 === 0 && part.z % 20 === 0 && part.y % 8 === 0)).toBe(true)
  const pdf = pdfContent(await downloadBytes(page, '下载 PDF 指南', testInfo))
  expect(pdf).toContain(`${width} x ${height} studs`)
  expect(pdf).toContain(`${parts} parts`)
  expect(pdf).toContain('Rows and columns start at 1')
  expect((pdf.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThanOrEqual(3)
}

export function cubeObj(x = 1, y = 1, z = 1, negative = false): string {
  const vertices = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0], [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]]
  const faces = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [4, 8, 7, 3], [1, 5, 8, 4], [2, 3, 7, 6]]
  return [...vertices.map(vertex => `v ${vertex.join(' ')}`), ...faces.map(face => `f ${face.map(index => negative ? index - 9 : index).join(' ')}`)].join('\n')
}

export async function delayWorkerPosts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      postMessage(message: unknown, transfer?: Transferable[] | StructuredSerializeOptions) {
        setTimeout(() => {
          if (Array.isArray(transfer)) super.postMessage(message, transfer)
          else super.postMessage(message, transfer)
        }, 1500)
      }
    }
  })
}
