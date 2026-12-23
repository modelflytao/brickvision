// Deterministic inputs shared by the benchmarks and the kernel parity tests.

export function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

export function noiseRgba(width, height, seed) {
  const random = createRandom(seed)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let index = 0; index < data.length; index += 4) {
    data[index] = Math.floor(random() * 256)
    data[index + 1] = Math.floor(random() * 256)
    data[index + 2] = Math.floor(random() * 256)
    data[index + 3] = 255
  }
  return data
}

/** A UV sphere with 2 * segments * (rings - 1) triangles; yScale 0.4 fills a cubic plate grid. */
export function sphereObj(segments, rings, yScale = 1) {
  const vertices = [`v 0 ${yScale} 0`]
  const faces = []
  for (let ring = 1; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const polar = Math.PI * ring / rings, azimuth = 2 * Math.PI * segment / segments
      const point = [Math.sin(polar) * Math.cos(azimuth), Math.cos(polar) * yScale, Math.sin(polar) * Math.sin(azimuth)]
      vertices.push(`v ${point.map(value => value.toFixed(9)).join(' ')}`)
    }
  }
  vertices.push(`v 0 ${-yScale} 0`)
  const at = (ring, segment) => 2 + (ring - 1) * segments + segment % segments
  const last = vertices.length
  for (let segment = 0; segment < segments; segment++) {
    faces.push(`f 1 ${at(1, segment + 1)} ${at(1, segment)}`)
    faces.push(`f ${last} ${at(rings - 1, segment)} ${at(rings - 1, segment + 1)}`)
  }
  for (let ring = 1; ring < rings - 1; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      faces.push(`f ${at(ring, segment)} ${at(ring, segment + 1)} ${at(ring + 1, segment)}`)
      faces.push(`f ${at(ring, segment + 1)} ${at(ring + 1, segment + 1)} ${at(ring + 1, segment)}`)
    }
  }
  return [...vertices, ...faces].join('\n')
}

const CUBE_FACES = 'f 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8'
const CUBE_POINTS = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]

function box(x, y, z) {
  return `${CUBE_POINTS.map(point => `v ${point[0] * x} ${point[1] * y} ${point[2] * z}`).join('\n')}\n${CUBE_FACES}`
}

export const cubeVertices = CUBE_POINTS.map(point => `v ${point.join(' ')}`).join('\n')
export const cubeObj = box(1, 1, 1)
export const rectangularObj = box(2, 1, 1)
export const thinObj = box(0.001, 1, 1)

const L_SHAPE = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]]
export const lPrismObj = [
  ...[0, 1].flatMap(y => L_SHAPE.map(([x, z]) => `v ${x} ${y} ${z}`)),
  'f 1 2 3 4 5 6', 'f 12 11 10 9 8 7',
  ...L_SHAPE.map((_, index) => {
    const a = index + 1, b = (index + 1) % L_SHAPE.length + 1
    return `f ${b} ${a} ${a + 6} ${b + 6}`
  }),
].join('\n')

/** Noise that never reaches the darkest or brightest depth, so a range scan has to visit every pixel. */
export function midtoneRgba(width, height, seed) {
  const data = noiseRgba(width, height, seed)
  for (let index = 0; index < data.length; index += 4) data[index] = Math.min(250, Math.max(5, data[index]))
  return data
}
