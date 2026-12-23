import { describe, expect, it } from 'vitest'
import { kernelErrorMessage } from '../kernel-errors'

describe('kernel error wording', () => {
  it('covers exactly the codes defined by the kernel', () => {
    expect(kernelErrorMessage(1)).toBe('图像像素缓冲区尺寸无效')
    expect(kernelErrorMessage(29)).toBe('当前网格未采样到实体，请增大尺寸或检查模型')
    expect(kernelErrorMessage(31)).toBe('颜色缺少 LDraw 映射')
  })

  it('falls back to a general message for unknown codes', () => {
    for (const code of [0, 32, -1, 1.5, NaN]) expect(kernelErrorMessage(code)).toBe('3D 生成失败')
  })
})
