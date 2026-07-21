# Image2 v1.4.33 多素材意图 Grounding 修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复是 v1.4.32 多图意图路由的补强：不能把“把图一放到图二”固化成唯一模式，必须支持用户把图三、图四、图五等多张图作为素材加入同一张目标图。

## 问题背景

用户可能表达：

```text
把图一放到图二
把图三图四图五都当作素材加入图一指定位置
用图二和图四替换图一中的对象
```

如果系统只保存一个 `sourceImageNodeId`，就会丢失多素材图，后续模型调用仍然只能看到部分参考图。

## 修复目标

1. 序号解析从单个素材图升级为素材图集合。
2. “放到/加入/移入/置入/合到”等句式支持动词前多个图作为素材。
3. “替换/换成/取代”等句式支持一张目标图加多张素材参考。
4. 保持两张图场景的自动互补推断，但不把多图场景强行套成图一素材、图二目标。

## 涉及文件

```text
src/features/generation/canvas-fusion-plan.ts
docs/iterations/image2-v1.4.32-canvas-multi-image-intent-routing-model-gate-fix-codex-brief.md
```

## 验证要求

完成后至少执行：

```text
npm run typecheck
npm run lint
npm run build
cargo check
```
