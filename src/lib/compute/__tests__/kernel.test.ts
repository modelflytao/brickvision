import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const bytes = readFileSync('src/wasm/brickvision_bg.wasm')
const response = (type = 'application/wasm') => new Response(bytes, { headers: { 'Content-Type': type } })
const fetchMock = vi.fn<typeof fetch>()

async function freshKernel() {
  vi.resetModules()
  return import('../kernel')
}

beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('kernel loading', () => {
  it('shares one compilation between concurrent callers', async () => {
    fetchMock.mockResolvedValue(response())
    const { loadKernel } = await freshKernel()
    const [first, second] = await Promise.all([loadKernel(), loadKernel()])
    expect(first).toBeInstanceOf(WebAssembly.Module)
    expect(second).toBe(first)
    expect(await loadKernel()).toBe(first)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('downloads again after a failed load', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(new Response('missing', { status: 404 })).mockResolvedValueOnce(response())
    const { loadKernel } = await freshKernel()
    await expect(loadKernel()).rejects.toThrow('计算内核加载失败，请检查网络后重试')
    await expect(loadKernel()).rejects.toThrow('计算内核加载失败，请检查网络后重试')
    await expect(loadKernel()).resolves.toBeInstanceOf(WebAssembly.Module)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('recovers when a proxy answers with a page instead of the kernel', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>sign in</html>')).mockResolvedValueOnce(response())
    const { loadKernel } = await freshKernel()
    await expect(loadKernel()).rejects.toThrow('计算内核加载失败')
    await expect(loadKernel()).resolves.toBeInstanceOf(WebAssembly.Module)
  })

  it('compiles the kernel whatever MIME type the server sends', async () => {
    fetchMock.mockResolvedValue(response('application/octet-stream'))
    const { loadKernel } = await freshKernel()
    await expect(loadKernel()).resolves.toBeInstanceOf(WebAssembly.Module)
  })

  it('gives up on a stalled download after 30 seconds', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    }))
    const { loadKernel } = await freshKernel()
    const assertion = expect(loadKernel()).rejects.toThrow('计算内核加载失败')
    await vi.advanceTimersByTimeAsync(30_000)
    await assertion
  })

  it('rejects browsers without SIMD before downloading', async () => {
    const validate = vi.spyOn(WebAssembly, 'validate').mockReturnValue(false)
    const { KernelUnsupportedError, loadKernel } = await freshKernel()
    const error = await loadKernel().catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(KernelUnsupportedError)
    expect(error).toMatchObject({ message: '当前浏览器版本过低，无法使用此功能，请升级浏览器' })
    expect(validate).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('recognizes this runtime as supported', async () => {
    fetchMock.mockResolvedValue(response())
    const validate = vi.spyOn(WebAssembly, 'validate')
    const { loadKernel } = await freshKernel()
    await loadKernel()
    expect(validate).toHaveReturnedWith(true)
  })

  it('preloads without reporting failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))
    const { preloadKernel } = await freshKernel()
    preloadKernel()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
  })
})
