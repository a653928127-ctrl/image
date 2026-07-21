# Image2 画布记号 AI 上下文增强与画框功能临时隐藏开发文档 v44

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮重点是无边画布「记号」功能的 AI 对话上下文增强，以及「画框」功能暂时隐藏 / 点击提示开发中。不要重做画布 UI，不要删除现有 marker 数据结构。

## 一、用户最新截图输入

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-85891ca4-af08-40fc-b5dd-a55b2789e001.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-eeb4b705-1434-4f51-8570-053e2633cb49.png
```

截图一核心要求：

1. 用户在无边画布中放置「记号 1」。
2. 记号标记到图片上的某个具体对象，例如狗。
3. 选中这个记号后，系统要自动识别记号对应的位置信息和目标内容。
4. 如果用户移动记号 icon，位置信息要随时更新。
5. 右侧对话框中要出现「标记信息」，让用户知道当前对话会针对这个标记位置。
6. 标记信息右上角有删除按钮。点击删除只移除对话框里的标记上下文，不删除画布上的记号点。
7. 用户选中记号后在对话框发送 AI 要求时，系统要自动把该记号的位置、绑定图片、目标对象语义一起带给 AI，用于局部绘制调整。

截图二核心要求：

1. 底部工具栏「记号」菜单里的「画框」功能暂时不要继续作为可用功能。
2. 点击「画框」时给提示：正在开发中 / 功能暂时隐藏，后期再开发。
3. 不要让用户进入真实画框绘制模式。

## 二、当前代码已有基础

当前项目已经有一部分 marker / frame 基础，不要重复造轮子。

重点文件：

```text
src/features/generation/types.ts
src/components/canvas/canvas-node-utils.ts
src/components/canvas/CanvasMarkerNode.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/SelectedImageContextChip.tsx
src/features/generation/canvas-instruction-context.ts
src/app/App.tsx
```

当前已存在：

```ts
export type CanvasMarkerNode = CanvasNodeBase & {
  type: "marker";
  label: string;
  markerIndex: number;
  color: string;
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number };
};
```

当前已有工具函数：

```text
createCanvasMarkerNode()
getNextCanvasMarkerIndex()
getCanvasMarkerWorldPoint()
getCanvasMarkerImageBinding()
findTopImageAtWorldPoint()
getImageRelativePoint()
```

当前已有 AI 上下文函数：

```text
collectCanvasSelectionContext()
collectCanvasAnnotationContext()
toCanvasAnnotationContextFromSelection()
toMarkerContext()
```

当前已有画框基础：

```text
CanvasFrameNode
CanvasFrameNode.tsx
CanvasTool = "frame"
CanvasViewport drawing-frame interaction
CanvasBottomToolbar marker menu 中的 frame item
快捷键 F 切换 frame
```

本轮不要删除旧 frame 类型和旧数据兼容，只禁用入口和绘制能力。

## 三、目标体验总览

### 3.1 记号选择后的体验

用户点击画布上的「记号 1」后：

1. 画布上记号保持选中态。
2. 右侧输入框上方出现一个标记上下文 chip。
3. chip 展示用户标记到了什么，例如：

```text
记号 1 · 已标记图片中的狗
```

如果暂时无法识别对象，至少展示：

```text
记号 1 · 已标记图片位置 72%, 64%
```

4. chip 右上角有 `X` 删除按钮。
5. 点击 `X` 只从当前对话输入中移除这个标记上下文，不删除画布 marker 节点。
6. 如果用户重新点击该 marker，chip 再次出现。

### 3.2 移动记号后的体验

用户拖动「记号 1」：

1. marker 的世界坐标实时跟随鼠标。
2. 如果 marker 位于图片上，自动绑定到当前图片：

```text
linkedImageNodeId = 图片节点 id
imageRelativePoint = marker 在图片内的相对坐标
```

3. 如果 marker 从狗移动到沙发 / 人 / 背景，chip 和 AI 上下文应更新到新位置。
4. 如果 marker 移出所有图片，则 chip 显示「未绑定图片」或「画布位置 x,y」，AI 提示用户需要把记号放到图片上。

### 3.3 发送 AI 对话后的体验

用户选中 marker 后在右侧对话框输入：

```text
把这里修一下
把这个狗变成小猫
去掉这个位置
让标记的地方更亮
```

系统应自动理解「这里 / 这个 / 标记的位置」指的是 marker 指向的图像区域，优先对该 marker 绑定图片做 AI 绘制调整。

## 四、问题 1：选中 marker 后右侧 composer 显示标记信息 chip

### 当前问题

当前 `CanvasGenerationSidebar.tsx` 对 marker 的处理比较粗：

```text
hasSelectionContext && selectedMarkerCount > 0 => "已选择记号，请同时框选要编辑的图片。"
```

这不符合用户新需求。用户希望选中 marker 本身就能作为明确的对话上下文，而且 composer 里要显示标记信息。

### 实现要求

1. 在 `CanvasGenerationSidebar.tsx` 中派生选中的 marker：

```ts
const selectedMarkers = selectedNodes.filter(
  (node): node is CanvasMarkerNode => node.type === "marker"
);
```

2. 为 selected marker 构造 chip 数据：

```ts
type SelectedMarkerContextChipData = {
  id: string;
  label: string;
  markerIndex: number;
  linkedImageNodeId?: string;
  imageUrl?: string;
  imageTitle?: string;
  imageRelativePoint?: { x: number; y: number };
  imagePixelPoint?: { x: number; y: number };
  targetSummary: string;
};
```

3. 新增组件，建议文件：

```text
src/components/canvas/SelectedMarkerContextChip.tsx
```

4. chip 样式应与现有图片 chip 保持同一语言：

```text
圆角 12-16
浅灰 / 浅蓝背景
可选图片缩略图
主文案：记号 1
副文案：已标记图片中的狗 / 已标记图片位置 72%, 64%
右上角 X 删除按钮
```

5. 右上角删除按钮逻辑：

```text
只移除 composer 当前标记上下文
不删除 CanvasMarkerNode
不从画布移除 marker 图标
不清空画布 selection，除非用户后续明确点击画布空白
```

6. 为实现「删除 chip 但不删 marker」，在 `CanvasGenerationSidebar.tsx` 加本地 dismissed state：

```ts
const [dismissedMarkerContextIds, setDismissedMarkerContextIds] =
  useState<Set<string>>(() => new Set());
