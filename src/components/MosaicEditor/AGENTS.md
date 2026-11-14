# MosaicEditor

　　马赛克配置面板 + 2D Canvas 预览。生成流水线的 UI 入口。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 组件入口 + 生成触发 | `index.tsx` | 调用 useMosaicGenerator，显示进度条 |
| 宽高/颜色模式配置 | `MosaicConfig.tsx` | Slider 保持宽高比，Select 切换颜色模式 |
| 2D Canvas 像素渲染 | `MosaicPreview.tsx` | useEffect 驱动，fillRect + 可选圆点 stud |

## KEY PROPS

```typescript
// MosaicEditor/index.tsx
interface MosaicEditorProps {
  imageUrl: string
  imageWidth: number
  imageHeight: number
}

// MosaicPreview.tsx
interface MosaicPreviewProps {
  mosaicData: number[][] | null
  width: number
  height: number
  showGrid?: boolean
}
```

## CANVAS RENDERING (MosaicPreview)

```
useEffect([mosaicData]) →
  canvas.width/height = container 自适应
  studSize = Math.floor(containerW / width)
  for each cell:
    fillStyle = getColorById(colorId).hex
    fillRect(x*studSize, y*studSize, studSize, studSize)
    if studSize >= 8:  // 模拟砖块凸起
      arc(cx, cy, studSize*0.3)  ← 圆点
  if showGrid: strokeRect 每格
```

## GENERATION FLOW

```
MosaicConfig 变更（width/height/colorMode）
  → MosaicEditor.handleGenerate()
  → useMosaicGenerator.generate({ imageUrl, width, height, colorMode })
  → [isProcessing=true, progress 0→100]
  → commitGeneration(projectId, result) → MosaicPreview 按已生成尺寸重绘
```

## NOTES

- `MosaicConfig` 中宽高联动：两轴均限制为 1–128 的整数，极端比例最小一格。
- 待生成参数不覆盖已生成结果的预览尺寸；页面以实际矩阵推导尺寸。
- studSize 自适应容器宽度，Canvas 不固定像素尺寸
- 生成进度通过 `<Progress value={progress} />` 展示，非 toast
