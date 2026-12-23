# BrickVision Rust 计算内核 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 Rust（WebAssembly）替换配色、体素化和 LDraw 导出计算，并以连续内存取代嵌套数组，各项计算以快 10 倍为目标，结果与现有版本一致。

**Architecture:** 每个任务创建一个 Worker；主线程只编译一次 `WebAssembly.Module` 并传给 Worker。计算结果以 `Int32Array` 移交，内存中的项目统一使用 `VoxelGrid`；IndexedDB 仍保存嵌套数组。界面、PDF 和 PNG 仍为 TypeScript。

**Tech Stack:** Rust 1.93.1、wasm-bindgen 0.2.130、Next.js 16.4.6、React 19、Vitest 4、Playwright、Node ≥22.12。

**Spec:** `docs/superpowers/specs/2026-12-23-rust-compute-core-design.md`

## Global Constraints

- 在分支 `feat/rust-compute-core` 上实施；不推送、不合并，除非项目负责人明确要求。提交使用 Conventional Commits。
- **任务 6 结束后必须停止**，向项目负责人报告 B1、B4 实测倍数，得到“继续”后才能开始任务 7。
- 结果目标为零差异。出现任何差异时停止并报告具体颜色和数量，不自行放宽。
- 不降低匹配精度，不改变深度范围算法，不提高规模上限（每轴 128、64 层、262144 格）。
- 不使用多线程 WebAssembly；启用 `simd128`，不提供非 SIMD 版本。
- 照片、深度图和模型不离开本机。
- 界面文案、操作流程和视觉样式不变；浏览器用例（`tests/e2e/`）不改写。
- 不安装 Rust 也能执行 `npm ci`、`npm run dev`、`npm run build`、`npm run verify`。
- 禁止 `as any`、`@ts-ignore`、`eslint-disable`；仅 `src/wasm/` 生成代码除外，该目录由 ESLint 忽略。
- 覆盖率门槛不变：语句 80%、分支 65%、函数 80%、行 85%。
- 内核 gzip 后 ≤300 KB。默认任务超时 30 秒，不含内核加载；进度回报 ≤100 次。
- 修改 Next.js 相关代码前先读 `node_modules/next/dist/docs/` 中的对应说明。
- 中文文档正文段首缩进两个全角空格。

## Review Focus

1. 浏览器不支持 SIMD：照片配色自动使用 TypeScript 回退；OBJ 提示浏览器版本过低。（任务 5）
2. 首次下载 `.wasm` 失败（断网）：提示错误，再次生成时重新下载，不能永久失败。（任务 5）
3. 内核仍在加载时取消或切换项目：立即取消，旧结果不得提交。（任务 5）
4. OBJ 含 BOM、CRLF、制表符、行尾注释或科学计数法：结果与现有版本一致。（任务 4）
5. 旧项目含旧颜色 ID、未生成的草稿，或只有 1 层且带空格的三维项目：读取、保存、再次读取后内容不变。（任务 7）

## File Structure

| 路径 | 职责 |
|---|---|
| `bench/cases.mjs`、`bench/run-node.mjs`、`bench/run-browser.mjs` | 固定输入、Node 与 Chromium 基准 |
| `bench/ui-timings.mjs` | 真实页面的完整操作耗时 |
| `bench/verify-color-parity.mjs` | 1677 万色全量比对 |
| `bench/results/` | 入库的测量结果 |
| `tests/fixtures/kernel-inputs.mjs`、`tests/fixtures/golden.json` | 确定性输入与旧实现的基准输出 |
| `crates/brickvision-core/src/{color,obj,voxel,depth,ldraw,error}.rs` | 纯算法 |
| `crates/brickvision-wasm/src/lib.rs` | 浏览器接口 |
| `scripts/build-wasm.mjs`、`scripts/check-wasm.mjs` | 构建产物与指纹核对 |
| `src/wasm/` | 生成的 `.js`、`.d.ts`、`.wasm`、`source-fingerprint.txt` |
| `src/lib/compute/voxel-grid.ts` | 网格类型、转换、单次校验与计数 |
| `src/lib/compute/kernel.ts` | SIMD 检测、内核加载与缓存 |
| `src/lib/compute/compute-client.ts`、`compute.worker.ts`、`protocol.ts` | 任务生命周期与消息格式 |
| `src/lib/compute/kernel-errors.ts` | 错误码到现有中文提示的映射 |

---

## 阶段 0：基线

### Task 1: 基准脚本与完整基线

