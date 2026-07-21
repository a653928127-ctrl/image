# Image2 v1.4.38 无边画布图片附属 UI 固定屏幕尺寸开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要修复无边画布中图片附属 UI 的缩放问题：图片本体可以随着画布缩放和图片 resize 变化，但图片名称、蓝色选中框、图片尺寸标签、图片 AI 编辑工具栏、图片编辑功能弹窗都必须保持固定屏幕尺寸。

## 一、用户问题

从截图看，当前无边画布里图片被选中后，以下 UI 会随着图片放大缩小或画布缩放一起变大/变小：

1. 图片名称文字。
2. 蓝色选中框和四角 resize 手柄。
3. 图片尺寸标签，例如 `1024 × 1024`。
4. 图片上方 AI 编辑功能工具栏。
5. 图片编辑功能弹窗，例如橡皮工具、图片扩展面板、无损放大菜单。

这会导致：

- 图片缩小时，工具栏和文字压在图片上，看起来拥挤。
- 图片放大时，文字和尺寸标签巨大，遮挡画布内容。
- 画布 zoom in / zoom out 后，选中框、手柄、弹窗大小不稳定。
- 用户无法形成稳定的操作预期。

正确行为：

```text
画布内容随 zoom 缩放。
图片本体随 node width/height 变化。
图片附属 UI 永远保持屏幕像素尺寸。
```

也就是说，无论图片在画布中是 128 × 128、1024 × 1024，还是用户把画布缩放到 25%、100%、400%，这些 UI 在屏幕上看起来都应该一样大。

## 二、当前代码定位

主要文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/components/canvas/CanvasAiEraserOverlay.tsx
src/components/canvas/CanvasImageExpandOverlay.tsx
src/components/canvas/CanvasUpscaleResolutionMenu.tsx
```

当前关键问题：

- `CanvasViewport` 把画布内容放在 world layer 中：

```tsx
transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`
```

- `CanvasImageSelectionOverlay`、`CanvasImageAiActionBar`、`CanvasSelectionSizeBadge`、`CanvasAiEraserOverlay`、`CanvasImageExpandOverlay` 都仍然挂在这个 world layer 里。
- 部分组件用 `scale(1 / zoom)` 做了反向缩放，但不完整，且容易受父级 transform、图片 node 大小、弹窗定位、z-index 影响。
- `CanvasImageNameLabel` 选中态使用 `text-[24px] leading-8`，视觉上过大。
- `FigmaSelectionFrame` 用 `boxShadow: inset 0 0 0 2px` 画边框，在 world layer 中仍可能被整体 transform 影响。

## 三、核心目标

本次要统一成一条规则：

```text
图片本体在 world layer。
图片附属 UI 在 screen overlay layer。
```

图片附属 UI 包括：

- 图片名称 label / rename input。
- 蓝色选中边框。
- resize 手柄。
- 图片尺寸标签。
- AI 快捷工具栏。
- 无损放大菜单。
- 图片扩展面板和扩展手柄。
- 橡皮擦工具面板。
- 橡皮擦 cursor 圆圈和涂抹痕迹的屏幕显示。

这些 UI 必须使用 CSS pixel 固定尺寸，不再通过父级画布 transform 缩放。

## 四、推荐架构：Screen Overlay Layer

### 4.1 新增统一 overlay 层

在 `CanvasViewport.tsx` 中保留现有 world layer 渲染图片、文字、形状、画笔本体。

在 world layer 后面新增一个 screen overlay layer：

```tsx
<div
  className="pointer-events-none absolute inset-0 z-[60000]"
  data-canvas-screen-overlay="true"
>
  ...
</div>
```

这个 layer 不使用 `scale(viewport.zoom)`。

所有图片附属 UI 都放到这个 layer 里，通过 screen 坐标定位。

### 4.2 world 坐标转 screen 坐标

新增工具函数：

```ts
type ScreenRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function worldRectToScreenRect(
  rect: { x: number; y: number; width: number; height: number },
  viewport: CanvasViewportState
): ScreenRect {
  return {
    left: viewport.panX + rect.x * viewport.zoom,
    top: viewport.panY + rect.y * viewport.zoom,
    width: rect.width * viewport.zoom,
    height: rect.height * viewport.zoom
  };
}

function screenDeltaToWorldDelta(delta: number, zoom: number) {
  return delta / Math.max(zoom, 0.001);
}
```

规则：

- 定位和大小的外框使用 screen rect。
- UI 自身尺寸使用固定 CSS px。
- 交互产生的拖拽 delta 再除以 `zoom` 转回 world 坐标。

## 五、固定尺寸规格

### 5.1 图片名称

固定规格：

```text
font-size: 14px
line-height: 20px
font-weight: 500
height: 24px
max-width: 280px
selected color: #0d99ff
unselected color: #71717a
```

要求：

- 选中和未选中都不能使用 24px 大字。
- 图片名称位置固定在图片 screen rect 上方 8px。
- 图片很窄时，名称可超出图片宽度，但必须单行省略。
- rename input 高度固定 28px，字体 14px。
- 不随图片尺寸变化。
- 不随画布 zoom 变化。

