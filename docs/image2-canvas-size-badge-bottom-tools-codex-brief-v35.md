# Image2 无边画布尺寸标注与底部工具栏开发文档 v35

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段补齐用户上一条画布需求：选中图片后在图片下方展示尺寸信息；无边画布底部新增画笔、文案、矩形/形状工具栏，并提供矩形工具展开后的形状菜单。

## 一、用户反馈

1. 在无边画布中，选中图片后，需要在图片下方展示详细图片尺寸信息，样式参考截图一：
   - 蓝色尺寸标签。
   - 居中显示在选中图片下方。
   - 文案类似 `1080 × 1442`。
2. 无边画布底部需要增加工具栏，样式参考截图二：
   - 画笔功能。
   - 文案功能。
   - 矩形功能。
3. 点击矩形功能右侧展开后，需要出现其他形状功能，样式参考截图三：
   - Rectangle
   - Line
   - Arrow
   - Ellipse
   - Polygon
   - Star
   - Image/video 入口

## 二、本阶段目标

1. 选中画布图片后，在图片下方展示尺寸 badge。
2. 尺寸 badge 不随画布缩放变小或变大，视觉尺寸保持稳定。
3. 拖动、缩放图片时，尺寸 badge 位置跟随图片更新。
4. 底部工具栏固定在画布视口底部居中，不随画布 pan/zoom 移动。
5. 工具栏至少包含：
   - 选择工具。
   - 画笔工具。
   - 文案工具。
   - 矩形/形状工具。
6. 矩形/形状工具支持下拉菜单，菜单参考截图三黑色浮层样式。
7. 工具栏操作写入画布文档，项目关闭后重新打开仍能看到新增的文字、形状和画笔内容。
8. 新增节点操作进入历史记录，支持撤销/重做。
9. 旧项目数据兼容，不因为新增节点类型导致画布打不开。

## 三、当前代码定位

相关文件：

```text
src/features/generation/types.ts
src/features/projects/types.ts
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/canvas-document-utils.ts
src/app/App.tsx
```

当前已观察到的实现：

- `CanvasDocument.nodes` 当前类型是 `CanvasImageNode[]`，只支持图片节点。
- `CanvasViewport.tsx` 负责：
  - 空格/中键 pan。
  - 滚轮 pan，meta/ctrl + 滚轮 zoom。
  - 图片节点选择。
  - 图片节点拖动。
  - 图片节点缩放。
- `CanvasImageNode.tsx` 负责渲染图片节点、选中边框、8 个缩放控制点。
- 目前没有底部工具栏。
- 目前没有文字节点、形状节点、画笔节点。
- 目前选中图片后只显示边框和缩放点，不显示尺寸 badge。

## 四、阶段拆分

为了避免一次性改动过大，本需求按 P0/P1/P2 组织，但本次开发可以连续完成。

### P0：选中图片尺寸 badge

必须完成：

- 选中图片时显示 `width × height`。
- badge 位于图片下方居中。
- badge 保持屏幕视觉尺寸稳定。

### P1：底部工具栏 UI

必须完成：

- 底部居中工具栏。
- 选择、画笔、文案、矩形按钮。
- 矩形按钮可展开形状菜单。
- 工具选中态明确。

### P2：工具真实创建节点

必须完成：

- 文案工具点击画布新增文字节点。
- 矩形/形状工具拖拽创建形状节点。
- 画笔工具拖拽创建自由画笔节点。
- 新增节点保存进项目，进入历史记录。

## 五、数据模型改造

### 5.1 CanvasNode 改成联合类型

文件：

```text
src/features/generation/types.ts
```

保留现有图片节点，但增加基础字段和其他节点类型。

建议：

