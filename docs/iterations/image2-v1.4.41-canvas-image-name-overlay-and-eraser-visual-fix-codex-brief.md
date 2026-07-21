# Image2 v1.4.41 画布图片名称离屏遮挡与橡皮擦重复渲染修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复两个用户强感知问题：无边画布里的图片名称在图片移出画布后错误堆到顶部，并且会压到历史面板上；进入橡皮擦模式后图片被重复渲染、左右出现重影，同时图片边角被错误改成圆角。

## 一、用户问题

### 1.1 图片名称离屏后堆到画布顶部

用户把图片拖动到画布可视区域外，或平移 / 缩放画布让图片离开当前视口后，图片名称没有跟随图片一起离开，而是堆积在画布顶部。

这是错误的。

正确行为：

```text
图片在当前画布视口内：可以显示图片名称。
图片已经离开当前画布视口：图片名称必须隐藏。
图片名称不能被强行 clamp 到画布顶部、底部、左边或右边。
```

图片名称是图片的附属 UI，不是全局固定标签。它的存在必须依赖图片在当前视口中的可见性。

### 1.2 图片名称显示在历史面板上方

用户打开历史面板 / 历史弹窗后，画布上的图片名称仍然显示在历史面板上方。

这是错误的。

正确行为：

```text
历史面板、弹窗、右侧面板等应用 UI 打开时，画布附属 UI 不能浮在它们上面。
```

图片名称、选中框、尺寸标签、AI 工具栏属于画布内部的操作层，不属于全局 modal 层。

### 1.3 橡皮擦模式出现重复图片

用户进入橡皮擦模式后，图片左右两边 / 上下层出现重复渲染，看起来像有两张图片叠在一起。

这是错误的。

正确行为：

```text
进入橡皮擦模式后，原图片本体仍然只渲染一次。
橡皮擦 overlay 只能显示涂抹区域、画笔 cursor、必要的交互遮罩。
橡皮擦 overlay 不能再渲染一张完整图片。
```

### 1.4 橡皮擦模式把图片直角改成圆角

用户原图是直角，进入橡皮擦模式后被改成圆角。

这是错误的。

正确行为：

```text
橡皮擦模式不能改变原图视觉外观。
图片原本是直角，仍然是直角。
图片原本有圆角，才允许保持对应圆角。
```

橡皮擦是编辑状态，不是图片样式变体。

## 二、当前代码定位

主要文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageScreenOverlay.tsx
src/components/canvas/CanvasAiEraserOverlay.tsx
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/canvas-screen-geometry.ts
src/components/canvas/CanvasWorkspacePage.tsx
```

当前关键实现：

- `CanvasViewport.tsx` 已有 screen overlay layer：

```tsx
<div
  className="pointer-events-none absolute inset-0 z-[60000]"
  data-canvas-screen-overlay="true"
>
  ...
</div>
```

- `CanvasImageScreenOverlay.tsx` 会为每张图片渲染 `CanvasImageNameLabel`。
- `CanvasImageNameLabel` 用 `worldRectToScreenRect(node, viewport)` 计算图片 screen rect。
- 当前 `getImageLabelTop()` 使用：

```ts
return Math.max(6, screenRect.top - IMAGE_LABEL_GAP - labelHeight);
```

这会把已经移出顶部的图片名称强行固定到 `top: 6px`，导致多个离屏图片名称堆在顶部。

- `CanvasHistoryPanel.tsx` 当前面板层级是：

```tsx
className="... z-40 ..."
```

而 screen overlay 是 `z-[60000]`，因此图片名称压过历史面板是当前层级设计的必然结果。

- `CanvasAiEraserOverlay.tsx` 当前在 overlay 中又渲染了完整图片：

```tsx
<img
  src={asset.url}
  alt=""
  className="pointer-events-none absolute select-none object-contain opacity-95"
  ...
