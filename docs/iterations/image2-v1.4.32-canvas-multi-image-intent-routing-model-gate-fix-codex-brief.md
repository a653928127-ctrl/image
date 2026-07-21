# Image2 v1.4.32 多图意图路由与模型门槛修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复重点不是替换提示词，而是让前端准确理解用户在无边画布中的多图意图，并避免用过窄的模型白名单提前拦截真实多图生成。

## 问题背景

用户在画布中同时框选两张或多张图片后输入：

```text
把图一的狗放到图二的草坪上
把第二张图的狗狗替换掉图一中的小狗狗
```

当前错误表现：

```text
前端提示“当前模型未开放多图融合，请切换支持多参考图编辑的模型。”
或者生成时只按一张图处理，导致后端没有获得完整多图上下文。
```

这不是用户表达不清楚，而是前端意图路由和模型能力判断过窄。

## 根因

1. 前端 `CanvasGenerationSidebar` 在进入多图计划前强依赖 `capabilities.multiReference` 和 `canvasAiActions.fusion`，自定义模型或能力字段缺失时会被误挡。
2. 后端 `ensure_provider_supports_multi_image_fusion()` 再次读取自定义模型能力字段，导致即使协议兼容也可能被拦截。
3. 后端 OpenAI Images 兼容请求强制 `model_id` 必须以 `gpt-image-` 开头，误伤 banana 等兼容多图编辑的自定义模型 ID。
4. 多图计划对“替换”句式已有基础序号解析，但对“把图一/图三图四图五放到图二/图一”这类多素材放置句式仍可能退回图片尺寸猜测。

## 修复目标

1. 用户多选两张或多张图片并表达融合/替换/放置关系时，前端稳定进入 `multi_image_fusion`。
2. 对“把图一放到图二”“把图三图四图五加入图一指定位置”这类句式，结构化计划明确：

```text
素材图：用户指定的一张或多张图
目标图：用户指定的背景/被编辑图片
动作：把素材主体集合放入目标图指定位置
```

3. 前端不再因为模型来源、模型名或能力字段缺失提前否决多图任务。
4. 后端不再强制图片模型 ID 必须以 `gpt-image-` 开头。
5. 真正的协议不兼容由后端真实请求路径返回，不用误导用户为“模型未开放多图融合”。

## 涉及文件

```text
src/components/canvas/CanvasGenerationSidebar.tsx
src/features/generation/canvas-fusion-plan.ts
src/components/generation/generation-labels.ts
src-tauri/src/lib.rs
package.json
package-lock.json
src-tauri/Cargo.toml
src-tauri/tauri.conf.json
src-tauri/Cargo.lock
```

## 验证要求

完成后至少执行：

```text
npm run typecheck
npm run lint
cargo check
npm run build
npm run tauri:build
```

如 Tauri 打包因签名环境变量缺失失败，但 `.dmg` 已产出，需要明确说明签名步骤状态和安装包路径。