```

注意 React 规范：更新 Set 时使用新 Set，不要 mutate 原对象。

```ts
setDismissedMarkerContextIds((current) => {
  const next = new Set(current);
  next.add(markerId);
  return next;
});
```

7. 当用户重新选择 marker，应该重新显示 chip。可通过 effect 监听 selected marker ids：

```ts
useEffect(() => {
  setDismissedMarkerContextIds((current) => {
    const selectedIds = new Set(selectedMarkers.map((marker) => marker.id));
    const next = new Set([...current].filter((id) => selectedIds.has(id)));
    // 如果希望重新点击同一个 marker 也恢复 chip，需要在 CanvasViewport selection 事件里给一个 selectionVersion。
    return next;
  });
}, [selectedMarkerIdsKey]);
```

更简单的实现：

```text
只要 selection 变化到不同 marker，就清理 dismissed。
同一个 marker 点击 X 后，保持当前对话不显示；点击其他节点再点回该 marker，则恢复。
```

8. `GenerationComposer.headerSlot` 当前优先级需要调整：

当前类似：

```tsx
selectedImageChips.length > 1
  ? <SelectedImagesContextChip />
  : hasSelectionContext
    ? <CanvasSelectionContextChip />
    : selectedNode && selectedAsset
      ? <SelectedImageContextChip />
      : null
```

需要加入 marker chip 优先级：

```tsx
selectedMarkerChips.length > 0
  ? <SelectedMarkerContextChip ... />
  : selectedImageChips.length > 1
    ? ...
```

如果用户同时选中 marker 和图片，可以显示一个组合 chip，或显示 marker chip 并在副文案里说明绑定图片。

### 验收

- 点击画布上的「记号 1」，右侧输入框上方出现 marker chip。
- chip 展示 `记号 1` 和位置/目标说明。
- 点击 chip 右上角 `X` 后 chip 消失，但画布上的记号仍存在。
- 重新选中 marker 后 chip 能再次出现。

## 五、问题 2：自动识别 marker 对应图片与位置，并动态更新

### 当前问题

现有 marker 创建时已经会调用：

```ts
getCanvasMarkerImageBinding(currentDocument.nodes, point)
```

拖动结束后也有：

```text
rebindDraggedMarkersAfterMove()
```

但拖动过程中可能先清空 `linkedImageNodeId / imageRelativePoint`，直到松手才重新绑定；右侧 chip 也没有实时展示用户标记位置。

### 目标

marker 的位置信息应尽量实时：

```text
marker 世界坐标
绑定图片 id
图片内相对坐标
图片内像素坐标
目标区域描述
```

### 实现要求

1. 保留现有 `linkedImageNodeId` 和 `imageRelativePoint` 字段。
2. 修改 marker 拖动逻辑：拖动过程中不要长期清空绑定信息。

当前拖动 patch 里可能有：

```ts
...(draggedNode.nodeType === "marker"
  ? {
      linkedImageNodeId: undefined,
      imageRelativePoint: undefined
    }
  : {})
