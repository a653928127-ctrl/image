# Image2 无边画布滚轮平移、可视化历史窗口与 Codex 式选图上下文开发文档 v25

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中改造无边画布的三个关键交互：鼠标滚轮可上下滑动画布、历史步骤从撤销/重做按钮升级为可视化历史窗口、选中图片后在右侧生成对话框中的展示样式改为 Codex 输入框附件形式。

## 一、任务背景

当前无边画布已经支持图片节点拖拽、缩放、空格拖动画布、`Command/Ctrl + 滚轮` 缩放，以及顶部撤销/重做按钮。但用户希望画布更接近成熟设计工具和 Codex 对话体验：

1. 鼠标滚轮上下滚动时，画布内容也能上下滑动。
2. 历史步骤应有一个可视化窗口，可在窗口内选中任意一步回撤，而不是只展示前进/后退角标。
3. 选中画布图片后，右侧生成对话框输入区里展示图片的方式应按 Codex 的附件缩略图样式，而不是当前蓝色提示条。

本功能影响画布核心工作流，必须一次性考虑交互、状态、性能、历史语义和视觉验收。

## 二、实现假设

### 2.1 鼠标中键滚动

用户描述的「鼠标上下滚动中键」按以下方式实现：

- 必须实现：鼠标滚轮上下滚动时，画布视口上下平移。
- 必须保留：`Command/Ctrl + 滚轮` 继续缩放画布。
- 建议实现：触控板双指滚动支持横向与纵向平移。
- 可选增强：鼠标中键按住拖动也可以平移画布，但不能影响本阶段验收。

### 2.2 Codex 式选图上下文

第二张截图中的目标样式按以下方式理解：

- 选中图片后，图片以小缩略图附件形式出现在输入框左上角。
- 缩略图右上角叠加黑色圆形关闭按钮。
- 不再展示蓝色说明条、长文案或横向 chip。
- 输入区仍保持右侧生成对话框的紧凑工具形态。

## 三、当前代码现状

相关文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/SelectedImageContextChip.tsx
src/components/generation/GenerationComposer.tsx
src/features/canvas-history/types.ts
src/app/App.tsx
src/features/generation/types.ts
```

当前状态：

- `CanvasViewport.tsx` 中 `handleWheel` 只处理 `metaKey` / `ctrlKey` 缩放；普通滚轮直接 return，画布不会平移。
- 画布平移通过 `viewport.panX/panY/zoom` 实现，并通过 `commitViewport` 写回 `CanvasDocument.viewport`。
- 历史状态在 `App.tsx` 中使用 `CanvasHistoryState`：

```ts
type CanvasHistoryState = {
  past: CanvasHistoryEntry[];
  future: CanvasHistoryEntry[];
  limit: number;
};
```

- 顶部 header 现在展示 `Undo2` / `Redo2` 两个 icon 按钮。
- `CanvasGenerationSidebar.tsx` 将选中图片传入 `GenerationComposer` 的 `headerSlot`。
- `SelectedImageContextChip.tsx` 当前是蓝色横条，含缩略图、说明文字和关闭按钮，不符合目标截图。

## 四、本阶段目标

1. 鼠标滚轮上下滚动时，画布内容上下平移，且不触发外层页面滚动。
2. 触控板滚动时，支持 `deltaX` 横向平移和 `deltaY` 纵向平移。
3. `Command/Ctrl + 滚轮` 缩放逻辑保持原有体验。
4. 顶部撤销/重做 icon 按钮不再作为主要历史入口。
5. 新增「历史步骤」可视化窗口，展示初始状态、每一步操作、当前状态。
6. 用户可以在历史窗口中点击任意一步，画布立即回到该步骤。
7. 跳回旧步骤后继续编辑，应正确丢弃该步骤之后的 future 历史。
8. `Command/Ctrl + Z` 和 `Command/Ctrl + Shift + Z` 快捷键保留。
9. 选中图片后，右侧对话框输入区显示 Codex 式图片缩略图附件。
10. 清除选中图片后，附件缩略图消失，后续生成不再带 `referenceNodeId/referenceAssetId`。

## 五、滚轮平移设计

### 5.1 交互规则

在 `CanvasViewport` 区域内：

```text
普通鼠标滚轮向下
  -> 画布内容向上滚动，视口 panY 减小或按现有坐标语义移动