### 5.2 蓝色选中框

固定规格：

```text
border: 2px solid #0d99ff
border-radius: 0 或跟图片圆角一致，但线宽固定 2px
```

要求：

- 选中框尺寸跟随图片 screen rect。
- 线宽永远 2px。
- 不能因为 zoom 变成 0.5px 或 8px。
- 不要再依赖 world layer 中的 `boxShadow` 充当固定边框。

### 5.3 resize 手柄

固定规格：

```text
visible corner handle: 12px × 12px
border: 2px solid #0d99ff
background: white
hit area: 28px × 28px
```

要求：

- 视觉手柄固定 12px。
- 命中区域固定 28px，方便拖拽。
- 图片再小，手柄也不缩小。
- 图片再大，手柄也不变大。
- 拖拽手柄时，screen delta 转 world delta：

```ts
const worldDx = screenDx / viewport.zoom;
const worldDy = screenDy / viewport.zoom;
```

### 5.4 图片尺寸标签

固定规格：

```text
font-size: 14px
line-height: 20px
height: 28px
padding: 4px 10px
border-radius: 6px
background: #0d99ff
color: white
font-weight: 600
```

要求：

- 显示在图片 screen rect 下方 10px。
- 居中对齐图片 screen rect。
- 不使用 `text-[22px]`。
- 不随图片和 zoom 缩放。
- 当图片很小或靠近底部时，允许自动翻到图片上方，避免被底部工具栏遮挡。

### 5.5 AI 快捷工具栏

固定规格：

```text
toolbar height: 48px
button size: 36px × 36px
icon size: 18px
gap: 6px
padding: 6px
border-radius: 24px
```

要求：

- 位置默认在图片 screen rect 上方 14px。
- 居中对齐图片。
- 不使用 `scale(1 / zoom)`。
- 如果图片上方空间不足，自动放到图片下方或右上侧。
- 按钮大小不随图片 resize 或 viewport zoom 变化。
- `CanvasImageAiActionBar` 不再接收 `zoom` 用于缩放，只接收 screen 定位所需 props 或由父层包裹定位。

### 5.6 无损放大菜单

固定规格：

```text
width: 220px 左右
row height: 40px
font-size: 14px
z-index 高于尺寸标签、选中框、工具栏
```

要求：

- 菜单挂在 screen overlay layer 或 portal 中。
- 位置基于无损放大按钮 screen rect。
- 不被图片尺寸标签、选中框、图片内容遮挡。
- 不随 zoom 缩放。

### 5.7 橡皮擦工具弹窗

固定规格：

```text
panel width: 300px
font-size: 14px
button height: 36px
slider height 固定
icon size: 16px
```

要求：

- 面板位置固定在图片 screen rect 右侧 12px。
- 右侧空间不足时自动放左侧。
- 左右都不足时放图片下方。
- 不使用 `scale(1 / zoom)`。
- 画笔大小数值是屏幕 px，cursor 圆圈在屏幕上固定 48px、80px 等，不随 zoom 变化。
- 生成 mask 时再把屏幕 brush size 转成图片像素半径。

### 5.8 图片扩展工具弹窗和扩展手柄

固定规格：

```text
expand panel width: 280px
expand handle: 14px × 14px
expand border: 2px
checker preview 可跟随扩展区域大小，但线宽和手柄固定
```

要求：

- 扩展区域几何位置跟随图片和扩展 margin。
- 扩展边框、手柄、面板固定屏幕 px。
- 面板不随 zoom 缩放。
- 面板不被图片内容遮挡。

## 六、实现方案

### 6.1 拆分图片本体和图片 UI

`CanvasImageNode.tsx` 只保留图片本体渲染：

```text
图片 / 视频显示
右键菜单触发
基础 pointer down
```

移除或停止在 `CanvasImageNode` 内渲染：

```text
CanvasImageNameLabel
CanvasImageAiActionBar
FigmaSelectionFrame
CanvasSelectionSizeBadge
```

新增组件：

```text
src/components/canvas/CanvasImageScreenOverlay.tsx
src/components/canvas/canvas-screen-geometry.ts
```

`CanvasImageScreenOverlay` 负责：

- 图片名称。
- 选中框。
- resize 手柄。
- 尺寸标签。
- AI 工具栏。
- 菜单定位状态。

### 6.2 在 `CanvasViewport` 中统一渲染 overlay

伪代码：

```tsx
<WorldLayer style={{ transform: ... }}>
  {nodes.map(renderNodeBody)}
</WorldLayer>

<CanvasScreenOverlayLayer>
  {selectedImageNode ? (
    <CanvasImageScreenOverlay
      node={selectedImageNode}
      asset={selectedImageAsset}
      viewport={viewport}
      aiActionBar={imageAiActionBar}
      onResizePointerDown={handleResizePointerDownFromScreen}
      ...
    />
  ) : null}
  {eraserSession ? <CanvasAiEraserScreenOverlay ... /> : null}
  {expandSession ? <CanvasImageExpandScreenOverlay ... /> : null}
</CanvasScreenOverlayLayer>
```

