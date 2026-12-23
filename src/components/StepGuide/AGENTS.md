# StepGuide

　　分步搭建指南组件。交互式展示每步需要放置的砖块位置和颜色。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 主组件 | `index.tsx` | 状态管理、步骤导航、零件列表展示 |
| Canvas 渲染 | `StepCanvas.tsx` | 高亮当前步骤砖块，灰色背景显示未完成部分 |

## KEY PROPS

```typescript
// index.tsx (StepGuide)
interface StepGuideProps {
  grid: VoxelGrid
  is3D: boolean
  partsPerStep?: number  // 页面默认64，PDF默认256
}

// StepCanvas.tsx
interface StepCanvasProps {
  grid: VoxelGrid
  range: StepRange       // 当前步骤的层和单元格范围
  stepNumber: number
}
```

## RENDERING LOGIC (StepCanvas)

```
for each cell of range.layerIndex:
  空格        → 不绘制
  index < range.start  → 已完成：原色，透明度 0.45
  index < range.end    → 当前：原色 + 红色边框
  其余        → 待搭建：灰色
```

## STATE MANAGEMENT (index.tsx)

```
currentIndex: number (0-based)
steps = buildStepIndex(grid, is3D, partsPerStep)   // 只有范围
index = currentIndex 限制在有效范围内
step = readStep(steps, index)                      // 只列出当前步骤的零件
```

## NAVIGATION

- `ChevronsLeft/ChevronsRight`: 跳到第一/最后一步
- `ChevronLeft/ChevronRight`: 上一步/下一步
- 禁用状态：第一步时禁用后退，最后一步时禁用前进

## NOTES

- 依赖 `buildStepIndex` / `readStep` from `@/lib/lego/step-builder`
- 颜色显示依赖 `getColorById` from `@/lib/lego/colors`
- Progress 组件显示整体进度
- 每步按颜色分组显示所需零件
- 三维步骤只显示当前层；空体素跳过，按每步数量继续切分，不把整层强制合成一步。
- Canvas 区分已完成／当前／待搭建，当前颜色来自步骤，行列从 1 开始，并可展开精确位置。
