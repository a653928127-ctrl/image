# Image2 v1.4.11 无边画布复制粘贴与图片拖拽缩放最终修复开发文档

## 背景

当前无边画布仍有两个严重体验问题：

1. 复制粘贴不能稳定使用。用户从外部复制图片、文案、视频后，画布提示「剪贴板里没有可粘贴到画布的内容」，无法像微信对话框一样直接粘贴进来。
2. 图片插入画布后，仍然无法正常拖拽移动，也无法通过选中框控制点放大缩小。

这两个问题属于画布基础交互能力，必须一次性修好。不要只改某个按钮或某个提示文案，要完整打通内部复制、系统剪贴板粘贴、右键菜单、快捷键、图片移动、图片缩放、AI 图标工具条之间的交互关系。

## 必须参考的项目规则

- 本项目是 React + Tauri + shadcn/ui + Tailwind 桌面应用。
- 编写或重构 React 代码前，必须参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。
- 不要把 secrets、模型 key、文件系统高权限能力放进 React 层。
- Tauri 原生能力必须通过类型明确的 command 或 wrapper 调用。
- 画布交互属于高频路径，不要加入会导致拖拽、缩放卡顿的大量 React state 更新。

## 本次目标

### 目标 1：复制粘贴必须真实可用

需要同时支持以下场景：

- 右键图片后点击「复制」，再右键或快捷键粘贴，能在画布中创建一张新的图片副本。
- 选中图片后使用 `Cmd/Ctrl + C`，再使用 `Cmd/Ctrl + V`，能在画布中创建图片副本。
- 从系统外部复制图片，例如截图、Finder、浏览器图片、其他应用中的图片，回到无边画布后使用 `Cmd/Ctrl + V`，能粘贴到画布中。
- 从系统外部复制文案，回到无边画布后使用 `Cmd/Ctrl + V`，能创建文本节点。
- 从系统外部复制视频文件或视频剪贴板内容，回到无边画布后使用 `Cmd/Ctrl + V`，能创建视频节点或媒体节点。
- 只有剪贴板确实没有任何可粘贴内容时，才允许显示「剪贴板里没有可粘贴到画布的内容」。

### 目标 2：图片必须能拖拽移动和放大缩小

需要同时支持以下场景：

- 点击图片本体可以选中图片。
- 选中图片后，按住图片本体拖拽，可以移动图片。
- 选中图片后，拖拽 8 个缩放控制点，可以调整图片大小。
- 缩放时尺寸标签实时变化，结束后写入历史记录。
- 拖拽和缩放不能被右键菜单、AI 图标工具条、选中框遮罩、橡皮擦遮罩错误拦截。
- 鼠标右键菜单仍然可以正常打开，不能因为修拖拽而破坏右键功能。

### 目标 3：AI 图片工具只保留 icon，不影响基础交互

选中图片后显示的「去除背景」「无损放大」「橡皮擦」三个 AI 功能只需要 icon 按钮，不要按钮内文字。

要求：

- 图标按钮可以有 tooltip。
- 图标按钮点击区域清晰。
- 工具条背景不能挡住图片拖拽。
- 只有按钮自身可以拦截点击，工具条空白区域不能拦截拖拽和缩放。

## 重点排查方向

### 1. 不要只依赖 `navigator.clipboard.read()`

Tauri 桌面环境、浏览器权限、系统剪贴板格式都会导致 `navigator.clipboard.read()` 不稳定。

粘贴逻辑必须支持多入口：

1. React/DOM `paste` 事件里的 `event.clipboardData`
2. `ClipboardEvent.clipboardData.items`
3. `ClipboardEvent.clipboardData.files`
4. `navigator.clipboard.read()` 作为补充能力
5. Tauri 后端剪贴板能力作为兜底，如果项目已有相关 command

不要因为 `navigator.clipboard.read()` 返回空，就直接提示没有可粘贴内容。

### 2. 内部画布复制必须有自己的缓存

