export const MAX_IMAGE_PIXELS = 16_000_000
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export interface DecodedImage { dataUrl: string; width: number; height: number; image: HTMLImageElement }

export function validateImageFile(file: File, maxMegabytes = 10): void {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('仅支持 JPG、PNG、WebP 图片')
  if (!file.size || file.size > maxMegabytes * 1024 * 1024) throw new Error(`图片不能为空且不能超过 ${maxMegabytes}MB`)
}

export async function loadImageFile(file: File, signal?: AbortSignal): Promise<DecodedImage> {
  validateImageFile(file)
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => { reader.abort(); reject(new DOMException('已取消', 'AbortError')) }
    const clean = () => signal?.removeEventListener('abort', abort)
    reader.onload = () => {
      clean()
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('无法读取图片'))
    }
    reader.onerror = () => { clean(); reject(new Error('无法读取图片')) }
    reader.onabort = () => { clean(); reject(new DOMException('已取消', 'AbortError')) }
    if (signal?.aborted) { abort(); return }
    signal?.addEventListener('abort', abort, { once: true })
    reader.readAsDataURL(file)
  })
  return new Promise((resolve, reject) => {
    const image = document.createElement('img')
    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      image.onload = null
      image.onerror = null
    }
    const fail = (error: Error) => { cleanup(); reject(error) }
    const abort = () => fail(new DOMException('已取消', 'AbortError'))
    const timer = setTimeout(() => fail(new Error('图片解码超时，请重新选择')), 15_000)
    image.onload = () => {
      const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height
      if (width < 1 || height < 1 || width * height > MAX_IMAGE_PIXELS) {
        fail(new Error('图片尺寸无效或超过 1600 万像素，请缩小后上传'))
        return
      }
      cleanup()
      resolve({ dataUrl, image, width, height })
    }
    image.onerror = () => fail(new Error('图片无法解码，请重新选择有效图片'))
    if (signal?.aborted) { abort(); return }
    signal?.addEventListener('abort', abort, { once: true })
    image.src = dataUrl
  })
}

export function imagePixels(decoded: DecodedImage): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = decoded.width; canvas.height = decoded.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器无法读取图片像素')
  context.drawImage(decoded.image, 0, 0)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}
