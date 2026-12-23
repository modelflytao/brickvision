import { describe, expect, it } from 'vitest'
import { gridFromLayers, inspectGrid } from '@/lib/compute/voxel-grid'
import type { MosaicProject } from '@/types'
import { createImageProject, createModelProject, partsFromSummary, projectFromRecord, projectToRecord } from '../project'

const IMAGE = 'data:image/png;base64,eA=='
const draft = () => createImageProject('photo', IMAGE, 32, 32)

function generated(layers: number[][][], is3D: boolean): MosaicProject {
  const grid = gridFromLayers(layers)
  return { ...draft(), grid, is3D, width: grid.width, height: grid.depth, partsList: partsFromSummary(inspectGrid(grid, { allowHoles: is3D })) }
}
const record = (changes: object) => ({ ...projectToRecord(draft()), ...changes })

describe('project records', () => {
  it('round-trips a project that uses legacy color ids', () => {
    const project = generated([[[15, 0], [22, 100015]]], false)
    expect(projectFromRecord(projectToRecord(project))).toEqual(project)
  })

  it('round-trips an ungenerated draft', () => {
    const project = draft()
    expect(project.grid).toBeNull()
    expect(projectToRecord(project)).toMatchObject({ mosaicData: [], partsList: [], is3D: false, width: 32, height: 32 })
    expect(projectFromRecord(projectToRecord(project))).toEqual(project)
  })

  it('round-trips a one-layer 3D project with holes', () => {
    const project = generated([[[15, -1]]], true)
    const loaded = projectFromRecord(projectToRecord(project))
    expect(loaded).toEqual(project)
    expect(loaded.is3D).toBe(true)
  })

  it('writes records readable by the previous release', () => {
    const layers = [[[1, -1]], [[15, 0]]]
    const saved = projectToRecord(generated(layers, true))
    expect(saved).toMatchObject({ mosaicData: [[15, 0]], layers, width: 2, height: 1, is3D: true, sourceType: 'image' })
    expect(saved.partsList.map(part => [part.colorId, part.partName, part.quantity])).toEqual([[0, 'Plate 1×1', 1], [1, 'Plate 1×1', 1], [15, 'Plate 1×1', 1]])
    expect(saved).not.toHaveProperty('grid')
    expect(projectToRecord(generated([[[15, 0]]], false))).not.toHaveProperty('layers')
  })

  it('keeps a stored price estimate and restores dates saved as text', () => {
    const loaded = projectFromRecord(record({ estimatedPrice: 12.5, createdAt: '2026-01-02T00:00:00.000Z' }))
    expect(loaded.estimatedPrice).toBe(12.5)
    expect(loaded.createdAt).toEqual(new Date('2026-01-02T00:00:00.000Z'))
    expect(projectToRecord(loaded).estimatedPrice).toBe(12.5)
  })

  it('derives dimensions and parts from the stored cells', () => {
    const loaded = projectFromRecord(record({ mosaicData: [[15, 0]], partsList: [] }))
    expect([loaded.width, loaded.height]).toEqual([2, 1])
    expect(loaded.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(2)
  })

  it.each([
    ['ragged rows', { mosaicData: [[15], [15, 15]] }, '颜色矩阵每行宽度必须一致'],
    ['unknown colors', { mosaicData: [[999999]] }, '颜色矩阵包含无效颜色'],
    ['fractional colors', { mosaicData: [[1.5]] }, '颜色矩阵包含无效颜色'],
    ['colors that wrap around 32 bits', { mosaicData: [[2 ** 32 + 15]] }, '颜色矩阵包含无效颜色'],
    ['colors stored as text', { mosaicData: [['15']] }, '颜色矩阵包含无效颜色'],
    ['missing colors', { mosaicData: [[null]] }, '颜色矩阵包含无效颜色'],
    ['holes in a mosaic', { mosaicData: [[-1]] }, '颜色矩阵包含无效颜色'],
    ['a matrix that is not a list', { mosaicData: 'x' }, '颜色矩阵格式无效'],
    ['empty rows', { mosaicData: [[]] }, '尺寸必须为 1 到 128 的整数'],
    ['rows that are too long', { mosaicData: [Array(129).fill(15)] }, '尺寸必须为 1 到 128 的整数'],
    ['a model without layers', { is3D: true }, '层数必须为 1 到 64'],
    ['too many layers', { is3D: true, layers: Array(65).fill([[15]]) }, '层数必须为 1 到 64'],
    ['too many cells', { is3D: true, layers: Array(17).fill(Array(128).fill(Array(128).fill(15))) }, '模型体素数量超出限制'],
    ['layers of different sizes', { is3D: true, layers: [[[15]], [[15, 15]]] }, '所有层的尺寸必须一致'],
    ['layers with different row counts', { is3D: true, layers: [[[15]], [[15], [15]]] }, '所有层的尺寸必须一致'],
    ['a model without parts', { is3D: true, layers: [[[-1]]] }, '模型中没有可用零件'],
    ['invalid dates', { createdAt: 'nonsense' }, '项目日期无效'],
    ['expired image URLs', { originalImage: 'blob:expired' }, '项目图片必须为有效的 data URL'],
    ['a photo project without its photo', { originalImage: '' }, '项目图片必须为有效的 data URL'],
    ['oversized drafts', { width: 129 }, '尺寸必须为 1 到 128 的整数'],
    ['unknown color modes', { colorMode: 'other' }, '颜色模式无效'],
    ['unknown sources', { sourceType: 'other' }, '项目来源类型无效'],
    ['missing names', { name: ' ' }, '项目标识或名称无效'],
  ])('rejects %s', (_label, changes, message) => {
    expect(() => projectFromRecord(record(changes))).toThrow(message)
  })

  it('refuses to write invalid projects', () => {
    expect(() => projectToRecord({ ...draft(), originalImage: 'blob:expired' })).toThrow('项目图片必须为有效的 data URL')
    const project = generated([[[15]]], false)
    expect(() => projectToRecord({ ...project, grid: { width: 1, depth: 1, layers: 1, cells: Int32Array.of(999999) } })).toThrow('颜色矩阵包含无效颜色')
    expect(() => projectToRecord({ ...project, grid: { width: 1, depth: 1, layers: 1, cells: Int32Array.of(-1) } })).toThrow('颜色矩阵包含无效颜色')
  })
})

describe('project creation', () => {
  it('preserves explicit model and depth source types without inventing an image', () => {
    expect(createModelProject('model.obj')).toMatchObject({ sourceType: 'obj', originalImage: '', width: 1, height: 1, grid: null, is3D: false })
    expect(projectFromRecord(record({ sourceType: 'depth' })).sourceType).toBe('depth')
    expect(() => createImageProject('photo', IMAGE, 129, 1)).toThrow()
  })

  it('orders parts by quantity and then by color', () => {
    const parts = partsFromSummary({ occupied: 6, counts: new Map([[15, 2], [4, 2], [1, 2]]) })
    expect(parts.map(part => part.colorId)).toEqual([1, 4, 15])
  })
})
