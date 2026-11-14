# Viewer3D

　　Three.js 3D 马赛克与多层模型预览。@react-three/fiber 和 InstancedMesh 按颜色分组渲染。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 场景入口 | `index.tsx` | 接收 mosaicData/width/height，挂 Suspense |
| R3F Canvas + 灯光 | `Scene.tsx` | forwardRef 暴露相机句柄 |
| 砖块渲染 | `MosaicMesh.tsx` | 按 colorId 分组 → ColorInstancedMesh |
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

// MosaicMesh.tsx - ColorInstancedMesh props
interface ColorInstancedMeshProps { color: string; positions: THREE.Vector3[] }
```

## INSTANCED MESH PATTERN

```typescript
// MosaicMesh.tsx - 核心渲染逻辑
const colorGroups = useMemo(() => {
  // mosaicData → Map<colorId, Vector3[]>
  // 每种颜色一组 positions
}, [mosaicData])

// 每组 → <ColorInstancedMesh>
//   geometry = getSharedPlateGeometry()  // 模块级几何体缓存
//   useEffect: setMatrixAt(i, dummy.matrix) × count
//   instanceMatrix.needsUpdate = true
```

## GEOMETRY

```typescript
// 1×1 Plate = BoxGeometry(底板) + CylinderGeometry(stud)
// createPlateGeometry() 先 toNonIndexed()，再合并 position/normal，保留全部三角形。
// 所有颜色实例共用 geometry；每个 InstancedMesh 更新后重新计算包围框。
```

## ANTI-PATTERNS

- **禁止用 `<Environment>` from drei**：需要 HDR 文件，本地加载失败导致白屏
- **禁止为每个砖块创建独立 Mesh**：Draw Call 爆炸，必须 InstancedMesh 分组
- **禁止在 `useEffect` 外调用 `setMatrixAt`**：几何体更新必须在 effect 里触发

## NOTES

- `frustumCulled={true}` 作用于整组实例的包围球，不按单个砖块裁剪。
- `frameloop="demand"` 仅在变化时渲染；drei 控制器自动请求交互帧。
- 相机按模型包围框及屏幕比例适配；缩放围绕当前 OrbitControls.target。
- `maxPolarAngle=π/2` 防止翻转到地面以下。
- `SceneBoundary` 处理 WebGL 初始化异常，`webglcontextlost` 显示重试入口；重试不修改项目数据。
- 两全角空格只用于中文正文自然段；列表、表格和代码保留 Markdown 结构。
