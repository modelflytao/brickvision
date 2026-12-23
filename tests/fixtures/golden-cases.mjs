// Inputs whose outputs are pinned in golden.json. An adapter runs them on one implementation:
//   match(rgba, width, height, mode)                         -> grid
//   depth(rgb, depth, imageWidth, imageHeight, options)      -> grid
//   obj(text, width, depth, layers, colorId)                 -> grid
//   ldraw(layers, is3D, name) / csv(layers, is3D)            -> string
//   pdf(layers, is3D, partsPerStep)                          -> string (uncompressed page content)
// where grid = { width, depth, layers, cells: Int32Array }. Adapters may be asynchronous.
import { createHash } from 'node:crypto'
import { createRandom, cubeObj, cubeVertices, lPrismObj, noiseRgba, rectangularObj, sphereObj, thinObj } from './kernel-inputs.mjs'

function alphaTiles() {
  return [0, 1, 2, 3].map(tile => {
    const data = new Uint8ClampedArray(128 * 128 * 4)
    for (let index = 0; index < 128 * 128; index++) {
      const combination = tile * 128 * 128 + index
      const value = combination & 255
      data.set([value, 255 - value, (value * 7) & 255, combination >> 8], index * 4)
    }
    return data
  })
}

/** Every input channel combination on a coarse lattice, which includes many near-equidistant colors. */
function latticeRgba() {
  const data = new Uint8ClampedArray(128 * 128 * 4)
  for (let index = 0; index < 128 * 128; index++) data.set([(index % 26) * 10, (Math.floor(index / 26) % 26) * 10, (Math.floor(index / 676) % 26) * 10, 255], index * 4)
  return data
}

function sparseDepth(width, height) {
  const data = noiseRgba(width, height, 21)
  for (let index = 0; index < width * height; index++) {
    if (index % 5 === 0) data[index * 4] = 0
    if (index % 7 === 0) data[index * 4 + 3] = 0
  }
  return data
}

function constantDepth(width, height, value) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let index = 0; index < width * height; index++) data.set([value, value, value, 255], index * 4)
  return data
}

const LEGACY_IDS = Array.from({ length: 46 }, (_, id) => id).filter(id => id !== 16)
const SOURCE_IDS = [0, 1, 4, 14, 15, 71, 72].map(code => 100000 + code)

function design(width, depth, layers, holes, ids, seed) {
  const random = createRandom(seed)
  return Array.from({ length: layers }, () => Array.from({ length: depth }, () => Array.from({ length: width }, () =>
    random() < holes ? -1 : ids[Math.floor(random() * ids.length)])))
}

const designs = [
  { name: '2d-legacy-colors', layers: [[LEGACY_IDS]], is3D: false },
  { name: '2d-32x32', layers: design(32, 32, 1, 0, SOURCE_IDS, 31), is3D: false },
  { name: '3d-16x16x4-holes', layers: design(16, 16, 4, 0.3, [...LEGACY_IDS, ...SOURCE_IDS], 32), is3D: true },
  { name: '3d-one-layer-holes', layers: design(9, 5, 1, 0.5, SOURCE_IDS, 33), is3D: true },
  { name: '3d-empty-middle-layer', layers: [...design(6, 6, 1, 0, SOURCE_IDS, 34), ...design(6, 6, 1, 2, SOURCE_IDS, 35), ...design(6, 6, 1, 0.2, SOURCE_IDS, 36)], is3D: true },
]

