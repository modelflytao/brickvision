# db

　　Dexie (IndexedDB) 持久化层。存储大型项目数据。

## WHERE TO LOOK

| File | Notes |
|------|-------|
| `index.ts` | 数据库 schema + CRUD 操作 |

## DATABASE

```typescript
class BrickVisionDB extends Dexie {
  projects: Table<ProjectRecord, string>
}
```

## SCHEMA

| Table | Indexes |
|-------|---------|
| projects | id, name, createdAt, updatedAt |

## CRUD

| Function | Notes |
|----------|-------|
| `saveProject(project)` | 插入或更新 |
| `getProject(id)` | 按 ID 查询 |
| `getAllProjects()` | 按 updatedAt 降序 |
| `listProjectRecords()` | 有效项目按时间排序，损坏记录单独返回，保留原始数据 |
| `deleteProject(id)` | 删除 |

## NOTES

- 存储 `ProjectRecord`：设计仍为嵌套数组 `mosaicData`／`layers`，与早期版本格式相同，数据库版本为 1
- 图像以 data: URL 存储（不做 Blob URL）
- 配合 `useProjectPersistence` hook 使用
- 读写通过 `projectFromRecord`／`projectToRecord` 转换和校验；损坏记录不阻断有效列表，真实存储访问错误不得吞掉。
