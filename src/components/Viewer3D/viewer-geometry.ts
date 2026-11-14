import { PerspectiveCamera, Vector3 } from 'three'

export interface ModelBounds { width: number; depth: number; height: number }

export function calculateCameraFit(bounds: ModelBounds, aspect: number, fov: number) {
  const radius = Math.max(0.5, Math.hypot(bounds.width, bounds.depth, bounds.height) / 2)
  const verticalHalfFov = fov * Math.PI / 360
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.max(0.01, aspect))
  const distance = radius / Math.sin(Math.min(verticalHalfFov, horizontalHalfFov)) * 1.15
  const target = new Vector3(0, bounds.height / 2, 0)
  const position = new Vector3(0.8, 1.1, 1.6).normalize().multiplyScalar(distance).add(target)
  return { target, position, near: Math.max(0.01, distance / 1000), far: Math.max(100, distance + radius * 5), distance }
}

export function zoomAroundTarget(camera: PerspectiveCamera, target: Vector3, factor: number): void {
  camera.position.sub(target).multiplyScalar(factor).add(target)
}