```ts
export type CanvasNodeBase = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  locked?: boolean;
};

export type CanvasImageNode = CanvasNodeBase & {
  type: "image";
  assetId: string;
};

export type CanvasTextNode = CanvasNodeBase & {
  type: "text";
  text: string;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700;
  color: string;
  align: "left" | "center" | "right";
};

export type CanvasShapeKind =
  | "rectangle"
  | "line"
  | "arrow"
  | "ellipse"
  | "polygon"
  | "star";

export type CanvasShapeNode = CanvasNodeBase & {
  type: "shape";
  shape: CanvasShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
};

export type CanvasBrushPoint = {
  x: number;
  y: number;
};

export type CanvasBrushNode = CanvasNodeBase & {
  type: "brush";
  points: CanvasBrushPoint[];
  stroke: string;
  strokeWidth: number;
};

export type CanvasNode =
  | CanvasImageNode
  | CanvasTextNode
  | CanvasShapeNode
  | CanvasBrushNode;
```

然后修改：

```ts
export type CanvasDocument = {
  ...
  nodes: CanvasNode[];
  ...
};
```

### 5.2 Patch 类型

当前 `onUpdateNode` 使用 `Partial<CanvasImageNode>`。需要改成能处理所有节点：

```ts
export type CanvasNodePatch = Partial<CanvasNodeBase> &
  Partial<CanvasTextNode> &
  Partial<CanvasShapeNode> &
  Partial<CanvasBrushNode>;
```

或在组件 props 中直接使用：

```ts
patch: Partial<CanvasNode>
```

更推荐定义 `CanvasNodePatch`，避免 union patch 类型过窄导致 TS 难用。

### 5.3 类型守卫

新增 helper，可放在 `src/features/generation/types.ts` 或新文件 `src/components/canvas/canvas-node-utils.ts`：

```ts
export function isCanvasImageNode(node: CanvasNode): node is CanvasImageNode {
  return node.type === "image";
}

export function isCanvasTextNode(node: CanvasNode): node is CanvasTextNode {
  return node.type === "text";
}

export function isCanvasShapeNode(node: CanvasNode): node is CanvasShapeNode {
  return node.type === "shape";
}

export function isCanvasBrushNode(node: CanvasNode): node is CanvasBrushNode {
  return node.type === "brush";
}
```

## 六、选中图片尺寸 badge

### 6.1 新增组件

新增文件：

```text
src/components/canvas/CanvasSelectionSizeBadge.tsx
```

组件 props：

```ts
type CanvasSelectionSizeBadgeProps = {
  nodeWidth: number;
  nodeHeight: number;
  assetWidth?: number;
  assetHeight?: number;
  zoom: number;
};
```

显示规则：

- 优先显示图片原始像素尺寸：`assetWidth × assetHeight`。
- 如果 asset 尺寸缺失，回退到当前画布节点尺寸：`nodeWidth × nodeHeight`。
- `title` 中展示更详细信息：
  - 原图：`assetWidth × assetHeight`
  - 画布显示：`nodeWidth × nodeHeight`

示例：

```tsx
export function CanvasSelectionSizeBadge({
  nodeWidth,
  nodeHeight,
  assetWidth,
  assetHeight,
  zoom
}: CanvasSelectionSizeBadgeProps) {
  const visibleWidth = Math.round(assetWidth ?? nodeWidth);
  const visibleHeight = Math.round(assetHeight ?? nodeHeight);
  const displayWidth = Math.round(nodeWidth);
  const displayHeight = Math.round(nodeHeight);
  const scale = 1 / Math.max(zoom, 0.4);

  return (
    <div
      className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 rounded-md bg-blue-500 px-2.5 py-1 text-sm font-semibold leading-none text-white shadow-sm"
      style={{
        top: nodeHeight + 12,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "top center"
      }}
      title={`原图 ${visibleWidth} × ${visibleHeight}，画布显示 ${displayWidth} × ${displayHeight}`}
    >
      {visibleWidth} × {visibleHeight}
    </div>
  );
}
```

### 6.2 接入 CanvasImageNode

文件：

