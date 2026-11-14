# BrickVision - LEGO Mosaic Generator

**Verified:** 2026-11-14
**Commit:** (local)
**Branch:** master

## OVERVIEW

　　将照片转换为 LEGO 马赛克设计图的全客户端 Web 应用。Next.js 16 + React 19 + Three.js + Zustand + Dexie。所有图像处理、颜色匹配、3D 渲染均在浏览器内完成，无后端依赖。

**最新更新**: 添加 3D 体素化功能，支持深度图和 OBJ 模型转换为 LEGO 层级结构。

## STRUCTURE

```
lego/
├── src/
│   ├── app/                   # Next.js App Router (page.tsx = 唯一页面)
│   ├── components/
│   │   ├── ImageUploader/     # 上传 + Blob→DataURL 转换  ← 有 AGENTS.md
│   │   ├── MosaicEditor/      # 配置面板 + 2D Canvas 预览  ← 有 AGENTS.md
│   │   ├── PartList/          # 零件清单展示
│   │   ├── StepGuide/         # 分步搭建指南  ← 有 AGENTS.md
│   │   ├── Viewer3D/          # Three.js 3D 场景           ← 有 AGENTS.md
│   │   ├── ExportPanel.tsx    # PNG/CSV/LDraw 导出
│   │   └── ui/                # shadcn/ui 组件（勿修改逻辑）
│   ├── hooks/                 # 业务逻辑 Hook              ← 有 AGENTS.md
│   ├── lib/
│   │   ├── image-processing/  # Canvas 缩放 + 像素处理     ← 有 AGENTS.md
│   │   ├── lego/              # 颜色库 + LAB 算法          ← 有 AGENTS.md
│   │   └── export/            # 导出格式实现               ← 有 AGENTS.md
│   ├── stores/projectStore.ts # Zustand 全局状态
│   ├── db/index.ts            # Dexie (IndexedDB) Schema
│   └── types/index.ts         # 全局类型定义
└── docs/                      # 技术报告 + 设计方案
```

## WHERE TO LOOK

| Task | Location | Notes |
|------|----------|-------|
| 页面入口 | `src/app/page.tsx` | Tabs: 编辑器/3D/零件/搭建指南/导出 |
| 图像→马赛克 | `src/lib/image-processing/` | Canvas API + LAB 色彩空间 + Web Worker |
| LEGO 颜色匹配 | `src/lib/lego/colors.ts` + `color-catalog.json` | 有来源的精选／扩展不透明色、旧 ID 兼容、LAB 匹配 |
| 生成流水线 | `src/hooks/useMosaicGenerator.ts` | 编排 加载→缩放→匹配→零件统计 (Worker 异步) |
| 分步搭建 | `src/lib/lego/step-builder.ts` | 按行扫描分步算法 |
| 3D 渲染 | `src/components/Viewer3D/` | R3F + InstancedMesh 按色分组 |
| 导出 | `src/lib/export/` + `ExportPanel.tsx` | PNG/CSV/LDraw/PDF |
| 持久化 | `src/db/index.ts` + `hooks/useProjectPersistence.ts` | Dexie IndexedDB |
| 全局状态 | `src/stores/projectStore.ts` | Zustand，仅 settings 持久化至 localStorage |
| 类型定义 | `src/types/index.ts` | MosaicProject / LegoColor / PartListItem / BuildStep |
| 测试 | `vitest.config.mts` + `**/*.test.{ts,tsx}` + `tests/e2e/` | 单元、集成和真实浏览器回归 |

## CODE MAP

| Symbol | Type | Location | Role |
|--------|------|----------|------|
| `MosaicProject` | interface | `types/index.ts` | 核心数据模型（图像+矩阵+零件） |
| `LegoColor` | interface | `types/index.ts` | 颜色定义，含 `isCommon` 标记 |
| `PartListItem` | interface | `types/index.ts` | 零件清单项，`partNum` 固定为 `3024` |
| `imageToMosaic` | function | `lib/image-processing/color-match.ts` | 像素→颜色ID矩阵，核心算法 |
| `resizeImage` | function | `lib/image-processing/resize.ts` | Canvas 高质量缩放及尺寸校验 |
| `findClosestColor` | function | `lib/lego/colors.ts` | RGB→LAB→ΔE 最近色查找 |
| `LEGO_UNITS` | const | `lib/lego/geometry.ts` | 物理比例常量（Plate/Stud 尺寸） |
| `exportToLDraw` | function | `lib/export/ldraw.ts` | 生成 LDraw `.ldr` 文件 |
| `exportToPdf` | function | `lib/export/pdf.ts` | 生成 PDF 搭建指南 |
| `generateBuildSteps` | function | `lib/lego/step-builder.ts` | 马赛克→分步指南算法 |
| `generateMosaicAsync` | function | `lib/image-processing/worker-bridge.ts` | Worker 异步马赛克生成 |
| `useMosaicGenerator` | hook | `hooks/useMosaicGenerator.ts` | 生成流水线，输出 isProcessing/progress/error |
| `useProjectPersistence` | hook | `hooks/useProjectPersistence.ts` | save/load/listAll/remove → Dexie |
| `useProjectStore` | hook | `stores/projectStore.ts` | Zustand store，含 setMosaicData/setPartsList |
| `BrickVisionDB` | class | `db/index.ts` | Dexie 数据库，表: projects |
| `Scene` | component | `components/Viewer3D/Scene.tsx` | R3F Canvas，forwardRef 暴露 resetCamera/zoomIn/zoomOut |
| `MosaicMesh` | component | `components/Viewer3D/MosaicMesh.tsx` | InstancedMesh 渲染，按颜色分组 |