```

这会导致拖动中右侧信息断掉。应改为在拖动过程中同步计算 binding：

```ts
const nextPoint = {
  x: Math.round(draggedNode.startX + dx),
  y: Math.round(draggedNode.startY + dy)
};

const binding =
  draggedNode.nodeType === "marker"
    ? getCanvasMarkerImageBinding(latestDocumentRef.current.nodes, nextPoint, draggedNodeIds)
    : {};
```

并 patch：

```ts
{
  x: nextPoint.x,
  y: nextPoint.y,
  linkedImageNodeId: binding.linkedImageNodeId,
  imageRelativePoint: binding.imageRelativePoint
}
```

3. 保留 `rebindDraggedMarkersAfterMove()` 作为松手后的最终校准。
4. `getCanvasMarkerWorldPoint()` 继续用于 marker 跟随图片移动 / resize：

```text
如果 marker 有 linkedImageNodeId + imageRelativePoint，则显示位置由图片当前位置和相对坐标计算。
```

5. 如果用户移动绑定图片，marker 应跟随图片对应位置移动，chip 信息也应基于新图片位置重新计算。
6. 如果 marker 拖出图片，清空 binding，chip 显示未绑定状态。

### 验收

- marker 在狗身上时，chip 显示已绑定图片和相对位置。
- 拖动 marker 到狗头、狗身、沙发、背景时，位置百分比实时更新。
- 拖动 marker 离开图片后，chip 不再假装绑定图片。
- 拖动图片时，marker 跟随图片移动。

## 六、问题 3：动态 AI 识别 marker 标记的对象是什么

### 重要说明

前端不能仅凭坐标 100% 识别「狗 / 人 / 沙发」这类语义对象，除非调用视觉模型或已有图像分割 / 识别能力。因此本轮应做两层能力：

1. **必须实现的确定性能力**：准确计算 marker 在哪张图片、图片内哪个相对坐标 / 像素坐标，并把该区域明确传给 AI。
2. **可选增强能力**：通过视觉模型或裁剪小图识别该坐标附近对象，生成 `targetSummary`，例如「可能是狗」。

### 必须实现：位置上下文

在 `canvas-instruction-context.ts` 中确保 marker 上下文包含：

```ts
{
  label: "记号 1",
  linkedImageNodeId: "...",
  imageRelativeTarget: { x: 0.72, y: 0.64 },
  imageTarget: { x: 1024, y: 843 }
}
```

prompt 里必须明确告诉模型：

```text
用户选中了记号 1。记号 1 位于当前图片内 x=72%, y=64% 的位置。
用户提到“这里 / 这个 / 标记的位置 / 记号 1”时，均指向该位置附近的主体或区域。
请优先根据该标记位置理解编辑目标，而不是泛泛处理整张图片。
```

### 可选增强：对象识别

建议新增轻量 helper：

```text
src/features/generation/canvas-marker-target-summary.ts
```

可先不接外部模型，只做 deterministic summary：

```ts
function describeMarkerTarget(markerContext): string {
  if (!markerContext.linkedImageNodeId) return "未绑定图片";
  return `已标记图片位置 ${Math.round(x * 100)}%, ${Math.round(y * 100)}%`;
}
```

如果项目已有可用视觉模型调用，则可以增强为：

1. 以 marker 坐标为中心裁剪图片小区域，例如图片短边的 18%-25%。
2. 把裁剪区域传给视觉模型，询问：

```text
这张局部图中 marker 中心附近最主要的对象是什么？只返回一个短中文名词。
```

3. 得到结果后显示：

```text
记号 1 · 可能标记：狗
```

4. 识别结果必须缓存到 marker 或派生缓存中，避免每次 render 都请求模型。
5. 请求应由用户交互触发或 debounce 后触发，不要在 render 中直接异步调用。

本轮不强制接视觉模型；但 AI 生成请求必须带足位置上下文，使后端生成模型能理解目标对象。

### 验收

- 即使不做视觉识别，AI 请求中也能看到 marker 的绑定图片和相对坐标。
- 用户输入「把这个狗变成小猫」时，系统把 marker 绑定图片作为参考图，并把 marker 位置写进 prompt / annotation context。
- 用户输入「把这里修一下」时，系统能把「这里」解析为 marker 位置。

## 七、问题 4：选中 marker 后直接发送 AI 请求，不要求用户额外框选图片

### 当前问题

当前逻辑可能会提示：

```text
已选择记号，请同时框选要编辑的图片。
```

用户新需求是：选中 marker 本身就应该能识别它所标记的图片位置，并对该图片进行 AI 对话调整。

### 实现要求

1. 修改 `CanvasGenerationSidebar.tsx` 的 `handleSubmitGeneration()`。
2. 如果选中节点只有 marker，但 marker 有 `linkedImageNodeId`：

```text
找到 linked image node
找到 linked image asset
创建 selectedImage
创建 canvasAnnotationContext，里面只包含该 marker
referenceNodeId = linked image node id
referenceAssetId = linked image asset id
attachmentIds 包含 linked image asset id
```

3. 不要因为 `selectedImageCount === 0` 就直接阻止发送。当前逻辑：

```ts
if (hasSelectionContext && selectedImageCount === 0) {
  onToast?.("已框选标注内容，请把图片一起框选后再发送。");
  return false;
}
```

需要改成：

```text
如果 selectedMarkerCount > 0 且 marker 能解析出 linked image，则允许发送。
如果 marker 未绑定图片，才提示用户把记号放到图片上。
```

4. `selectedNode` 当前可能按 `selectedNodeId` 找节点，如果 selectedNode 是 marker，不能把 marker 当 image 传给 `createCanvasSelectedImageInput()`。必须先 resolve linked image。
5. 新增 helper，建议：

```ts
function resolveSelectedMarkerImageContext({
  selectedMarkers,
  nodes,
  assetsById
}): {
  marker: CanvasMarkerNode;
  imageNode: CanvasImageNode;
  asset: GeneratedImageAsset;
  markerContext: CanvasMarkerContext;
} | null
```

6. 发送时：

```ts
const markerImageContext = resolveSelectedMarkerImageContext(...);

