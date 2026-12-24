# BrickVision

　　客户端 LEGO 马赛克和体素设计工具。照片可转换为设计图、零件清单和搭建指南；也可导入配对彩色图与深度图、闭合 OBJ 实体。图像处理、颜色匹配、体素计算与导出均在浏览器内完成。颜色匹配、体素计算和 LDraw 正文由 Rust 编写并编译为 WebAssembly，其余部分使用 TypeScript。

## 运行

　　需要 Node.js 22.12 或更新版本。编译好的内核已随源码提交，运行和构建不需要安装 Rust。

```powershell
npm ci
npm run dev
```

　　默认开发命令使用 Webpack。Windows 双击 `start.bat`，服务就绪后自动打开 `http://127.0.0.1:3000`。脚本复用本项目同模式的健康服务；其他程序占用端口或运行模式不符时提示错误，不停止现有服务。浏览器存储按地址隔离，请沿用原地址访问已保存项目。

```powershell
.\start.bat -NoBrowser -Port 3001
.\start.bat -Production
.\start.bat -Production -Rebuild -Port 3001
```

　　`-NoBrowser` 禁止自动打开浏览器，`-Port` 指定端口。启动新生产服务时，首次运行或源码、配置、资源发生变化会自动构建；复用运行中的服务不会重新构建。`-Rebuild` 强制重新构建，需先停止现有服务。依赖缺失时先执行 `npm ci`。日志按端口和时间保存在 `output/server-*.log`；启动超时会清理本次创建的服务进程。双击启动失败时窗口保留错误提示。

## 使用与保存

1. 选择照片，检查预览后开始处理，设置宽、高和调色板，再生成。
2. 在 3D、零件、搭建指南和导出页核对结果。修改参数后需重新生成；已有结果保持原尺寸。
3. 生成后自动保存至当前浏览器的 IndexedDB；“保存项目”立即保存，重新打开页面恢复最近项目。历史列表支持打开和删除。
4. 使用“新建项目”切换输入。离开编辑器或项目时取消计算，旧响应不能覆盖新项目。

　　清除浏览器数据会移除本地项目，导出文件应另行保留。存储失败会显示错误。损坏记录不自动删除；有效历史项目的尺寸与清单按实际矩阵重新计算。

## 输入与边界

- 图片支持 JPG、PNG、WebP，最多 10MB、1600 万像素。
- 彩色图与深度图须同尺寸。深度使用红色通道，0 或透明像素为空，正值至少一层；越亮越高，恒定正值填满所选层数。
- OBJ 支持正、负索引及共面多边形，要求闭合、面向一致的流形实体。按最大尺寸等比例缩放，只导入几何并使用单色，不读取材质。
- 每轴 1–128，最多 64 层、262144 个体素位置、20000 个 OBJ 三角面。超限、退化或开放几何会被拒绝；不能保证识别任意自相交网格。
- OBJ 坐标使用十进制或科学计数法，不接受十六进制写法。
- 3D 建模和 LDraw 导出需要支持 WebAssembly SIMD 的浏览器（页面框架本身要求 Chrome／Edge 111、Firefox 111、Safari 16.4 或更新版本，均已支持）。关闭该功能的浏览器会提示升级；照片转换改用 TypeScript 算法，结果相同，速度较慢。
- 3D 需要 WebGL，异常时可重试。结果不包含底板、连接优化和结构强度验证，实际搭建前需核对支撑关系。

## 颜色与导出

　　精选色与扩展色使用本地 LDraw 不透明实体色快照，已排除主色／边线占位码、特效、透明色、Modulex 和重复 RGB。目录不代表全部 LEGO 颜色或具体零件库存。旧项目颜色 ID 与原 RGB 保留读取兼容性，LDraw 导出使用对应颜色身份。

| 格式 | 内容 |
|---|---|
| PNG | 二维设计；三维项目为最上方可见颜色俯视图 |
| CSV | 全部层的 3024 零件统计，正确转义文本 |
| LDraw | 完整层级，Stud 间距 20 LDU、层高 8 LDU |
| PDF | 封面、清单、全部步骤；默认每步 256 件，可调节，最多 200 页 |

　　PDF 使用内置拉丁字体；中文项目名保留在下载文件名中，正文标题采用兼容回退。官方颜色快照及 SHA256 位于 `src/lib/lego/color-catalog.json` 与 `docs/sources/LDConfig.ldr`。离线重建目录执行 `node scripts/update-color-catalog.mjs`。

