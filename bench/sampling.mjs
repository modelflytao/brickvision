const BUDGET_MS = 2500
const MIN_SAMPLES = 20
const MAX_SAMPLES = 200

export function summarize(id, times) {
  const sorted = [...times].sort((a, b) => a - b)
  return {
    id,
    medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)),
    p95Ms: Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(3)),
    samples: sorted.length,
  }
}

/** Warm up, then sample for about BUDGET_MS with at least MIN_SAMPLES runs. */
export async function sample({ id, run, before }) {
  let probe = 0
  for (let index = 0; index < 5; index++) {
    await before?.()
    const start = performance.now()
    await run()
    probe = performance.now() - start
  }
  const count = Math.max(MIN_SAMPLES, Math.min(MAX_SAMPLES, Math.floor(BUDGET_MS / Math.max(probe, 0.01))))
  const times = []
  for (let index = 0; index < count; index++) {
    await before?.()
    const start = performance.now()
    await run()
    times.push(performance.now() - start)
  }
  return summarize(id, times)
}

/** Physical floor for B3: copying two 4096 x 4096 RGBA images into WebAssembly memory. */
export function copyFloorCase() {
  const source = new Uint8Array(128 * 1024 * 1024).fill(7)
  const target = new Uint8Array(new WebAssembly.Memory({ initial: 2048 }).buffer)
  return { id: 'COPY-128MB', run: () => target.set(source) }
}
