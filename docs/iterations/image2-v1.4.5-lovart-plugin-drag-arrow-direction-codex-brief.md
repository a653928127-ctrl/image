# Image2 v1.4.5 Lovart 画笔兼容与画布箭头方向修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次只聚焦两个影响核心体验的 P0 问题：浏览器插件安装后破坏 Lovart 画笔从左向右绘制，以及无边画布箭头仍然只能朝右显示。

## 一、版本信息

- 建议版本号：`v1.4.5`
- 日期：`2026-06-03`
- 模块 1：浏览器插件 / 内容脚本 / 拖拽采集
- 模块 2：无边画布 / 形状工具 / 箭头渲染
- 优先级：P0
- 产品判断：这两个问题都会让用户认为 Image2 插件或画布工具破坏了原有工作流，必须优先修复。

## 二、用户反馈原文归纳

### 2.1 Lovart 画笔被插件影响

用户反馈：

1. 安装 Image2 浏览器插件后，在 Lovart 使用画笔工具时，从左向右画无法正常使用。
2. 只有卸载插件后，Lovart 原本的画笔功能才恢复。
3. 用户怀疑和插件的拖拽保存能力不兼容。
4. 这是严重体验问题，不能要求用户为了使用 Lovart 而卸载插件。

### 2.2 无边画布箭头只能朝右

用户反馈：

1. 无边画布中的箭头功能仍然不能画自由指向箭头。
2. 现在还是和之前一样只能朝右一个方向。
3. 这个问题已经多次修复但没有真正解决。

## 三、本次修复目标

### 3.1 插件兼容目标

安装插件后：

1. Lovart 的画笔工具必须可以正常绘制。
2. 从左向右、从右向左、从上到下、斜向绘制都不能被 Image2 插件打断。
3. Image2 的右侧拖拽采集入口不能劫持第三方网页的普通 pointer 绘制流。
4. 插件只能在用户明确进行 Image2 采集意图时介入，例如拖拽真实图片或视频到右侧采集入口。
5. `Command + 鼠标右键` 和双击 `Command` 区域截图能力不能被本次修复破坏。
6. 拖拽真实网页图片或视频到右侧采集入口仍然可保存到 Image2 灵感采集。

### 3.2 箭头功能目标

无边画布中：

1. 选择箭头工具后，鼠标按下的位置是箭头起点。
2. 拖动到任意方向时，箭头终点跟随鼠标。
3. 创建箭头时，起点必须固定在 pointer down 的世界坐标，不能随着鼠标方向、bbox 归一化或 `x/y` 重算而移动。
4. 创建箭头时，只有终点随着鼠标 pointer move 的方向和位置移动。
5. 松开后生成的箭头必须保持真实方向。
6. 支持向左、向右、向上、向下、四个斜向以及任意角度。
7. 绘制过程中的蓝色预览也必须显示真实方向，并且预览起点同样固定不跳动。
8. 选中箭头后拖拽端点，箭头方向必须实时更新。
9. 按住 `Shift` 时继续支持 45 度角度吸附。

## 四、问题一：Lovart 画笔与插件拖拽采集不兼容

### 4.1 当前代码定位

相关文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/src/content/runtime-bridge.ts
browser-extension/image2-capture/src/shared/image-target.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/manifest.json
```

当前内容脚本在 `document_start` 注入，并对所有页面、所有 frame 注册全局监听：

```ts
installNativeDragCapture();
installPointerDragCapture();
```

其中 `installPointerDragCapture()` 注册：

```ts
window.addEventListener("pointerdown", handlePointerDown, { capture: true });
window.addEventListener("pointermove", handlePointerMove, { capture: true });
window.addEventListener("pointerup", handlePointerUp, { capture: true });
window.addEventListener("pointercancel", resetPointerDrag, { capture: true });
```

高风险逻辑在 `handlePointerMove()`：

```ts
if (!session.activated && shouldActivatePointerDrag(session)) {
  session.activated = true;
  dropTabController?.setState("armed");
}

if (!session.activated) {
  return;
}

