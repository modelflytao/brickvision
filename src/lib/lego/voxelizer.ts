import { findClosestColor, getColorById } from './colors'
import { LEGO_UNITS } from './geometry'

// Layers use [layerY][rowZ][columnX]; -1 denotes an empty cell.
export const VOXEL_LIMITS = { width: 128, depth: 128, layers: 64, cells: 262144, faces: 20000, vertices: 60000, objBytes: 8 * 1024 * 1024 } as const
export interface VoxelProgressOptions {
  onProgress?: (progress: number) => void
  targetHeight?: number
}
function integerWithin(value: number, max: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`${label}必须是 1–${max} 的整数`)
}
function validateSize(width: number, depth: number, layers: number): void {
  integerWithin(width, VOXEL_LIMITS.width, '宽度')
  integerWithin(depth, VOXEL_LIMITS.depth, '深度')
  integerWithin(layers, VOXEL_LIMITS.layers, '层数')
  if (width * depth * layers > VOXEL_LIMITS.cells) throw new Error(`体素网格不能超过 ${VOXEL_LIMITS.cells} 格`)
}
function emptyLayers(width: number, depth: number, count: number): number[][][] {
  return Array.from({ length: count }, () => Array.from({ length: depth }, () => Array<number>(width).fill(-1)))
}

export function depthToLayers(
  rgb: Uint8ClampedArray, depth: Uint8ClampedArray, imageWidth: number, imageHeight: number,
  targetWidth: number, maxLayers: number, colorMode: 'precise' | 'common' = 'common',
  options: VoxelProgressOptions = {},
): number[][][] {
  integerWithin(imageWidth, 8192, '原图宽度')
  integerWithin(imageHeight, 8192, '原图高度')
  if (imageWidth * imageHeight > 16_777_216) throw new Error('输入图片不能超过 1600 万像素')
  if (!(rgb instanceof Uint8ClampedArray) || !(depth instanceof Uint8ClampedArray) || rgb.length !== imageWidth * imageHeight * 4 || depth.length !== rgb.length) throw new Error('RGB 图与深度图必须具有相同尺寸和完整 RGBA 数据')
  if (colorMode !== 'common' && colorMode !== 'precise') throw new Error('无效颜色模式')
  const targetHeight = options.targetHeight ?? Math.max(1, Math.round(targetWidth * imageHeight / imageWidth))
  validateSize(targetWidth, targetHeight, maxLayers)
  let minimum = 255, maximum = 0
  for (let index = 0; index < depth.length; index += 4) {
    const value = depth[index]
    if (value > 0 && depth[index + 3] > 0 && rgb[index + 3] > 0) {
      minimum = Math.min(minimum, value)
      maximum = Math.max(maximum, value)
    }
  }
  if (maximum === 0) throw new Error('深度图没有有效深度：0 和透明像素均为空')
  const layers = emptyLayers(targetWidth, targetHeight, maxLayers)
  const colorCache = new Map<number, number>()
  let occupied = 0
  options.onProgress?.(5)
  for (let z = 0; z < targetHeight; z++) {
    const sourceZ = Math.min(imageHeight - 1, Math.floor((z + 0.5) * imageHeight / targetHeight))
    for (let x = 0; x < targetWidth; x++) {
      const sourceX = Math.min(imageWidth - 1, Math.floor((x + 0.5) * imageWidth / targetWidth))
      const index = (sourceZ * imageWidth + sourceX) * 4
      const value = depth[index]
      if (value === 0 || depth[index + 3] === 0 || rgb[index + 3] === 0) continue
      const levelCount = maximum === minimum ? maxLayers : 1 + Math.round((value - minimum) / (maximum - minimum) * (maxLayers - 1))
      const key = (rgb[index] << 16) | (rgb[index + 1] << 8) | rgb[index + 2]
      let colorId = colorCache.get(key)
      if (colorId === undefined) {
        colorId = findClosestColor(rgb[index], rgb[index + 1], rgb[index + 2], colorMode === 'common').id
        colorCache.set(key, colorId)
      }
      for (let y = 0; y < levelCount; y++) layers[y][z][x] = colorId
      occupied += levelCount
    }
    options.onProgress?.(5 + Math.round((z + 1) / targetHeight * 95))
  }
  if (occupied === 0) throw new Error('当前采样尺寸没有有效深度，请增大尺寸或调整深度图')
  return layers
}