/>
```

这会和 world layer 中的原始图片形成重复渲染。

- `CanvasAiEraserOverlay.tsx` 当前还使用了圆角类：

```tsx
className="... rounded-[10px] ..."
className="... overflow-hidden rounded-[10px] ..."
```

这会把橡皮擦交互区域视觉上裁成圆角，用户会误以为图片本体被改成圆角。

## 三、核心原则

### 3.1 图片名称不能 clamp 到视口边缘

图片名称不是 tooltip，不是 toast，也不是全局浮层。

禁止这样处理图片名称：

```text
图片离开视口后，把名称固定在 top: 6px。
图片离开视口后，把名称固定在 left: 6px。
图片离开视口后，把名称固定在 bottom/right 安全边距内。
```

正确处理：

```text
如果名称的锚点不在可见视口内，直接不渲染名称。
```

### 3.2 画布 overlay 不能高于应用面板 / 弹窗

画布 screen overlay 只服务画布内部交互。

层级必须满足：

```text
canvas world content
< canvas screen overlay
< app chrome / side panels / history panel
< dialog / modal / popover
< toast
```

不要继续让画布内部 overlay 使用接近全局 modal 的 z-index。

### 3.3 橡皮擦 overlay 不拥有图片本体

图片本体只由 `CanvasImageNode` / world layer 渲染一次。

`CanvasAiEraserOverlay` 只负责：

- 画笔命中区域。
- 涂抹路径预览。
- cursor 圆圈。
- mask 生成。
- 橡皮擦工具面板。

它不负责：

- 重新显示一张源图。
- 给源图套圆角。
- 改变源图透明度。
- 改变源图 object-fit 视觉。

## 四、图片名称离屏隐藏修复

### 4.1 新增可见性判断工具

文件：

```text
src/components/canvas/canvas-screen-geometry.ts
```

新增纯函数，避免在组件中散落重复判断。

建议：

```ts
export function rectIntersectsViewport(
  rect: CanvasScreenRect,
  viewportSize: CanvasScreenSize,
  margin = 0
) {
  if (viewportSize.width <= 0 || viewportSize.height <= 0) {
    return true;
  }

  return (
    rect.left + rect.width >= -margin &&
    rect.top + rect.height >= -margin &&
    rect.left <= viewportSize.width + margin &&
    rect.top <= viewportSize.height + margin
  );
}

export function isImageLabelAnchorVisible({
  imageRect,
  labelTop,
  viewportSize,
  safeMargin = 6
}: {
  imageRect: CanvasScreenRect;
  labelTop: number;
  viewportSize: CanvasScreenSize;
  safeMargin?: number;
}) {
  if (!rectIntersectsViewport(imageRect, viewportSize)) {
    return false;
  }

  return (
    imageRect.left + imageRect.width > safeMargin &&
    imageRect.left < viewportSize.width - safeMargin &&
    labelTop >= safeMargin
  );
}
```

`labelTop` 由组件按 `screenRect.top - IMAGE_LABEL_GAP - labelHeight` 计算后传入。geometry 工具不要依赖组件内的 `IMAGE_LABEL_GAP`。

### 4.2 修改 `CanvasImageNameLabel`

文件：

```text
src/components/canvas/CanvasImageScreenOverlay.tsx
```

`CanvasImageNameLabel` 需要接收 `viewportSize`：

```tsx
<CanvasImageNameLabel
  ...
  viewport={viewport}
  viewportSize={viewportSize}
/>
```

组件中按以下规则处理：

```ts
const screenRect = worldRectToScreenRect(node, viewport);
const labelHeight = editing ? RENAME_INPUT_HEIGHT : IMAGE_LABEL_HEIGHT;
const naturalTop = screenRect.top - IMAGE_LABEL_GAP - labelHeight;

if (!shouldRenderImageNameLabel({ screenRect, naturalTop, viewportSize })) {
  return null;
}
```

`top` 应直接使用自然位置：

```ts
const top = naturalTop;
```

必须移除对图片名称的边缘 clamp：

```ts
Math.max(6, ...)
```

图片名称可以因为图片移出顶部而不可见，但不能被固定到顶部。

### 4.3 部分可见时的规则

为了避免用户困惑，按这条规则实现：

```text
只有图片顶部锚点可以正常放置名称时，才显示图片名称。
```

也就是说：

- 图片完整可见：显示名称。
- 图片在视口中部可见：显示名称。
- 图片只露出底部，顶部在视口外：不显示名称。
- 图片完全在视口外：不显示名称。
- 图片在左 / 右边缘外但仍有主体可见：如果名称 left/width 仍能落在视口内，可以显示；否则隐藏。

不要为了“总能看到名称”而把名称翻到图片下方。本次修复目标是消除错误堆叠，不是重新设计标签跟随策略。

### 4.4 rename 输入框也遵循同一规则

编辑图片名称时，如果用户平移 / 缩放画布导致图片名称锚点离开可视区域：

```text
rename input 也必须隐藏或自动退出编辑态。
```

推荐做法：

- 如果 `editing === true` 且 label 不再可见，调用 `commitRename()` 或取消编辑。
- 不要让 input 漂浮在顶部。
- 不要让 input 压住历史面板。

## 五、历史面板层级修复

### 5.1 建立明确 z-index 合约

当前 `z-[60000]` 用在 canvas screen overlay 上过高。它应该降到应用 UI 层级以下。

推荐合约：

```text
canvas world content: 0 - 30000
canvas selection / image screen overlay: 40 - 60
canvas temporary tool panel: 70 - 80
app header / side panels / history panel: 100 - 200
dialog / modal: 1000+
toast: 1100+
```

如果现有项目已经有其他 z-index token，以项目现有 token 为准，但必须满足：

```text
CanvasHistoryPanel > CanvasViewport screen overlay
```

### 5.2 修改 screen overlay 层级

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

不要再让整个 screen overlay 使用 `z-[60000]`。

建议：

```tsx
<div
  className="pointer-events-none absolute inset-0 z-40"
  data-canvas-screen-overlay="true"
