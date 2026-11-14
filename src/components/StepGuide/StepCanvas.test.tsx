import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StepCanvas } from './StepCanvas'
import type { BuildStep } from '@/types'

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
    const completed: BuildStep = { stepNumber: 1, totalSteps: 3, parts: [{ partNum: '3024', colorId: 4, positions: [{ x: 0, y: 0 }] }] }
    const current: BuildStep = { stepNumber: 2, totalSteps: 3, parts: [{ partNum: '3024', colorId: 1, positions: [{ x: 1, y: 0 }] }] }
    render(<StepCanvas matrix={[[4, 1, 15]]} currentStep={current} completedSteps={[completed]} width={100} height={100} />)
    expect(fills).toEqual([{ color: '#C91A09', alpha: 0.45 }, { color: '#0055BF', alpha: 1 }, { color: '#E5E7EB', alpha: 1 }])
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('3 列、1 行')
    expect(Number(screen.getByRole('img').getAttribute('width'))).toBeGreaterThan(0)
  })
})
