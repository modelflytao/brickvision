'use client'

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { getColorById } from '@/lib/lego/colors'
import { getSharedPlateGeometry, LEGO_UNITS } from '@/lib/lego/geometry'

interface MosaicMeshProps {
  mosaicData: number[][]
  layers?: number[][][] // 3D 层级数据
  width: number
  height: number
}

interface ColorGroup {
  colorId: number
  color: string
  positions: THREE.Vector3[]
}

// ─── 单色 InstancedMesh ────────────────────────────────────────────────────

interface ColorInstancedMeshProps {
  color: string
  positions: THREE.Vector3[]
}

function ColorInstancedMesh({ color, positions }: ColorInstancedMeshProps) {
  const invalidate = useThree(state => state.invalidate)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const count = positions.length
  const geometry = useMemo(() => getSharedPlateGeometry(), [])

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return

    const dummy = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      dummy.position.copy(positions[i])
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingBox()
    mesh.computeBoundingSphere()
    invalidate()
  }, [positions, count, invalidate])

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, count]}
      castShadow
      receiveShadow
      frustumCulled={true}
    >
      <meshStandardMaterial color={color} roughness={0.3} metalness={0} />
    </instancedMesh>
  )
}

// ─── MosaicMesh ────────────────────────────────────────────────────────────

export function MosaicMesh({ mosaicData, layers, width, height }: MosaicMeshProps) {
  const colorGroups = useMemo<ColorGroup[]>(() => {
    const groups = new Map<number, ColorGroup>()
    const offsetX = -width / 2
    const offsetZ = -height / 2
    const { PLATE_HEIGHT } = LEGO_UNITS

    // 如果有 3D layers 数据
    if (layers && layers.length > 0) {
      for (let layerY = 0; layerY < layers.length; layerY++) {
        const layer = layers[layerY]
        if (!layer) continue

        for (let y = 0; y < layer.length; y++) {
          for (let x = 0; x < layer[y].length; x++) {
            const colorId = layer[y][x]
            if (colorId < 0) continue // 空位置

            const legoColor = getColorById(colorId)
            if (!legoColor) continue

            if (!groups.has(colorId)) {
              groups.set(colorId, { colorId, color: legoColor.hex, positions: [] })
            }

            // Y 位置 = 层索引 × plate 高度
            const yPos = layerY * PLATE_HEIGHT
            groups.get(colorId)!.positions.push(
              new THREE.Vector3(x + offsetX + 0.5, yPos, y + offsetZ + 0.5)
            )
          }
        }
      }
    } else {
      // 传统的 2D 马赛克模式
      for (let y = 0; y < mosaicData.length; y++) {
        for (let x = 0; x < mosaicData[y].length; x++) {
          const colorId = mosaicData[y][x]
          const legoColor = getColorById(colorId)
          if (!legoColor) continue

          if (!groups.has(colorId)) {
            groups.set(colorId, { colorId, color: legoColor.hex, positions: [] })
          }

          groups.get(colorId)!.positions.push(
            new THREE.Vector3(x + offsetX + 0.5, 0, y + offsetZ + 0.5)
          )
        }
      }
    }

    return Array.from(groups.values())
  }, [mosaicData, layers, width, height])

  return (
    <group>
      {colorGroups.map((group) => (
        <ColorInstancedMesh
          key={group.colorId}
          color={group.color}
          positions={group.positions}
        />
      ))}
    </group>
  )
}
