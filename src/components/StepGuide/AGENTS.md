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
  mosaicData: number[][]
  width: number
  height: number
  partsPerStep?: number  // 页面默认64，PDF默认256
}

// StepCanvas.tsx
interface StepCanvasProps {
  matrix: number[][]
  currentStep: BuildStep
  width: number
  height: number
}
```

## RENDERING LOGIC (StepCanvas)

```
currentPositions = Set<string>  // 当前步骤所有砖块坐标
for each cell (x, y):
  if (x, y) in currentPositions:
    fillStyle = color.hex
    fillRect + 红色高亮边框
  else:
    fillStyle = '#E0E0E0'  // 灰色背景
    fillRect
  网格线
```

## STATE MANAGEMENT (index.tsx)

```
currentIndex: number (0-based)
steps = generateBuildSteps(mosaicData, partsPerStep)
step = steps[Math.max(0, Math.min(currentIndex, steps.length - 1))]
progressPct = ((currentIndex + 1) / steps.length) * 100
```

## NAVIGATION

- `ChevronsLeft/ChevronsRight`: 跳到第一/最后一步
- `ChevronLeft/ChevronRight`: 上一步/下一步
- 禁用状态：第一步时禁用后退，最后一步时禁用前进

## NOTES

- 依赖 `generateBuildSteps` from `@/lib/lego/step-builder`
- 颜色显示依赖 `getColorById` from `@/lib/lego/colors`
- Progress 组件显示整体进度
- 每步按颜色分组显示所需零件
- 三维步骤使用当前层矩阵；空体素跳过，按每步数量继续切分，不把整层强制合成一步。
- Canvas 区分已完成／当前／待搭建，当前颜色来自步骤，行列从 1 开始，并可展开精确位置。