```text
src/components/canvas/CanvasImageNode.tsx
```

在 selected 状态下，缩放框之后渲染：

```tsx
{selected ? (
  <CanvasSelectionSizeBadge
    nodeWidth={node.width}
    nodeHeight={node.height}
    assetWidth={asset.width}
    assetHeight={asset.height}
    zoom={zoom}
  />
) : null}
```

注意：

- badge 需要放在节点容器内部，用 absolute 定位。
- 节点容器已经在 world layer 里，会随节点位置移动。
- badge 自己通过 `scale(1 / zoom)` 抵消画布缩放，保持屏幕尺寸稳定。
- 如果图片靠近画布底部，badge 可以超出节点容器，不要给节点容器加 `overflow-hidden`。

### 6.3 视觉要求

- 背景色：蓝色，建议 `bg-blue-500`。
- 文字：白色，半粗体。
- 圆角：`rounded-md`。
- 不要加大投影。
- 不要遮挡缩放点。
- 拖动/缩放时必须跟随图片。

## 七、底部画布工具栏

### 7.1 新增工具类型

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type CanvasTool =
  | "select"
  | "brush"
  | "text"
  | "shape";
```

形状使用已有：

```ts
export type CanvasShapeKind =
  | "rectangle"
  | "line"
  | "arrow"
  | "ellipse"
  | "polygon"
  | "star";
```

### 7.2 新增组件

新增文件：

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
```

`CanvasBottomToolbar` props：

```ts
type CanvasBottomToolbarProps = {
  activeTool: CanvasTool;
  activeShape: CanvasShapeKind;
  shapeMenuOpen: boolean;
  onToolChange: (tool: CanvasTool) => void;
  onShapeChange: (shape: CanvasShapeKind) => void;
  onShapeMenuOpenChange: (open: boolean) => void;
  onImageVideoClick?: () => void;
};
```

使用 lucide icons：

```ts
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  ImagePlus,
  Minus,
  MousePointer2,
  PenLine,
  Square,
  Star,
  Triangle,
  Type
} from "lucide-react";
```

### 7.3 工具栏样式

工具栏放在 `CanvasViewport` 根容器内，和 world layer 同级：

```tsx
<CanvasBottomToolbar ... />
```

定位：

```tsx
<div className="pointer-events-auto absolute bottom-5 left-1/2 z-40 -translate-x-1/2">
  <div className="flex h-14 items-center gap-1 rounded-[18px] border border-zinc-200 bg-white px-3 shadow-[0_18px_50px_rgba(15,23,42,0.16)]">
    ...
  </div>
</div>
```

按钮：

- 尺寸：`h-10 w-10`
- icon：`h-5 w-5`
- active：蓝底白字，参考截图二。
- inactive：黑色 icon，hover 灰底。
- 形状按钮右侧可有独立 chevron 小按钮。

不要把工具栏放进 world layer，否则会被 pan/zoom 影响。

### 7.4 工具栏按钮

建议按钮顺序：

```text
Select | Brush | Text | Shape + Chevron
```

也可以按截图视觉把 `Shape` 放在 `Brush` 前面，但用户明确提到“画笔、文案、矩形功能”，不强制顺序。

每个按钮必须有：

```tsx
aria-label
title
type="button"
```

### 7.5 矩形/形状菜单样式

`CanvasShapeToolMenu` 参考截图三：

- 黑色浮层。
- 位于工具栏上方。
- 圆角。
- 每行一个形状。
- 当前形状左侧显示 check。
- 右侧显示快捷键。

菜单项：

```ts
const SHAPE_MENU_ITEMS = [
  { shape: "rectangle", label: "Rectangle", shortcut: "R", icon: Square },
  { shape: "line", label: "Line", shortcut: "L", icon: Minus },
  { shape: "arrow", label: "Arrow", shortcut: "⇧L", icon: ArrowUpRight },
  { shape: "ellipse", label: "Ellipse", shortcut: "O", icon: Circle },
  { shape: "polygon", label: "Polygon", shortcut: "", icon: Triangle },
  { shape: "star", label: "Star", shortcut: "", icon: Star }
];
```

