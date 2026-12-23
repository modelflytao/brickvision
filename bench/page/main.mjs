import { mainCases } from 'virtual:bench-cases'
import { sample } from '../sampling.mjs'

const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' })
const ask = message => new Promise((resolve, reject) => {
  worker.onerror = event => reject(new Error(event.message || 'bench worker failed'))
  worker.onmessage = event => {
    // Reading event.data forces deserialization, which belongs to the measured cost.
    const data = event.data
    if (data?.error) reject(new Error(data.error))
    else resolve(data)
  }
  worker.postMessage(message)
})

window.runBench = async () => {
  const { results } = await ask('compute')
  const ping = await sample({ id: 'PING', run: () => ask('ping') })
  const transfer = await sample({ id: 'B5', before: () => ask('prepare-transfer'), run: () => ask('transfer') })
  results.push(ping, {
    ...transfer,
    medianMs: Number(Math.max(0.001, transfer.medianMs - ping.medianMs).toFixed(3)),
    p95Ms: Number(Math.max(0.001, transfer.p95Ms - ping.medianMs).toFixed(3)),
  })
  for (const item of await mainCases()) results.push(await sample(item))
  return results.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
}
window.benchReady = true
