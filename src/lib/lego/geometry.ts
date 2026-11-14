import * as THREE from 'three'

// LEGO 尺寸常量 (Three.js 相对单位，1 unit = 1 stud 宽)

export const LEGO_UNITS = {
  // 1×1 Plate 尺寸
  STUD_DIAMETER: 0.6,    // 4.8 mm / 8 mm
  STUD_HEIGHT: 0.225,    // 1.8 mm / 8 mm
  PLATE_HEIGHT: 0.4,     // 3.2 mm / 8 mm; 8 LDU / 20 LDU
  PLATE_WIDTH: 1.0,      // 1 stud = 1 单位

  // 1×1 Brick 高度 = 3 × plate
  BRICK_HEIGHT: 1.2,

  // 渲染参数
  STUD_SEGMENTS: 16,     // stud 圆柱分段数
} as const

/** Expand source indices before concatenating triangle vertices. */
export function createPlateGeometry(): THREE.BufferGeometry {
  const { PLATE_WIDTH, PLATE_HEIGHT, STUD_DIAMETER, STUD_HEIGHT, STUD_SEGMENTS } = LEGO_UNITS
  const plate = new THREE.BoxGeometry(PLATE_WIDTH * 0.95, PLATE_HEIGHT, PLATE_WIDTH * 0.95)
  plate.translate(0, PLATE_HEIGHT / 2, 0)
  const stud = new THREE.CylinderGeometry(STUD_DIAMETER / 2, STUD_DIAMETER / 2, STUD_HEIGHT, STUD_SEGMENTS)
  stud.translate(0, PLATE_HEIGHT + STUD_HEIGHT / 2, 0)
  const positions: number[] = [], normals: number[] = []
  for (const source of [plate, stud]) {
    const expanded = source.toNonIndexed()
    const position = expanded.getAttribute('position'), normal = expanded.getAttribute('normal')
    for (let index = 0; index < position.count; index++) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
      normals.push(normal.getX(index), normal.getY(index), normal.getZ(index))
    }
    expanded.dispose()
    source.dispose()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

let sharedPlateGeometry: THREE.BufferGeometry | undefined
export function getSharedPlateGeometry(): THREE.BufferGeometry {
  sharedPlateGeometry ??= createPlateGeometry()
  return sharedPlateGeometry
}

/**
 * 返回 LEGO 零件标准材质参数
 */
export function createLegoMaterial(hexColor: string): {
  color: string
  roughness: number
  metalness: number
} {
  return {
    color: hexColor,
    roughness: 0.3,
    metalness: 0.0,
  }
}
