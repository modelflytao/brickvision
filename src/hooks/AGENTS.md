# hooks

　　业务 Hook：二维生成、可取消体素生成、IndexedDB 保存与恢复。所有计算在客户端完成。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 马赛克生成 | `useMosaicGenerator.ts` | 编排 加载→缩放→LAB匹配→零件统计 |
| 项目保存/加载 | `useProjectPersistence.ts` | Dexie CRUD + toast 反馈 |

## API

```typescript
// useMosaicGenerator
const { isProcessing, progress, error, generate, reset } = useMosaicGenerator()
generate({ imageUrl: string, width: number, height: number, colorMode: 'precise'|'common' })
// progress: 0→10(加载)→30(缩放)→60(匹配)→90(统计)→100

// useProjectPersistence
const { save, load, listAll, restore, remove, corruptProjects, error, isLoading } = useProjectPersistence()
save(): Promise<boolean>           // currentProject → Dexie
load(id: string): Promise<MosaicProject | null>  // Dexie → setCurrentProject
listAll(): Promise<MosaicProject[]>
remove(id: string): Promise<boolean>
```

## PIPELINE (useMosaicGenerator)

```
loadImageFromUrl(imageUrl)   # 支持 blob:/data:/http: 三种协议
  → resizeImage()
  → generateMosaicAsync()    # 优先 Web Worker 异步，回退同步
  → countColors() + buildPartsList()
  → commitGeneration(projectId, result)  # 原子提交配置、矩阵和清单
```

## WEB WORKER INTEGRATION

```typescript
// useMosaicGenerator.ts - Worker 调用逻辑
try {
  const { generateMosaicAsync } = await import('@/lib/image-processing/worker-bridge')
  matrix = await generateMosaicAsync({
    imageData,
    useCommonColors,
    onProgress: (p) => setState((s) => ({ ...s, progress: 40 + Math.round(p * 0.4) })),
  })
} catch {
  // Worker 不可用时回退到同步模式
  matrix = imageToMosaic(imageData, useCommonColors)
}
```

## NOTES

- `buildPartsList` 位于 `lib/project.ts`，partNum 固定 `'3024'`，按 quantity 降序。
- 错误通过 `state.error` 暴露，不 throw
- `useProjectPersistence` 的 toast 依赖 sonner，需 `<Toaster>` 在布局中挂载

## LIFECYCLE

- 二维 `reset()` 会终止任务，项目变化或卸载会取消；取消不会进入同步回退。
- 三维 `useVoxelGenerator` 提供 generateFromDepthImage/generateFromObj/cancel/reset，返回层数据 Promise，取消抛出 AbortError。
- 保存、加载和恢复从实际 store 快照取数；恢复中的旧响应不能覆盖新建项目。
- 损坏记录由 corruptProjects 单列，保留原始内容；有效项目仍可列出和恢复。真实数据库访问错误保持可见。
