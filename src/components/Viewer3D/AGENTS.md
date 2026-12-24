# Viewer3D

　　Three.js 3D 马赛克与多层模型预览。@react-three/fiber 和 InstancedMesh 按颜色分组渲染。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 场景入口 | `index.tsx` | 接收 `grid: VoxelGrid`，挂 Suspense |
| R3F Canvas + 灯光 | `Scene.tsx` | forwardRef 暴露相机句柄 |
| 砖块渲染 | `MosaicMesh.tsx` | 每种颜色一个 InstancedMesh |
| 实例数据 | `brick-instances.ts` | 去掉看不见的积木、按颜色分组、写入矩阵，不依赖 React |
| 几何体定义 | `src/lib/lego/geometry.ts` | 索引展开后合并，模块级共用几何体 |
| 相机范围 | `viewer-geometry.ts` | 按包围框和屏幕宽高比适配视角 |
| 相机控制按钮 | `ViewerControls.tsx` | 重置、缩放和网格切换 |

## ARCHITECTURE

```
Viewer3D (index.tsx)
└── Scene (forwardRef → SceneHandle)
    ├── PerspectiveCamera + CameraController（按模型范围适配）
    ├── OrbitControls (ref → controlsRef)
    ├── ambientLight × 1 + directionalLight × 2
    ├── gridHelper
    └── MosaicMesh
        └── ColorInstancedMesh × N（N = 颜色种类数）
```

## KEY INTERFACES

```typescript
// Scene.tsx
interface SceneHandle { resetCamera(): void; zoomIn(): void; zoomOut(): void }
```

## INSTANCED MESH PATTERN

```typescript
// brick-instances.ts
groupBricks(grid)          // VoxelGrid → 每种颜色中可见积木的坐标
writeBrickMatrices(...)    // 直接写入 instanceMatrix 的 Float32Array

// MosaicMesh.tsx：每组一个 InstancedMesh，共用 getSharedPlateGeometry()
// effect 中写入矩阵，设置 instanceMatrix.needsUpdate，再计算包围球
```

## HIDDEN BRICKS

- 周围 26 格都有积木的积木不绘制；网格边界以外视为空格。全部被遮住的颜色不生成 InstancedMesh。
- 不能只检查 6 个面：底板宽 0.95，积木之间有缝，斜向空格处仍能看到里面的积木。
- 只影响预览。零件统计、分步指南和导出仍使用完整网格。

## GEOMETRY

```typescript
// 1×1 Plate = BoxGeometry(底板) + CylinderGeometry(stud)
// createPlateGeometry() 先 toNonIndexed()，再合并 position/normal，保留全部三角形。
// 所有颜色实例共用 geometry；每个 InstancedMesh 更新后重新计算包围框。
```

## ANTI-PATTERNS

- **禁止用 `<Environment>` from drei**：需要 HDR 文件，本地加载失败导致白屏
- **禁止为每个砖块创建独立 Mesh**：Draw Call 爆炸，必须 InstancedMesh 分组
- **禁止在 effect 外写入实例矩阵**：更新必须在 effect 里触发

## NOTES

- `frustumCulled={true}` 作用于整组实例的包围球，不按单个砖块裁剪。
- `frameloop="demand"` 仅在变化时渲染；drei 控制器自动请求交互帧。
- 相机按模型包围框及屏幕比例适配；缩放围绕当前 OrbitControls.target。
- `maxPolarAngle=π/2` 防止翻转到地面以下。
- 阴影贴图只在积木变化时重画（`shadowMap.autoUpdate = false`），移动视角时复用。以后如让灯光或积木移动，或增加其他投影物体，须设置 `gl.shadowMap.needsUpdate = true`。
- 画布异步初始化。`createSafeEvents` 处理初始化完成前预览已关闭的情况，否则会出现未捕获的错误。
- `SceneBoundary` 处理 WebGL 初始化异常，`webglcontextlost` 显示重试入口；重试不修改项目数据。
- 两全角空格只用于中文正文自然段；列表、表格和代码保留 Markdown 结构。