event.preventDefault();
event.stopPropagation();
```

`shouldActivatePointerDrag()` 当前判断：

```ts
const dx = session.currentX - session.startX;
const dy = session.currentY - session.startY;
const moved = Math.hypot(dx, dy) > POINTER_DRAG_THRESHOLD_PX;
const movingTowardTab = dx > 4 && Math.abs(dx) > Math.abs(dy) * 0.45;
return moved && movingTowardTab;
```

这意味着任何页面里只要出现一个被插件识别为可采集目标的 pointer session，并且用户从左向右移动，就可能触发插件的拖拽 session。触发后内容脚本会在捕获阶段 `preventDefault()` 和 `stopPropagation()`，第三方页面自己的画笔工具就收不到完整的 pointer move/up 流。

### 4.2 疑似根因

Lovart 画笔从左向右失效，和当前拖拽采集逻辑高度吻合：

1. Image2 内容脚本在捕获阶段监听所有 `pointerdown/pointermove/pointerup`。
2. Lovart 画笔绘制也是 pointer 交互，通常依赖连续 `pointermove`。
3. 当前插件用 `dx > 4` 判断“朝右侧采集 tab 移动”，和“从左向右画笔绘制”方向完全重合。
4. 一旦插件认为 session 已激活，就会阻止默认行为并停止事件传播。
5. 卸载插件后全局监听消失，所以 Lovart 恢复正常。

这不是 Lovart 的问题，也不是 Native Messaging host 的问题，而是 Image2 插件内容脚本对普通页面 pointer 流介入过宽。

### 4.3 修复原则

本次不要继续扩大 `findCapturedImageTarget()` 的识别范围。这个函数适合右键采集、drop 数据兜底和截图上下文，不适合用于页面全局 pointerdown 的采集意图判断。

拖拽采集必须遵循：

1. 默认不阻断第三方页面 pointer 事件。
2. 只有直接命中真实媒体元素时，才建立 Image2 pointer drag session。
3. 对 `canvas`、`svg`、`input`、`textarea`、`select`、`contenteditable`、`role="application"`、`role="textbox"` 这类交互或绘制区域，必须直接跳过。
4. 不要因为附近有背景图、祖先元素里有图片、页面最大视觉元素是图片，就把普通 pointer 绘制当成采集拖拽。
5. `preventDefault()` 和 `stopPropagation()` 只能在用户已经进入 Image2 采集入口并准备提交时使用，不能在普通移动阶段使用。

### 4.4 建议修复方案

#### 4.4.1 新增严格的 pointer 拖拽媒体识别

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
```

新增 helper，或者拆到 `image-target.ts`：

```ts
function findDirectPointerDragMediaTarget(event: PointerEvent) {
  if (isPointerDragBlockedTarget(event.target)) {
    return null;
  }

  const element = event.target instanceof Element ? event.target : null;
  if (!element) {
    return null;
  }

  const mediaElement = element.closest("img, video, picture");
  if (
    !(mediaElement instanceof HTMLImageElement) &&
    !(mediaElement instanceof HTMLVideoElement) &&
    !(mediaElement instanceof HTMLPictureElement)
  ) {
    return null;
  }

  const rect = mediaElement.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  ) {
    return null;
  }

  return findCapturedImageTarget({
    eventTarget: mediaElement,
    clientX: event.clientX,
    clientY: event.clientY
  });
}
```

注意：这里允许最后复用 `findCapturedImageTarget()`，但前置条件必须是“事件目标就是媒体元素或媒体元素内部”，不能从普通画布、背景图、页面容器向外扩散识别。

#### 4.4.2 新增绘制和交互区域跳过判断

新增：

```ts
function isPointerDragBlockedTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return true;
  }

  if (
    target.closest(
      [
        "canvas",
        "svg",
        "input",
        "textarea",
        "select",
        "[contenteditable='true']",
        "[role='application']",
        "[role='textbox']",
        "[aria-multiline='true']"
      ].join(",")
    )
  ) {
    return true;
  }

  return false;
}
```

Lovart 这类产品通常会把绘制区域放在 `canvas` 或强交互容器里。Image2 插件在这些区域必须保持透明。

#### 4.4.3 修改 `handlePointerDown`

当前：

```ts
const target = findCapturedImageTarget({
  eventTarget: event.target,
  clientX: event.clientX,
  clientY: event.clientY
});
```

改为：

```ts
const target = findDirectPointerDragMediaTarget(event);
```

并增加更严格 early return：

```ts
if (event.button !== 0 || event.pointerType === "touch") {
  return;
}

if (isPointerDragBlockedTarget(event.target)) {
  return;
}
```

#### 4.4.4 修改 `handlePointerMove`

核心要求：普通移动阶段不要阻断页面事件。

当前：

```ts
event.preventDefault();
event.stopPropagation();
dropTabController?.setState(...);
```

建议改为：

```ts
const isInsideDropTarget = dropTabController?.isPointInsideDropTarget(
  event.clientX,
  event.clientY
);

dropTabController?.setState(isInsideDropTarget ? "over" : "armed");

if (isInsideDropTarget) {
  event.preventDefault();
  event.stopPropagation();
}
```