type Vertex = [number, number, number]
type Triangle = [number, number, number]
type Point2 = [number, number]
const cross2 = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function triangulateFace(face: number[], vertices: Vertex[]): Triangle[] {
  if (new Set(face).size !== face.length) throw new Error('OBJ 面含重复顶点')
  const origin = vertices[face[0]]
  const offsets = face.map(index => vertices[index].map((value, axis) => value - origin[axis]))
  const extent = Math.max(...offsets.map(point => Math.hypot(...point)))
  if (!Number.isFinite(extent) || extent === 0) throw new Error('OBJ 面退化')
  const local = offsets.map(point => point.map(value => value / extent))
  const normal: Vertex = [0, 0, 0]
  for (let index = 0; index < face.length; index++) {
    const a = local[index], b = local[(index + 1) % face.length]
    normal[0] += (a[1] - b[1]) * (a[2] + b[2])
    normal[1] += (a[2] - b[2]) * (a[0] + b[0])
    normal[2] += (a[0] - b[0]) * (a[1] + b[1])
  }
  const normalLength = Math.hypot(...normal)
  if (normalLength < 1e-12) throw new Error('OBJ 面退化或自相交')
  for (const point of local) {
    const distance = Math.abs(normal.reduce((sum, value, axis) => sum + value * point[axis], 0)) / normalLength
    if (distance > 1e-7) throw new Error('OBJ 多边形必须共面')
  }
  const dropAxis = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)))
  const points: Point2[] = local.map(point => {
    const axes = [0, 1, 2].filter(axis => axis !== dropAxis)
    return [point[axes[0]], point[axes[1]]]
  })
  const epsilon = 1e-10
  for (let a = 0; a < points.length; a++) {
    const nextA = (a + 1) % points.length
    for (let b = a + 1; b < points.length; b++) {
      const nextB = (b + 1) % points.length
      if (nextA === b || nextB === a) continue
      if (cross2(points[a], points[nextA], points[b]) * cross2(points[a], points[nextA], points[nextB]) < -epsilon * epsilon && cross2(points[b], points[nextB], points[a]) * cross2(points[b], points[nextB], points[nextA]) < -epsilon * epsilon) throw new Error('OBJ 多边形自相交')
    }
  }
  const area = points.reduce((sum, point, index) => sum + point[0] * points[(index + 1) % points.length][1] - points[(index + 1) % points.length][0] * point[1], 0)
  const orientation = Math.sign(area)
  const remaining = face.map((_, index) => index)
  const triangles: Triangle[] = []
  while (remaining.length > 3) {
    let found = false
    for (let index = 0; index < remaining.length; index++) {
      const a = remaining[(index + remaining.length - 1) % remaining.length], b = remaining[index], c = remaining[(index + 1) % remaining.length]
      if (cross2(points[a], points[b], points[c]) * orientation <= epsilon) continue
      const contains = remaining.some(point => point !== a && point !== b && point !== c && cross2(points[a], points[b], points[point]) * orientation >= -epsilon && cross2(points[b], points[c], points[point]) * orientation >= -epsilon && cross2(points[c], points[a], points[point]) * orientation >= -epsilon)
      if (contains) continue
      triangles.push([face[a], face[b], face[c]])
      remaining.splice(index, 1)
      found = true
      break
    }
    if (!found) throw new Error('OBJ 多边形无法三角化，请检查重复边或共线顶点')
  }
  if (Math.abs(cross2(points[remaining[0]], points[remaining[1]], points[remaining[2]])) <= epsilon) throw new Error('OBJ 含退化三角面')
  triangles.push([face[remaining[0]], face[remaining[1]], face[remaining[2]]])
  return triangles
}