if (markerImageContext) {
  return submitAndClearSelection({
    ...request,
    projectId,
    canvasDocumentId,
    instructionMode: "auto",
    selectedImage: createCanvasSelectedImageInput(...imageNode...),
    canvasAnnotationContext: {
      imageNodeId: imageNode.id,
      imageAssetId: imageNode.assetId,
      markers: [markerContext],
      textNotes: [],
      arrows: [],
      brushMarks: [],
      summary: `用户选中了${marker.label}，该记号位于图片内...`
    },
    referenceNodeId: imageNode.id,
    referenceAssetId: imageNode.assetId,
    attachmentIds: [...new Set([imageNode.assetId, ...request.attachmentIds])]
  });
}
```

字段名以项目现有 `CanvasAnnotationContext` 类型为准，不要硬塞不存在字段。

7. 如果用户点击 chip 的 `X` 只移除了对话框标记上下文，则本次发送不使用 marker context，即使画布上 marker 仍选中。可以通过 `dismissedMarkerContextIds` 过滤 active marker。

### 验收

- 只选中「记号 1」并输入「把这只狗变成猫」，可以发送，不提示必须框选图片。
- 请求引用的是 marker 绑定的图片，不是 marker 节点本身。
- 如果 marker 没放在任何图片上，发送时提示「请先把记号放到要编辑的图片位置上」。
- 点击 chip 的 `X` 后发送普通 prompt，不携带该 marker 上下文。

## 八、问题 5：对话框中的标记信息删除按钮不删除画布 marker

### 实现要求

1. chip 的 `onClear` 命名不要复用 `onClearSelection`，避免误删 selection 或 marker。
2. 使用单独回调：

```ts
onDismissMarkerContext(markerId)
```

3. 点击后只更新 `dismissedMarkerContextIds`。
4. 不调用：

```text
onClearSelection()
deleteCanvasNode()
onDocumentChange()
```

5. 如果设计上点击 `X` 后也要取消蓝色选中态，可以单独调用 `onClearSelection()`，但用户明确说不删除画布标记点。更推荐不清空 selection，只隐藏 chip。

### 验收

- 点击 marker chip 的 `X` 后，画布上的「记号 1」仍显示。
- 撤销 / 重做不会因为 chip X 产生画布历史记录。
- 再次选择该 marker 可以恢复 chip。

## 九、问题 6：画框功能暂时隐藏，点击提示开发中

### 当前问题

截图二中底部记号菜单包含：

```text
记号
画框
```

当前代码已经有 `CanvasTool = "frame"`、`drawing-frame`、快捷键 F、画框底色选择等能力。但用户现在要求画框功能点击时提示开发中，功能暂时隐藏，后期再开发。

### 目标

1. 普通用户不能进入画框绘制模式。
2. 点击「画框」入口时显示提示：

```text
画框功能正在开发中，暂时不可用。
```

或：

```text
画框功能暂时隐藏，后续版本开放。
```

3. 不创建画框，不显示白色大画框，不进入 `activeTool === "frame"`。

### 实现要求

1. 修改 `CanvasBottomToolbar.tsx` 的 marker menu。
2. 方案 A：完全隐藏画框 item。

```tsx
items={[
  { tool: "marker", label: "记号", icon: FigmaToolbarMarkerIcon }
]}
```

3. 方案 B：保留画框 item，但 disabled / 点击提示开发中。用户说“点击时给个弹窗”，所以推荐方案 B：

```ts
type ToolModeMenuItem =
  | { tool: CanvasTool; label: string; icon: ToolbarIcon }
  | { key: "frame-coming-soon"; label: "画框"; icon: ToolbarIcon; disabledReason: string };