也可以更保守：即使在 pointermove 进入 tab 后也不阻断，只在 `pointerup` 提交时阻断。优先目标是 Lovart 画笔不能被打断。

#### 4.4.5 保留原生 HTML5 drag/drop

`installNativeDragCapture()` 和右侧 tab 的 `dragenter/dragover/drop` 逻辑可以保留，因为这是浏览器原生拖拽路径。真正高风险的是合成 pointer drag capture。

如果修复后仍与 Lovart 冲突，P0 兜底方案是：

1. 禁用 `installPointerDragCapture()`。
2. 只保留原生 `dragstart/drop`、`Command + 右键`、双击 `Command` 截图。
3. 后续再把 pointer drag 做成用户可开关的实验功能。

### 4.5 插件验收标准

必须至少验证：

1. 安装 Image2 插件后打开 Lovart。
2. 选择 Lovart 画笔。
3. 从左向右画，笔迹正常出现。
4. 从右向左画，笔迹正常出现。
5. 斜向画、垂直画，笔迹正常出现。
6. 绘制过程中 Image2 右侧采集 tab 不能突然进入“拖到这里采集”并吞掉事件。
7. 在普通图片网站上拖拽真实图片到右侧采集 tab，仍能保存到 Image2。
8. `Command + 鼠标右键` 采集仍可用。
9. 双击 `Command` 区域截图仍可用。
10. Chrome DevTools Console 里不能出现持续的 pointer 相关错误。

## 五、问题二：无边画布箭头仍然只能朝右

### 5.1 当前代码定位

