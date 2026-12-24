'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, events as createPointerEvents, useThree, type CanvasProps } from '@react-three/fiber'
import { OrbitControls, PerspectiveCamera } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { calculateCameraFit, zoomAroundTarget, type ModelBounds } from './viewer-geometry'

export interface SceneHandle { resetCamera(): void; zoomIn(): void; zoomOut(): void }
interface SceneProps {
  children: React.ReactNode
  showGrid?: boolean
  bounds?: ModelBounds
  onContextLost?: (message: string) => void
}
const DEFAULT_BOUNDS: ModelBounds = { width: 32, depth: 32, height: 0.625 }

/** Neither the light nor the bricks move with the camera, so MosaicMesh requests new shadows only when bricks change. */
const SHADOWS = { autoUpdate: false }

/** The canvas starts asynchronously and has no element to listen to if the viewer closed meanwhile. */
const createSafeEvents: NonNullable<CanvasProps['events']> = store => {
  const manager = createPointerEvents(store)
  return { ...manager, connect: (target: HTMLElement | null) => { if (target) manager.connect?.(target) } }
}

function CameraController({ controlsRef, bounds }: { controlsRef: React.RefObject<OrbitControlsImpl | null>; bounds: ModelBounds }) {
  const defaultCamera = useThree(state => state.camera)
  const size = useThree(state => state.size)
  const invalidate = useThree(state => state.invalidate)
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !(controls.object instanceof THREE.PerspectiveCamera)) return
    const camera = controls.object
    const fit = calculateCameraFit(bounds, size.width / Math.max(1, size.height), camera.fov)
    camera.position.copy(fit.position)
    camera.near = fit.near
    camera.far = fit.far
    camera.updateProjectionMatrix()
    controls.target.copy(fit.target)
    controls.minDistance = Math.max(0.5, fit.distance * 0.05)
    controls.maxDistance = fit.distance * 5
    controls.update()
    controls.saveState()
    invalidate()
  }, [bounds, defaultCamera, controlsRef, size.width, size.height, invalidate])
  return <OrbitControls ref={controlsRef} enablePan enableZoom enableRotate maxPolarAngle={Math.PI / 2} />
}

function ContextMonitor({ onContextLost }: Pick<SceneProps, 'onContextLost'>) {
  const gl = useThree(state => state.gl)
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault()
      onContextLost?.('图形上下文已丢失，请重试 3D 预览')
    }
    gl.domElement.addEventListener('webglcontextlost', lost)
    return () => gl.domElement.removeEventListener('webglcontextlost', lost)
  }, [gl, onContextLost])
  return null
}

export const Scene = forwardRef<SceneHandle, SceneProps>(function Scene(
  { children, showGrid = true, bounds = DEFAULT_BOUNDS, onContextLost }, ref,
) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  useImperativeHandle(ref, () => ({
    resetCamera() { controlsRef.current?.reset() },
    zoomIn() {
      const controls = controlsRef.current
      if (controls?.object instanceof THREE.PerspectiveCamera) {
        zoomAroundTarget(controls.object, controls.target, 0.8)
        controls.update()
      }
    },
    zoomOut() {
      const controls = controlsRef.current
      if (controls?.object instanceof THREE.PerspectiveCamera) {
        zoomAroundTarget(controls.object, controls.target, 1.25)
        controls.update()
      }
    },
  }), [])
  const extent = Math.max(bounds.width, bounds.depth, bounds.height)
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      shadows={SHADOWS}
      events={createSafeEvents}
      fallback={<div role="alert">设备不支持 WebGL，请使用支持 WebGL 的浏览器查看 3D。</div>}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 }}
      style={{ background: '#1a1a1a' }}
    >
      <PerspectiveCamera makeDefault fov={45} />
      <CameraController controlsRef={controlsRef} bounds={bounds} />
      <ContextMonitor onContextLost={onContextLost} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[extent, extent * 2, extent]} intensity={1.2} castShadow shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-extent} shadow-camera-right={extent} shadow-camera-top={extent} shadow-camera-bottom={-extent} shadow-camera-far={extent * 6} />
      <directionalLight position={[-extent, extent, -extent]} intensity={0.4} />
      {showGrid && <gridHelper args={[Math.max(bounds.width, bounds.depth) + 2, Math.max(bounds.width, bounds.depth) + 2, '#444', '#222']} position={[0, -0.02, 0]} />}
      {children}
    </Canvas>
  )
})
