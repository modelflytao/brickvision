# 颜色数据来源

　　`LDConfig.ldr` 来自 [LDraw 官方颜色配置](https://library.ldraw.org/library/official/LDConfig.ldr)，于 2026-11-14 获取。保留文件头中 LDraw.org 的署名和原始内容；本项目未改写来源文件。

　　`src/lib/lego/color-catalog.json` 是快照中普通不透明实体色的筛选结果。排除透明、特效、油墨、Modulex、16／24 保留码及重复 RGB。精选色是项目选择，不代表市场库存。源文件哈希写入 JSON，生成逻辑见 `scripts/update-color-catalog.mjs`。

　　本说明记录来源和筛选方法。项目的 MIT 许可证不适用于 `LDConfig.ldr`，该文件按 LDraw.org 的原有条款使用。
