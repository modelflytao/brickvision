# lib/lego

　　LEGO 颜色数据库、LAB 色差算法、3D 几何体、分步索引和体素任务入口。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 颜色数据 + LAB 匹配 | `colors.ts` + `color-catalog.json` | 固定来源的不透明色表、旧颜色 ID 兼容、LAB 最近色 |
| 3D 几何体比例 | `geometry.ts` | 1 stud = 1 单位，Plate 高度 0.4，索引正确的共用几何体 |
| 体素算法 | `crates/brickvision-core/src/{obj,voxel,depth}.rs` | RGB-D 高度场与封闭 OBJ 实体体素化 |
| 体素任务入口 | `voxel-worker-bridge.ts` | 输入校验、取消、超时和结果校验 |
| 分步索引 | `step-builder.ts` | 每步一个单元格范围 |
| 颜色查找 | `colors.ts:getColorById` | `id → LegoColor`，3D 渲染取 hex 用此函数 |

## KEY SYMBOLS

```typescript
// colors.ts
COMMON_COLORS: LegoColor[]           // 新设计常用色子集，id 与 LDraw code 分开
findClosestColor(r, g, b, useCommonOnly): LegoColor   // LAB ΔE 最近色
getColorById(id: number): LegoColor | undefined

// geometry.ts
LEGO_UNITS = {
  PLATE_WIDTH: 1.0,     // stud 间距（归一化单位）
  PLATE_HEIGHT: 0.4,    // 3.2 mm / 8 mm，与 8 LDU / 20 LDU 一致
  STUD_DIAMETER: 0.6,
  STUD_HEIGHT: 0.225,
  STUD_SEGMENTS: 16,
}

// step-builder.ts
buildStepIndex(grid: VoxelGrid, is3D: boolean, partsPerStep: number): StepIndex  // 各步范围
readStep(index: StepIndex, position: number): BuildStep                          // 一步的零件
```

## LAB ALGORITHM

```
RGB → 线性化 sRGB（去 Gamma） → XYZ（D65 矩阵） → LAB
ΔE = sqrt((L1-L2)² + (a1-a2)² + (b1-b2)²)
取 ΔE 最小的 LEGO 颜色 → 返回
```

　　当前算法使用 LAB 欧氏距离。调整色差公式时，应同时验证匹配结果和计算耗时。

## NOTES

- `isCommon: true` 只表示预设常用色，不保证特定零件或地区有库存。
- LDraw 颜色映射在 `lib/export/ldraw.ts:LDRAW_COLOR_MAP`，不在此模块
- id 与 LDraw 颜色码**不一致**，勿混用

## VOXEL CONTRACT

- 输出为 `VoxelGrid`，契约见 `../compute/AGENTS.md`，`-1` 表示空位置。
- 深度图与 RGB 必须为相同尺寸的 RGBA；0 深度和透明像素为空。最小正深度保留一层，恒定正深度填满指定层数，较大数值生成较高结构。
- 深度任务用 `width`、`height` 指定输出列数和行数；每列只匹配一次颜色，各层共用。
- OBJ 只读取几何 `v/f`，支持负顶点索引及共面凹多边形三角化。材质、纹理和顶点色不导入，输出使用单色。
- OBJ 须为封闭、面方向一致的流形实体；输入损坏、开放、退化或无法判内时抛出错误。体素算法不提供积木连接强度或结构可搭建性保证。
- OBJ 按统一物理比例缩放到指定最大宽度、最大深度、最大层数，量化后至少一格；实际尺寸从输出网格读取。坐标不接受十六进制写法。
- 宽度及深度不超过 128，层数不超过 64，总网格不超过 262144 格，三角面不超过 20000。Worker 默认超时 30 秒；取消时终止 Worker，不同步回退到主线程。
- 相关测试：`npm run test:rust` 与 `npx vitest run src/lib/compute src/lib/lego src/hooks`。
