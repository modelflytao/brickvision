import { describe, expect, it } from 'vitest'

describe('project validation and derived data', () => {
  it('provides a shared project validation module', async () => {
    await expect(import('../project')).resolves.toHaveProperty('validateMatrix')
  })

  it('rejects ragged matrices and unknown colors', async () => {
    const { validateMatrix } = await import('../project')
    expect(() => validateMatrix([[15], [15, 15]])).toThrow()
    expect(() => validateMatrix([[999999]])).toThrow()
    expect(() => validateMatrix([[-1]])).toThrow()
    expect(validateMatrix([[-1, 15]], { allowHoles: true })).toEqual({ width: 2, height: 1 })
  })

  it('requires layer dimensions to agree and counts occupied voxels only', async () => {
    const { validateLayers, buildPartsListFromLayers } = await import('../project')
    expect(() => validateLayers([[[15]], [[15, 15]]])).toThrow()
    const layers = [[[15, -1]], [[15, 0]]]
    expect(validateLayers(layers)).toEqual({ width: 2, height: 1, layerCount: 2 })
    expect(buildPartsListFromLayers(layers).map(({ colorId, quantity }) => [colorId, quantity])).toEqual([[15, 2], [0, 1]])
  })

  it('bounds layer count and the total voxel allocation', async () => {
    const { validateLayers } = await import('../project')
    expect(() => validateLayers(Array.from({ length: 65 }, () => [[15]]))).toThrow()
    expect(() => validateLayers(Array.from({ length: 17 }, () => Array.from({ length: 128 }, () => Array(128).fill(15))))).toThrow()
  })

  it('normalizes stale metadata and parts from valid generated data', async () => {
    const { createImageProject, normalizeProject } = await import('../project')
    const draft = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    const project = normalizeProject({ ...draft, mosaicData: [[15, 0]], partsList: [] })
    expect([project.width, project.height]).toEqual([2, 1])
    expect(project.partsList.reduce((sum, part) => sum + part.quantity, 0)).toBe(2)
    expect(project.createdAt).toBeInstanceOf(Date)
  })

  it('rejects corrupted dates, blob image URLs and oversized projects', async () => {
    const { createImageProject, normalizeProject } = await import('../project')
    const draft = createImageProject('photo', 'data:image/png;base64,eA==', 32, 32)
    expect(() => normalizeProject({ ...draft, createdAt: 'nonsense' })).toThrow()
    expect(() => normalizeProject({ ...draft, originalImage: 'blob:expired' })).toThrow()
    expect(() => createImageProject('photo', draft.originalImage, 129, 1)).toThrow()
  })

  it('preserves explicit model and depth source types without inventing an image', async () => {
    const { createModelProject, createImageProject, normalizeProject } = await import('../project')
    expect(createModelProject('model.obj')).toMatchObject({ sourceType: 'obj', originalImage: '', width: 1, height: 1, mosaicData: [] })
    const image = createImageProject('depth', 'data:image/png;base64,eA==', 32, 32)
    expect(normalizeProject({ ...image, sourceType: 'depth' }).sourceType).toBe('depth')
    expect(() => normalizeProject({ ...image, sourceType: 'image', originalImage: '' })).toThrow()
  })
})
