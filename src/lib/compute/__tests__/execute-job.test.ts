import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initSync } from '@/wasm/brickvision'
import * as kernel from '@/wasm/brickvision'
import { cubeObj } from '../../../../tests/fixtures/kernel-inputs.mjs'
import { executeJob } from '../execute-job'
import { packPalette } from '../palette'

vi.mock('@/wasm/brickvision', { spy: true })
beforeAll(() => { initSync({ module: readFileSync('src/wasm/brickvision_bg.wasm') }) })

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

  it('translates kernel codes and hides internal failures', () => {
    const job = { kind: 'obj' as const, content: 'v 1 2', width: 4, depth: 4, maxLayers: 4, colorId: 1 }
    expect(() => executeJob(job, () => {})).toThrow('OBJ 顶点格式无效')
    vi.mocked(kernel.obj_to_voxels).mockImplementationOnce(() => { throw new WebAssembly.RuntimeError('unreachable') })
    expect(() => executeJob(job, () => {})).toThrow('3D 生成失败')
  })
})
