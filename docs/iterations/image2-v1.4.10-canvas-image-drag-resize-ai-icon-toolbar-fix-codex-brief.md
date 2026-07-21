# Image2 v1.4.10 无边画布图片拖拽缩放恢复与 AI 纯图标工具条修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代优先修复无边画布图片无法挪动、无法放大缩小的问题；同时把“去除背景、无损放大、橡皮擦”三个 AI 功能按钮改成纯 icon 工具按钮，避免文字按钮遮挡图片操作区。

## 一、版本信息

- 建议版本号：`v1.4.10`
- 日期：`2026-06-04`
- 模块：无边画布 / 图片节点 / resize handles / AI 图片工具条
- 优先级：P0
- 用户现象：
  - 图片选中后无法正常拖动挪位置。
  - 图片选中后无法正常拖动控制点放大缩小。
  - 图片上方 AI 工具条文字太大、太挤，挡住操作区域。
- 本次目标：
  - 先恢复图片拖拽和缩放，这是基础能力。
  - AI 工具只保留 icon，不显示“去除背景/无损放大/橡皮擦”文字。

## 二、当前代码定位

相关文件：

```text
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/components/canvas/CanvasImageContextMenu.tsx
src/features/generation/types.ts
```

当前已经出现的新代码线索：

```text
CanvasImageNode.tsx
CanvasImageAiActionBar.tsx
CanvasImageContextMenu.tsx
```

其中 `CanvasImageAiActionBar` 当前按钮包含 icon + 文案：

```tsx
{state.running ? "处理中" : state.label}
```

这会导致工具条变宽、压在图片选区上方，截图里已经出现“去除背景 / 无损放大 / 橡皮擦”文字挤在一起并遮挡选区。

## 三、疑似根因

### 3.1 AI 工具条挡住图片操作区

当前 AI 工具条：

```tsx
className="absolute left-1/2 top-0 z-30 flex ..."
```

按钮：

```tsx
className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs ..."
```

问题：

1. 工具条带文字，宽度过大。
2. 工具条 `z-30` 高于 resize handles。
3. 工具条没有整体 `pointer-events-none`，只有按钮能处理事件。
4. 工具条位置贴近图片上边缘，可能覆盖顶部 resize handles 和图片主体。

### 3.2 图片拖拽和缩放可能被 pointer-events / context menu trigger 影响

`CanvasImageNode` 外层当前有：

```tsx
className={cn("absolute", disabled && "pointer-events-none")}
```

如果 `disabled` 在错误状态下为 true，整个图片节点和 resize handles 都无法响应 pointer。

同时图片 button 被包在：

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>{imageButton}</ContextMenuTrigger>
  {contextMenu}
</ContextMenu>
```

需要确认 Radix context menu trigger 没有吞掉左键 pointerdown，也没有阻止 `handleNodePointerDown`。

### 3.3 z-index 修复后可能造成选中控件被盖住

如果 v1.4.9 为了图层顺序把 `zIndex` 改为 `stackIndex`，需要确保：

1. 图片内容按真实图层顺序显示。
2. 当前选中图片的 selection ring、handles、尺寸 badge、AI icon toolbar 可以浮在该节点上方。
3. 但 selection overlay 不能阻止 resize handle 和图片主体拖拽。

## 四、修复目标

### 4.1 图片拖拽

选中或未选中图片时：

1. 左键按住图片主体可以拖动图片。
2. 拖动过程中图片跟随鼠标移动。
3. 松开后记录历史：`移动图片`。
4. autosave 正常。
5. 右键菜单功能不影响左键拖动。
6. AI 工具条不影响图片主体拖动。

### 4.2 图片缩放

选中图片时：

1. 8 个 resize handles 都能点击和拖动。
2. 四角 handle 保持等比缩放。
3. 边 handle 可以单方向缩放。
4. handles 在任何 zoom 下都可点。
5. AI 工具条不能遮挡顶部 handles。
6. 松开后记录历史：`缩放图片`。
7. autosave 正常。

### 4.3 AI 工具条

“去除背景、无损放大、橡皮擦”只显示 icon：

```text
[Sparkles] [ZoomIn] [Eraser]
```

要求：

1. 不显示文字。
2. 按钮尺寸固定，例如 `36px × 36px`。
3. 每个按钮有 `aria-label` 和 `title`，鼠标悬停能知道功能。
4. 无 key 或不可用时 icon 置灰。
5. 正在运行时该按钮显示 spinner。
6. 工具条整体小巧，不遮挡选区、不遮挡 resize handles。
7. 不要再出现截图中“三个文字按钮挤成一团”的情况。

## 五、具体修改要求

### 5.1 修改 `CanvasImageAiActionBar`

文件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
```

按钮从 icon + 文案改为纯 icon。

当前问题代码：

```tsx
<Icon ... />
{state.running ? "处理中" : state.label}
```

改为：

```tsx
<Icon
  className={cn("h-4 w-4", state.running && "animate-spin")}
  aria-hidden="true"
/>
```

按钮样式建议：

```tsx
className={cn(
  "inline-flex h-9 w-9 items-center justify-center rounded-full border transition",
  state.disabled
    ? "border-zinc-200 bg-zinc-50 text-zinc-400"
    : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300 hover:bg-zinc-50"
)}
```

工具条样式建议：

```tsx
className="pointer-events-none absolute left-1/2 top-0 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 p-1 shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur"
```

每个按钮单独恢复事件：