>
```

或用更清晰的常量 / class token。

如果 `CanvasBottomToolbar`、进度 overlay、橡皮擦面板需要在画布内部互相排序，可以在这个 overlay 内部使用相对小的 z-index，例如：

```text
image name: z-10
selection outline: z-20
size badge: z-30
AI toolbar: z-40
eraser drawing surface: z-50
eraser panel: z-60
```

不要在内部继续使用 `z-[61000]`、`z-[62000]`、`z-[62020]`。

### 5.3 修改历史面板层级

文件：

```text
src/components/canvas/CanvasHistoryPanel.tsx
```

历史面板应明确高于画布 overlay。

建议：

```tsx
className="absolute right-5 top-[68px] z-50 ..."
```

如果画布 screen overlay 降到 `z-20` 或 `z-30`，历史面板 `z-50` 即可。

不要只把历史面板改成 `z-[70000]`。这会继续放大层级混乱，后续弹窗、popover、toast 还会再冲突。

### 5.4 历史面板打开时可主动隐藏画布附属 UI

除了 z-index 修复，还建议增加状态传递，避免历史面板打开时画布内部 label 在面板背后干扰视觉。

文件：

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
```

新增 prop：

```ts
canvasChromeSuppressed?: boolean;
```

当 `historyPanelOpen === true` 时传入：

```tsx
<CanvasViewport
  ...
  canvasChromeSuppressed={historyPanelOpen}
/>
```

在 `CanvasViewport` 中：

```tsx
{!canvasChromeSuppressed ? (
  <CanvasImageScreenOverlay ... />
) : null}
```

或至少隐藏 image name / AI toolbar / size badge，保留必要的进度 overlay。

推荐最小行为：

```text
历史面板打开时，隐藏图片名称、选中框、尺寸标签、AI 工具栏。
AI 生成进度可以保留在画布内，但必须低于历史面板。
```

## 六、橡皮擦重复渲染修复

### 6.1 删除 overlay 内的重复 `<img>`

文件：

```text
src/components/canvas/CanvasAiEraserOverlay.tsx
```

必须删除：

```tsx
<img
  src={asset.url}
  ...
/>
```

橡皮擦 overlay 不应该重新绘制完整源图。

保留：

```tsx
<svg className="pointer-events-none absolute inset-0 h-full w-full">
  ...
</svg>
```

如果需要限定涂抹只发生在实际图片内容区域，继续使用 `getContainedImageBounds()` 做命中测试即可，不需要显示第二张图片。

### 6.2 overlay 背景不能改变图片视觉

当前 overlay 有：

```tsx
bg-black/5
opacity-95
ring-2
```

这些都会改变用户对图片本体的感知。

要求：

- 不给整张图片加半透明黑色背景。
- 不降低图片透明度。
- 不加会被误认为图片边框的强 ring。
- 如需显示可编辑区域，只能使用非常轻的虚线边界或 cursor / mask 本身表达。

推荐：

```tsx
<div
  className="pointer-events-none absolute z-50"
  data-canvas-ai-eraser="true"
  style={{
    height: screenRect.height,
    left: screenRect.left,
    top: screenRect.top,
    width: screenRect.width
  }}
>
  <div
    ref={overlayRef}
    className="pointer-events-auto absolute inset-0 overflow-hidden"
    style={{ cursor: isBusy ? "wait" : "none" }}
    ...
  >
    <svg className="pointer-events-none absolute inset-0 h-full w-full">
      ...
    </svg>
    {cursorPoint ? ... : null}
  </div>
</div>
```