## DATA FLOW

```
上传图片
  → ImageUploader: Blob URL → canvas.toDataURL() → data: URL
  → Zustand: setCurrentProject({ originalImage: dataUrl })
  → useMosaicGenerator.generate()
      → resizeImage()        # Canvas 缩放到目标 studs 尺寸
      → generateMosaicAsync() # Worker 异步 LAB 匹配 → number[][] (回退同步)
      → buildPartsList()     # 统计颜色频次 → PartListItem[]
      → commitGeneration(projectId, result) # 原子提交配置、矩阵和全层清单
  → MosaicPreview: Canvas 2D 渲染
  → Viewer3D: Three.js 3D 渲染
  → StepGuide: 分步搭建指南
  → ExportPanel: PNG / CSV / LDraw / PDF 导出
```

## CONVENTIONS

- **路径别名**: `@/*` → `./src/*`
- **TypeScript**: `strict: true`，禁止任何类型压制
- **组件目录**: PascalCase（`ImageUploader/`），入口为 `index.tsx`
- **样式**: Tailwind CSS 4 + shadcn/ui New York 风格
- **状态分层**: Zustand（实时）→ Dexie（持久化大数据）→ localStorage（仅 settings）
- **图像存储**: 始终存 `data:` URL，**不存** Blob URL（生命周期问题）
- **开发服务器**: `npm run dev`（不加 `--turbopack`，Windows 兼容性问题）

## ANTI-PATTERNS

- **禁止前端暴露 API 密钥**: Rebrickable/BrickLink 密钥仅在 Next.js API Routes 使用
- **禁止后端处理图像**: 缩放/裁剪必须在客户端 Canvas API 完成
- **禁止存储 Blob URL**: 卸载后失效，必须转为 `data:` URL 再存储
- **禁止类型压制**: `as any`、`@ts-ignore`、`eslint-disable` 均不允许
- **禁止独立 Mesh 渲染砖块**: 必须用 InstancedMesh 按颜色分组
- **禁止使用 `<Environment>` from drei**: 本地无 HDR 文件，会导致 3D 白屏

## COMMANDS

```bash
npm run dev      # 开发服务器 (localhost:3000)，Webpack 模式
npm run build    # 生产构建
npm run lint     # ESLint 检查
npm run test     # Vitest 单元测试
npm run test:watch  # Vitest 监听模式
npm run start    # 生产服务器
```

## NOTES

- `StepGuide/` 目录已实现分步搭建指南功能
- 颜色矩阵 `mosaicData: number[][]` 存颜色 ID，不存 RGB
- 零件编号固定为 `3024`（1×1 平板）
- LDraw 坐标：1 Stud = 20 LDU，Y 轴向上为负
- Zustand `partialize` 仅持久化 `settings`、`savedProjectIds` 和 `lastProjectId`，完整项目存 IndexedDB
- Web Worker 用于大尺寸马赛克异步生成，失败时回退同步模式
- 测试框架：Vitest 单元与集成测试、Playwright 浏览器回归，数量以实际运行结果为准

## CURRENT CONTRACTS

- 三维数组采用 `[layerY][rowZ][columnX]`，`-1` 表示空体素；二维尺寸从实际矩阵派生。
- 生成结果使用 `commitGeneration` 原子提交；Worker 支持进度、取消、超时和过期响应隔离。
- 原图仅存 `data:` URL，OBJ 草稿允许空字符串并标记 `sourceType: 'obj'`。
- 每轴 1–128、最多 64 层、262144 格；OBJ 仅支持闭合且面向一致的流形，最多 20000 个三角面。
- `getColorById` 兼容旧 ID 和 RGB；新匹配使用去重的来源快照。颜色目录不承诺零件库存。
- PDF 默认 256 件一步、最多 200 页；三维 PNG 为顶视投影，CSV/LDraw/PDF 覆盖全部层。
- `npm run verify` 执行零警告 lint、覆盖率测试、生产构建和浏览器回归。参考仓库和 `output/` 不参与检查。
- README 描述当前运行方法；旧审查与设计文件保留历史语境，不作为已实现能力证明。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
