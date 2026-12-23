import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { initSync } from '@/wasm/brickvision'
import * as kernel from '@/wasm/brickvision'
import { cubeObj } from '../../../../tests/fixtures/kernel-inputs.mjs'
import { executeJob } from '../execute-job'
import { packPalette } from '../palette'

vi.mock('@/wasm/brickvision', { spy: true })
initSync({ module: readFileSync('src/wasm/brickvision_bg.wasm') })

describe('kernel jobs', () => {
  it('matches pixels to a single-layer grid', () => {
    const rgba = Uint8Array.of(255, 255, 255, 255, 0, 0, 0, 0)
    const result = executeJob({ kind: 'match', rgba, width: 2, height: 1, ...packPalette('precise') }, () => {})
    expect(result.grid).toMatchObject({ width: 2, depth: 1, layers: 1 })
    expect(result.grid.cells[0]).toBe(result.grid.cells[1])
  })

  it('voxelizes a model and reports increasing whole percentages', () => {
    const progress: number[] = []
    const { grid } = executeJob({ kind: 'obj', content: cubeObj, width: 4, depth: 4, maxLayers: 10, colorId: 15 }, value => progress.push(value))
    expect(grid).toEqual({ width: 4, depth: 4, layers: 10, cells: new Int32Array(160).fill(15) })
    expect(progress.at(-1)).toBe(100)
    expect(progress.length).toBeLessThanOrEqual(100)
    expect(progress.every((value, index) => Number.isInteger(value) && (index === 0 || value > progress[index - 1]))).toBe(true)
  })

  describe('depth maps', () => {
    const gray = (values: number[]) => Uint8Array.from(values.flatMap(value => [value, value, value, 255]))
    const { ids, rgb: paletteRgb } = packPalette('common')
    const white = executeJob({ kind: 'match', rgba: gray([255]), width: 1, height: 1, ids, rgb: paletteRgb }, () => {}).grid.cells[0]
    const run = (depth: number[], size: { width: number; height: number; maxLayers: number }, onProgress: (value: number) => void = () => {}) =>
      executeJob({ kind: 'depth', rgb: gray(depth.map(() => 255)), depth: gray(depth), imageWidth: depth.length, imageHeight: 1, ...size, ids, paletteRgb }, onProgress).grid

    it('stacks columns by depth and reports progress up to 100', () => {
      const progress: number[] = []
      expect(run([0, 1, 255], { width: 3, height: 1, maxLayers: 2 }, value => progress.push(value))).toEqual({
        width: 3, depth: 1, layers: 2, cells: Int32Array.of(-1, white, white, -1, -1, white),
      })
      expect(progress.at(-1)).toBe(100)
    })

    it('takes the depth range from the whole image, not only from sampled pixels', () => {
      const depth = Array<number>(100_000).fill(100)
      depth[0] = 1
      depth[99_999] = 199
      const grid = run(depth, { width: 1, height: 1, maxLayers: 3 })
      expect([...grid.cells]).toEqual([white, white, -1])
    })

    it('reports images without usable depth', () => {
      expect(() => run([0], { width: 1, height: 1, maxLayers: 2 })).toThrow('深度图没有有效深度：0 和透明像素均为空')
      expect(() => run([200, 0, 0], { width: 1, height: 1, maxLayers: 2 })).toThrow('当前采样尺寸没有有效深度，请增大尺寸或调整深度图')
    })
  })

  it('translates kernel codes and hides internal failures', () => {
    const job = { kind: 'obj' as const, content: 'v 1 2', width: 4, depth: 4, maxLayers: 4, colorId: 1 }
    expect(() => executeJob(job, () => {})).toThrow('OBJ 顶点格式无效')
    vi.mocked(kernel.obj_to_voxels).mockImplementationOnce(() => { throw new WebAssembly.RuntimeError('unreachable') })
    expect(() => executeJob(job, () => {})).toThrow('3D 生成失败')
  })
})
