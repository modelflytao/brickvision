# lib/export

　　四种导出格式实现：PNG 设计图、CSV 采购清单、LDraw 3D 模型、 PDF 搭建指南。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| PNG 导出 | `image.ts` | 客户端 Canvas，三维项目导出顶视投影 |
| CSV 导出 | `image.ts:exportPartsListAsCsv` | 全层零件统计，文本安全转义，不承诺第三方导入兼容性 |
| LDraw 导出 | `ldraw.ts:buildLDraw` | 正文由内核生成，头尾和颜色编码由 TypeScript 提供 |
| PDF 导出 | `pdf.ts` + `pdf-plan.ts` | 页数预算与绘制，使用分步索引 |

## KEY FUNCTIONS

```typescript
// image.ts
exportMosaicAsPng(grid: VoxelGrid, filename?: string, studSize?: number, showGrid?: boolean): void  // 俯视图
exportPartsListAsCsv(parts: PartListItem[]): void

// ldraw.ts
buildLDraw(grid: VoxelGrid, projectName: string, options?: { signal?: AbortSignal }): Promise<Blob>
downloadLDraw(grid: VoxelGrid, filename: string, options?: { signal?: AbortSignal }): Promise<void>
LDRAW_COLOR_MAP: Record<number, number>   // BrickVision colorId → LDraw 颜色码
```

## LDRAW SPEC

```
1 Stud = 20 LDU（LDraw Units）
Y 轴向上为负（与 Three.js 不同）
每行格式：1 <color> <x> <y> <z> 1 0 0  0 1 0  0 0 1  3024.dat
```

## NOTES

- `LDRAW_COLOR_MAP` 由来源调色板及旧 ID 兼容映射派生，不能把内部 ID 直接当作 LDraw 编号。
- PNG 使用隐藏 Canvas；html2canvas 已从直接依赖移除。
- CSV 零件号固定为 `3024`（1×1 平板，LEGO Art 系列标准零件）
- LDraw 导出需要 WebAssembly SIMD，不支持时在导出面板显示错误。
- LDraw 导出期间可以取消；切换设计或离开导出面板时自动取消，PDF 尚未开始绘制时同样放弃。
- LDraw 为 XZ 平面，Y=-layer×8；空体素 -1 不输出零件。
- PDF 通过动态 import 按需加载，buildPdfDocument 可供真实文件验证；默认 256 件一步、最多 200 页。