普通鼠标滚轮向上
  -> 画布内容向下滚动

触控板双指横向滚动
  -> 画布左右平移

Shift + 鼠标滚轮
  -> 可映射为横向平移

Command/Ctrl + 滚轮
  -> 保持缩放，不触发平移
```

注意：这里的视觉方向应以用户体感为准。验收时滚轮向下应看到画布下方内容进入视口。

### 5.2 实现位置

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

当前 `handleWheel`：

```ts
function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
  if (!event.metaKey && !event.ctrlKey) {
    return;
  }

  event.preventDefault();
  // zoom...
}
```

目标改造：

```ts
function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
  event.preventDefault();

  if (event.metaKey || event.ctrlKey) {
    zoomCanvasAtPointer(event);
    return;
  }

  panCanvasByWheel(event);
}
```

### 5.3 平移计算

建议规则：

```ts
const deltaX = event.shiftKey && event.deltaX === 0
  ? event.deltaY
  : event.deltaX;
const deltaY = event.shiftKey ? 0 : event.deltaY;
```

视口更新：

```ts
commitViewport({
  ...latestDocumentRef.current.viewport,
  panX: currentViewport.panX - deltaX,
  panY: currentViewport.panY - deltaY
});
```

如果实际方向与用户体感相反，调整为 `+ deltaX / + deltaY`，以验收视觉为准。

### 5.4 高频性能要求

滚轮事件频率高，不要在每个事件里做重计算或触发历史记录。

要求：

- 平移视口使用 `history: "skip"`。
- 平移视口不进入历史步骤。
- 可以继续使用现有 `commitViewport`，但建议新增 rAF 合并：

```ts
const pendingViewportRef = useRef<CanvasViewportState | null>(null);
const viewportFrameRef = useRef<number | null>(null);
```

- 每一帧最多提交一次 viewport 更新。
- 卸载时取消 pending animation frame。

这符合 `vercel-react-best-practices` 中高频临时值使用 ref、避免不必要重复渲染的要求。

### 5.5 可选：中键按住拖动画布

如果实现，规则如下：

- `event.button === 1` 在 viewport 内触发 panning。
- 必须 `event.preventDefault()`，避免浏览器自动滚动图标出现。
- 复用现有 `panning` interaction，不新增另一套拖拽状态。
- 不影响左键选图、拖图、缩放控制点、空格拖拽。

## 六、可视化历史窗口设计

### 6.1 用户目标

用户不想只看到撤销/重做两个按钮，而是要看到历史操作列表，并能直接选中任意一步回撤。

目标体验：

```text
点击顶部「历史」按钮
  -> 打开历史步骤窗口
  -> 每一步显示缩略预览、操作名称、时间、当前状态标记
  -> 点击任意一步
  -> 画布回到该步骤
  -> 历史窗口中当前步骤高亮
```

### 6.2 顶部入口

文件：

```text
src/components/canvas/CanvasWorkspacePage.tsx
```

改造：

- 移除或弱化顶部 `Undo2` / `Redo2` icon 按钮。
- 新增一个 `History` 图标按钮，文案可为 `历史`。
- 按钮打开/关闭历史窗口。
- `Command/Ctrl + Z` 快捷键仍保留，不依赖按钮。

建议使用 lucide：

```ts
import { History } from "lucide-react";
```

按钮：

```tsx
<Button
  type="button"
  variant="ghost"
  size="icon"
  aria-label="打开历史步骤"
>
  <History className="h-4 w-4" aria-hidden="true" />
</Button>
```

### 6.3 历史窗口视觉

新增组件建议：

```text
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/CanvasHistoryPreview.tsx
```

视觉要求：

- 窗口是画布内的工具面板，不要做营销式大卡片。
- 面板宽度约 `300-340px`。
- 位置建议在 header 下方右侧，覆盖画布，不挤压画布。
- 高度最大约 `min(560px, calc(100vh - 96px))`，内部滚动。
- 每一项是可点击步骤行，含缩略预览和文本。
- 当前步骤高亮。
- future 步骤可显示为较浅文字，但仍可点击回到。
- 无历史时显示简短空状态。

每一步内容：

```text
[缩略预览]  操作名
            时间 / 当前
