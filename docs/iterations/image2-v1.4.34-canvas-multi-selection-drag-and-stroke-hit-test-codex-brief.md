# Image2 v1.4.34 多选拖拽与线条命中修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复无边画布基础交互：框选或多选中的图片、文案、矩形、线条、画笔标注等图层必须能一起移动；线条和画笔图层不能用外接矩形遮挡下方图层。

## 问题背景

当前行为：

```text
多选了多个图层后，用鼠标拖动只能移动命中的一个图层。
画笔圈选或手绘线条的外接矩形会吃掉点击，导致圈内空白处无法选中下面的图片。
```

正确行为：

```text
只要图层同时被选中，就可以作为一个 selection 一起拖动。
画笔和线/箭头只能点击笔迹附近选中，外接矩形内部空白必须穿透到下层图层。
```

## 修复内容

1. `CanvasViewport` 的 dragging interaction 从单节点坐标升级为 `draggedNodes` 起始坐标集合。
2. 拖动已选集合中的任意节点时，批量更新所有已选节点位置。
3. 单节点拖动、resize、线端点编辑保持原行为。
4. `CanvasBrushNode` 外层容器和按钮不再接收指针事件，只让 SVG 粗透明笔迹 path 使用 `pointerEvents: stroke`。
5. `CanvasShapeNode` 中线条和箭头同样只让 stroke 命中区接收点击，外接框空白不再挡住下层图层。

## 验证要求

完成后至少执行：

```text
npm run typecheck
npm run lint
cargo check
npm run build
npm run tauri:build
```