底部额外入口：

```ts
{ label: "Image/video...", shortcut: "⇧⌘K", icon: ImagePlus }
```

本阶段 `Image/video...` 可以只保留入口，点击后 toast 或 no-op，后续接入本地导入/素材库。

## 八、CanvasViewport 工具状态

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

新增状态：

```ts
const [activeTool, setActiveTool] = useState<CanvasTool>("select");
const [activeShape, setActiveShape] =
  useState<CanvasShapeKind>("rectangle");
const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
```

工具切换规则：

- 点击选择工具：`activeTool = "select"`。
- 点击画笔：`activeTool = "brush"`。
- 点击文案：`activeTool = "text"`。
- 点击矩形按钮：`activeTool = "shape"`，`activeShape` 保持当前选中形状。
- 从形状菜单选一个形状：`activeTool = "shape"`，更新 `activeShape`，关闭菜单。

键盘快捷键：

- `V`：选择工具。
- `B` 或 `P`：画笔。
- `T`：文案。
- `R`：矩形。
- `L`：线条。
- `Shift + L`：箭头。
- `O`：椭圆。
- `Escape`：关闭菜单；如果没有菜单，回到选择工具；如果选中节点，再清除选择。

注意：

- 输入框/textarea/contenteditable 中不要响应快捷键。
- 已有 Space pan 快捷键不能被破坏。

## 九、新增节点交互

### 9.1 world 坐标转换

在 `CanvasViewport.tsx` 增加 helper：

```ts
function getWorldPointFromClient(
  clientX: number,
  clientY: number,
  viewportElement: HTMLElement,
  viewport: CanvasViewportState
) {
  const rect = viewportElement.getBoundingClientRect();
  return {
    x: (clientX - rect.left - viewport.panX) / viewport.zoom,
    y: (clientY - rect.top - viewport.panY) / viewport.zoom
  };
}
```

所有创建工具都要用 world 坐标，不要用屏幕坐标直接写 node。

### 9.2 文案工具

交互：

- 选中文案工具。
- 点击画布空白处。
- 创建一个文字节点。
- 自动选中新节点。
- 工具可以保持 `text`，也可以创建后回到 `select`。推荐创建后回到 `select`，减少误触。

默认节点：

```ts
function createCanvasTextNode(x: number, y: number): CanvasTextNode {
  return {
    id: createCanvasNodeId("text"),
    type: "text",
    x,
    y,
    width: 180,
    height: 48,
    text: "输入文字",
    fontSize: 24,
    fontWeight: 500,
    color: "#18181b",
    align: "left"
  };
}
```

历史记录：

```ts
historyLabel: "添加文案"
```

本阶段最低要求是能创建和展示文字。编辑文字可以先用双击弹出简单 input，或后续单独文档完善。

### 9.3 形状工具

交互：

- 选中矩形/其他形状。
- 在画布空白处拖拽创建形状。
- 拖拽时展示 draft shape。
- pointer up 后写入 `CanvasDocument.nodes`。
- 如果用户只是点击，没有明显拖拽，创建默认尺寸：
  - rectangle：`160 × 100`
  - line/arrow：`180 × 2`
  - ellipse：`140 × 100`
  - polygon/star：`120 × 120`

默认样式：

```ts
fill: "transparent"
stroke: "#18181b"
strokeWidth: 2
```

矩形可使用轻微圆角，但不要做卡片投影。

历史记录：

```ts
historyLabel: getAddShapeHistoryLabel(activeShape)
```

示例：

```ts
const SHAPE_HISTORY_LABELS = {
  rectangle: "添加矩形",
  line: "添加线条",
  arrow: "添加箭头",
  ellipse: "添加椭圆",
  polygon: "添加多边形",
  star: "添加星形"
} satisfies Record<CanvasShapeKind, string>;
```