## 目录

| 路径 | 职责 |
|---|---|
| `src/app/` | 页面、项目生命周期与样式 |
| `src/components/` | 上传、配置、体素入口、预览、指南、导出 |
| `crates/brickvision-core/` | Rust 算法：颜色匹配、OBJ 与深度图体素化、LDraw 正文 |
| `crates/brickvision-wasm/` | Rust 算法的浏览器接口 |
| `src/wasm/` | 编译产物，由脚本生成，不手工修改 |
| `src/lib/compute/` | 体素网格、任务协议、Worker 与内核加载 |
| `src/lib/project.ts` | 数据校验、保存格式转换、零件清单 |
| `src/lib/image-processing/` | 缩放、照片匹配入口、无内核时的 TypeScript 算法 |
| `src/lib/lego/` | 调色板、几何比例、分步索引、体素任务入口 |
| `src/stores/`、`src/db/`、`src/hooks/` | 状态、IndexedDB、任务编排 |
| `tests/e2e/` | 浏览器流程与下载验收 |
| `bench/` | 性能测量和新旧结果比对 |
| `docs/` | 历史设计、审查与验收记录 |

## 验证

```powershell
npm run lint
npm run typecheck
npm run check:wasm
npm test
npm run test:coverage
npm run test:startup
npx playwright install chromium firefox
npm run build
npm run test:e2e
npm run verify
```

　　`verify` 依次运行零警告 lint、类型检查、内核与源码一致性检查、带覆盖率的全部单元与集成测试、启动脚本测试（仅 Windows）、生产构建和浏览器测试，不需要安装 Rust。浏览器测试自行启动生产服务，需保证 3100 端口空闲。报告位于 `coverage/` 和 `output/playwright/`，测试使用独立上下文。可通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE` 指定本地 Chromium 系浏览器；Windows 未安装配套 Chromium 时自动使用现有 Edge，仍需安装 Firefox。

　　关键回归涵盖矩形和极端比例、损坏图片、尺寸与清单一致性、取消和过期任务、存储恢复、全层导出、OBJ 几何与尺度边界、PDF 预算和 WebGL 失败恢复。覆盖率统计业务库、Hook、store 与 DB，不等同界面覆盖率或无缺陷保证。

## 修改 Rust 内核

　　工具链版本由 `rust-toolchain.toml` 固定，另需 0.2.130 版 `wasm-bindgen`。Windows 上没有 Visual Studio C++ 工具时，`scripts/cargo.mjs` 自动改用 GNU 工具链。

```powershell
npm run test:rust
npm run build:wasm
npm run check:wasm
```

　　修改 `crates/` 后须重新运行 `build:wasm`，并将 `src/wasm/` 与源码一起提交；`check:wasm` 发现两者不一致时返回错误。错误编号只能在末尾追加，对应文案位于 `src/lib/compute/kernel-errors.ts`。

　　`tests/fixtures/golden.json` 保存 Rust 改写前（提交 `46f5342`）的输出，用于确认结果没有变化。`bench/generate-golden.mjs` 只接受旧版本目录，不能用当前实现覆盖。性能测量使用 `npm run bench:browser`，测量期间不要运行其他程序。

　　部署时如启用内容安全策略，`script-src` 须包含 `'wasm-unsafe-eval'`，`worker-src` 须允许同源脚本。

## 贡献约定

　　TypeScript 使用严格模式，禁止类型压制；组件目录使用 PascalCase，单元与集成测试命名为 `*.test.ts(x)`。修复先补回归用例。提交沿用 `fix:`、`feat:`、`test:`、`docs:`、`chore:`；PR 说明行为变化、验证结果，界面变化附截图。

　　两个参考仓库、本地日志和恢复备份已隔离出工程检查范围，原资料保留。未使用模板 SVG、重复几何实现、未接入的编辑器类型和无调用辅助函数已清理。前端不得存放服务密钥。

　　锁文件固定依赖；`minimatch` 定向覆盖用于修复本次安全公告，更新后应运行完整验证。第三方颜色数据说明见 [颜色数据来源](docs/sources/README.md)。

## 许可证

　　本项目采用 [MIT 许可证](LICENSE)。`docs/sources/LDConfig.ldr` 来自 LDraw.org，不在 MIT 许可范围内，按其原有条款使用，见[颜色数据来源](docs/sources/README.md)。
