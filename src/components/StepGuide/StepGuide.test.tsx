import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { StepGuide } from './index'

vi.mock('./StepCanvas', () => ({ StepCanvas: ({ matrix }: { matrix: number[][] }) => <div data-testid="matrix">{JSON.stringify(matrix)}</div> }))
afterEach(cleanup)

describe('StepGuide project changes', () => {
  it('uses the selected 3D layer', () => {
    render(<StepGuide grid={gridFromLayers([[[4]], [[1]]])} is3D partsPerStep={1} />)
    fireEvent.click(screen.getByRole('button', { name: '下一步' }))
    expect(screen.getByTestId('matrix').textContent).toBe('[[1]]')
  })

  it('resets navigation when the source matrix becomes smaller', () => {
    const view = render(<StepGuide grid={gridFromLayers([[[0, 1, 4]]])} is3D={false} partsPerStep={1} />)
    fireEvent.click(screen.getByRole('button', { name: '最后一步' }))
    view.rerender(<StepGuide grid={gridFromLayers([[[15]]])} is3D={false} partsPerStep={1} />)
    expect(screen.getByText('1 / 1')).toBeTruthy()
    expect(screen.getByTestId('matrix').textContent).toBe('[[15]]')
  })
})