const messyObj = `\uFEFF# exported\r\nmtllib x.mtl\r\n${cubeObj.replace('v 1 0 0', 'v\t1.0e0  0 +0 # corner').replace('v 0 0 1', 'v -0 0.0 10E-1').replaceAll('\n', '\r\n').replace('f 1 4 3 2', '\tf 1/1/1 4//2 3/3 2 # base ')}\r\n\r\n`
const homogeneousObj = cubeObj.replace(/^v (\S+) (\S+) (\S+)$/gm, (_, x, y, z) => `v ${x * 2} ${y * 2} ${z * 2} 2`)
const negativeObj = cubeObj.replace(/^f (.*)$/gm, (_, list) => `f ${list.split(' ').map(value => Number(value) - 9).join(' ')}`)
const duplicatedObj = cubeObj.replace(/^f (.*)$/gm, line => line) + '\nv 0 0 0\n'
const separateVertexObj = (() => {
  const points = cubeVertices.split('\n')
  const lines = []
  let count = 0
  for (const face of cubeObj.split('\n').filter(line => line.startsWith('f '))) {
    const list = face.slice(2).split(' ').map(Number)
    lines.push(...list.map(index => points[index - 1]), `f ${list.map(() => ++count).join(' ')}`)
  }
  return lines.join('\n')
})()

const objects = [
  { name: 'cube', text: cubeObj, size: [4, 4, 10] },
  { name: 'cube-one-cell', text: cubeObj, size: [1, 1, 1] },
  { name: 'cube-large', text: cubeObj, size: [128, 32, 64] },
  { name: 'rectangular', text: rectangularObj, size: [8, 4, 10] },
  { name: 'l-prism', text: lPrismObj, size: [17, 13, 21] },
  { name: 'thin', text: thinObj, size: [4, 4, 10] },
  { name: 'sphere', text: sphereObj(100, 100), size: [64, 64, 64] },
  { name: 'sphere-stretched', text: sphereObj(100, 100, 0.4), size: [64, 64, 64] },
  { name: 'sphere-coarse', text: sphereObj(7, 5, 0.7), size: [33, 47, 29] },
  { name: 'messy-text', text: messyObj, size: [6, 6, 12] },
  { name: 'homogeneous', text: homogeneousObj, size: [4, 4, 10] },
  { name: 'negative-indices', text: negativeObj, size: [4, 4, 10] },
  { name: 'unused-vertex', text: duplicatedObj, size: [4, 4, 10] },
  { name: 'separate-vertices', text: separateVertexObj, size: [5, 5, 9] },
  { name: 'reversed-faces', text: cubeObj.replace(/^f (.*)$/gm, (_, list) => `f ${list.split(' ').reverse().join(' ')}`), size: [4, 4, 10] },
]

const invalidObjects = [
  { name: 'comment-only', text: '# nothing' },
  { name: 'vertices-only', text: cubeVertices },
  { name: 'short-vertex', text: 'v 1 2' },
  { name: 'long-vertex', text: 'v 1 2 3 4 5 6 7 8' },
  { name: 'nan-vertex', text: 'v NaN 0 0' },
  { name: 'infinite-vertex', text: 'v Infinity 0 0' },
  { name: 'huge-vertex', text: 'v 1e10 0 0' },
  { name: 'zero-weight', text: 'v 1 1 1 0' },
  { name: 'bad-weight', text: 'v 1 1 1 x' },
  { name: 'two-corner-face', text: `${cubeVertices}\nf 1 2` },
  { name: 'zero-index', text: `${cubeVertices}\nf 0 1 2` },
  { name: 'word-index', text: `${cubeVertices}\nf a b c` },
  { name: 'unsafe-index', text: `${cubeVertices}\nf 99999999999999999999 1 2` },
  { name: 'negative-out-of-range', text: `${cubeVertices}\nf -9 1 2` },
  { name: 'positive-out-of-range', text: `${cubeVertices}\nf 1 2 99` },
  { name: 'repeated-corner', text: `${cubeVertices}\nf 1 2 2` },
  { name: 'zero-extent-face', text: 'v 1 1 1\nv 1 1 1\nv 1 1 1\nf 1 2 3' },
  { name: 'nonplanar', text: 'v 0 0 0\nv 1 0 0\nv 1 1 1\nv 0 0 1\nf 1 2 3 4' },
  { name: 'degenerate', text: 'v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3' },
  { name: 'self-intersecting', text: 'v 0 0 0\nv 2 0 2\nv 2 0 0\nv 0 0 1\nf 1 2 3 4' },
  { name: 'open', text: 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3' },
  { name: 'inconsistent-direction', text: cubeObj.replace('f 1 4 3 2', 'f 1 2 3 4') },
  { name: 'flat-closed', text: 'v 0 0 0\nv 1 0 0\nv 0 0 1\nf 1 2 3\nf 3 2 1' },
  { name: 'duplicate-edge', text: 'v 0 0 0\nv 0 0 0\nv 1 0 0\nv 0 0 1\nv 1 0 1\nf 1 3 5 4 2' },
]

const hash = value => createHash('sha256').update(value).digest('hex')
const describeGrid = ({ width, depth, layers, cells }) => ({ width, depth, layers, sha256: hash(new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength)) })

