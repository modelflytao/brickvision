// src/lib/image-processing/worker-bridge.ts

import { getCommonColors, getAllColors } from '@/lib/lego/colors'

interface WorkerGenerateOptions {
  imageData: ImageData
  useCommonColors: boolean
  onProgress?: (progress: number) => void
}
export function generateMosaicAsync(options: WorkerGenerateOptions): Promise<number[][]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./mosaic.worker.ts', import.meta.url),
      { type: 'module' }
    )
    const colors = options.useCommonColors ? getCommonColors() : getAllColors()
    const colorData = colors.map(c => ({ id: c.id, hex: c.hex }))
    worker.onmessage = (e) => {
      const msg = e.data
      switch (msg.type) {
        case 'progress':
          options.onProgress?.(msg.progress)
          break
        case 'complete':
          worker.terminate()
          resolve(msg.matrix)
          break
        case 'error':
          worker.terminate()
          reject(new Error(msg.error))
          break
      }
    }
    worker.onerror = (err) => {
      worker.terminate()
      reject(new Error(err.message))
    }
    // 将 ImageData 传给 Worker(Transferable 不支持 ImageData,需序列化)
    worker.postMessage({
      type: 'generate',
      payload: {
        imageData: {
          data: Array.from(options.imageData.data),
          width: options.imageData.width,
          height: options.imageData.height,
        },
        colors: colorData,
        useCommonColors: options.useCommonColors,
      },
    })
  })
}
