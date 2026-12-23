# image-processing

　　Canvas API 图像处理管线。将原始图片缩放为目标 Stud 网格并逐像素匹配 LEGO 颜色。

## WHERE TO look

| Task | File | Notes |
|------|------|-------|
| 图像缩放 | `resize.ts` | Canvas 高质量缩放、有效尺寸校验 |
| 颜色匹配主入口 | `worker-bridge.ts:generateMosaicAsync` | 在 Worker 中运行 Rust 内核，校验结果 |
| 无内核时的匹配 | `color-match.ts:imageToMosaic` + `match-core.ts` | TypeScript 算法，也是内核比对的参照 |

## KEY FUNCTIONS

```typescript
resizeImage(img: HTMLImageElement, targetW: number, targetH: number): ImageData
imageToMosaic(imageData: ImageData, useCommonColors: boolean): number[][]
generateMosaicAsync(options): Promise<{ grid: VoxelGrid; summary: GridSummary }>
```

## ALGORITHM

```
像素 → 合成到白色底色 → LAB → 距离最小的调色板颜色（相同时取靠前者）
```

　　内核实现位于 `crates/brickvision-core/src/color.rs`。修改任一实现后运行 `node bench/verify-color-parity.mjs --palette common|precise`，比对全部 2^24 种颜色。

## CONVENTIONS

- 返回值保存颜色 **ID**，不是 RGB 值
- `useCommonColors=true` 使用本地精选色子集，不保证特定零件可购。
- 优先 Worker，失败时使用相同算法同步回退；取消不回退，任务完成／失败／超时均清理 Worker。
- 发送 typed array 副本并转移 buffer，原始像素保留供失败回退使用。

## DEPENDENCIES

- `../lego/colors.ts`: 调色板与 LAB 转换
- `../compute/`: 任务运行与网格
