import { createElement, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { addAfterEffect, useThree } from '@react-three/fiber'
import { groupBricks } from '@/components/Viewer3D/brick-instances'
import { MosaicMesh } from '@/components/Viewer3D/MosaicMesh'
import { Scene } from '@/components/Viewer3D/Scene'
import { getProject, saveProject } from '@/db'
import { runKernelJob } from '@/lib/compute/compute-client'
import { loadKernel } from '@/lib/compute/kernel'
import { packPalette } from '@/lib/compute/palette'
import { inspectGrid } from '@/lib/compute/voxel-grid'
import { buildLDraw } from '@/lib/export/ldraw'
import { estimatePdfPages } from '@/lib/export/pdf-plan'
import { LEGO_UNITS } from '@/lib/lego/geometry'
import { partsFromSummary } from '@/lib/project'
import { createRandom, sphereObj } from '../../tests/fixtures/kernel-inputs.mjs'

const palette = packPalette('precise')
const messages = { cancelMessage: 'cancelled', timeoutMessage: 'timed out', timeoutMs: 120_000 }
const state = {}
const round = value => Number(value.toFixed(1))
const time = async action => {
  const start = performance.now()
  const result = await action()
  return [round(performance.now() - start), result]
}
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))

const steps = {
  async generate(width, depth, layers, content) {
    await loadKernel()
    if (content === 'sphere') {
      // Stretched so that the solid fills the whole height of the grid.
      const text = sphereObj(100, 100, layers * LEGO_UNITS.PLATE_HEIGHT / width)
      const [ms, { grid }] = await time(() => runKernelJob({ kind: 'obj', content: text, width, depth, maxLayers: layers, colorId: palette.ids[0] }, [], messages))
      state.grid = grid
      state.summary = inspectGrid(grid, { allowHoles: true })
      return { ms, size: [grid.width, grid.depth, grid.layers], bricks: state.summary.occupied }
    }
    const random = createRandom(11)
    const cells = Int32Array.from({ length: width * depth * layers }, () => palette.ids[Math.floor(random() * palette.ids.length)])
    state.grid = { width, depth, layers, cells }
    state.summary = inspectGrid(state.grid, { allowHoles: true })
    return { ms: null, size: [width, depth, layers], bricks: state.summary.occupied }
  },
  async viewer() {
    const { grid } = state
    const [groupMs, groups] = await time(() => groupBricks(grid))
    const drawn = groups.reduce((sum, group) => sum + group.positions.length / 3, 0)
    const bounds = { width: grid.width, depth: grid.depth, height: grid.layers * LEGO_UNITS.PLATE_HEIGHT + LEGO_UNITS.STUD_HEIGHT }
    const view = {}
    let lost = false
    const Probe = () => {
      const three = useThree()
      useEffect(() => { Object.assign(view, three) })
      return null
    }
    const start = performance.now()
    const root = createRoot(document.getElementById('view'))
    let frames = 0
    addAfterEffect(() => { frames++ })
    root.render(createElement(Scene, { bounds, onContextLost: () => { lost = true } }, createElement(MosaicMesh, { grid }), createElement(Probe)))
    const triangles = () => view.gl?.info.render.triangles ?? 0
    while (triangles() < drawn && !lost && performance.now() - start < 60_000) await frame()
    if (lost || triangles() < drawn) throw new Error(lost ? 'WebGL context lost' : 'no frame within 60 seconds')
    const context = view.gl.getContext(), pixel = new Uint8Array(4)
    // Reading one pixel waits until the GPU has finished the frame.
    const finish = () => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel)
    finish()
    const firstFrameMs = round(performance.now() - start)
    const { gl, camera, invalidate } = view
    const info = { triangles: gl.info.render.triangles, drawCalls: gl.info.render.calls }
    // Rotate like a drag for three seconds. Every frame waits for the GPU, so queued work cannot hide its cost.
    const from = frames, begin = performance.now()
    while (performance.now() - begin < 3000 && !lost) {
      const angle = 0.02, { x, z } = camera.position
      camera.position.set(x * Math.cos(angle) - z * Math.sin(angle), camera.position.y, x * Math.sin(angle) + z * Math.cos(angle))
      camera.lookAt(0, bounds.height / 2, 0)
      invalidate()
      await frame()
      finish()
    }
    if (lost) throw new Error('WebGL context lost')
    const debug = context.getExtension('WEBGL_debug_renderer_info')
    return {
      drawnBricks: drawn, groupMs, firstFrameMs, rotateFps: round((frames - from) / (performance.now() - begin) * 1000), ...info,
      instanceMb: round(drawn * 64 / 2 ** 20), renderer: debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
    }
  },
  async storage() {
    const { grid, summary } = state, now = new Date()
    const project = {
      id: 'scale', name: 'scale', originalImage: '', sourceType: 'obj', width: grid.width, height: grid.depth, colorMode: 'precise',
      createdAt: now, updatedAt: now, grid, is3D: true, partsList: partsFromSummary(summary),
    }
    const [saveMs] = await time(() => saveProject(project))
    const [loadMs, loaded] = await time(() => getProject('scale'))
    if (loaded.grid.cells.some((color, index) => color !== grid.cells[index])) throw new Error('loaded project differs')
    return { saveMs, loadMs }
  },
  async ldraw() {
    const [ms, blob] = await time(() => buildLDraw(state.grid, 'scale'))
    return { ms, mb: round(blob.size / 2 ** 20) }
  },
  async pdf() {
    const pages = partsPerStep => estimatePdfPages({ grid: state.grid, is3D: true, projectName: 'scale', partsPerStep })
    return { pagesAt256: pages(256), pagesAt1024: pages(1024) }
  },
}

window.runStep = (name, ...args) => steps[name](...args)
window.scaleReady = true
