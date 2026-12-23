import { computeCases, createTransferSource } from 'virtual:bench-cases'
import { copyFloorCase, sample } from '../sampling.mjs'

let transferSource = null
let pending = null

self.onmessage = async ({ data }) => {
  try {
    if (data === 'compute') {
      const results = []
      for (const item of await computeCases()) results.push(await sample(item))
      results.push(await sample(copyFloorCase()))
      self.postMessage({ results })
    } else if (data === 'prepare-transfer') {
      transferSource ??= await createTransferSource()
      pending = transferSource()
      self.postMessage('ready')
    } else if (data === 'transfer') {
      self.postMessage(pending.message, pending.transfer)
    } else if (data === 'ping') {
      self.postMessage(0)
    }
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.stack : String(error) })
  }
}
