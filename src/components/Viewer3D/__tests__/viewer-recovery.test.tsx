import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Viewer3D } from '../index'

const renderer = vi.hoisted(() => ({ fail: true }))
vi.mock('../Scene', () => ({ Scene: ({ children }: { children: React.ReactNode }) => {
  if (renderer.fail) throw new Error('WebGL unavailable')
  return <div data-testid="scene">{children}</div>
} }))
vi.mock('../MosaicMesh', () => ({ MosaicMesh: () => <span>Rendered bricks</span> }))
afterEach(cleanup)

describe('3D renderer recovery', () => {
  it('shows a recoverable error and retries without losing project data', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderer.fail = true
    render(<Viewer3D grid={{ width: 1, depth: 1, layers: 1, cells: Int32Array.of(1) }} />)
    expect(screen.getByText(/3D 预览暂不可用/)).toBeInTheDocument()
    renderer.fail = false
    fireEvent.click(screen.getByRole('button', { name: /重试 3D/ }))
    expect(screen.getByTestId('scene')).toBeInTheDocument()
    expect(screen.getByText('Rendered bricks')).toBeInTheDocument()
    consoleError.mockRestore()
  })
})
