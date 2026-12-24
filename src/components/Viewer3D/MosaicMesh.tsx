'use client'

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { VoxelGrid } from '@/lib/compute/voxel-grid'
import { getSharedPlateGeometry } from '@/lib/lego/geometry'
import { groupBricks, writeBrickMatrices } from './brick-instances'

function ColorInstancedMesh({ color, positions }: { color: string; positions: Float32Array }) {
  const getThree = useThree(state => state.get)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => getSharedPlateGeometry(), [])

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    writeBrickMatrices(positions, mesh.instanceMatrix.array)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingBox()
    mesh.computeBoundingSphere()
    const { gl, invalidate } = getThree()
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [positions, getThree])

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, positions.length / 3]}
      castShadow
      receiveShadow
      frustumCulled={true}
    >
      <meshStandardMaterial color={color} roughness={0.3} metalness={0} />
    </instancedMesh>
  )
}

export function MosaicMesh({ grid }: { grid: VoxelGrid }) {
  const groups = useMemo(() => groupBricks(grid), [grid])
  return (
    <group>
      {groups.map(group => <ColorInstancedMesh key={group.colorId} color={group.color} positions={group.positions} />)}
    </group>
  )
}
