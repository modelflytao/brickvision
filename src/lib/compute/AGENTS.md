# lib/compute

　　设计数据结构，以及 TypeScript 与 Rust 内核之间的接口。

## WHERE TO LOOK

| Task | File | Notes |
|------|------|-------|
| 设计网格 | `voxel-grid.ts` | `VoxelGrid`、校验与计数、俯视图、嵌套数组转换 |
| 规模上限 | `limits.ts` | 每轴 128、64 层、262144 格 |
| 任务协议 | `protocol.ts` | 任务、结果和 Worker 消息类型 |
| 运行任务 | `compute-client.ts` | `runKernelJob` 返回网格，`runByteJob` 返回文件内容 |
| Worker | `compute.worker.ts` + `execute-job.ts` | 前者收发消息，后者调用内核 |
| 内核加载 | `kernel.ts` | 检查浏览器能力，下载一次并复用；失败后可重试 |
| 错误文案 | `kernel-errors.ts` | 顺序与 `crates/brickvision-core/src/error.rs` 一致 |

## CONTRACT

- 下标为 `(y * depth + z) * width + x`，`-1` 为空格。网格创建后不修改，`topView` 按对象缓存结果。
- 每个任务使用独立 Worker，完成、失败、取消或超时后立即终止。内核加载时间不计入任务超时。照片匹配有回退算法，最多等内核 3 秒（`kernelTimeoutMs`）；下载继续进行，供后续任务使用。
- 输入缓冲可以移交；页面仍在使用的 `cells` 只复制，不移交。
- Worker 返回的数据先检查结构，再用 `inspectGrid` 检查颜色。
- 新任务依次修改 `protocol.ts`、`execute-job.ts`、`crates/brickvision-wasm`，并补充与旧实现的比对。