### 6.3 不允许硬编码圆角

删除这些类：

```text
rounded-[10px]
rounded-lg
rounded-xl
```

针对图片涂抹区域，默认直角：

```text
border-radius: 0
```

如果项目未来支持图片节点本身的 `borderRadius` 属性，才可以这样传入：

```ts
const borderRadius = node.borderRadius ?? 0;
```

但当前不要为了橡皮擦单独创建圆角视觉。

### 6.4 涂抹路径仍需对齐实际图片内容

删除重复 `<img>` 后，不能破坏 mask 坐标。

继续保留：

```ts
const imageBounds = getContainedImageBounds(
  { width: screenRect.width, height: screenRect.height },
  asset
);
```

这些逻辑仍然需要使用 `imageBounds`：

- `getImagePointFromPointer()`
- `imagePointToDisplayPoint()`
- `strokeToDisplayPath()`
- `getDisplayStrokeWidth()`

因为 node 框和图片实际内容可能因 `object-contain` 存在留白，涂抹必须只落在实际图片内容上。

### 6.5 橡皮擦面板可保留圆角

用户反对的是图片边角被改圆，不是工具面板。

允许保留：

```text
橡皮擦工具面板 rounded-lg
按钮 rounded-md
range 控件
```

禁止的是：

```text
图片交互覆盖层 rounded-[10px]
图片可视区域 rounded-[10px]
重复渲染图片的 img 圆角或裁剪圆角
```

## 七、React 实现要求

按 `.codex/skills/vercel-react-best-practices/SKILL.md`，本次改动注意：

- 不要在父组件函数体中新增内联子组件。
- 可见性判断用纯函数，避免 effect 同步派生状态。
- `CanvasImageNameLabel` 的显示 / 隐藏由 render 期间的 `screenRect + viewportSize` 推导。
- 不要用 effect 去维护“当前标签是否可见”的 state。
- 高频 pointer move 的临时值继续用当前事件和局部计算，避免引入会导致额外渲染的全局 state。
- overlay 层级常量如果被多个组件复用，放到模块级常量或 shared helper，不要每个组件硬编码一套巨大 z-index。
- 不为这次修复新增第三方依赖。

## 八、建议修改步骤

### 8.1 第一步：修复图片名称可见性

修改：

```text
src/components/canvas/canvas-screen-geometry.ts
src/components/canvas/CanvasImageScreenOverlay.tsx
```

完成：

- `CanvasImageNameLabel` 接收 `viewportSize`。
- 增加 image rect / label natural top 可见性判断。
- 删除 `getImageLabelTop()` 中对 label top 的 `Math.max(6, ...)` clamp。
- 图片顶部离开视口后，label 返回 `null`。
- rename input 使用同一可见性规则。

### 8.2 第二步：修复 overlay 层级

修改：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageScreenOverlay.tsx
src/components/canvas/CanvasAiEraserOverlay.tsx
src/components/canvas/CanvasHistoryPanel.tsx
```

完成：

- 降低 canvas screen overlay 的 z-index。
- 清理内部 `z-[61000]`、`z-[62000]`、`z-[62020]`。
- 历史面板 z-index 高于 canvas screen overlay。
- 历史面板打开时，图片名称不能出现在面板上方。

### 8.3 第三步：橡皮擦删除重复图片

修改：

```text
src/components/canvas/CanvasAiEraserOverlay.tsx
```

完成：

- 删除 overlay 内的完整 `<img src={asset.url} />`。
- 保留 SVG mask preview。
- 保留 pointer 命中和 mask 坐标。
- 删除图片覆盖区域圆角。
- 删除会改变原图观感的背景 / opacity。

### 8.4 第四步：历史面板打开时压制画布附属 UI

修改：

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
```

完成：

- 从 `CanvasWorkspacePage` 把 `historyPanelOpen` 传给 `CanvasViewport`。
- `historyPanelOpen` 为 true 时，隐藏图片名称、选中框、尺寸标签、AI 工具栏。
- 历史面板关闭后，画布附属 UI 恢复。

## 九、不可接受的修法

以下做法不能算完成：