右键复制画布图片后，不应该依赖系统剪贴板才能粘贴。

实现要求：

- 画布内部复制时，将 payload 保存到内存 ref。
- 同时保存到 `sessionStorage`，用于页面内刷新或组件重挂载后的恢复。
- 系统剪贴板写入可以作为增强，但不能作为内部粘贴的唯一来源。

推荐结构：

```ts
type CanvasClipboardPayload =
  | {
      type: "image";
      node: CanvasImageNode;
      asset: CanvasAsset;
    }
  | {
      type: "text";
      text: string;
    }
  | {
      type: "video";
      fileMeta: CanvasMediaFileMeta;
    };
```

### 3. `Cmd/Ctrl + V` 必须始终进入统一粘贴函数

当前容易出现的问题是：快捷键粘贴前先判断内部剪贴板为空，然后直接 return，导致系统外部复制的图片和文案永远进不了粘贴逻辑。

正确要求：

- 当画布获得焦点，且当前焦点不在 input、textarea、contenteditable 中时，`Cmd/Ctrl + V` 必须 `preventDefault()` 并进入统一粘贴函数。
- 统一粘贴函数内部再按顺序判断：内部画布剪贴板、DOM paste 数据、系统剪贴板、Tauri 兜底。
- 没有内部剪贴板时，也必须继续读取系统剪贴板。

不要写成：

```ts
if (!hasCanvasClipboardPayload()) {
  return false;
}
```

这种写法会直接破坏外部图片和文案粘贴。

### 4. 统一粘贴函数

新增或重构为一个统一入口，例如：

```ts
async function pasteIntoCanvas(options: {
  anchorNodeId?: string;
  insertionPoint?: CanvasPoint;
  clipboardEvent?: ClipboardEvent;
}): Promise<void>
```

处理顺序：

1. 如果存在内部画布 payload，优先粘贴内部 payload。
2. 如果 `clipboardEvent.clipboardData` 中有图片文件，创建图片 asset 和图片节点。
3. 如果 `clipboardEvent.clipboardData` 中有视频文件，创建视频 asset 和视频节点。
4. 如果 `clipboardEvent.clipboardData` 中有文本，创建文本节点。
5. 如果 DOM paste 数据为空，再尝试 `navigator.clipboard.read()`。
6. 如果浏览器 API 不可用或权限失败，再尝试 Tauri 剪贴板 command。
7. 以上全部失败时，才显示无内容 toast。

粘贴位置规则：

- 通过右键菜单粘贴时，优先粘贴到右键点击位置。
- 选中图片后快捷键粘贴内部副本时，新图片相对原图偏移 `24px, 24px`。
- 没有选中对象时，粘贴到当前视口中心。
- 粘贴后新节点必须自动选中。
- 粘贴操作必须写入 undo/redo 历史。

### 5. 右键菜单和快捷键要共用同一套逻辑

不要右键菜单写一套复制粘贴，快捷键再写一套复制粘贴。

要求：

- `copySelectedCanvasNode()`
- `cutSelectedCanvasNode()`
- `pasteIntoCanvas()`
- `deleteSelectedCanvasNode()`

右键菜单和快捷键都调用这些函数。

复制成功后 toast：`已复制到画布剪贴板`

粘贴成功后 toast：

- 内部图片副本：`已粘贴图片`
- 外部图片：`已从剪贴板粘贴图片`
- 文案：`已从剪贴板粘贴文本`
- 视频：`已从剪贴板粘贴视频`

## 图片拖拽与缩放修复要求

### 1. 明确图片节点的 pointer 事件层级

图片节点建议保持以下结构：

```tsx
<div className="canvas-image-node">
  <button className="image-hit-target" />
  <SelectionOverlay className="pointer-events-none">
    <ResizeHandle className="pointer-events-auto" />
  </SelectionOverlay>
  <AiImageToolbar className="pointer-events-none">
    <IconButton className="pointer-events-auto" />
  </AiImageToolbar>
</div>
```

要求：