### 9.4 画笔工具

交互：

- 选中画笔。
- 按住鼠标左键拖动。
- 收集 world points。
- pointer up 后创建 `CanvasBrushNode`。
- 不要每移动一帧都写入 document，避免历史和 autosave 爆炸。

节点：

```ts
function createCanvasBrushNode(points: CanvasBrushPoint[]): CanvasBrushNode {
  const bounds = getBrushBounds(points);
  return {
    id: createCanvasNodeId("brush"),
    type: "brush",
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    points: points.map((point) => ({
      x: point.x - bounds.x,
      y: point.y - bounds.y
    })),
    stroke: "#18181b",
    strokeWidth: 3
  };
}
```

历史记录：

```ts
historyLabel: "画笔标注"
```

性能要求：

- points 可以做简单抽样，例如移动距离小于 2px 的点不记录。
- 创建前至少需要 2 个点。
- draft 画笔只存在 local state/ref，不进入 document。

## 十、节点渲染组件

新增文件：

```text
src/components/canvas/CanvasTextNode.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasBrushNode.tsx
```

### 10.1 CanvasViewport 渲染 switch

当前：

```tsx
{document.nodes.map((node) => (
  <CanvasImageNode ... />
))}
```

改为：

```tsx
{document.nodes.map((node) => {
  if (node.type === "image") {
    return <CanvasImageNode ... />;
  }

  if (node.type === "text") {
    return <CanvasTextNode ... />;
  }

  if (node.type === "shape") {
    return <CanvasShapeNode ... />;
  }

  if (node.type === "brush") {
    return <CanvasBrushNode ... />;
  }

  return null;
})}
```

### 10.2 CanvasShapeNode

使用 SVG 渲染形状，确保 line/arrow/polygon/star 好处理。

矩形：

```tsx
<rect
  x={strokeWidth / 2}
  y={strokeWidth / 2}
  width={node.width - strokeWidth}
  height={node.height - strokeWidth}
  fill={node.fill}
  stroke={node.stroke}
  strokeWidth={node.strokeWidth}
  rx={6}
/>
```

线条：

```tsx
<line
  x1={0}
  y1={node.height / 2}
  x2={node.width}
  y2={node.height / 2}
  stroke={node.stroke}
  strokeWidth={node.strokeWidth}
/>
```

箭头：

- 用 `<line>` + `<polygon>` arrow head。
- 或使用 `<marker>`，但要保证 marker id 唯一。

椭圆：

```tsx
<ellipse
  cx={node.width / 2}
  cy={node.height / 2}
  rx={Math.max(0, node.width / 2 - node.strokeWidth)}
  ry={Math.max(0, node.height / 2 - node.strokeWidth)}
  ...
/>
```

Polygon/Star：

- 通过 helper 计算 points。
- 不要手写复杂 SVG path 字符串在组件内，可抽 helper。

### 10.3 CanvasTextNode

最小实现：

```tsx
<div
  className="absolute"
  style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
>
  <button ...>
    <div
      className="h-full w-full whitespace-pre-wrap"
      style={{
        color: node.color,
        fontSize: node.fontSize,
        fontWeight: node.fontWeight,
        textAlign: node.align
      }}
    >
      {node.text}
    </div>
  </button>
</div>
```

本阶段如果要支持编辑：

- 双击文字节点进入编辑态。
- 使用 `<textarea>` 覆盖节点。
- 编辑完成后写入 historyLabel `编辑文案`。

如果时间不够，先做创建和显示，编辑功能下一版补。文档验收以创建可见为 P0。

### 10.4 CanvasBrushNode

用 SVG path：

```tsx
<path
  d={pointsToSvgPath(node.points)}
  fill="none"
  stroke={node.stroke}
  strokeWidth={node.strokeWidth}
  strokeLinecap="round"
  strokeLinejoin="round"
/>
```

