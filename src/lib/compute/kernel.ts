// Downloads and compiles the Rust kernel once per page; workers receive the compiled module.
const LOAD_TIMEOUT_MS = 30_000

/** Smallest module that uses externref and SIMD, both of which the kernel needs. */
const FEATURE_PROBE = Uint8Array.of(
  0, 97, 115, 109, 1, 0, 0, 0,
  1, 9, 2, 96, 0, 1, 123, 96, 1, 111, 0,
  3, 2, 1, 0,
  10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
)

export class KernelUnsupportedError extends Error {
  constructor() {
    super('当前浏览器版本过低，无法使用此功能，请升级浏览器')
    this.name = 'KernelUnsupportedError'
  }
}

async function download(): Promise<WebAssembly.Module> {
  if (typeof WebAssembly === 'undefined' || !WebAssembly.validate(FEATURE_PROBE)) throw new KernelUnsupportedError()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS)
  try {
    const response = await fetch(new URL('../../wasm/brickvision_bg.wasm', import.meta.url), { signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    // Compiling from bytes works with any MIME type; the file is too small for streaming to matter.
    return await WebAssembly.compile(await response.arrayBuffer())
  } catch (cause) {
    throw new Error('计算内核加载失败，请检查网络后重试', { cause })
  } finally {
    clearTimeout(timer)
  }
}

let pending: Promise<WebAssembly.Module> | null = null

export function loadKernel(): Promise<WebAssembly.Module> {
  if (!pending) {
    const attempt = download()
    pending = attempt
    // Forget a failed attempt so the next job downloads again.
    attempt.catch(() => { if (pending === attempt) pending = null })
  }
  return pending
}

/** Warm the cache; a failure is reported by the job that needs the kernel. */
export function preloadKernel(): void {
  loadKernel().catch(() => {})
}
