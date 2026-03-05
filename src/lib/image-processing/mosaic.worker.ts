// src/lib/image-processing/mosaic.worker.ts

// Worker 内部不能 import 项目模块,需要自包含所有算法
// 因此复制 LAB 算法和颜色数据到 Worker 内部

interface LegoColorData {
  id: number
  hex: string
}

interface WorkerMessage {
  type: 'generate'
  payload: {
    imageData: { data: number[]; width: number; height: number }
    colors: LegoColorData[]
    useCommonColors: boolean
  }
}

interface WorkerResult {
  type: 'progress' | 'complete' | 'error'
  progress?: number
  matrix?: number[][]
  error?: string
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
    return result
      ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) }
      : { r: 0, g: 0, b: 0 }
}
function rgbToLab(r: number, g: number, b: number): { l: number; a: number; b: number } {
    let rr = r / 255, gg = g / 255, bb = b / 255
    rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92
    gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92
    bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92
    rr *= 100; gg *= 100; bb *= 100
    const x = rr * 0.4124 + gg * 0.3576 + bb * 0.1805
    const y = rr * 0.2126 + gg * 0.7152 + bb * 0.0722
    const z = rr * 0.0193 + gg * 0.1192 + bb * 0.9505
    const fx = x / 95.047 > 0.008856 ? Math.pow(x / 95.047, 1 / 3) : (7.787 * x / 95.047) + 16 / 116
    const fy = y / 100 > 0.008856 ? Math.pow(y / 100, 1 / 3) : (7.787 * y / 100) + 16 / 116
    const fz = z / 108.883 > 0.008856 ? Math.pow(z / 108.883, 1 / 3) : (7.787 * z / 108.883) + 16 / 116
    return { l: (116 * fy) - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}
// 预计算 LAB 值缓存
let colorLabCache: Map<number, { l: number; a: number; b: number }> | null = null
function buildColorLabCache(colors: LegoColorData[]) {
    colorLabCache = new Map()
    for (const c of colors) {
        const rgb = hexToRgb(c.hex)
        colorLabCache.set(c.id, rgbToLab(rgb.r, rgb.g, rgb.b))
    }
}
function findClosest(r: number, g: number, b: number, colors: LegoColorData[]): number {
    const lab = rgbToLab(r, g, b)
    let bestId = colors[0].id
    let bestDist = Infinity
    for (const c of colors) {
        const cLab = colorLabCache!.get(c.id)!
        const dl = lab.l - cLab.l, da = lab.a - cLab.a, db = lab.b - cLab.b
        const dist = dl * dl + da * da + db * db // 省略 sqrt,比较大小不影响
        if (dist < bestDist) { bestDist = dist; bestId = c.id }
    }
    return bestId
}
self.onmessage = (e: MessageEvent<WorkerMessage>) => {
    const { type, payload } = e.data
    if (type !== 'generate') return
    try {
    const { imageData, colors } = payload
        const { data, width, height } = imageData
        buildColorLabCache(colors)
        const matrix: number[][] = []
        const totalPixels = width * height
        let processed = 0
        for (let y = 0; y < height; y++) {
            const row: number[] = []
            for (let x = 0; x < width; x++) {
                const idx = (y * width + x) * 4
                row.push(findClosest(data[idx], data[idx + 1], data[idx + 2], colors))
                processed++
            }
            matrix.push(row)
            // 每 10 行报告一次进度
            if (y % 10 === 0) {
                const msg: WorkerResult = { type: 'progress', progress: Math.round((processed / totalPixels) * 100) }
                self.postMessage(msg)
            }
        }
        const msg: WorkerResult = { type: 'complete', matrix }
        self.postMessage(msg)
    } catch (err) {
        const msg: WorkerResult = { type: 'error', error: err instanceof Error ? err.message : '未知错误' }
        self.postMessage(msg)
    }
}
