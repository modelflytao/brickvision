import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cubeObj } from '../../../../tests/fixtures/kernel-inputs.mjs'
import type { WorkerInput } from '../protocol'

const kernel: WorkerInput = { type: 'kernel', module: new WebAssembly.Module(readFileSync('src/wasm/brickvision_bg.wasm')) }
const job = (content: string): WorkerInput => ({ type: 'job', job: { kind: 'obj', content, width: 4, depth: 4, maxLayers: 10, colorId: 1 } })
const deliver = (data: WorkerInput) => self.onmessage?.(new MessageEvent('message', { data }))
const postMessage = vi.spyOn(self, 'postMessage')

beforeEach(async () => {
  postMessage.mockReset().mockImplementation(() => {})
  vi.resetModules()
  await import('../compute.worker')
})
afterEach(() => { self.onmessage = null })

describe('real compute worker message handler', () => {
  it.each([[job(cubeObj), kernel], [kernel, job(cubeObj)]])('runs once both messages have arrived, in either order (%#)', (first, second) => {
    deliver(first)
    expect(postMessage).not.toHaveBeenCalled()
    deliver(second)
    const cells = new Int32Array(160).fill(1)
    expect(postMessage).toHaveBeenCalledWith({ type: 'progress', progress: 100 }, { transfer: [] })
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'complete', result: { kind: 'grid', grid: { width: 4, depth: 4, layers: 10, cells } } }, { transfer: [cells.buffer] })
  })

  it('transfers exported bytes', () => {
    deliver({ type: 'job', job: { kind: 'ldraw', cells: Int32Array.of(4), width: 1, depth: 1, layers: 1, colorIds: Int32Array.of(4), ldrawCodes: Int32Array.of(4) } })
    deliver(kernel)
    const bytes = new Uint8Array(Buffer.from('1 4 0 0 0 1 0 0 0 1 0 0 0 1 3024.dat'))
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'complete', result: { kind: 'bytes', bytes } }, { transfer: [bytes.buffer] })
  })

  it('returns validation errors instead of reporting successful empty models', () => {
    deliver(job('# empty'))
    deliver(kernel)
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'error', error: 'OBJ 必须包含顶点和面' }, { transfer: [] })
  })
})