- 只把历史面板改成 `z-[99999]`，不整理 canvas overlay 层级。
- 继续让图片名称离屏后 `top: 6px`。
- 图片离开视口后仍然渲染名称，只是改透明度。
- 用 `overflow-hidden` 把堆在顶部的名称裁掉，但 DOM 仍在错误位置。
- 橡皮擦 overlay 继续渲染第二张完整图片，只是降低 opacity。
- 橡皮擦 overlay 继续对图片覆盖层使用 `rounded-[10px]`。
- 进入橡皮擦模式后改变图片原本的 object-fit、opacity、border-radius。
- 为了解决重影，把 world layer 原图隐藏，只显示 overlay 里的第二张图片。

## 十、验收清单

### 10.1 图片名称离屏

- [ ] 图片完整在画布视口内时，图片名称正常显示。
- [ ] 图片向上移出视口后，图片名称不再堆到顶部。
- [ ] 多张图片移出视口后，顶部不会出现多条堆叠名称。
- [ ] 图片向左 / 右 / 下移出视口后，名称不会被 clamp 到边缘。
- [ ] 图片重新移回视口后，名称恢复显示。
- [ ] zoom in / zoom out 后，名称显示和隐藏仍符合锚点规则。
- [ ] 重命名输入框不会在图片离屏后漂浮在顶部。

### 10.2 历史面板遮挡

- [ ] 打开历史面板后，图片名称不会显示在历史面板上方。
- [ ] 打开历史面板后，选中框、尺寸标签、AI 工具栏不会压住历史面板。
- [ ] 历史面板仍能正常点击、滚动、选择历史步骤。
- [ ] 关闭历史面板后，画布选中态和图片名称正常恢复。
- [ ] 不存在 `z-[60000]` 级别的画布附属 UI 压过应用面板。

### 10.3 橡皮擦重复图片

- [ ] 进入橡皮擦模式后，画布上只看到一张原图。
- [ ] 不出现左右两边或上下层的重复图片。
- [ ] 橡皮擦 overlay DOM 中不再有完整源图 `<img src={asset.url}>`。
- [ ] 涂抹区域仍然准确跟随 cursor。
- [ ] 点击“立即生成”产出的 mask 尺寸和坐标仍然正确。

### 10.4 橡皮擦圆角

- [ ] 原图是直角时，进入橡皮擦模式仍然是直角。
- [ ] 退出橡皮擦模式后，原图视觉没有变化。
- [ ] 橡皮擦覆盖层不使用 `rounded-[10px]` 裁剪图片区域。
- [ ] 工具面板可以保持圆角，但图片本体不能被圆角化。

### 10.5 回归

- [ ] 图片拖拽、resize、选中框、尺寸标签仍能正常工作。
- [ ] AI 工具栏位置仍跟随选中图片。
- [ ] 图片扩展 overlay 不受本次 z-index 调整破坏。
- [ ] 画布生成进度 overlay 不压住历史面板。
- [ ] 底部工具栏不被图片名称或橡皮擦 overlay 错误遮挡。
- [ ] `pnpm typecheck` / 项目现有类型检查通过。
- [ ] 项目现有 lint / build 检查通过。

## 十一、手动验证流程

### 11.1 图片名称

1. 打开一个有多张图片的画布。
2. 选中一张图片，确认图片名称显示在图片上方。
3. 把图片拖到画布顶部之外。
4. 确认名称消失，而不是停在顶部。
5. 把第二、第三张图片也拖到顶部之外。
6. 确认顶部没有名称堆叠。
7. 平移画布让图片重新进入视口。
8. 确认名称恢复。

### 11.2 历史面板

1. 选中一张图片，让图片名称、选中框、尺寸标签、AI 工具栏都出现。
2. 点击顶部“历史”按钮。
3. 确认历史面板完整盖住画布区域。
4. 确认图片名称没有显示在历史面板上面。
5. 滚动历史面板并点击历史步骤。
6. 确认点击没有被画布 overlay 拦截。

### 11.3 橡皮擦

1. 选中一张直角图片。
2. 点击 AI 工具栏中的橡皮擦。
3. 确认图片没有重复渲染。
4. 确认图片边角仍然是直角。
5. 移动画笔，确认 cursor 圆圈正常。
6. 涂抹几笔，确认紫色 / 高亮 mask 预览跟随实际图片内容。
7. 点击撤销、清空、取消、立即生成，确认状态正常。

## 十二、交付说明

完成后请在回复中说明：

- 修改了哪些文件。
- 图片名称离屏隐藏规则是什么。
- 画布 overlay 与历史面板的新层级关系是什么。
- 橡皮擦 overlay 是否已经删除重复 `<img>`。
- 是否移除了图片覆盖层圆角。
- 运行了哪些检查命令，以及结果。
