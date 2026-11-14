import { describe, expect, it } from 'vitest'
import { calculateCameraFit, zoomAroundTarget } from '../viewer-geometry'
import { PerspectiveCamera, Vector3 } from 'three'

describe('camera framing', () => {
  it('fits a large nonsquare model into a narrow viewport', () => {
    const bounds = { width: 128, depth: 64, height: 25.825 }
    const fit = calculateCameraFit(bounds, 0.5, 45)
    const camera = new PerspectiveCamera(45, 0.5, fit.near, fit.far)
    camera.position.copy(fit.position)
    camera.lookAt(fit.target)
    camera.updateMatrixWorld()
    for (const x of [-64, 64]) for (const y of [0, bounds.height]) for (const z of [-32, 32]) {
      const projected = new Vector3(x, y, z).project(camera)
      expect(Math.abs(projected.x)).toBeLessThan(1)
      expect(Math.abs(projected.y)).toBeLessThan(1)
      expect(projected.z).toBeLessThan(1)
    }
    expect(fit.target.y).toBeCloseTo(bounds.height / 2)
  })
  it('zooms relative to the panned orbit target', () => {
    const camera = new PerspectiveCamera()
    const target = new Vector3(20, 10, 30)
    camera.position.set(20, 10, 130)
    zoomAroundTarget(camera, target, 0.8)
    expect(camera.position.toArray()).toEqual([20, 10, 110])
  })
})