节点 bounds 要加 stroke padding，避免笔画被裁切。

## 十一、选择、拖拽、缩放的泛化

当前 `dragging-node`、`resizing-node` 假设 node 是图片。需要泛化为所有有 bounds 的节点。

### 11.1 onUpdateNode 类型

文件：

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
```

把：

```ts
patch: Partial<CanvasImageNode>
```

改为：

```ts
patch: CanvasNodePatch
```

`updateNode`：

```ts
nodes: currentDocument.nodes.map((node) =>
  node.id === nodeId ? { ...node, ...patch } as CanvasNode : node
)
```

### 11.2 节点移动

所有节点都支持拖动移动：

- image
- text
- shape
- brush

拖动历史 label：

```ts
historyLabel: getMoveNodeHistoryLabel(node)
```

可以先统一用：

```text
移动元素
```

但现有图片移动文案是 `移动图片`。建议：

```ts
image: "移动图片"
text: "移动文案"
shape: "移动形状"
brush: "移动画笔"
```

### 11.3 节点缩放

本阶段必须保持图片缩放不退化。

建议：

- image：保留 8 个控制点。
- shape：支持 8 个控制点。
- text：支持右下角或 8 个控制点均可，最低支持 8 个。
- brush：可以只支持移动，不支持缩放。若不支持缩放，选中时不显示 resize handles。

如果要快速实现，可以先让 `CanvasImageNode` 保持独立 resize，形状/文字只支持选择和移动。后续再做统一 resize。

## 十二、历史记录和保存

### 12.1 添加节点进入历史

新增节点时不要走 `onUpdateNode`，而是直接 `onDocumentChange`：

```ts
onDocumentChange(
  (currentDocument) => ({
    ...currentDocument,
    nodes: [...currentDocument.nodes, nextNode],
    selectedNodeId: nextNode.id,
    updatedAt: new Date().toISOString()
  }),
  {
    history: "record",
    historyLabel: "添加矩形"
  }
);
```

### 12.2 工具切换不进入历史

`activeTool`、`activeShape` 是纯 UI state，不写入 `CanvasDocument`。

### 12.3 Draft 不进入历史

形状拖拽中和画笔绘制中，只用 local state/ref 展示 draft，pointer up 后一次性提交。

### 12.4 持久化兼容

文件：

```text
src/components/canvas/canvas-document-utils.ts
```

需要检查和更新：

- `toProjectCanvasSnapshot`
- `fromProjectCanvasSnapshot`
- `sanitizeHistoryDocument`
- `isCanvasDocumentLike`
- `getCanvasHistoryComparableState`（目前在 `App.tsx`）

这些地方都不能再假设 nodes 全是图片。

`sanitizeHistoryDocument`：

```ts
nodes: Array.isArray(document.nodes)
  ? document.nodes.filter(isCanvasNodeLike)
  : []
