# BrickVision 可靠性修复实施计划

> 　　执行方式：独立模块并行修复，主代理集成及复核。使用 subagent-driven-development 与 test-driven-development；本次用户已授权执行全部审查项，无需再次确认计划。

　　目标：关闭 `docs/2026-11-14-project-audit.md` 的全部问题，保留现有项目兼容性，建立可重复的单元、集成、浏览器验证和完整工程基线。

　　架构：二维矩阵采用 `[行Z][列X]`，三维数据采用 `[层Y][行Z][列X]`，空体素为 -1。生成配置、矩阵与清单原子提交；IndexedDB 保存完整项目，localStorage 仅保存设置和项目 ID。所有图像及体素计算留在客户端。

　　基线备份：`output/recovery/20261114-133530/baseline.zip` 与 `manifest.json`，72 个文件已校验 SHA256 及 ZIP 回读。

## 约束

- 保留旧颜色 ID 读取能力；新增匹配目录去重，LDraw 编号由有来源的数据生成。
- 不使用 `as any`、`@ts-ignore` 或禁用 lint；保持 strict TypeScript。
- 几何单位为 stud 间距 1，plate 高度 0.4，stud 直径 0.6、高度 0.225，与 LDraw 的 20/8 LDU 对齐。
- 尺寸为 1–128 的整数；体素最多 64 层、262144 格及 20000 面。输入失败、取消和存储失败均应可恢复。
- 中文落盘自然段使用两个全角空格；原始研究及参考仓库保留，隔离检查范围。

## 任务 1：生成与保存

- [x] 先新增生成尺寸、任务过期、取消、非法数据、DB 保存恢复的失败测试。
- [x] 修改 `src/lib/project.ts`、store、生成 Hook、Worker 和 DB，统一校验及原子提交。
- [x] `commitGeneration(projectId,result):boolean` 拒绝过期项目；持久化 Hook 提供 save/load/listAll/remove/restore。
- [x] 运行对应 Vitest；浏览器验证刷新恢复及错误可见。

## 任务 2：导出及指南

- [x] 先新增 LDraw 平面/叠层坐标、颜色、空洞、指南换层/缩小及 PDF 预算失败测试。
- [x] 修改 export、step-builder、StepGuide 和 ExportPanel；多层导出完整，PDF 默认 256 件/步，最多 200 页。
- [x] `buildPdfDocument(options)` 可在内存验证；PDF 依赖仅在点击后加载。
- [x] 验证真实 PDF 页数和字节数，浏览器下载并核对文件内容。

## 任务 3：体素与渲染

- [x] 先新增索引三角形数、恒定/梯度深度、负索引/多边形 cube、非正方形、非法模型及取消测试。
- [x] 修复实体判定、比例、轴序和输入限制，体素计算使用可取消 Worker。
- [x] Viewer 按模型适配相机并按需渲染；提供 WebGL 错误恢复界面。
- [x] 运行模块测试及浏览器 3D 显示验证。

## 任务 4：入口、调色板及工程

- [x] 先新增图片解码失败、极端比例、配置与结果分离、页面恢复和模型导入失败用例。
- [x] 修改 page、ImageUploader、MosaicEditor；新增 VoxelImporter，接通项目保存、恢复、删除及新建。
- [x] 引入官方颜色静态快照，旧 ID 兼容、新匹配去重；明确不代表零件可购性。
- [x] 隔离参考仓库、去除未用依赖和废弃代码，修复启动脚本，更新 README 和目录指引。

## 最终验收

- [x] `npm run lint` 无错误或警告。
- [x] `npm run test`、`npm run test:coverage`、`npm run build` 通过。
- [x] Playwright 覆盖二维横纵矩形、极端比例、损坏图片、保存恢复删除、全部导出、3D 深度与 OBJ、异常及取消。
- [x] 检查真实下载的 PNG/CSV/LDraw/PDF，核对尺寸、数量、颜色和层数。
- [x] 独立复核改动，记录逐项关闭证据及仍存在的运行边界。
- [x] 形成完整可复现源码基线；回读中文文档、验证文件引用及恢复备份。
