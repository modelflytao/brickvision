# stores

　　Zustand 全局状态管理。

## WHERE TO LOOK

| File | Notes |
|------|-------|
| `projectStore.ts` | 唯一 store，当前项目 + 应用设置 |

## STATE STRUCTURE

```typescript
interface ProjectState {
  currentProject: MosaicProject | null
  savedProjectIds: string[]
  lastProjectId: string | null
  settings: AppSettings
}
```

## ACTIONS

| Action | Notes |
|--------|-------|
| `setCurrentProject` | 设置当前项目 |
| `commitGeneration` | 按项目 ID 原子提交结果，拒绝过期项目，重算尺寸和清单 |
| `updateSettings` | 更新应用设置 |

## PERSISTENCE

- localStorage: `settings` + `savedProjectIds` + `lastProjectId`，恢复时校验类型和范围
- IndexedDB (Dexie): `currentProject` 完整数据

## NOTES

- 设计数据只经 `commitGeneration` 写入，零件清单由网格计数得出
- `currentProject` 不存 localStorage（数据量大）