```

`isCanvasNodeLike` 至少要兼容旧图片节点：

```ts
function isCanvasNodeLike(node: unknown): node is CanvasNode {
  if (!node || typeof node !== "object") {
    return false;
  }

  const candidate = node as Partial<CanvasNode>;
  if (candidate.type === "image") {
    return typeof candidate.id === "string" && typeof candidate.assetId === "string";
  }

  if (candidate.type === "text") {
    return typeof candidate.id === "string" && typeof candidate.text === "string";
  }

  if (candidate.type === "shape") {
    return typeof candidate.id === "string" && typeof candidate.shape === "string";
  }

  if (candidate.type === "brush") {
    return typeof candidate.id === "string" && Array.isArray(candidate.points);
  }

  return false;
}
```

`getCanvasHistoryComparableState` 要纳入不同节点的关键字段，否则新增文字/形状后历史可能判断不出变化：

```ts
nodes: document.nodes.map((node) => {
  if (node.type === "image") {
    return { ...bounds, type: node.type, assetId: node.assetId };
  }
  if (node.type === "text") {
    return { ...bounds, type: node.type, text: node.text, fontSize: node.fontSize, color: node.color };
  }
  if (node.type === "shape") {
    return { ...bounds, type: node.type, shape: node.shape, fill: node.fill, stroke: node.stroke, strokeWidth: node.strokeWidth };
  }
  return { ...bounds, type: node.type, points: node.points, stroke: node.stroke, strokeWidth: node.strokeWidth };
})
```

## 十三、CanvasViewport 交互分流

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

### 13.1 扩展 CanvasInteraction

新增：

```ts
| {
    type: "drawing-shape";
    pointerId: number;
    captureElement: HTMLElement | null;
    shape: CanvasShapeKind;
    startWorldX: number;
    startWorldY: number;
    currentWorldX: number;
    currentWorldY: number;
  }
| {
    type: "drawing-brush";
    pointerId: number;
    captureElement: HTMLElement | null;
    points: CanvasBrushPoint[];
  }
```

### 13.2 handleViewportPointerDown 分流

当前空白点击会取消选择。需要改成：

```ts
if (event.button !== 0) return;

if (activeTool === "text" && event.target === event.currentTarget) {
  createTextNodeAtPointer(event);
  return;
}

if (activeTool === "shape" && event.target === event.currentTarget) {
  beginDrawingShape(event);
  return;
}

if (activeTool === "brush" && event.target === event.currentTarget) {
  beginDrawingBrush(event);
  return;
}

if (activeTool === "select" && event.target === event.currentTarget) {
  selectNode(null);
}
```

注意：

- space pan 优先级高于工具。
- 中键 pan 优先级高于工具。
- 非左键不触发绘制。

### 13.3 绘制时 pointer move

在 `handleInteractionPointerMove` 中增加：

```ts
if (interaction.type === "drawing-shape") {
  updateDraftShape(event);
  return;
}

