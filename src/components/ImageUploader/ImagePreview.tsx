'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { loadImageFile, type DecodedImage } from '@/lib/image-file'

interface ImagePreviewProps {
  file: File
  onRemove: () => void
  onConfirm: (imageUrl: string) => void
}

export function ImagePreview({ file, onRemove, onConfirm }: ImagePreviewProps) {
  const [decoded, setDecoded] = useState<DecodedImage | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    loadImageFile(file, controller.signal).then(result => {
      if (!controller.signal.aborted) { setDecoded(result); setError(null) }
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '无法读取图片')
    })
    return () => controller.abort()
  }, [file])
  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="text-destructive">{error}</p> : decoded ? (
        <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
          <Image src={decoded.dataUrl} alt="预览图片" fill unoptimized className="object-contain" />
        </div>
      ) : <p role="status">正在读取图片...</p>}
      <p>{file.name}{decoded ? ` · ${decoded.width} × ${decoded.height} px` : ''}</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onRemove}>重新选择</Button>
        <Button disabled={!decoded || !!error} onClick={() => decoded && onConfirm(decoded.dataUrl)}>开始处理</Button>
      </div>
    </div>
  )
}