- 图片本体必须能收到左键 `pointerdown`。
- 选中框外层必须是 `pointer-events-none`。
- 只有缩放控制点是 `pointer-events-auto`。
- AI 工具条外层必须是 `pointer-events-none`。
- 只有 AI 图标按钮是 `pointer-events-auto`。
- 右键菜单触发器不能吞掉左键拖拽事件。

### 2. 修复右键菜单对拖拽的干扰

如果当前使用 Radix/shadcn `ContextMenuTrigger asChild` 后左键拖拽失效，需要检查它是否覆盖或改写了图片节点的 pointer 事件。

验收要求：

- 左键按下图片时，必须进入 `dragging-node`。
- 右键按下图片时，只打开菜单，不进入拖拽。
- 右键菜单打开后关闭，再左键拖拽仍然可用。

可以使用 `onPointerDownCapture` 临时验证事件是否到达图片节点。确认根因后再保留最小必要代码，不要留下大量调试日志。

### 3. 修复拖拽逻辑

拖拽流程必须是：

1. 左键 `pointerdown` 图片本体。
2. 如果当前工具是选择工具，并且没有处于橡皮擦绘制状态，选中该图片。
3. 记录拖拽起点、节点原始位置、当前 viewport transform。
4. `pointermove` 时根据世界坐标差值更新节点 `x/y`。
5. `pointerup` 时提交最终位置并写入历史记录。

注意：

- 不要在 `pointermove` 中每次都做昂贵计算。
- 不要因为图片上方浮层存在就让图片本体无法拖动。
- 拖拽期间不要触发 pan。
- 拖拽期间不要触发 AI 工具点击。

### 4. 修复缩放逻辑

缩放流程必须是：

1. 选中图片后显示 8 个缩放控制点。
2. 控制点必须能收到 `pointerdown`。
3. `pointerdown` 后进入 `resizing-node`。
4. `pointermove` 时根据控制点方向调整 `x/y/width/height`。
5. 保持图片最小尺寸，例如 `48px x 48px`。
6. `pointerup` 后写入历史记录。

验收要求：

- 左上、上、右上、右、右下、下、左下、左 8 个控制点都能拖动。
- 拖动左侧或上侧控制点时，图片位置和尺寸都要正确变化。
- 拖动右侧或下侧控制点时，起点位置不应错误漂移。
- 尺寸标签实时显示最新尺寸。

### 5. 橡皮擦模式不能永久禁用图片交互

AI 橡皮擦只在用户点击橡皮擦 icon 后进入局部编辑状态。

要求：

- 橡皮擦模式未开启时，图片必须可以拖拽和缩放。
- 橡皮擦模式开启时，可以暂时禁用图片拖拽，避免和涂抹冲突。
- 用户取消、应用、切换工具、选择其他图片后，必须退出橡皮擦模式。
- 退出橡皮擦模式后，图片拖拽和缩放必须恢复。

## AI 图标工具条要求

选中图片后，图片上方显示 3 个 icon 按钮：

- 去除背景：建议图标 `Sparkles` 或 `Wand2`
- 无损放大：建议图标 `ZoomIn`
- 橡皮擦：建议图标 `Eraser`

样式要求：

- 按钮内只有 icon，不显示「去除背景」「无损放大」「橡皮擦」文字。
- 通过 tooltip 显示功能名称。
- 没有模型 key 时按钮置灰，不可点击。
- 有模型 key 时点击必须真实调用对应 AI 能力。
- 工具条不能遮挡或禁用图片拖拽和缩放控制点。

## 必须增加的调试检查

开发时可以临时增加轻量调试开关：

```ts
const DEBUG_CANVAS_INTERACTION =
  import.meta.env.VITE_DEBUG_CANVAS_INTERACTION === "true";
```

在调试开关开启时输出：

- 图片左键 `pointerdown` 是否触发。
- 缩放控制点 `pointerdown` 是否触发。
- 当前进入的 interaction state。
- 粘贴来源：internal clipboard、DOM paste、navigator clipboard、Tauri fallback。
- 粘贴失败的具体原因。