### 6.3 resize 事件适配

如果复用现有 resize 逻辑，需要让 handler 支持 screen-space 事件。

推荐新增：

```ts
function handleResizePointerDownFromScreen(
  node: CanvasImageNode,
  handle: ResizeHandle,
  event: React.PointerEvent
) {
  // startClientX/Y 仍然用 event.clientX/Y
  // 后续 pointer move 中把 dx/dy 除以 startZoom 转 world delta
}
```

不要用 overlay 元素的缩放尺寸反推 world 尺寸。

## 七、定位和防遮挡规则

### 7.1 浮层定位优先级

工具栏：

1. 图片上方居中。
2. 上方空间不足，放图片下方居中。
3. 仍不足，放图片右上角。

弹窗：

1. 图片右侧。
2. 右侧不足，放图片左侧。
3. 左右不足，放图片下方。
4. 必须限制在 viewport 内，保留 12px 安全边距。

新增工具：

```ts
function placeFloatingPanel({
  anchorRect,
  panelSize,
  viewportRect,
  preferredPlacement
}): { left: number; top: number; placement: string }
```

### 7.2 z-index

建议层级：

```text
world content: 原有 stackIndex
multi selection / marquee: 40_000
image screen overlay: 60_000
image toolbar: 61_000
menus / image edit panel: 62_000
modal confirm: 80_000
toast: 90_000
```

## 八、禁止行为

- 禁止图片名称随图片放大缩小。
- 禁止选中框线宽随画布 zoom 变化。
- 禁止 resize 手柄随图片尺寸变化。
- 禁止尺寸标签使用 22px 以上大字并跟随 zoom 变大。
- 禁止 AI 工具栏通过 `scale(1 / zoom)` 勉强抵消缩放。
- 禁止图片编辑弹窗挂在被 `scale(viewport.zoom)` 的 world layer 中。
- 禁止弹窗被尺寸标签或图片内容遮挡。
- 禁止为了固定尺寸而破坏图片拖拽、缩放、AI 功能点击。

## 九、验收清单

### 9.1 图片 resize

- [ ] 图片从 128 × 128 放大到 1024 × 1024，图片名称字体大小不变。
- [ ] 图片从 1024 × 1024 缩小到 256 × 256，AI 工具栏按钮大小不变。
- [ ] 图片尺寸标签大小不变，只跟随图片位置移动。
- [ ] 蓝色选中框线宽一直是 2px。
- [ ] 四角 resize 手柄一直是 12px 视觉尺寸。

### 9.2 画布 zoom

分别在 25%、50%、100%、200%、400% 验收：

- [ ] 图片名称大小不变。
- [ ] 选中框线宽不变。
- [ ] resize 手柄大小不变。
- [ ] 尺寸标签大小不变。
- [ ] AI 工具栏大小不变。
- [ ] 无损放大菜单大小不变。
- [ ] 橡皮擦工具弹窗大小不变。
- [ ] 图片扩展工具弹窗大小不变。

### 9.3 交互

- [ ] 点击图片仍可选中。
- [ ] 拖拽图片仍可移动。
- [ ] 拖拽四角手柄仍可 resize。
- [ ] 右键菜单仍可打开。
- [ ] 点击去背景、无损放大、扩展、橡皮擦仍可触发。
- [ ] 无损放大菜单不被尺寸标签遮挡。
- [ ] 橡皮擦 panel 不随 zoom 改变大小。
- [ ] 橡皮擦 cursor 圆圈屏幕大小固定，但生成 mask 坐标准确。
- [ ] 图片扩展手柄屏幕大小固定，但扩展 world 尺寸计算准确。

### 9.4 边界位置

- [ ] 图片靠近画布顶部时，工具栏自动避让，不跑出视口。
- [ ] 图片靠近右侧边缘时，弹窗自动放左侧。
- [ ] 图片很小时，工具栏不遮住图片主体。
- [ ] 图片很大时，名称和尺寸标签不会巨大化。

## 十、建议验证命令

先查看 `package.json`，使用项目已有脚本。通常需要运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉验收需要启动应用：

```bash
npm run tauri:dev
```

建议手动验收流程：

1. 打开无边画布。
2. 插入一张 1024 × 1024 图片。
3. 选中图片，观察名称、选中框、手柄、尺寸标签、AI 工具栏。
4. 把画布 zoom 到 25%、50%、200%、400%。
5. 把图片 resize 到很小和很大。
6. 打开无损放大菜单、图片扩展面板、橡皮擦面板。
7. 确认所有 UI 视觉大小稳定。

## 十一、交付说明要求

Codex 完成后必须说明：

- 哪些图片附属 UI 已迁移到 screen overlay layer。
- world 坐标如何换算为 screen 坐标。
- resize 手柄如何把 screen delta 转回 world delta。
- 图片名称、尺寸标签、工具栏、弹窗的固定尺寸规格。
- 橡皮擦和图片扩展在固定 UI 尺寸下如何保持坐标准确。
- 实际运行了哪些验证命令。
