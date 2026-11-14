# PartList

　　零件清单展示组件。按颜色分组显示所需 LEGO 零件数量。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 主组件 | `index.tsx` | 搜索过滤、总数统计 |
| 零件卡片 | `PartCard.tsx` | 单个颜色零件展示 |

## API

```typescript
interface PartListProps {
  parts: PartListItem[]
}
```

## STATE

- `search: string` - 搜索过滤关键词
- `filtered: PartListItem[]` - 过滤后的零件列表

## CONVENTIONS

- 按 quantity 降序排列
- 支持按 colorName/partNum/partName 搜索
- 显示 "X 种颜色 · 共 Y 个" 统计