修复完成后：

- 调试日志必须受环境变量控制。
- 默认生产环境不能输出大量日志。

## 禁止行为

- 禁止只改 toast 文案，不修真实粘贴逻辑。
- 禁止只让右键菜单粘贴可用，但快捷键不可用。
- 禁止只让内部复制可用，但外部系统剪贴板不可用。
- 禁止复制时只写系统剪贴板，不保存内部画布 payload。
- 禁止让 AI 工具条遮挡图片拖拽和缩放。
- 禁止修拖拽时破坏右键菜单。
- 禁止把模型 key 写死在前端。
- 禁止做假按钮或假 AI 功能。

## 验收清单

### 复制粘贴

- [ ] 右键图片点击「复制」，再右键「粘贴」，画布出现图片副本。
- [ ] 选中图片后 `Cmd/Ctrl + C`，再 `Cmd/Ctrl + V`，画布出现图片副本。
- [ ] 从系统截图工具复制图片后，在画布 `Cmd/Ctrl + V`，图片成功进入画布。
- [ ] 从浏览器或 Finder 复制图片后，在画布 `Cmd/Ctrl + V`，图片成功进入画布。
- [ ] 从外部复制一段文字后，在画布 `Cmd/Ctrl + V`，生成文本节点。
- [ ] 从外部复制视频文件后，在画布 `Cmd/Ctrl + V`，生成视频或媒体节点。
- [ ] 剪贴板确实为空时，才显示「剪贴板里没有可粘贴到画布的内容」。
- [ ] 当焦点在输入框、textarea、contenteditable 中时，粘贴不能被画布拦截。
- [ ] 粘贴后新节点自动选中。
- [ ] 粘贴操作可以 undo/redo。

### 图片拖拽

- [ ] 点击图片本体可以选中图片。
- [ ] 按住图片本体拖动，图片跟随鼠标移动。
- [ ] 拖动结束后，图片位置保持在新位置。
- [ ] 拖动操作可以 undo/redo。
- [ ] 打开并关闭右键菜单后，图片仍然可以拖动。
- [ ] AI 图标工具条显示时，拖动图片本体仍然可用。

### 图片缩放

- [ ] 选中图片后显示 8 个缩放控制点。
- [ ] 8 个缩放控制点都能拖动。
- [ ] 拖动左侧和上侧控制点时，图片位置与尺寸正确变化。
- [ ] 拖动右侧和下侧控制点时，图片起点不会错误漂移。
- [ ] 缩放时尺寸标签实时更新。
- [ ] 缩放结束后可以 undo/redo。
- [ ] AI 图标工具条不会挡住缩放控制点。

### AI 图标工具

- [ ] 去除背景、无损放大、橡皮擦都只显示 icon。
- [ ] hover 后能看到 tooltip。
- [ ] 没有模型 key 时按钮置灰。
- [ ] 有模型 key 时按钮可点击，并真实调用 AI 能力。
- [ ] AI 按钮点击不会触发图片拖拽。
- [ ] AI 工具条空白区域不会阻止图片拖拽。

## 建议验证命令

先检查 `package.json`，使用项目现有包管理器和脚本。优先运行范围最小但相关的检查：

```bash
npm run typecheck
npm run lint
npm run build
```

如项目使用的不是 npm，请改用项目实际包管理器。

视觉和交互必须本地启动验证：

```bash
npm run dev
```

在本地页面或 Tauri dev 窗口中逐项完成上面的验收清单。不能只依赖代码阅读。

## 交付要求

Codex 修复完成后，需要在回复中说明：

- 修改了哪些文件。
- 复制粘贴现在支持哪些来源。
- 图片拖拽和缩放的事件拦截问题如何修复。
- AI 图标工具条如何避免遮挡基础交互。
- 实际运行过哪些验证命令。
- 如果某个系统剪贴板能力受 Tauri 权限限制，必须说明采用了哪个兜底方案。
