# Image2 v1.4.37 无边画布多图输入文件读取修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复针对多图语义编辑已经进入生成链路，但后端报“输入图片文件不可读取”的问题。

## 问题背景

用户在无边画布中同时选中 2 张图片，输入：

```text
把图二的鞋换到图一女生的脚上
```

前端已经展示：

```text
参考图 · 2 张图片参与多图生成
```

但生成失败：

```text
输入图片文件不可读取。
```

这说明问题已经不是多图语义识别，而是后端读取输入图片时拿到的 source URL 或路径不可被当前读取函数识别。

## 根因

Tauri 前端展示图片可能使用这些形式：

- app support 下的真实文件路径
- `file://...`
- `asset://...`
- `http://asset.localhost/...`
- `http://asset.localhost/...?...path=...`
- `data:image/...`

旧的 `load_canvas_action_source_image` 主要支持裸本地路径和远程 `http(s)`，会把 `asset.localhost` 展示地址当成普通网络 URL 请求，或直接把临时/展示地址当成不可读文件路径，最终报“输入图片文件不可读取”。

## 修复内容

1. `load_canvas_action_source_image` 支持普通输入图直接读取 `data:image/...`。
2. `load_canvas_action_source_image` 对 `blob:` 给出更明确的临时预览地址提示。
3. 新增 Tauri asset URL 解析：
   - `asset://localhost/...`
   - `http://asset.localhost/...`
   - `http://asset.localhost/...?...path=...`
4. 新增 `file://...` 本地文件 URL 解析。
5. 对 `/%2FUsers/...` 这类 encoded absolute path 做规范化，避免变成错误路径。
6. 保留普通 `http://localhost:...` 为远程 URL，不误判成本地文件。
7. 新增 Rust 单测覆盖 asset query path、asset protocol path、普通 localhost URL 三类场景。

## 验证要求

完成后至少执行：

```text
cargo test canvas_action_source -- --nocapture
npm run typecheck
npm run lint
cargo check
npm run build
npx tauri build --bundles dmg
```
