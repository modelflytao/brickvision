import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StepCanvas } from './StepCanvas'
import { gridFromLayers } from '@/lib/compute/voxel-grid'

const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')
afterEach(() => {
  cleanup()
  if (original) Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', original)
})

describe('StepCanvas rendering', () => {
  it('distinguishes completed, current and future cells and derives dimensions', () => {
    const fills: { color: string; alpha: number }[] = []
    const context = {
      fillStyle: '', globalAlpha: 1, strokeStyle: '', lineWidth: 1, font: '', textAlign: '',
      clearRect() {}, strokeRect() {}, fillText() {},
      fillRect() { fills.push({ color: this.fillStyle, alpha: this.globalAlpha }) },
    }
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { configurable: true, value: () => context })
    // Cells of the layer below must not appear.
    const grid = gridFromLayers([[[0, 0, 0, 0]], [[4, 1, -1, 15]]])
    render(<StepCanvas grid={grid} range={{ layerIndex: 1, start: 5, end: 6, colorCount: 1 }} stepNumber={2} />)
    expect(fills).toEqual([{ color: '#C91A09', alpha: 0.45 }, { color: '#0055BF', alpha: 1 }, { color: '#E5E7EB', alpha: 1 }])
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('第 2 步搭建位置，4 列、1 行')
    expect(Number(screen.getByRole('img').getAttribute('width'))).toBeGreaterThan(0)
  })
})
