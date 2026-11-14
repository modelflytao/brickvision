import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImagePreview } from './ImagePreview'
import { DropZone } from './DropZone'

beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:test') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
describe('recoverable upload failures', () => {
  it('shows an error and reselect action when decoding fails', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement) {
      queueMicrotask(() => this.dispatchEvent(new Event('error')))
    })
    render(<ImagePreview file={new File(['broken'], 'bad.png', { type: 'image/png' })} onRemove={vi.fn()} onConfirm={vi.fn()} />)
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(screen.getByRole('button', { name: '重新选择' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '开始处理' })).not.toBeEnabled()
  })
  it('rejects unsupported images instead of leaving an empty preview', () => {
    const selected = vi.fn()
    const { container } = render(<DropZone onFileSelect={selected} />)
    const input = container.querySelector('input')!
    fireEvent.change(input, { target: { files: [new File(['gif'], 'x.gif', { type: 'image/gif' })] } })
    expect(selected).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toBeVisible()
  })
})
