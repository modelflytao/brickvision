import { matchPixels } from './match-core'
import type { WorkerMessage, WorkerResult } from './worker-types'

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  if (event.data.type !== 'generate') return
  const send = (message: WorkerResult) => self.postMessage(message)
  try {
    const { imageData, colors } = event.data.payload
    const matrix = matchPixels(imageData, colors, progress => send({ type: 'progress', progress }))
    send({ type: 'complete', matrix })
  } catch (error) {
    send({ type: 'error', error: error instanceof Error ? error.message : '处理失败' })
  }
}