export function parseObjModel(content: string): { vertices: Vertex[]; faces: Triangle[] } {
  if (typeof content !== 'string' || content.length === 0 || content.length > VOXEL_LIMITS.objBytes) throw new Error('OBJ 文件为空或超过 8 MB')
  const vertices: Vertex[] = [], polygons: number[][] = []
  for (const raw of content.split(/\r?\n/)) {
    const tokens = raw.split('#', 1)[0].trim().split(/\s+/)
    if (tokens[0] === 'v') {
      if (tokens.length < 4 || tokens.length > 8) throw new Error('OBJ 顶点格式无效')
      const point: Vertex = [Number(tokens[1]), Number(tokens[2]), Number(tokens[3])]
      if (point.some(value => !Number.isFinite(value) || Math.abs(value) > 1e9)) throw new Error('OBJ 顶点必须是有限坐标')
      if (tokens.length === 5) {
        const w = Number(tokens[4])
        if (!Number.isFinite(w) || w === 0) throw new Error('OBJ 齐次坐标无效')
        for (let axis = 0; axis < 3; axis++) point[axis] /= w
      }
      vertices.push(point)
      if (vertices.length > VOXEL_LIMITS.vertices) throw new Error('OBJ 顶点数量超过限制')
    } else if (tokens[0] === 'f') {
      if (tokens.length < 4 || tokens.length > 257) throw new Error('OBJ 每个面须包含 3–256 个顶点')
      const face = tokens.slice(1).map(token => {
        const reference = token.split('/')[0]
        if (!/^-?\d+$/.test(reference)) throw new Error('OBJ 顶点索引无效')
        const value = Number(reference)
        if (!Number.isSafeInteger(value) || value === 0) throw new Error('OBJ 顶点索引无效')
        const index = value > 0 ? value - 1 : vertices.length + value
        if (index < 0 || (value < 0 && index >= vertices.length)) throw new Error('OBJ 顶点索引越界')
        return index
      })
      polygons.push(face)
      if (polygons.length > VOXEL_LIMITS.faces) throw new Error('OBJ 面数量超过限制')
    }
  }
  if (vertices.length === 0 || polygons.length === 0) throw new Error('OBJ 必须包含顶点和面')
  const faces: Triangle[] = []
  for (const face of polygons) {
    if (face.some(index => index >= vertices.length)) throw new Error('OBJ 顶点索引越界')
    faces.push(...triangulateFace(face, vertices))
    if (faces.length > VOXEL_LIMITS.faces) throw new Error('OBJ 三角面数量不能超过 20000')
  }
  return { vertices, faces }
}