```

不要在面板里嵌套多层 card。步骤行可以有浅边框或 hover 背景。

### 6.4 缩略预览生成

`CanvasHistoryPreview` 不需要真实截图，直接用 `CanvasDocument` 数据生成迷你画布即可。

输入：

```ts
type CanvasHistoryPreviewProps = {
  document: CanvasDocument;
};
```

实现逻辑：

1. 取 `document.nodes` 和 `document.assets`。
2. 计算所有节点 bounds：

```ts
minX, minY, maxX, maxY
```

3. 将节点归一化绘制到 `96 x 64` 或 `112 x 72` 预览容器。
4. 节点用真实图片缩略图渲染：

```tsx
<img src={asset.url} />
```

5. 如果无图片节点，显示点阵背景和 `空画布`。

性能要求：

- 使用 `useMemo` 计算 bounds。
- 对图片节点数量做上限，例如最多渲染 24 个缩略节点。
- 缩略预览只在历史窗口打开时渲染。

### 6.5 历史语义

当前状态是 `past/future`，可以不强行重构为全新模型。推荐在 UI 层派生步骤列表。

新增类型：

```ts
export type CanvasHistoryStep = {
  id: string;
  label: string;
  document: CanvasDocument;
  createdAt: string;
  kind: "initial" | "change";
  status: "past" | "current" | "future";
};
```

派生逻辑：

```ts
const entries = [...history.past, ...history.future];
const initialDocument = entries[0]?.before ?? currentDocument;

const steps = [
  {
    id: "initial",
    label: "初始画布",
    document: initialDocument,
    createdAt: entries[0]?.createdAt ?? currentDocument.updatedAt,
    kind: "initial"
  },
  ...entries.map((entry) => ({
    id: entry.id,
    label: entry.label,
    document: entry.after,
    createdAt: entry.createdAt,
    kind: "change"
  }))
];

const currentStepIndex = history.past.length;
```

状态：

- `index < currentStepIndex` 是 past。
- `index === currentStepIndex` 是 current。
- `index > currentStepIndex` 是 future。

### 6.6 跳转任意历史步骤

在 `App.tsx` 新增：

```ts
function handleJumpToCanvasHistoryStep(stepIndex: number) {
  setCanvasHistory((history) => {
    const entries = [...history.past, ...history.future];
    const initialDocument = entries[0]?.before ?? latestCanvasDocumentRef.current;
    const targetDocument =
      stepIndex === 0
        ? initialDocument
        : entries[stepIndex - 1]?.after;

    if (!targetDocument) {
      return history;
    }

    lastCanvasHistorySignatureRef.current = "";
    applyCanvasDocumentFromHistory(targetDocument);

    return {
      past: entries.slice(0, stepIndex),
      future: entries.slice(stepIndex),
      limit: history.limit
    };
  });
}
```

注意：

- `stepIndex` 是包含初始状态后的步骤 index。
- 跳到 `0` 表示初始画布。
- 跳到 `history.past.length` 表示当前步骤，应直接关闭或不操作。
- 跳转本身不新增历史记录。
- 跳转后继续编辑时，现有 `pushCanvasHistory` 会清空 future。

### 6.7 快捷键保留

`App.tsx` 当前已经处理：

- `Command/Ctrl + Z`
- `Command/Ctrl + Shift + Z`
- `Command/Ctrl + Y`

这些必须保留。UI 入口从撤销/重做按钮改为历史窗口，不代表移除键盘撤销能力。

## 七、Codex 式选中图片上下文

### 7.1 当前问题

当前 `SelectedImageContextChip.tsx` 是：

- 蓝色背景横条。
- 显示 `已选中此图片` 和说明文案。
- 占用输入区上方较多高度。

目标截图更像 Codex 输入框附件：

- 白色输入框内左上角小缩略图。
- 缩略图右上角黑色圆形关闭按钮。
- 用户可以直接在下方输入「要求后续变更」。

### 7.2 组件改造

文件：

```text
src/components/canvas/SelectedImageContextChip.tsx
```

建议直接改造成附件组件，或新增：

```text
src/components/canvas/SelectedImageContextAttachment.tsx
```

如果新增组件，`CanvasGenerationSidebar.tsx` 改用新组件。

目标 props：

```ts
type SelectedImageContextAttachmentProps = {
  imageUrl: string;
  title?: string;
  onClear: () => void;
};
```

目标样式：

```tsx
<div className="mb-3 flex justify-start">
  <div className="relative h-20 w-20 overflow-visible">
    <img
      src={imageUrl}
      alt={title ? `选中图片：${title}` : "选中图片"}
      className="h-full w-full rounded-xl border border-zinc-200 object-cover"
      draggable={false}
    />
    <button
      type="button"
      aria-label="取消选择图片"
      className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-white shadow-sm hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
      onClick={onClear}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
