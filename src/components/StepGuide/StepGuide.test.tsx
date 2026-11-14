import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StepGuide } from './index'

vi.mock('./StepCanvas', () => ({ StepCanvas: ({ matrix }: { matrix: number[][] }) => <div data-testid="matrix">{JSON.stringify(matrix)}</div> }))
afterEach(cleanup)

describe('StepGuide project changes', () => {
  it('uses the selected 3D layer', () => {
    render(<StepGuide mosaicData={[[4]]} layers={[[[4]], [[1]]]} width={100} height={100} partsPerStep={1} />)
    fireEvent.click(screen.getByRole('button', { name: '下一步' }))
    expect(screen.getByTestId('matrix').textContent).toBe('[[1]]')
  })

  it('resets navigation when the source matrix becomes smaller', () => {
    const view = render(<StepGuide mosaicData={[[0, 1, 4]]} width={3} height={1} partsPerStep={1} />)
    fireEvent.click(screen.getByRole('button', { name: '最后一步' }))
    view.rerender(<StepGuide mosaicData={[[15]]} width={30} height={30} partsPerStep={1} />)
    expect(screen.getByText('1 / 1')).toBeTruthy()
    expect(screen.getByTestId('matrix').textContent).toBe('[[15]]')
  })
})