**Files:**
- Create: `bench/cases.mjs`, `bench/run-node.mjs`, `bench/run-browser.mjs`, `bench/ui-timings.mjs`, `bench/results/baseline.json`, `tests/fixtures/kernel-inputs.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces:
  - `kernel-inputs.mjs`：`noiseRgba(width, height, seed): Uint8ClampedArray`、`sphereObj(segments, rings): string`、`cubeObj: string`、`lPrismObj: string`、`thinObj: string`、`rectangularObj: string`
  - `cases.mjs`：`createCases(modules): { id: 'B1'…'B9'|string, prepare(): void, run(): void }[]`
  - 命令 `npm run bench:node`、`npm run bench:browser`，参数 `--root <目录>` 与 `--out <文件>`
- 结果格式：`{ machine, browser, commit, cases: [{ id, medianMs, p95Ms, samples }] }`

- [ ] **Step 1: 创建分支并提交已批准的文档**

将设计文档首段状态改为“已批准（2026-12-23）”，删除“本文批准之前……”一句。

```bash
git switch -c feat/rust-compute-core
git add docs/superpowers/specs/2026-12-23-rust-compute-core-design.md docs/superpowers/plans/2026-12-23-rust-compute-core.md
git commit -m "docs: add approved Rust compute core design and plan"
```

- [ ] **Step 2: 实现固定输入生成器**

随机数使用 `seed = (seed * 1664525 + 1013904223) >>> 0`，返回 `seed / 2**32`；Alpha 固定 255。`sphereObj(100, 100)` 必须产生 19800 个三角面。

- [ ] **Step 3: 实现 `createCases`，输入严格对应设计文档第 2 节 B1–B9**

B5 使用真实 Worker 往返，扣除同一 Worker 的空消息往返时间。B6 依次执行 `readLayers` 等价复制、`validateLayers`、`projectLayersToMosaic`、`buildPartsListFromLayers`、`commitGeneration`。另加 `COPY-128MB`：将 128 MB `Uint8Array` 复制到 `WebAssembly.Memory`，作为 B3 的物理下限。

- [ ] **Step 4: 实现两个运行器**

两者均通过 Vite（从 `vitest` 的依赖中解析）加载 `--root` 下的源码并设置 `@` 别名。浏览器运行器在专用 Worker 内执行计算项，B6 在主线程执行；Playwright 使用 `playwright.config.ts` 相同的 Edge 回退规则。每项预热后至少采样 20 次；单个命令控制在约一分钟，Node 与浏览器可并行启动，但**性能数据必须取自单独运行**。

- [ ] **Step 5: 实现 `ui-timings.mjs`**

对 `http://127.0.0.1:3100` 的生产服务测量：128×128 照片从点击到完成、64×64×64 OBJ 与深度图从点击到完成、三维页首帧、保存、LDraw 下载、PDF 下载。每项 5 次取中位数。使用真实显卡的有界面浏览器，不使用 SwiftShader。

- [ ] **Step 6: 运行并保存基线**

Run: `npm run bench:browser -- --out bench/results/baseline.json`，随后运行 UI 测量并合并为 `ui` 字段。
Expected: B1–B9 与 `COPY-128MB` 均有 `samples ≥ 20`。正式目标值为各项 `medianMs / 10`，写入同一文件的 `targets` 字段。若 `COPY-128MB` 已超过 B3 目标，在文件的 `notes` 中记录 B3 预计不能达标。

- [ ] **Step 7: 检查并提交**

Run: `npm run lint; npm run typecheck`，Expected: 均为退出码 0。

```bash
git add bench tests/fixtures/kernel-inputs.mjs package.json
git commit -m "test: add compute benchmarks and baseline results"
```

### Task 2: 固化旧实现的基准输出

**Files:**
- Create: `bench/generate-golden.mjs`, `tests/fixtures/golden.json`, `src/lib/compute/__tests__/golden.test.ts`

**Interfaces:**
- Produces: `golden.json` 条目 `{ name, width, depth, layers, sha256 }`；错误条目 `{ name, error }`；导出条目 `{ name, sha256 }`。`sha256` 对小端 Int32 单元格数组（y→z→x 顺序）计算；LDraw 对 UTF-8 字节计算；PDF 对未压缩页面内容 `doc.internal.pages` 以换行连接后计算。

- [ ] **Step 1: 编写生成脚本，覆盖以下输入**

| 类别 | 输入 |
|---|---|
| 配色 | 噪声 128×128 与 64×16、每个 (颜色值, Alpha) 组合共 65536 个像素，分为 4 个 128×128 图块；两套调色板 |
| 深度图 | 噪声 256×256→64×64×64、300×200→48×32×20、含零深度与透明像素、恒定深度 |
| OBJ | 立方体、长方体、L 棱柱、薄板、球体（19800 面）；负索引；BOM＋CRLF＋制表符＋行尾注释＋科学计数法 |
| OBJ 错误 | 空文件、`NaN` 顶点、齐次坐标为 0、零索引、越界、重复顶点、非共面、退化面、自相交、开放模型、面方向不一致 |
| LDraw | 二维与三维、含空格、含全部旧颜色 ID、中文项目名 |
| PDF | 32×32 二维、16×16×4 三维含空格 |
| CSV | 与 LDraw 相同的设计 |

- [ ] **Step 2: 生成文件并编写测试 `reproduces every golden output`**

测试以当前实现重新计算并逐条比较。Run: `npx vitest run src/lib/compute/__tests__/golden.test.ts`，Expected: PASS。

- [ ] **Step 3: 确认测试有效**

临时将 `match-core.ts` 的 `<` 改为 `<=`，Expected: 至少一项配色 FAIL；若未失败，增加含等距颜色的输入后重试。恢复源码。

- [ ] **Step 4: 提交**

```bash
git add bench/generate-golden.mjs tests/fixtures/golden.json src/lib/compute/__tests__/golden.test.ts
git commit -m "test: pin outputs of the current compute implementation"
```

---

## 阶段 1：Rust 工程与试点

### Task 3: Rust 工程、配色内核与构建工具