</div>
```

注意：

- 不要显示蓝色背景。
- 不要显示长说明文案。
- 缩略图尺寸必须稳定，避免输入区因图片比例变化抖动。
- 图片使用 `object-cover`，与 Codex 附件视觉一致。
- 关闭按钮必须有可访问 `aria-label`。

### 7.3 Composer 占位文案

文件：

```text
src/components/generation/GenerationComposer.tsx
```

建议新增 prop：

```ts
placeholder?: string;
```

默认：

```ts
placeholder = "让 image2 帮你完成你要的一切"
```

在画布右侧栏选中图片时传：

```tsx
placeholder={selectedNode ? "要求后续变更" : "让 image2 帮你完成你要的一切"}
```

注意：

- 不要在 UI 中写解释「这张图将作为参考」的大段说明。
- 选中图片的语义通过缩略图和清除按钮表达。
- `CanvasGenerationSidebar.handleSubmitGeneration` 现有 `referenceNodeId/referenceAssetId` 逻辑保留。

### 7.4 与上传附件的关系

当前 `GenerationComposer` 内还有 `AttachmentStrip`，用于用户主动上传图片。选中画布图片是“上下文附件”，不是普通上传附件。

规则：

- 选中画布图片显示在输入区左上角。
- 用户上传的图片仍走 `AttachmentStrip`。
- 两者可以同时存在，但视觉上选中画布图片应先出现。
- 提交时，选中画布图片通过 `referenceNodeId/referenceAssetId` 传递；上传附件通过 `attachmentIds` 传递。

## 八、文件修改清单

必须修改：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/SelectedImageContextChip.tsx
src/components/generation/GenerationComposer.tsx
src/features/canvas-history/types.ts
src/app/App.tsx
```

建议新增：

```text
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/CanvasHistoryPreview.tsx
```

可选新增：

```text
src/components/canvas/SelectedImageContextAttachment.tsx
```

## 九、实现顺序

建议按以下顺序开发，降低回归风险：

1. 改 `CanvasViewport`，实现普通滚轮平移，保留 `Command/Ctrl + 滚轮` 缩放。
2. 新增历史步骤派生工具和 `CanvasHistoryPanel` / `CanvasHistoryPreview`。
3. 在 `App.tsx` 新增 `handleJumpToCanvasHistoryStep`。
4. 在 `CanvasWorkspacePage` 替换顶部撤销/重做 icon，接入历史窗口。
5. 改选中图片组件为 Codex 式附件缩略图。
6. 给 `GenerationComposer` 增加 `placeholder` prop，并在画布右侧栏传入选中态文案。
7. 跑类型检查、lint、build。
8. 本地启动应用，手动验证画布滚轮、历史跳转和选图输入区视觉。

## 十、验收标准

### 10.1 滚轮平移

必须全部通过：

1. 在画布区域滚动鼠标滚轮，画布能上下滑动。
2. 滚轮向下时，能看到画布更下方的内容进入视口。
3. 触控板双指滚动时，画布能按 `deltaX/deltaY` 平移。
4. `Command/Ctrl + 滚轮` 仍以鼠标位置为中心缩放。
5. 普通滚轮平移不进入历史窗口。
6. 滚轮平移不触发外层页面滚动条。
7. 拖动图片、缩放图片、空格拖动画布不受影响。

