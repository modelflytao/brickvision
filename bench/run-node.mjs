import { readOptions, report, startServer } from './harness.mjs'
import { copyFloorCase, sample } from './sampling.mjs'

// The project store persists settings; Node has no browser storage.
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }

const options = readOptions()
const server = await startServer(options)
try {
  const { computeCases, mainCases } = await server.ssrLoadModule('virtual:bench-cases')
  const results = []
  for (const item of [...await computeCases(), copyFloorCase(), ...await mainCases()]) results.push(await sample(item))
  await report(options, `Node ${process.version}`, results)
} finally {
  await server.close()
}
