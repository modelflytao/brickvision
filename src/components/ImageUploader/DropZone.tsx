'use client'

import { useCallback, useState } from 'react'
import { Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { validateImageFile } from '@/lib/image-file'

interface DropZoneProps {
  onFileSelect: (file: File) => void
  accept?: string
  maxSize?: number // MB
}

export function DropZone({
  onFileSelect,
  accept = 'image/jpeg,image/png,image/webp',
  maxSize = 10,
}: DropZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const validateFile = useCallback(
    (file: File): boolean => {
      setError(null)
      try { validateImageFile(file, maxSize) } catch (err) {
        setError(err instanceof Error ? err.message : '图片无效')
        return false
      }
      return true
    },
    [maxSize]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const file = e.dataTransfer.files[0]
      if (file && validateFile(file)) {
        onFileSelect(file)
      }
    },
    [onFileSelect, validateFile]
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file && validateFile(file)) {
        onFileSelect(file)
      }
    },
    [onFileSelect, validateFile]
  )

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={cn(
        'relative flex flex-col items-center justify-center w-full h-64',
        'border-2 border-dashed rounded-lg cursor-pointer',
        'transition-colors duration-200',
        isDragOver
          ? 'border-primary bg-primary/5'
          : 'border-muted-foreground/25 hover:border-primary/50'
      )}
    >
      <input
        type="file"
        aria-label="上传图片文件"
        accept={accept}
        onChange={handleFileInput}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />

      <Upload
        className={cn(
          'w-10 h-10 mb-4 transition-colors',
          isDragOver ? 'text-primary' : 'text-muted-foreground'
        )}
      />

      <p className="text-sm text-muted-foreground mb-1">
        <span className="font-medium text-foreground">点击上传</span>{' '}
        或拖拽图片到此处
      </p>
      <p className="text-xs text-muted-foreground">
        支持 JPG, PNG, WebP（最大 {maxSize}MB）
      </p>

      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}