function assertClosed(vertices: Vertex[], faces: Triangle[]): void {
  const canonical = new Map<string, number>()
  const vertexIds = vertices.map(point => {
    const key = point.join(',')
    let id = canonical.get(key)
    if (id === undefined) { id = canonical.size; canonical.set(key, id) }
    return id
  })
  const edges = new Map<string, { count: number; direction: number }>()
  let volume = 0
  const origin = vertices[faces[0][0]]
  const offsetVertices = vertices.map(point => point.map((value, axis) => value - origin[axis]))
  const extent = offsetVertices.reduce((max, point) => Math.max(max, ...point.map(Math.abs)), 0)
  if (!Number.isFinite(extent) || extent === 0) throw new Error('OBJ 实体尺寸无效')
  const local = offsetVertices.map(point => point.map(value => value / extent))
  for (const face of faces) {
    for (let index = 0; index < 3; index++) {
      const a = vertexIds[face[index]], b = vertexIds[face[(index + 1) % 3]]
      if (a === b) throw new Error('OBJ 含退化边')
      const key = `${Math.min(a, b)},${Math.max(a, b)}`
      const edge = edges.get(key) ?? { count: 0, direction: 0 }
      edge.count++
      edge.direction += a < b ? 1 : -1
      edges.set(key, edge)
    }
    const [a, b, c] = face.map(index => local[index])
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  if ([...edges.values()].some(edge => edge.count !== 2 || edge.direction !== 0)) throw new Error('OBJ 必须是封闭且面方向一致的流形实体')
  if (!Number.isFinite(volume) || Math.abs(volume) < 1e-12) throw new Error('OBJ 实体体积为零或无效')
}

export function voxelizeObjModel(content: string, gridWidth: number, gridDepth: number, maxHeight: number, colorId = 1, options: VoxelProgressOptions = {}): number[][][] {
  validateSize(gridWidth, gridDepth, maxHeight)
  if (!getColorById(colorId)) throw new Error('无效 LEGO 颜色')
  const { vertices, faces } = parseObjModel(content)
  assertClosed(vertices, faces)
  options.onProgress?.(10)
  const minimum: Vertex = [Infinity, Infinity, Infinity], maximum: Vertex = [-Infinity, -Infinity, -Infinity]
  for (const point of vertices) for (let axis = 0; axis < 3; axis++) {
    minimum[axis] = Math.min(minimum[axis], point[axis])
    maximum[axis] = Math.max(maximum[axis], point[axis])
  }
  const ranges = maximum.map((value, axis) => value - minimum[axis])
  if (ranges.some(range => !Number.isFinite(range) || range <= 0)) throw new Error('OBJ 实体的三个方向均须有非零尺寸')
  const scale = Math.min(gridWidth / ranges[0], gridDepth / ranges[2], maxHeight * LEGO_UNITS.PLATE_HEIGHT / ranges[1])
  const width = Math.max(1, Math.min(gridWidth, Math.ceil(ranges[0] * scale - 1e-9)))
  const depth = Math.max(1, Math.min(gridDepth, Math.ceil(ranges[2] * scale - 1e-9)))
  const height = Math.max(1, Math.min(maxHeight, Math.ceil(ranges[1] * scale / LEGO_UNITS.PLATE_HEIGHT - 1e-9)))
  const layers = emptyLayers(width, depth, height)
  const normalized: Vertex[] = vertices.map(point => [(point[0] - minimum[0]) / ranges[0] * width, (point[1] - minimum[1]) / ranges[1] * height, (point[2] - minimum[2]) / ranges[2] * depth])
  const projected = faces.flatMap(face => {
    const [a, b, c] = face.map(vertex => normalized[vertex])
    const determinant = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    if (Math.abs(determinant) < 1e-12) return []
    return [{ a, b, c, determinant,
      minX: Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5 - 1e-7)),
      maxX: Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5 + 1e-7)),
      minZ: Math.max(0, Math.ceil(Math.min(a[2], b[2], c[2]) - 0.5 - 1e-7)),
      maxZ: Math.min(depth - 1, Math.floor(Math.max(a[2], b[2], c[2]) - 0.5 + 1e-7)),
    }]
  })
  const bins: number[][] = Array.from({ length: depth }, () => [])
  for (let index = 0; index < projected.length; index++) {
    const triangle = projected[index]
    for (let z = triangle.minZ; z <= triangle.maxZ; z++) bins[z].push(index)
  }
  let occupied = 0
  for (let z = 0; z < depth; z++) {
    // Bound memory to one row while narrowing each ray to overlapping triangle bounds.
    const columns: number[][] = Array.from({ length: width }, () => [])
    for (const index of bins[z]) {
      const triangle = projected[index]
      for (let x = triangle.minX; x <= triangle.maxX; x++) columns[x].push(index)
    }
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 + 1.234e-7, pz = z + 0.5 + 2.345e-7
      const hits: number[] = []
      for (const index of columns[x]) {
        const { a, b, c, determinant } = projected[index]
        const u = ((b[2] - c[2]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[2])) / determinant
        const v = ((c[2] - a[2]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[2])) / determinant
        if (u < 0 || v < 0 || u + v > 1) continue
        hits.push(u * a[1] + v * b[1] + (1 - u - v) * c[1])
      }
      hits.sort((a, b) => a - b)
      const unique = hits.filter((hit, index) => index === 0 || Math.abs(hit - hits[index - 1]) > 1e-8)
      if (unique.length % 2 !== 0) throw new Error('OBJ 射线交点不成对，请检查自相交或非流形几何')
      for (let index = 0; index < unique.length; index += 2) {
        const bottom = Math.max(0, Math.ceil(unique[index] - 0.5 - 1e-8))
        const top = Math.min(height - 1, Math.floor(unique[index + 1] - 0.5 + 1e-8))
        for (let y = bottom; y <= top; y++) { layers[y][z][x] = colorId; occupied++ }
      }
    }
    options.onProgress?.(10 + Math.round((z + 1) / depth * 90))
  }
  if (occupied === 0) throw new Error('当前网格未采样到实体，请增大尺寸或检查模型')
  return layers
}