```tsx
className="pointer-events-auto ..."
```

这样工具条空白区域不会挡住图片拖动。

位置建议：

```tsx
style={{
  transform: `translate(-50%, calc(-100% - 18px)) scale(${scale})`,
  transformOrigin: "bottom center"
}}
```

如果图片上方空间不足，应自动放到图片下方，避免被窗口顶部裁掉。第一版至少确保不覆盖上边 resize handles。

### 5.2 按钮文案只放在无障碍和 tooltip

每个 icon button：

```tsx
title={state.reason ?? state.label}
aria-label={state.reason ?? state.label}
```

无 key 状态：

```text
title="配置模型 key 后可使用去除背景"
```

不要在按钮内部渲染文字。

### 5.3 运行状态

运行中：

1. 当前 action 显示 `Loader2`。
2. `aria-label` 改为 `正在处理：去除背景` 等。
3. 禁用重复点击。
4. 其他两个按钮也置灰。

### 5.4 修复图片拖拽

文件：

```text
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasViewport.tsx
```

检查并保证：

1. `imageButton` 左键 pointerdown 必须调用 `handleNodePointerDown`。
2. `handleNodePointerDown` 只在 `event.button === 0` 时进入拖拽。
3. `ContextMenuTrigger` 不能阻止左键 pointerdown。
4. AI 工具条空白区域不能捕获 pointer。
5. selected overlay 的 ring 不能捕获 pointer。

保留：

```tsx
<div className="pointer-events-none absolute inset-0 z-10 ...">
```

resize handle 必须：

```tsx
className="pointer-events-auto ..."
```

图片主体 button 不能被覆盖。

如果外层 `disabled && "pointer-events-none"` 导致选中图片不可动，需要确认 `disabled` 的计算：

```tsx
disabled={
  activeTool !== "select" ||
  interactionViewState === "space-pan-ready" ||
  interactionViewState === "panning"
}
```

在 select 工具、idle 状态下必须是 false。

### 5.5 修复图片缩放

检查：

1. resize handle `onPointerDown` 必须执行 `event.preventDefault()` 和 `event.stopPropagation()`。
2. `handleResizePointerDown` 必须进入 `resizing-node`。
3. `beginInteraction` 必须能 set pointer capture。
4. `handleInteractionPointerMove` 中 `resizing-node` 分支必须调用 `queueNodePatch`。
5. `endInteraction` 必须记录 `缩放图片`。

AI 工具条不能盖住这些 handle，尤其是 top / top-left / top-right。

### 5.6 视觉层级建议

图片内容：

```text
zIndex = stackIndex
```

选中 ring：

```text
zIndex = 10 within node
pointer-events-none
```

resize handles：

```text
zIndex = 20 within node
pointer-events-auto
```

AI icon toolbar：

```text
zIndex = 30 within node
pointer-events-none on wrapper
pointer-events-auto only on buttons
```

尺寸 badge：

```text
zIndex = 30 within node
pointer-events-none
```

注意：AI toolbar 的空白背景不能挡住图片主体，只有 icon button 可以点击。

## 六、验收流程

### 6.1 拖拽验收

1. 进入无边画布。
2. 选中一张图片。
3. 左键按住图片主体拖动。
4. 确认图片跟随鼠标移动。
5. 松开后确认位置固定。
6. 确认历史记录新增“移动图片”。
7. 撤销后图片回到原位置。
8. 再次重做后图片回到新位置。

### 6.2 缩放验收

1. 选中图片。
2. 拖动右下角 handle。
3. 确认图片放大/缩小。
4. 拖动左、右、上、下边 handle。
5. 确认图片可单方向调整。
6. 确认尺寸 badge 更新。
7. 确认历史记录新增“缩放图片”。
8. 撤销/重做正常。

### 6.3 AI icon 工具条验收

1. 选中图片。
2. 图片附近只显示三个 icon 按钮。
3. 不显示“去除背景”“无损放大”“橡皮擦”文字。
4. 三个按钮不会遮挡 resize handles。
5. hover 每个按钮能看到 title。
6. 无 key 时 icon 置灰。
7. 点击无 key 置灰 icon 能打开 key 配置弹窗或给出配置提示。
8. 有 key 时点击 icon 走对应真实 action。

### 6.4 回归验收

1. 右键菜单仍能打开。
2. 右键菜单不影响左键拖动。
3. 图片拖动不误触 AI icon。
4. 点击 AI icon 不会拖动图片。
5. 缩放 handle 不被 AI toolbar 或尺寸 badge 遮挡。
6. 缩放和拖动结束后 autosave 最终显示“已保存”。

## 七、验证命令

先检查 `package.json` 已有脚本，当前项目使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉变更必须启动本地应用检查：

```bash
npm run dev
```

如果 Tauri shell 才能复现完整画布行为，可行时运行：

```bash
npm run tauri:dev
```

## 八、完成标准

本任务完成必须同时满足：

1. 图片可以正常拖动。
2. 图片可以正常放大缩小。
3. 8 个 resize handles 都可用。
4. AI 三个功能只显示 icon，不显示文字。
5. AI icon 工具条不遮挡图片主体和 resize handles。
6. 右键菜单仍正常。
7. 拖拽、缩放、AI icon、右键菜单四者不互相抢 pointer 事件。
8. 移动和缩放写入 history，可撤销/重做。
9. autosave 正常。
10. `npm run typecheck` 通过。
11. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
12. `npm run build` 通过。