相关文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/canvas-node-utils.ts
src/components/canvas/canvas-tool-items.ts
src/features/generation/types.ts
```

当前数据层已经有线条和箭头点位模型：

```ts
points?: CanvasBrushPoint[];
```

`canvas-node-utils.ts` 中 `createLineLikeShapeNode()` 已经会保存：

```ts
points: [
  { x: startX - x, y: startY - y },
  { x: endX - x, y: endY - y }
]
```

端点编辑也已经通过 `updateLineLikeEndpoint()` 更新 `points`。

### 5.2 已确认根因

当前 `CanvasShapeNode.tsx` 的 `ShapeSvg()` 没有把 `node.points` 传给 `renderShape()`。

当前代码：

```tsx
{renderShape(node.shape, {
  width,
  height,
  fill: node.fill,
  stroke: selected ? "#2563eb" : node.stroke,
  strokeWidth,
  markerKey
})}
```

但 `renderShape()` 内部渲染 line/arrow 时依赖：

```ts
const start = options.points?.[0] ?? { x: 0, y: height / 2 };
const end = options.points?.[1] ?? { x: width, y: height / 2 };
```

因为 `options.points` 永远没有传入，所以每个箭头都会走 fallback：

```ts
start = { x: 0, y: height / 2 }
end = { x: width, y: height / 2 }
```

结果就是：无论用户怎么拖、数据里保存什么方向，最终 SVG 都显示成从左到右的水平箭头。

### 5.3 修复方案

文件：

```text
src/components/canvas/CanvasShapeNode.tsx
```

在 `ShapeSvg()` 调用 `renderShape()` 时补上 `points`：

```tsx
{renderShape(node.shape, {
  width,
  height,
  fill: node.fill,
  stroke: selected ? "#2563eb" : node.stroke,
  strokeWidth,
  points: node.points,
  markerKey
})}
```

这应该同时修复：

1. 已生成箭头的显示方向。
2. 正在拖拽绘制时的 draft 预览方向。
3. 拖拽端点后的显示方向。
4. 线条工具的自由方向显示。

### 5.4 不要走错的修复方向

不要通过以下方式修：

1. 不要给整个 shape node 加 `rotate()`。
2. 不要新增 `direction` 字段。
3. 不要强行交换 `x/y/width/height`。
4. 不要把箭头拆成图片或 CSS border。
5. 不要让 `shape === "arrow"` 重新回到默认 bbox 决定方向。

正确模型是：`x/y/width/height` 只是包围盒，`points[0]` 和 `points[1]` 才决定线条和箭头方向。

创建箭头时还必须遵守一个交互约束：

```text
pointer down 的世界坐标 = 箭头起点
pointer move/up 的世界坐标 = 箭头终点
```

也就是说，`getLineLikeGeometry()` 可以为了命中区域重算 bbox 的 `x/y/width/height`，但不能改变起点的世界坐标。开发时要用 `node.x + node.points[0].x` 回算确认起点仍等于最初 pointer down 的位置；`node.x + node.points[1].x` 才应该随着鼠标移动变化。向左、向上或斜向绘制时，视觉上的 bbox 左上角可以变化，但箭头起点不能被错误地吸到 bbox 左侧或中线。

### 5.5 额外检查点

修复后检查：

1. `CanvasShapeNode` 选中态端点 handle 是否落在真实起点和终点。
2. `markerEnd` 是否跟随 `orient="auto"` 正确旋转。
3. 向左画箭头时，箭头头部必须在左侧终点。
4. 向上画箭头时，箭头头部必须在上方终点。
5. draft 预览和最终生成结果方向必须一致。
6. 拖动箭头端点后，历史记录和 autosave 仍正常。
7. 创建箭头过程中，起点 handle 或预览起点不能随着鼠标穿过起点反向时跳动。
8. 用 `getLineLikeWorldPoints()` 回算时，`start` 必须等于 pointer down 坐标，`end` 必须等于当前 pointer move/up 坐标。

## 六、开发顺序建议

按以下顺序处理，避免两个问题互相干扰：

1. 先修无边画布箭头方向。这个问题根因明确，改动范围小，适合先快速确认。
2. 再修插件 pointer drag 兼容。这个问题涉及第三方网页，需要更完整手测。
3. 最后统一跑构建、插件构建和手动验收。

## 七、验证命令

先检查 `package.json` 已有脚本，当前项目使用 npm。

建议运行：

```bash
npm run typecheck
npm run lint
npm run build:extension
npm run build
```

如果只改了画布 React 代码，至少运行：

```bash
npm run typecheck
npm run lint
```

如果改了浏览器插件，必须运行：

```bash
npm run build:extension
```

## 八、手动验收流程

### 8.1 Lovart 插件兼容验收

1. 构建插件：

```bash
npm run build:extension
```

2. 在 Chrome 扩展管理页加载或重载 Image2 插件。
3. 打开 Lovart，并进入可以使用画笔的页面。
4. 选择 Lovart 画笔工具。
5. 连续测试以下绘制方向：
   - 左到右。
   - 右到左。
   - 上到下。
   - 下到上。
   - 左上到右下。
   - 右上到左下。
6. 确认所有方向都有笔迹，且没有明显断线。
7. 不卸载插件，继续使用 Lovart 其他常用操作，确认不会被 Image2 采集 tab 抢事件。

### 8.2 Image2 插件采集回归验收

1. 打开有图片的网站。
2. 拖拽真实图片到右侧 Image2 采集 tab。
3. 确认显示“已保存到 Image2 灵感采集”。
4. 打开 Image2 桌面端灵感采集，确认素材已出现。
5. 测试 `Command + 鼠标右键` 采集。
6. 测试双击 `Command` 区域截图采集。

### 8.3 无边画布箭头验收

1. 启动应用：

```bash
npm run dev
```

2. 进入无边画布。
3. 选择箭头工具。
4. 分别画以下方向：
   - 左到右。
   - 右到左。
   - 上到下。
   - 下到上。
   - 任意斜向。
5. 确认箭头起点始终停留在最初按下鼠标的位置，不随拖动方向移动。
6. 确认箭头头部始终位于鼠标松开的终点。
7. 绘制时的蓝色预览方向和最终箭头方向一致，且预览起点不跳动。
8. 选中箭头，拖动起点和终点，确认方向实时变化。
9. 按住 `Shift` 绘制，确认吸附到水平、垂直或 45 度方向。

## 九、完成标准

本任务完成必须同时满足：

1. Lovart 画笔在安装 Image2 插件后无需卸载即可正常使用。
2. Image2 插件的核心采集入口没有回退。
3. 无边画布箭头可以自由指向任意方向。
4. 创建箭头时起点固定在鼠标按下位置，终点跟随鼠标移动和松开位置。
5. 箭头预览、生成结果、端点编辑三者方向一致。
6. `npm run typecheck` 通过。
7. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
8. `npm run build:extension` 通过。
9. 文档或最终交付说明中明确写出验证过的手动场景。

## 十、风险提示

### 10.1 插件风险

如果只把 `POINTER_DRAG_THRESHOLD_PX` 调大，问题大概率还会复发。因为 Lovart 用户画长线时依然会超过阈值。

如果只加 Lovart 域名黑名单，也不是根治。其他绘画、白板、设计工具页面也可能遇到同样问题。

正确方向是缩小 Image2 pointer drag 的介入范围，让插件默认对第三方网页透明。

### 10.2 箭头风险

如果只修改创建逻辑，不改 `ShapeSvg()` 传参，问题不会解决。当前数据层已经能表达自由方向，真正丢失方向的是渲染层。

如果通过旋转整个 bbox 修复，会让端点 handle、命中区域、历史数据和后续编辑继续错位。
