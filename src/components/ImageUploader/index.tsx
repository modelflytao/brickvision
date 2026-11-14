'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DropZone } from './DropZone'
import { ImagePreview } from './ImagePreview'

interface ImageUploaderProps {
  onImageConfirm: (file: File, imageUrl: string) => void
}

export function ImageUploader({ onImageConfirm }: ImageUploaderProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  const handleFileSelect = (file: File) => {
    setSelectedFile(file)
  }

  const handleRemove = () => {
    setSelectedFile(null)
  }

  const handleConfirm = (imageUrl: string) => {
    if (selectedFile) {
      onImageConfirm(selectedFile, imageUrl)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>上传图片</CardTitle>
      </CardHeader>
      <CardContent>
        {selectedFile ? (
          <ImagePreview
            key={`${selectedFile.name}-${selectedFile.lastModified}`}
            file={selectedFile}
            onRemove={handleRemove}
            onConfirm={handleConfirm}
          />
        ) : (
          <DropZone onFileSelect={handleFileSelect} />
        )}
      </CardContent>
    </Card>
  )
}

export { DropZone } from './DropZone'
export { ImagePreview } from './ImagePreview'
