import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MosaicConfig } from './MosaicConfig'

afterEach(cleanup)
describe('bounded aspect-ratio configuration', () => {
  it.each([[1000, 1], [1, 1000]])('keeps %s:%s output positive and bounded', async (w, h) => {
    const change = vi.fn()
    render(<MosaicConfig originalWidth={w} originalHeight={h} onSettingsChange={change} onGenerate={vi.fn()} />)
    const inputs = screen.getAllByRole('spinbutton')
    for (const input of inputs) expect(Number((input as HTMLInputElement).value)).toBeGreaterThan(0)
    fireEvent.change(inputs[1], { target: { value: '128' } })
    await waitFor(() => {
      const last = change.mock.calls.at(-1)![0]
      expect(last.width).toBeGreaterThan(0)
      expect(last.width).toBeLessThanOrEqual(128)
      expect(last.height).toBeGreaterThan(0)
      expect(last.height).toBeLessThanOrEqual(128)
    })
  })
})
