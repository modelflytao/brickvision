# image-processing

　　Canvas API 图像处理管线。将原始图片缩放为目标 Stud 网格并逐像素匹配 LEGO 颜色。

## WHERE TO look

| Task | File | Notes |
|------|------|-------|
| 图像缩放 | `resize.ts` | Canvas 高质量缩放、有效尺寸校验 |
| 颜色匹配主入口 | `color-match.ts:imageToMosaic` | 逐像素 → `findClosestColor` → `number[][]` |
| 共享匹配算法 | `match-core.ts` | Worker 与同步回退共用，LAB 与重复像素缓存 |
| Web Worker | `worker-bridge.ts` + `mosaic.worker.ts` | 进度、取消、超时及结果校验 |

## KEY FUNCTIONS

```typescript
resizeImage(img: HTMLImageElement, targetW: number, targetH: number): ImageData
imageToMosaic(imageData: ImageData, useCommonColors: boolean): number[][]
generateMosaicAsync(options: WorkerGenerateOptions): Promise<number[][]>
countColors(matrix: number[][]): Map<number, number>
```

## ALGORITHM

```
pixels → [每像素 RGB] → findClosestColor(r,g,b) → colorId
colorId 矩阵 → countColors() → Map<colorId, count>
```

　　颜色转换由 `../lego/colors.ts` 提供；match-core 预计算调色板 LAB 并缓存重复 RGB。透明图像合成到白色底色后匹配。

## CONVENTIONS

- 返回 `number[][]` 为颜色 **ID** 矩阵，不是 RGB 值
- `useCommonColors=true` 使用本地精选色子集，不保证特定零件可购。
- 优先 Worker，失败时使用相同算法同步回退；取消不回退，任务完成／失败／超时均清理 Worker。
- 发送 typed array 副本并转移 buffer，原始像素保留供失败回退使用。

## DEPENDENCIES

- `../lego/colors.ts`: `findClosestColor`, `getColorById`
- `@/types`: `LegoColor`