```

点击 disabled item：

```text
关闭 marker menu
显示 toast / 小弹窗：画框功能正在开发中
不调用 onToolChange("frame")
```

4. `CanvasBottomToolbarProps` 新增：

```ts
onFrameComingSoon?: () => void;
```

5. 在 `CanvasViewport.tsx` 中实现：

```ts
const [frameComingSoonVisible, setFrameComingSoonVisible] = useState(false);
```

或复用现有 toast 机制 `onToast?.("画框功能正在开发中，暂时不可用。")`。

6. 禁用快捷键 F：

当前代码可能有：

```ts
if (event.code === "KeyF") {
  setActiveTool("frame");
  ...
}
```

改为：

```ts
if (event.code === "KeyF") {
  onToast?.("画框功能正在开发中，暂时不可用。");
  return;
}
```

7. 禁止其他路径进入 frame：

```ts
function handleToolChange(tool: CanvasTool) {
  if (tool === "frame") {
    onToast?.("画框功能正在开发中，暂时不可用。");
    return;
  }
  ...
}
```

8. 保留旧 frame 节点渲染兼容：

```text
如果历史画布已有 frame node，可以继续渲染，避免旧数据崩溃。
但不提供新建入口。
```

9. 如果当前有画框底色浮层，只在选中旧 frame 时保留或隐藏均可。为了减少干扰，建议旧 frame 可选中但不展示新建流程。

### 验收

- 打开记号菜单点击「画框」，出现开发中提示。
- 点击后 active tool 不变或回到 select / marker，不进入 frame。
- 画布上不会出现新白色画框。
- 按 F 快捷键也不会进入 frame。
- 已有 marker、shape、brush、text 工具不受影响。

## 十、建议执行顺序

1. 先禁用画框入口和快捷键，避免用户继续创建 frame。
2. 新增 `SelectedMarkerContextChip`。
3. 在 `CanvasGenerationSidebar.tsx` 中派生 selected marker chip，并支持 dismiss。
4. 修改 marker 拖动过程中的 binding 实时更新。
5. 修改 `handleSubmitGeneration()`，支持只选 marker 也能发送 AI 请求。
6. 增强 `canvas-instruction-context.ts` 中 marker summary / prompt 描述。
7. 手动验证 marker 放在狗、沙发、背景、图片外四种情况。

## 十一、验证清单

先检查 `package.json`，使用项目现有脚本。通常至少运行：

```bash
npm run typecheck
npm run lint
```

手动验证：

1. 在图片上的狗位置放置「记号 1」。
2. 点击「记号 1」，右侧 composer 出现 marker chip。
3. chip 显示 marker label 和位置说明。
4. 输入「把这只狗变成猫」并发送，请求应引用 marker 绑定图片。
5. 拖动 marker 到图片其他位置，chip 位置说明更新。
6. 拖动 marker 到图片外，发送时提示需要把记号放到图片上。
7. 点击 chip `X`，chip 消失，但画布 marker 不删除。
8. 再次点击 marker，chip 恢复。
9. 打开记号菜单点击「画框」，只出现开发中提示，不创建画框。
10. 按 F 快捷键，不进入画框工具。

## 十二、最终回复用户时说明

实现完成后按以下点回复：

1. 记号选中后已在对话框显示标记信息。
2. 标记信息删除只移除对话上下文，不删除画布 marker。
3. marker 移动后会更新绑定图片和位置上下文。
4. 只选中 marker 也能把绑定图片和 marker 位置带入 AI 对话。
5. 画框功能已临时禁用，点击会提示开发中。
6. 运行了哪些检查。