if (interaction.type === "drawing-brush") {
  appendBrushPoint(event);
  return;
}
```

### 13.4 pointer up commit

在 `endInteraction` 里：

- 如果 `drawing-shape`：创建 shape node，写入 document。
- 如果 `drawing-brush`：points 足够时创建 brush node，写入 document。
- 清除 draft。

不要把绘制中的每次移动写入 `onDocumentChange`。

## 十四、工具栏外部点击和菜单关闭

形状菜单：

- 点击菜单外关闭。
- 点击 Escape 关闭。
- 点击形状项后关闭。
- 切换到其他工具时关闭。

可以复用现有 `useOutsideInteraction`，或者在 `CanvasBottomToolbar` 内使用 refs。

注意：

- 工具栏在 `CanvasViewport` 内，点击工具栏不能触发画布 pointer down。
- 工具栏容器要阻止 pointer down 冒泡：

```tsx
onPointerDown={(event) => event.stopPropagation()}
```

## 十五、Image/video 入口

截图三有 `Image/video...`。本阶段需要保留入口，但可以不实现完整导入。

推荐行为：

- 点击后触发 `onImageVideoClick`。
- 如果暂不实现，显示 toast：`Image/video 导入将在后续版本开放。`
- 或打开已有本地导入/素材库入口，如果当前项目已有可复用逻辑。

不要让入口点击无反应。

## 十六、验收清单

### 16.1 尺寸 badge

- 打开项目画布。
- 点击一张图片。
- 图片下方出现蓝色尺寸 badge。
- badge 文案类似 `1080 × 1442`。
- 拖动图片，badge 跟随图片。
- 缩放画布，badge 视觉大小保持稳定。
- 缩放图片，badge 仍位于图片下方。
- 点击空白区域取消选择，badge 消失。

### 16.2 底部工具栏

- 画布底部居中出现工具栏。
- 工具栏不随画布 pan/zoom 移动。
- 点击画笔、文案、矩形按钮有明确选中态。
- 点击矩形旁展开区域，出现黑色形状菜单。
- 点击菜单外或 Escape，菜单关闭。
- 选择 Rectangle/Line/Arrow/Ellipse/Polygon/Star 后，active shape 更新。

### 16.3 文案工具

- 选择文案工具。
- 点击画布空白处。
- 出现文字节点。
- 文字节点被选中。
- 历史记录新增 `添加文案`。
- 刷新/重新打开项目后文字仍存在。

### 16.4 形状工具

- 选择矩形。
- 在画布拖拽。
- 出现矩形节点。
- 历史记录新增 `添加矩形`。
- 选择 Line/Arrow/Ellipse/Polygon/Star 分别能创建对应图形。
- 刷新/重新打开项目后形状仍存在。

### 16.5 画笔工具

- 选择画笔。
- 在画布拖动绘制。
- 松开后出现画笔笔迹。
- 历史记录新增 `画笔标注`。
- 刷新/重新打开项目后笔迹仍存在。

### 16.6 现有能力不回退

- 图片仍能选中、拖动、缩放。
- 中键 pan 仍可用。
- 滚轮上下平移画布仍可用。
- meta/ctrl + 滚轮缩放仍可用。
- 历史记录弹窗仍能回退到新增工具前后的状态。
- 右侧生成对话仍能正常选择图片作为参考。

## 十七、建议实现顺序

1. 先做尺寸 badge：
   - 新增 `CanvasSelectionSizeBadge`。
   - 接入 `CanvasImageNode`。
   - 验证缩放稳定。
2. 再做工具栏 UI：
   - 新增 `CanvasBottomToolbar`。
   - 新增 `CanvasShapeToolMenu`。
   - 只切换工具 state，不创建节点。
3. 改数据模型：
   - `CanvasDocument.nodes` 改 union。
   - 更新序列化/历史兼容。
4. 实现文案节点。
5. 实现形状节点和形状创建。
6. 实现画笔节点和画笔创建。
7. 泛化移动/缩放，保证图片不回退。
8. 跑检查和手动验收。

## 十八、React 性能与工程要求

按项目规范和 `vercel-react-best-practices`：

1. 不要在组件函数体内定义子组件。
2. 绘制过程中的高频 points、draft shape 用 ref 或局部 state 节制更新，不要每个 pointermove 写入 document。
3. 拖拽/绘制过程继续使用 requestAnimationFrame 合批。
4. 工具切换是 UI state，不要写入 localStorage。
5. 能在 render 阶段派生的内容不要用 effect 同步。
6. 形状菜单数组可放模块顶层，避免每次 render 重建。
7. 不新增依赖，继续使用 lucide-react、Tailwind、现有 `cn` helper。
8. 图片尺寸 badge、工具栏、菜单都要有稳定尺寸，避免布局跳动。

## 十九、建议运行命令

先运行：

```bash
npm run typecheck
npm run lint
```

如果类型改动影响范围较大，继续运行：

```bash
npm run build
```

视觉验证：

```bash
npm run dev
```

如果需要桌面壳完整验证：

```bash
npm run tauri:dev
```

## 二十、完成后的交付说明模板

完成后给用户的说明建议包含：

```text
已补齐无边画布工具能力：

- 选中图片后会在图片下方显示蓝色尺寸标注，缩放画布时尺寸标注保持可读。
- 画布底部新增工具栏，支持选择、画笔、文案、矩形/形状工具。
- 矩形工具可展开形状菜单，包含 Rectangle、Line、Arrow、Ellipse、Polygon、Star 和 Image/video 入口。
- 文案、形状、画笔都会写入项目并进入历史记录，重新打开项目仍可查看。

验证：已运行 npm run typecheck / npm run lint，并手动验证画布选择、绘制、历史记录和持久化。
```

