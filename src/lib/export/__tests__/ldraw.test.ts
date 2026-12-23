import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { executeJob } from '@/lib/compute/execute-job'
import type { KernelJob } from '@/lib/compute/protocol'
import { gridFromLayers } from '@/lib/compute/voxel-grid'
import { ControlledWorker } from '@/test/controlled-worker'
import { initSync } from '@/wasm/brickvision'
import { buildLDraw, downloadLDraw, LDRAW_COLOR_MAP } from '../ldraw'

vi.mock('@/lib/compute/kernel', () => ({ loadKernel: () => Promise.resolve(null) }))

/** Computes jobs with the real kernel, without a separate thread. */
class KernelWorker extends ControlledWorker {
  postMessage = vi.fn((message: { type: string; job?: KernelJob }) => {
    if (message.job) this.job = message.job
    if (message.type === 'kernel' && this.job) this.reply({ type: 'complete', result: executeJob(this.job, () => {}) })
  })
  private job: KernelJob | null = null
}
const exported = async (layers: number[][][], name = 'test') => (await buildLDraw(gridFromLayers(layers), name)).text()
const partLines = (text: string) => text.split('\r\n').filter(line => line.startsWith('1 '))

initSync({ module: readFileSync('src/wasm/brickvision_bg.wasm') })
beforeEach(() => { ControlledWorker.instances = []; vi.stubGlobal('Worker', KernelWorker) })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('LDRAW_COLOR_MAP', () => {
  it('maps legacy ids to LDraw codes', () => {
    expect([LDRAW_COLOR_MAP[0], LDRAW_COLOR_MAP[15], LDRAW_COLOR_MAP[4]]).toEqual([0, 15, 4])
    for (let id = 0; id <= 45; id++) {
      if (id !== 16) expect(LDRAW_COLOR_MAP[id]).toBeDefined() // id 16 does not exist
    }
  })
})

describe('buildLDraw', () => {
  it('writes the header, size, part count and footer', async () => {
    const text = await exported([[[0, 0, 0], [0, 0, -1]]])
    expect(text.split('\r\n').slice(0, 10)).toEqual([
      '0 test', '0 Name: test.ldr', '0 Author: BrickVision', '0 !LDRAW_ORG Unofficial_Model',
      '0 !LICENSE Redistributable under CCAL version 2.0 : see CAreadme.txt', '',
      '0 // Size: 3x2 studs', '0 // Layers: 1', '0 // Total parts: 5', '',
    ])
    expect(text.endsWith('3024.dat\r\n\r\n0 // End of file')).toBe(true)
  })

  it('keeps a 2D mosaic on the XZ plane with stud spacing', async () => {
    const lines = partLines(await exported([[[0, 15], [4, 1]]]))
    expect(lines.map(line => line.split(' ').slice(2, 5).map(Number))).toEqual([[0, 0, 0], [20, 0, 0], [0, 0, 20], [20, 0, 20]])
    expect(lines.every(line => line.endsWith(' 3024.dat'))).toBe(true)
  })

  it('exports every 3D layer and skips holes', async () => {
    const lines = partLines(await exported([[[4, -1]], [[-1, 1]]]))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('1 1 20 -8 0 ')
  })

  it('preserves blue and sand yellow LDraw identities', async () => {
    const text = await exported([[[22, 39]]])
    expect(text).toContain('1 73 ')
    expect(text).toContain('1 28 ')
  })

  it('keeps line breaks out of the project name', async () => {
    expect((await exported([[[0]]], '马赛克\r\n0 STEP')).split('\r\n')[0]).toBe('0 马赛克  0 STEP')
  })

  it('leaves the design usable and can be cancelled', async () => {
    vi.stubGlobal('Worker', ControlledWorker)
    const grid = gridFromLayers([[[4]]]), controller = new AbortController()
    const pending = buildLDraw(grid, 'test', { signal: controller.signal })
    expect(ControlledWorker.last.postMessage.mock.calls[0][1]).toEqual([])
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect([...grid.cells]).toEqual([4])
  })

  it('downloads under the project name', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
    const names: string[] = []
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }))
    await downloadLDraw(gridFromLayers([[[4]]]), '小屋')
    expect(click).toHaveBeenCalledOnce()
    expect(names).toEqual(['小屋.ldr'])
  })
})
