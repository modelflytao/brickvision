import { afterEach, describe, expect, it, vi } from 'vitest'
import '../voxel.worker'
import { getAllColors } from '../colors'

afterEach(() => vi.restoreAllMocks())

describe('real voxel worker message handler', () => {
  it('executes depth processing and emits progress and a valid completed model', () => {
    const postMessage = vi.spyOn(self, 'postMessage').mockImplementation(() => {})
    const rgba = new Uint8ClampedArray([255, 255, 255, 255])
    self.onmessage?.(new MessageEvent('message', { data: { type: 'depth', rgbData: rgba, depthData: rgba, imageWidth: 1, imageHeight: 1, width: 1, height: 1, maxLayers: 2, colorMode: 'common' } }))
    expect(postMessage).toHaveBeenCalledWith({ type: 'progress', progress: 100 })
    const white = getAllColors().find(color => color.ldrawCode === 15)
    expect(white).toBeDefined()
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'complete', layers: [[[white?.id]], [[white?.id]]] })
  })
  it('returns validation errors instead of reporting successful empty models', () => {
    const postMessage = vi.spyOn(self, 'postMessage').mockImplementation(() => {})
    self.onmessage?.(new MessageEvent('message', { data: { type: 'depth', rgbData: new Uint8ClampedArray(4), depthData: new Uint8ClampedArray(4), imageWidth: 1, imageHeight: 1, width: 1, height: 1, maxLayers: 2, colorMode: 'common' } }))
    expect(postMessage).toHaveBeenCalledWith({ type: 'error', error: expect.stringMatching(/有效深度/) })
  })
})