**Files:**
- Create: `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `.cargo/config.toml`, `crates/brickvision-core/Cargo.toml`, `crates/brickvision-core/src/{lib,color,error}.rs`, `crates/brickvision-wasm/Cargo.toml`, `crates/brickvision-wasm/src/lib.rs`, `scripts/build-wasm.mjs`, `scripts/check-wasm.mjs`, `src/wasm/*`, `bench/verify-color-parity.mjs`, `src/lib/compute/__tests__/kernel-parity.test.ts`
- Modify: `package.json`, `.gitignore`, `.gitattributes`, `eslint.config.mjs`, `scripts/start-dev.ps1`, `tests/startup/launcher.test.mjs`

**Interfaces:**
- Produces（Rust）：

```rust
pub struct Palette { /* id 与 f64 / f32 LAB */ }
impl Palette { pub fn new(ids: &[i32], rgb: &[u8]) -> Result<Palette, KernelError>; pub fn nearest(&self, r: u8, g: u8, b: u8) -> i32; }
pub fn match_pixels(rgba: &[u8], width: usize, height: usize, palette: &Palette, progress: &mut dyn FnMut(u32)) -> Result<Vec<i32>, KernelError>;
#[repr(u32)] pub enum KernelError { /* 错误码见任务 4 */ }
```

- Produces（JavaScript，来自 `src/wasm/brickvision.js`）：`initSync({ module })`、`match_pixels(rgba: Uint8Array, width, height, ids: Int32Array, rgb: Uint8Array, progress: Function): Int32Array`。失败时抛出数字错误码。
- Produces（命令）：`npm run build:wasm`、`npm run check:wasm`

- [ ] **Step 1: 建立工程配置**

`rust-toolchain.toml` 固定 `channel = "1.93.1"`、`targets = ["wasm32-unknown-unknown"]`。`.cargo/config.toml` 仅对 `wasm32-unknown-unknown` 设置 `-C target-feature=+simd128`。发布配置：`opt-level = 3`、`lto = true`、`codegen-units = 1`、`panic = "abort"`。`wasm-bindgen = "=0.2.130"`。`.gitignore` 增加 `/target/`；`.gitattributes` 增加 `*.wasm -text`；ESLint 忽略 `src/wasm/**`、`target/**`。

- [ ] **Step 2: 编写失败的 Rust 测试（`color.rs`）**

```rust
#[test] fn exact_palette_colors_map_to_themselves()   // 每个调色板颜色 → 自身 ID
#[test] fn ties_choose_the_first_palette_entry()       // 两个相同 RGB、ID 7 与 3 → 7
#[test] fn transparent_pixels_use_white_backing()      // [0,0,0,0] 与 [255,255,255,255] 结果相同
#[test] fn rejects_wrong_buffer_length_and_empty_palette()
#[test] #[ignore] fn fast_lab_error_is_within_bound()  // 遍历 2^24 种 RGB，快速 LAB 每分量误差 ≤ 0.01
```

Run: `cargo test -p brickvision-core`，Expected: FAIL（函数未定义）。

- [ ] **Step 3: 实现配色**

精确计算公式与常数逐项照搬 `colors.ts:108-140`。为同时满足速度与一致性，采用两级计算：

```text
1. sRGB 线性化查 256 项 f64 表。
2. 以 f32 快速立方根求近似 LAB（每分量误差 ≤0.01）。
3. 用 f32x4 计算到全部调色板颜色的距离，得到最小距离 dmin。
4. 收集距离 ≤ dmin + 0.05 的候选。只有一个候选时直接采用。
5. 有多个候选时，以 f64 精确 LAB 按调色板顺序重算，使用严格 `<`，保留先出现者。
```

容差依据：每分量误差 ≤0.01 时，单个距离误差 ≤0.0174，两个距离之差的误差 ≤0.035，0.05 留有舍入余量。Alpha 合成使用 `floor(x + 0.5)`，对 Alpha 为 255 的像素直接跳过。相邻相同颜色复用上一结果。

- [ ] **Step 4: 运行 Rust 测试**

Run: `cargo test -p brickvision-core; cargo test -p brickvision-core --release -- --ignored`，Expected: 全部 PASS。

- [ ] **Step 5: 编写构建与核对脚本**

`build-wasm.mjs`：检查 `output/tools/bin/wasm-bindgen` 版本为 0.2.130，缺失时提示执行 `cargo install wasm-bindgen-cli --version 0.2.130 --locked --root output/tools`；执行 `cargo build --release --target wasm32-unknown-unknown -p brickvision-wasm`，再以 `--target web --out-name brickvision --out-dir src/wasm` 生成代码并写入指纹。指纹为 `Cargo.toml`、`Cargo.lock`、`rust-toolchain.toml`、`.cargo/config.toml` 及 `crates/**/*.{rs,toml}` 按相对路径排序后的 SHA-256，换行统一为 LF。`check-wasm.mjs` 不调用 Rust，核对指纹、`.wasm` 可被 `WebAssembly.compile` 编译、gzip ≤300 KB。

- [ ] **Step 6: 验证核对脚本**

Run: `npm run build:wasm; npm run check:wasm`，Expected: 退出码 0。临时在 `color.rs` 增加一行注释后运行 `npm run check:wasm`，Expected: 退出码非 0，提示执行 `npm run build:wasm`。恢复文件。

- [ ] **Step 7: 编写并运行一致性测试**

`kernel-parity.test.ts` 用 `initSync` 加载磁盘上的 `.wasm`，测试 `matches every golden color case`。
Run: `npx vitest run src/lib/compute/__tests__/kernel-parity.test.ts`，Expected: PASS。
`verify-color-parity.mjs --palette common|precise` 以 1024 个 128×128 图块遍历 2^24 种颜色，与 `matchPixels` 比较。两套调色板并行运行，Expected: 均输出 `differences: 0`。有差异时按全局约束停止并报告。

- [ ] **Step 8: 启动脚本识别内核变化**

在 `launcher.test.mjs` 增加用例 `rebuilds production output when the wasm kernel changes`：首次生产启动后写入不同的 `src/wasm/brickvision_bg.wasm`，再次启动，断言 `build-count` 为 `xx`。先运行确认 FAIL，再在 `start-dev.ps1:37` 的扩展名列表加入 `.wasm`。
Run: `node --test tests/startup/launcher.test.mjs`，Expected: 7 项 PASS。

- [ ] **Step 9: 提交**

```bash
git add Cargo.toml Cargo.lock rust-toolchain.toml .cargo crates scripts src/wasm src/lib/compute bench package.json .gitignore .gitattributes eslint.config.mjs tests/startup
git commit -m "feat: add Rust color matching kernel and wasm build tooling"
```

### Task 4: OBJ 体素化内核

**Files:**
- Create: `crates/brickvision-core/src/{obj,voxel}.rs`, `src/lib/compute/kernel-errors.ts`, `src/lib/compute/__tests__/kernel-errors.test.ts`
- Modify: `crates/brickvision-core/src/{lib,error}.rs`, `crates/brickvision-wasm/src/lib.rs`, `src/wasm/*`, `kernel-parity.test.ts`

**Interfaces:**
- Produces（Rust）：

```rust
pub struct Grid { pub width: usize, pub depth: usize, pub layers: usize, pub cells: Vec<i32> }
pub struct Mesh { pub vertices: Vec<[f64; 3]>, pub faces: Vec<[u32; 3]> }
pub fn parse_obj(text: &str) -> Result<Mesh, KernelError>;
pub fn voxelize_obj(text: &str, max_width: usize, max_depth: usize, max_layers: usize, color_id: i32, progress: &mut dyn FnMut(u32)) -> Result<Grid, KernelError>;
```

- Produces（JavaScript）：`obj_to_voxels(text, maxWidth, maxDepth, maxLayers, colorId, progress): KernelGrid`；`KernelGrid` 含只读 `width`、`depth`、`layers` 与 `take_cells(): Int32Array`。
- Produces（TypeScript）：`kernelErrorMessage(code: number): string`

- [ ] **Step 1: 定义错误码与文案**

`KernelError` 从 1 起编号，每个错误码对应 `match-core.ts` 与 `voxelizer.ts` 中一条现有提示，文案逐字复制；同一提示共用一个错误码。范围为 `voxelizer.ts:43,67,76-128,133-168,186-202,217,260,269` 与 `match-core.ts:16-17`。尺寸范围、文件大小和颜色有效性仍由 TypeScript 在发送任务前检查。未知错误码返回 `3D 生成失败`。

- [ ] **Step 2: 编写失败测试**

将 `voxelizer.test.ts` 中 OBJ 相关用例以相同输入与断言移植为 Rust 测试；另加：

```rust
#[test] fn accepts_bom_crlf_tabs_comments_and_exponents()  // 与等价的普通文本得到相同 Mesh
#[test] fn rejects_hexadecimal_and_infinite_coordinates()   // "0x10"、"inf"、"Infinity" → 顶点错误
#[test] fn negative_zero_and_zero_are_the_same_vertex()
```

`kernel-errors.test.ts`：对 `golden.json` 的每个 OBJ 错误输入调用内核，断言 `kernelErrorMessage(code)` 与记录的提示完全相同。
Run: `cargo test -p brickvision-core`，Expected: FAIL。

- [ ] **Step 3: 实现解析与体素化**

按 `voxelizer.ts` 的检查顺序实现，容差（`1e-12`、`1e-10`、`1e-7`、`1e-8`、`1e-9`）和射线偏移（`1.234e-7`、`2.345e-7`）不变，求和顺序不变。空白字符按 JavaScript `trim` 与 `\s` 的定义处理，包含 U+FEFF。顶点归并以 `f64` 位模式为键，-0 先转为 0。边表用 `(min << 32) | max` 的 `u64` 排序后扫描。三角形按 Z、X 分桶使用扁平偏移数组。重复交点判断沿用与**排序后前一个原始交点**比较的规则。

- [ ] **Step 4: 重新构建并比对**

Run: `cargo test -p brickvision-core; npm run build:wasm; npx vitest run src/lib/compute`，Expected: 全部 PASS，`golden.json` 的 OBJ 成功与错误条目全部一致。

- [ ] **Step 5: 提交**

```bash
git add crates src/wasm src/lib/compute
git commit -m "feat: add Rust OBJ parsing and voxelization kernel"
```

### Task 5: 后台任务客户端与内核加载

**Files:**
- Create: `src/lib/compute/{voxel-grid,kernel,protocol,compute-client}.ts`, `src/lib/compute/compute.worker.ts`, `src/lib/compute/__tests__/{voxel-grid,kernel,compute-client}.test.ts`
- Modify: `src/lib/image-processing/worker-bridge.ts`, `src/lib/lego/voxel-worker-bridge.ts`, `src/app/page.tsx`, `src/lib/image-processing/__tests__/worker-bridge.test.ts`, `src/lib/lego/__tests__/voxel-worker-bridge.test.ts`
- Delete: `src/lib/image-processing/{mosaic.worker,worker-types}.ts`

**Interfaces:**
- Consumes: 任务 3、4 的 JavaScript 接口与 `kernelErrorMessage`
- Produces:

```typescript
// voxel-grid.ts
export interface VoxelGrid { readonly width: number; readonly depth: number; readonly layers: number; readonly cells: Int32Array }
export function gridFromLayers(layers: number[][][]): VoxelGrid
export function gridToLayers(grid: VoxelGrid): number[][][]
// kernel.ts
export class KernelUnsupportedError extends Error {}   // “当前浏览器版本过低，无法使用此功能，请升级浏览器”
export function loadKernel(): Promise<WebAssembly.Module>
export function preloadKernel(): void
// protocol.ts
export type KernelJob =
  | { kind: 'match'; rgba: Uint8Array; width: number; height: number; ids: Int32Array; rgb: Uint8Array }
  | { kind: 'obj'; content: string; width: number; depth: number; maxLayers: number; colorId: number }
export type KernelResult = { kind: 'grid'; grid: VoxelGrid }
export type WorkerInput = { type: 'job'; job: KernelJob } | { type: 'kernel'; module: WebAssembly.Module }
export type WorkerOutput = { type: 'progress'; progress: number } | { type: 'complete'; result: KernelResult } | { type: 'error'; error: string }
// compute-client.ts
export interface KernelJobOptions { signal?: AbortSignal; onProgress?: (value: number) => void; timeoutMs?: number; cancelMessage: string; timeoutMessage: string }
export function runKernelJob(job: KernelJob, transfer: Transferable[], options: KernelJobOptions): Promise<KernelResult>
```

- `generateMosaicAsync` 与 `generateVoxelAsync` 的签名和返回类型在本任务中不变，内部以 `gridToLayers` 转换。深度图任务继续使用 `voxel.worker.ts`。

- [ ] **Step 1: 编写失败测试**

`voxel-grid.test.ts`：`round-trips layers in [y][z][x] order`（2 层 2 行 3 列互不相同的值）、`rejects ragged rows and layers`。

`kernel.test.ts`：

```typescript
it('shares one compilation between concurrent callers')         // fetch 只调用 1 次
it('downloads again after a failed load')                        // 第 1 次拒绝，第 2 次成功，fetch 调用 2 次
it('falls back to byte compilation when streaming is rejected')  // MIME 不正确时仍成功
it('rejects browsers without SIMD before downloading')           // WebAssembly.validate 返回 false → KernelUnsupportedError，fetch 0 次
```

`compute-client.test.ts`（使用可控 Worker 与可控 `loadKernel`）：

```typescript
it('posts the job before the kernel finishes loading')
it('cancels while the kernel is loading and never posts the module')  // AbortError；terminate 1 次
it('starts the timeout only after the kernel is posted')
it('rejects a result whose dimensions do not match its cells')
it('terminates once on completion, error, timeout and cancellation')
it('stops waiting when the kernel fails to load')
```

Run: `npx vitest run src/lib/compute`，Expected: FAIL。

- [ ] **Step 2: 实现内核加载**

文件地址为 `new URL('../../wasm/brickvision_bg.wasm', import.meta.url)`。以最小 SIMD 模块调用 `WebAssembly.validate` 检测支持情况。加载上限 30 秒；失败时清除缓存的 Promise。`preloadKernel` 忽略错误，不显示提示。

- [ ] **Step 3: 实现客户端与 Worker**

`runKernelJob` 同步创建 Worker 并立即发送 `job`；内核就绪后再发送 `kernel` 并启动计时。Worker 收到两条消息后调用 `initSync` 执行任务，移交 `cells.buffer`。数字异常转换为 `kernelErrorMessage`，其他异常返回 `3D 生成失败`。进度去重，只在整数百分比变化时发送。

- [ ] **Step 4: 接入两个现有入口**

提示文字保持现状：配色为“处理已取消”“图像处理超时”，三维为“生成已取消”“3D 计算超时，请降低尺寸或简化模型”。`generateVoxelAsync` 发送前检查 `validateSize` 对应范围、OBJ 大小和颜色 ID，提示与 `voxelizer.ts` 相同。`useMosaicGenerator.ts` 的回退逻辑不改。`page.tsx` 在 `ready` 变为 `true` 后调用 `preloadKernel`，优先使用 `requestIdleCallback`，不支持时使用 `setTimeout(…, 200)`。

- [ ] **Step 5: 更新两个现有生命周期测试**

仅改变模拟的内核与消息格式，原有 6 项和 5 项验证内容全部保留，包括拒绝颜色 `999999`。另在 `useMosaicGenerator.test.tsx` 增加 `uses the TypeScript matcher when the kernel is unsupported`，在 `useVoxelGenerator.test.tsx` 增加 `reports an outdated browser for OBJ jobs without SIMD` 与 `does not commit when the project changes while the kernel loads`。
Run: `npm test`，Expected: 全部 PASS。

- [ ] **Step 6: 验证两种打包方式**

Run: `npm run build; npx playwright test`，Expected: 63 项 PASS（生产构建，Turbopack，含 Firefox）。
随后以 `scripts/start-dev.ps1 -NoBrowser -Port 3101` 启动 Webpack 开发服务，用浏览器完成一次 32×32 照片和一次立方体 OBJ 生成，确认网络记录中 `.wasm` 返回 200、控制台无错误且未触发 TypeScript 回退；结束后只停止本次创建的进程。
若任一方式无法加载 `.wasm`，采用设计文档第 7 节的备用方式：由 `build-wasm.mjs` 输出 `public/wasm/brickvision-<哈希前 12 位>.wasm` 并生成地址常量，然后重新执行本步骤。

- [ ] **Step 7: 提交**

```bash
git add src
git commit -m "feat: run color matching and OBJ voxelization in the Rust kernel"
```

### Task 6: 试点测量与决策

**Files:**
- Create: `bench/results/pilot.json`, `docs/2026-12-23-rust-pilot-report.md`
- Modify: `bench/cases.mjs`

- [ ] **Step 1: 为 B1、B4 增加内核用例**

各测两种耗时：`compute`（仅内核函数）与 `total`（含数据传入传出）。另测 `KERNEL-LOAD`（首次下载并编译）和 `WORKER-START`。

- [ ] **Step 2: 在同一台机器上连续运行新旧版本**

旧版本使用 `git worktree add output/baseline-46f5342 46f5342` 并以 `--root` 指定，依赖复用主工程 `node_modules`。新旧交替运行 3 轮，取各轮中位数的中位数。

- [ ] **Step 3: 编写试点报告**

列出 B1、B4 的旧值、新值、`total` 倍数、是否达标，内核大小、首次加载耗时，一致性结果，以及两种打包方式的验证结果。未达标项写明时间花在哪里。

- [ ] **Step 4: 提交并停止**

```bash
git add bench docs/2026-12-23-rust-pilot-report.md
git commit -m "docs: record Rust pilot measurements"
```

**停止执行，向项目负责人报告。** 若答复为继续，执行任务 7；若答复为停止迁移，只执行任务 7，且由项目负责人决定是否保留已完成的两个内核。

---

## 阶段 2：连续内存

### Task 7: `VoxelGrid` 成为项目数据

**Files:**
- Modify: `src/types/index.ts`, `src/lib/compute/voxel-grid.ts`, `src/lib/project.ts`, `src/db/index.ts`, `src/stores/projectStore.ts`, `src/hooks/{useMosaicGenerator,useVoxelGenerator}.ts`, `src/lib/image-processing/worker-bridge.ts`, `src/lib/lego/voxel-worker-bridge.ts`, `src/app/page.tsx`, `src/components/{ExportPanel,VoxelImporter}.tsx`, `src/components/MosaicEditor/{index,MosaicPreview}.tsx`, `src/components/StepGuide/index.tsx`, `src/components/Viewer3D/{index,MosaicMesh}.tsx`, `src/lib/export/{design,image}.ts` 及对应测试

**Interfaces:**
- Produces:

```typescript
// types：MosaicProject 删除 mosaicData 与 layers，增加
grid: VoxelGrid | null
// voxel-grid.ts
export interface GridSummary { readonly occupied: number; readonly counts: ReadonlyMap<number, number> } // 顺序为首次出现顺序
export function inspectGrid(grid: VoxelGrid, options: { allowHoles: boolean }): GridSummary
export function topView(grid: VoxelGrid): VoxelGrid                 // layers = 1；同一 grid 对象重复调用返回同一结果
// project.ts
export interface ProjectRecord { /* 现有磁盘字段，含 mosaicData、layers */ }
export function projectFromRecord(value: unknown): MosaicProject
export function projectToRecord(project: MosaicProject): ProjectRecord
export function partsFromSummary(summary: GridSummary): PartListItem[]
// projectStore.ts
export interface GenerationResult { grid: VoxelGrid; summary: GridSummary; is3D: boolean; colorMode: MosaicProject['colorMode'] }
```

- `generateMosaicAsync`、`generateVoxelAsync` 改为返回 `{ grid: VoxelGrid; summary: GridSummary }`。
- 组件属性统一为 `grid: VoxelGrid | null` 与 `is3D: boolean`，取代 `mosaicData`、`layers`、`width`、`height`。
- `StepGuide`、PDF 与 LDraw 在本任务中通过 `gridToLayers` 过渡，由任务 9、10 移除。

- [ ] **Step 1: 编写失败测试**

```typescript
// voxel-grid.test.ts
it('counts colors in first-seen order and ignores holes')      // [4,-1,1,4] → [[4,2],[1,1]]，occupied 3
it('rejects unknown colors, holes in 2D and empty models')      // 提示分别沿用 project.ts 现有文案
it('rejects dimensions beyond 128, 64 layers or 262144 cells')
it('projects the topmost occupied color')                       // [[[4,4]],[[-1,1]]] → [4,1]
// project.test.ts：projectFromRecord(projectToRecord(p)) 与 p 相等
it('round-trips a project that uses legacy color ids')
it('round-trips an ungenerated draft')                          // grid 为 null，mosaicData 为 []
it('round-trips a one-layer 3D project with holes')             // is3D 仍为 true，空格保留
it('writes records readable by the previous release')           // 含 mosaicData、layers、width、height、partsList
```

- [ ] **Step 2: 实现网格函数**

`inspectGrid` 使用以颜色 ID 为下标的 `Int32Array` 槽位表（长度为最大有效 ID + 1，模块内缓存）计数，不对每格访问 `Map`。尺寸检查先于遍历。`topView` 以 `WeakMap` 缓存。

- [ ] **Step 3: 改造项目、数据库与 store**

`saveProject` 写入 `projectToRecord`；`getProject`、`listProjectRecords` 使用 `projectFromRecord`，损坏记录隔离规则不变，Dexie 版本仍为 1。`commitGeneration` 直接使用传入的 `summary`，不再遍历网格。删除无生产调用的 `setMosaicData`、`setLayersData`、`updateCurrentProject`、`setPartsList`、`setEstimatedPrice` 与 `normalizeProject`、`validateProject`；其测试中的派生数据一致性断言改为针对 `commitGeneration`。

- [ ] **Step 4: 改造组件与导出读取**

`MosaicMesh` 每种颜色使用 `Float32Array` 坐标并直接写入 `instanceMatrix.array`，不为每个积木创建 `Vector3`；颜色分组、几何体、材质和坐标不变。`getDesignParts` 由 `summary.counts` 生成，名称 `1 x 1 Plate` 与仅按数量排序的规则保持；界面清单名称 `Plate 1×1` 与同数量按颜色 ID 排序的规则保持。

- [ ] **Step 5: 验证**

Run: `npm run lint; npm run typecheck; npm test`，Expected: 退出码均为 0，`golden.json` 全部一致。
Run: `npm run build; npx playwright test`，Expected: 63 项 PASS，`tests/e2e/` 无改动。

- [ ] **Step 6: 测量 B5、B6、B7 并提交**

结果写入 `bench/results/phase-2.json`，未达标项记录原因。提交说明逐项列出改写过的测试。

```bash
git add src bench
git commit -m "refactor: store designs as contiguous voxel grids"
```

---

## 阶段 3：其余计算

### Task 8: 深度图内核

**Files:**
- Create: `crates/brickvision-core/src/depth.rs`
- Modify: `crates/*/src/lib.rs`, `src/wasm/*`, `src/lib/compute/{protocol,compute.worker}.ts`, `src/lib/lego/voxel-worker-bridge.ts`, `kernel-parity.test.ts`
- Delete: `src/lib/lego/voxel.worker.ts`, `src/lib/lego/__tests__/voxel-worker.test.ts`

**Interfaces:**
- Consumes: `Palette`、`Grid`
- Produces: `depth_to_voxels(rgb: Uint8Array, depth: Uint8Array, imageWidth, imageHeight, width, height, maxLayers, ids: Int32Array, paletteRgb: Uint8Array, progress): KernelGrid`；`KernelJob` 增加 `{ kind: 'depth'; rgb; depth; imageWidth; imageHeight; width; height; maxLayers; ids; paletteRgb }`

- [ ] **Step 1:** 将 `voxelizer.test.ts` 的深度图用例以相同输入与断言移植为 Rust 测试，其中“每种颜色只匹配一次”改为 `depth_layers_share_one_color_per_column`；将 `voxel-worker.test.ts` 的验证内容移入 `compute-client.test.ts`。Run: `cargo test -p brickvision-core`，Expected: FAIL。
- [ ] **Step 2:** 实现 `depth_to_voxels`。范围扫描仍遍历原图全部像素，条件为深度 >0 且两图 Alpha >0，按 16 字节 SIMD 处理；采样与层数公式照搬 `voxelizer.ts:49-55`，`Math.round` 用 `floor(x + 0.5)`。
- [ ] **Step 3:** 接入 `generateVoxelAsync`，两张图片复制后移交，保留调用方数据。原图尺寸与缓冲区检查及提示照搬 `voxelizer.ts:28-32`。
- [ ] **Step 4:** Run: `cargo test -p brickvision-core; npm run build:wasm; npm test`，Expected: 全部 PASS，深度图基准输出一致。
- [ ] **Step 5:** 测量 B2、B3，写入 `bench/results/phase-3.json`，同时记录 4096×4096 时 Worker 内存峰值。

```bash
git add -A crates src bench
git commit -m "feat: move depth map voxelization to the Rust kernel"
```

### Task 9: LDraw 内核与异步导出

**Files:**
- Create: `crates/brickvision-core/src/ldraw.rs`
- Modify: `crates/*/src/lib.rs`, `src/wasm/*`, `src/lib/compute/{protocol,compute.worker,compute-client}.ts`, `src/lib/export/ldraw.ts`, `src/components/ExportPanel.tsx`, `src/components/ExportPanel.test.tsx`, `src/lib/export/__tests__/{ldraw,regressions}.test.ts`, `kernel-parity.test.ts`

**Interfaces:**
- Produces:
  - JavaScript：`export_ldraw(cells: Int32Array, width, depth, layers, colorIds: Int32Array, ldrawCodes: Int32Array): Uint8Array`，只输出零件行与 `0 STEP`，CRLF 分隔、末尾无换行
  - TypeScript：`buildLDraw(grid: VoxelGrid, projectName: string, options?: { signal?: AbortSignal }): Promise<Blob>`、`downloadLDraw(grid: VoxelGrid, filename: string): Promise<void>`
  - `KernelJob` 增加 `{ kind: 'ldraw'; cells; width; depth; layers; colorIds; ldrawCodes }`，`KernelResult` 增加 `{ kind: 'bytes'; bytes: Uint8Array }`

- [ ] **Step 1:** 编写失败测试。Rust：`writes_rows_in_layer_row_column_order`、`writes_zero_not_negative_zero_for_the_first_layer`、`separates_layers_with_step`、`rejects_unmapped_colors`。`ExportPanel.test.tsx`：`disables exports while LDraw is being created`、`shows an error when the kernel is unavailable`。
- [ ] **Step 2:** 实现内核与 `buildLDraw`。文件头、文件尾及项目名换行替换仍由 TypeScript 按 `ldraw.ts:16-24,34` 生成，与零件行共同组成 `Blob`；因此内核不接收项目名，这是对设计文档第 5.5 节接口的简化，输出不变。`cells` 不移交，页面继续使用原数据。导出使用独立 Worker，与生成任务互不影响。
- [ ] **Step 3:** `ExportPanel` 使用现有 `exporting` 状态禁用按钮；错误显示在现有提示区。
- [ ] **Step 4:** Run: `cargo test -p brickvision-core; npm run build:wasm; npm test`，Expected: 全部 PASS，LDraw 逐字节一致。
- [ ] **Step 5:** 测量 B9 并提交。

```bash
git add crates src bench
git commit -m "feat: generate LDraw files in the Rust kernel"
```

### Task 10: 分步索引

**Files:**
- Modify: `src/lib/lego/step-builder.ts`, `src/lib/export/{pdf,pdf-plan}.ts`, `src/components/StepGuide/{index,StepCanvas}.tsx`, `src/components/ExportPanel.tsx`, `src/lib/lego/__tests__/step-builder.test.ts`, `src/lib/export/__tests__/regressions.test.ts`, `src/components/StepGuide/*.test.tsx`

**Interfaces:**
- Produces:

```typescript
export interface StepRange { readonly layerIndex: number; readonly start: number; readonly end: number; readonly colorCount: number } // start、end 为 cells 下标，end 不含
export interface StepIndex { readonly grid: VoxelGrid; readonly is3D: boolean; readonly ranges: readonly StepRange[] }
export function buildStepIndex(grid: VoxelGrid, is3D: boolean, partsPerStep: number): StepIndex
export function readStep(index: StepIndex, position: number): BuildStep // BuildStep 结构不变
// pdf-plan.ts
export interface PdfExportOptions { grid: VoxelGrid; is3D: boolean; projectName: string; partsPerStep?: number; maxPages?: number }
// StepCanvas
interface StepCanvasProps { grid: VoxelGrid; range: StepRange; stepNumber: number }
```

- [ ] **Step 1:** 以现有 `step-builder.test.ts` 的输入与断言改为测试 `buildStepIndex` 加 `readStep`；新增 `skips empty layers without creating steps`、`counts distinct colors per step`、`keeps color groups in first-seen order`。Run: `npx vitest run src/lib/lego/__tests__/step-builder.test.ts`，Expected: FAIL。
- [ ] **Step 2:** 实现索引，单次遍历 `cells`；每步颜色种数使用以槽位为下标、保存步骤序号的标记数组。每层重新开始切分，步长校验与提示不变。
- [ ] **Step 3:** 改造指南与 PDF：已完成格为同层中下标小于 `range.start` 的非空格，当前格为 `[start, end)` 内的非空格，不再建立坐标集合。`estimatePdfPages` 只使用 `ranges`。默认每步 256 件、界面 64 件、上限 200 页不变。删除 `generateBuildSteps` 与 `generateBuildSteps3D`。
- [ ] **Step 4:** Run: `npm test`，Expected: 全部 PASS，PDF 基准输出一致。
- [ ] **Step 5:** 测量 B8（建立索引、估页并取出一步）及取出全部步骤的总耗时，提交。

```bash
git add src bench
git commit -m "refactor: index build steps instead of materializing them"
```

---

## 阶段 4：收尾

### Task 11: 清理、完整验证与总报告

**Files:**
- Delete: `src/lib/lego/voxelizer.ts`、`src/lib/lego/__tests__/voxelizer.test.ts` 中已移植的用例（`LEGO proportions` 用例移至 `geometry.test.ts`）；`src/lib/project.ts` 与 `src/lib/export/design.ts` 中不再使用的嵌套数组函数
- Modify: `package.json`, `README.md`, `AGENTS.md`, 各级 `AGENTS.md`, `bench/generate-golden.mjs`
- Create: `bench/results/final.json`, `docs/2026-12-23-rust-core-acceptance.md`

- [ ] **Step 1:** 删除前确认 `golden.json` 的每个条目均由新实现的测试覆盖。`generate-golden.mjs` 改为只接受 `--root <旧版本目录>`，防止用新实现覆盖基准。保留 `match-core.ts`、`color-match.ts` 与 `gridFromLayers`／`gridToLayers`（数据库读写使用）。
- [ ] **Step 2:** 更新脚本：

```json
"test:startup": "node --test tests/startup/launcher.test.mjs",
"test:rust": "cargo test --workspace",
"verify": "npm run lint && npm run typecheck && npm run check:wasm && npm run test:coverage && npm run test:startup && npm run build && npm run test:e2e"
```

- [ ] **Step 3:** 更新文档：架构、`VoxelGrid` 契约、修改 Rust 后须运行 `npm run test:rust` 与 `npm run build:wasm`、浏览器要求、十六进制坐标不再接受、部署内容安全策略时需要 `'wasm-unsafe-eval'`。
- [ ] **Step 4:** Run: `npm run test:rust` 与 `npm run verify`，Expected: 退出码均为 0；63 项浏览器用例无跳过；覆盖率不低于门槛，不足时补充测试。再次运行两套调色板的 2^24 色比对，Expected: `differences: 0`。
- [ ] **Step 5:** 在移除 `cargo` 的 `PATH` 下运行 `npm run check:wasm; npm run build`，Expected: 退出码 0。
- [ ] **Step 6:** 按任务 6 的方法测量 B1–B9 与完整操作耗时，编写验收报告：逐项列出旧值、新值、倍数、是否达标和未达标原因；内核加载与 Worker 启动单列。移除 `output/baseline-46f5342` 工作树。
- [ ] **Step 7:** 提交。

```bash
git add -A src bench docs/2026-12-23-rust-core-acceptance.md package.json README.md AGENTS.md
git commit -m "chore: remove superseded compute code and record acceptance"
```

---

## 阶段 5：规模实测

### Task 12: 规模上限测量

**Files:**
- Create: `bench/scale.mjs`, `bench/results/scale.json`, `docs/2026-12-23-scale-limits-report.md`

- [ ] **Step 1:** 编写测量脚本，规模依次为 64×64×64、128×128×64、192×192×96、256×256×128（宽×深×层）。直接调用内核和组件，不修改产品中的上限常量。每个规模测试实心球体与逐格随机颜色两种内容。
- [ ] **Step 2:** 在使用真实显卡的有界面 Chromium 中测量：生成耗时、三维首帧、旋转时帧率、JavaScript 与显存占用（浏览器不提供的数据标注“未测”）、IndexedDB 保存与读取、LDraw 大小与耗时、PDF 预计页数。某规模崩溃或单项超过 60 秒时记录并停止继续增大。
- [ ] **Step 3:** 编写报告：各规模可用情况、首个瓶颈、建议上限，以及达到该上限所需的后续工作（剔除被遮挡积木、更换保存格式、PDF 分卷等）。不修改上限。
- [ ] **Step 4:** 提交后向项目负责人报告，由项目负责人确定上限数值并另行立项。

```bash
git add bench docs/2026-12-23-scale-limits-report.md
git commit -m "docs: report measured scale limits"
```
