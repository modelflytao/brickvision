import type { PaletteEntry, PixelBuffer } from './match-core'

export interface WorkerMessage {
  type: 'generate'
  payload: { imageData: PixelBuffer; colors: PaletteEntry[] }
}

export type WorkerResult =
  | { type: 'progress'; progress: number }
  | { type: 'complete'; matrix: number[][] }
  | { type: 'error'; error: string }
