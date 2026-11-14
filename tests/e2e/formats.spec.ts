import { test, expect } from './fixtures'
import { generateMosaic, openHome, saveAndRead } from './helpers'

for (const format of ['image/jpeg', 'image/webp'] as const) {
  test(`valid ${format} input preserves its format and generates a complete mosaic`, async ({ page }) => {
    await openHome(page)
    const dataUrl = await page.evaluate(mime => {
      const canvas = document.createElement('canvas')
      canvas.width = 8; canvas.height = 4
      const context = canvas.getContext('2d')!
      context.fillStyle = '#B40000'; context.fillRect(0, 0, 4, 4)
      context.fillStyle = '#F4F4F4'; context.fillRect(4, 0, 4, 4)
      return canvas.toDataURL(mime, 0.9)
    }, format)
    expect(dataUrl.startsWith(`data:${format};base64,`)).toBe(true)
    const extension = format.split('/')[1]
    const name = `format-${extension}`
    await page.getByLabel('上传图片文件').setInputFiles({ name: `${name}.${extension}`, mimeType: format, buffer: Buffer.from(dataUrl.split(',')[1], 'base64') })
    await expect(page.getByRole('button', { name: '开始处理', exact: true })).toBeEnabled()
    await expect(page.getByAltText('预览图片')).toHaveAttribute('src', new RegExp(`^data:${format};base64,`))
    await page.getByRole('button', { name: '开始处理', exact: true }).click()
    await generateMosaic(page, 16, 16)
    const saved = await saveAndRead(page, name)
    expect(saved.mosaicData).toHaveLength(16)
    expect(saved.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(256)
  })
}