### 10.2 历史窗口

必须全部通过：

1. 顶部不再以撤销/重做两个 icon 作为主要历史入口。
2. 顶部存在历史入口，点击可打开历史步骤窗口。
3. 历史窗口能展示初始画布和后续操作步骤。
4. 每一步至少展示缩略预览、操作名称和时间。
5. 当前步骤高亮。
6. 点击任意 past 步骤，画布回到该步骤。
7. 点击任意 future 步骤，画布前进到该步骤。
8. 跳到历史步骤后继续编辑，原 future 步骤被清空。
9. `Command/Ctrl + Z` 仍可撤销。
10. `Command/Ctrl + Shift + Z` / `Command/Ctrl + Y` 仍可重做。
11. 历史窗口打开时，画布仍可正常显示，不出现布局挤压。
12. 历史步骤较多时，窗口内部滚动，不撑破页面。

### 10.3 Codex 式选图上下文

必须全部通过：

1. 选中画布图片后，右侧输入框左上角出现图片缩略图。
2. 缩略图右上角有黑色圆形关闭按钮。
3. 点击关闭按钮后，图片选择被清除。
4. 清除后提交生成，不再带 `referenceNodeId/referenceAssetId`。
5. 选中图片时不再显示蓝色说明条。
6. 输入框 placeholder 在选中图片时显示 `要求后续变更`。
7. 图片缩略图不会挤压底部模型选择、思考按钮、发送按钮。
8. 窄屏下缩略图、输入文本和底部工具栏不重叠。

## 十一、验证命令

先检查脚本：

```bash
cat package.json
```

本项目已有相关脚本，至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉改动需要本地启动：

```bash
npm run dev
```

如果验证 Tauri 外壳：

```bash
npm run tauri:dev
```

## 十二、前端实现注意事项

- 不要在父组件函数体内部定义新的 React 子组件。
- 高频滚轮平移和指针移动数据优先放 ref，必要时用 rAF 合并。
- 历史步骤派生值可用 `useMemo`，依赖保持明确。
- 历史窗口只在打开时渲染缩略预览，避免常驻渲染 200 个预览。
- 不要新增 UI 依赖；使用现有 React、Tailwind、shadcn/ui Button、lucide-react 即可。
- 直接从 `lucide-react` import 需要的图标，避免过宽 import。
- 视口滚动、缩放、选择状态这类可从 props 推导的值，不要额外同步到 state。
- 跳转历史步骤时不要再 push 一条新历史。
- 画布 viewport 变化不要进入历史列表。
- UI 文字要短，历史窗口和输入框不要出现大段说明。

## 十三、常见风险

### 13.1 滚轮方向反了

验收以用户体感为准。若滚轮向下后看不到更下方内容，应反转 `panY` 的 delta 符号。

### 13.2 历史跳转后 future 没清

跳到旧步骤后继续移动或生成图片，未来步骤必须被截断。这是用户对时间线编辑的基本预期。

### 13.3 历史窗口渲染过重

历史限制是 200。不要为每步生成真实截图或 canvas 导出。使用轻量 DOM 预览即可。

### 13.4 选中图片样式又变成提示卡片

目标是 Codex 输入框附件样式，不是信息提示卡。不要加蓝色背景、长说明文字或横向展开 chip。

## 十四、最终交付说明模板

完成后最终回复应包含：

```text
已完成：
- 画布支持普通滚轮上下平移，并保留 Command/Ctrl + 滚轮缩放。
- 新增历史步骤可视化窗口，可点击任意步骤回退/前进。
- 选中图片在右侧生成输入框中改为 Codex 式缩略图附件。

已验证：
- npm run typecheck
- npm run lint
- npm run build
- 本地画布滚轮平移
- 历史窗口任意步骤跳转
- 选中图片缩略图与清除按钮

未验证：
- 如未能启动 Tauri 或无法手动截图，在这里说明原因。
```