function* cases(adapter) {
  for (const mode of ['common', 'precise']) {
    yield [`match/noise-128/${mode}`, async () => describeGrid(await adapter.match(noiseRgba(128, 128, 1), 128, 128, mode))]
    yield [`match/noise-64x16/${mode}`, async () => describeGrid(await adapter.match(noiseRgba(64, 16, 2), 64, 16, mode))]
    yield [`match/lattice/${mode}`, async () => describeGrid(await adapter.match(latticeRgba(), 128, 128, mode))]
    for (const [tile, data] of alphaTiles().entries()) yield [`match/alpha-${tile}/${mode}`, async () => describeGrid(await adapter.match(data, 128, 128, mode))]
    yield [`depth/noise-256/${mode}`, async () => describeGrid(await adapter.depth(noiseRgba(256, 256, 3), noiseRgba(256, 256, 4), 256, 256, { width: 64, height: 64, layers: 64, mode }))]
    yield [`depth/sparse-300x200/${mode}`, async () => describeGrid(await adapter.depth(sparseDepth(300, 200), sparseDepth(300, 200), 300, 200, { width: 48, height: 32, layers: 20, mode }))]
    yield [`depth/upscaled/${mode}`, async () => describeGrid(await adapter.depth(noiseRgba(5, 3, 5), noiseRgba(5, 3, 6), 5, 3, { width: 31, height: 17, layers: 9, mode }))]
    yield [`depth/constant/${mode}`, async () => describeGrid(await adapter.depth(noiseRgba(40, 30, 7), constantDepth(40, 30, 128), 40, 30, { width: 40, height: 30, layers: 5, mode }))]
  }
  yield ['depth/all-empty', async () => describeGrid(await adapter.depth(noiseRgba(4, 4, 8), constantDepth(4, 4, 0), 4, 4, { width: 4, height: 4, layers: 4, mode: 'common' }))]
  yield ['depth/unsampled', async () => {
    const depth = constantDepth(9, 1, 0)
    depth[0] = 200
    return describeGrid(await adapter.depth(noiseRgba(9, 1, 8), depth, 9, 1, { width: 1, height: 1, layers: 4, mode: 'common' }))
  }]
  for (const { name, text, size } of objects) yield [`obj/${name}`, async () => describeGrid(await adapter.obj(text, ...size, 1))]
  for (const { name, text } of invalidObjects) yield [`obj-invalid/${name}`, async () => describeGrid(await adapter.obj(text, 4, 4, 4, 1))]
  for (const { name, layers, is3D } of designs) {
    yield [`ldraw/${name}`, async () => ({ sha256: hash(await adapter.ldraw(layers, is3D, '马赛克\r\n"设计" 1')) })]
    yield [`csv/${name}`, async () => ({ sha256: hash(await adapter.csv(layers, is3D)) })]
    for (const partsPerStep of [7, 256]) yield [`pdf/${name}/${partsPerStep}`, async () => ({ sha256: hash(await adapter.pdf(layers, is3D, partsPerStep)) })]
  }
}

/**
 * Run every case; a rejected input is recorded by its message.
 * @param {object} adapter
 * @param {(name: string) => boolean} [filter]
 * @returns {Promise<Record<string, object>>}
 */
export async function runGoldenCases(adapter, filter = () => true) {
  const results = {}
  for (const [name, run] of cases(adapter)) {
    if (!filter(name)) continue
    try { results[name] = await run() } catch (error) { results[name] = { error: error.message } }
  }
  return results
}
