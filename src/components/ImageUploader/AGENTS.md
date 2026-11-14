# ImageUploader

　　图片上传入口。关键职责：将 Blob URL 转为持久化 data: URL 再向上传递。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 拖拽/点击上传 | `DropZone.tsx` | dragover/drop + input[type=file]，校验 image/* |
| 解码与 DataURL | `ImagePreview.tsx` + `lib/image-file.ts` | FileReader 保留原文件格式，解码失败／超时可重选 |
| 组件出口 | `index.tsx` | 状态机：idle → preview，onImageConfirm 向上 |

## KEY PROPS

```typescript
// index.tsx (ImageUploader)
interface ImageUploaderProps {
  onImageConfirm: (file: File, imageUrl: string) => void
  // imageUrl 保证为 data: URL，不是 blob: URL
}
```

## DURABLE DATA URL (critical)

```typescript
// ImagePreview.tsx onConfirm 时执行：
const { dataUrl } = await loadImageFile(file, signal)
onConfirm(file, dataUrl)  // ← 传 dataUrl，不传 blobUrl
```

　　**原因**：`URL.revokeObjectURL()` 在组件卸载时使 blob URL 失效，存入 Zustand/Dexie 后无法复用。data URL 是自包含的，无此问题。

## ANTI-PATTERNS

- **禁止将 blob URL 传给 onImageConfirm**：卸载后失效
- **禁止在 DropZone 里做 Canvas 转换**：职责在 ImagePreview

## NOTES

- 文件大小限制：10MB（DropZone 内校验）
- 支持格式：image/jpeg、image/png、image/webp
- 预览与保存均使用原文件 data URL，不保留 Blob URL；最多 1600 万像素，解码超时 15 秒。
