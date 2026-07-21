# Image2 v1.4.42 画布记号工具与 AI 精准定位 Grounding 开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次新增画布“记号”功能：在底部工具栏的文本功能旁边增加记号工具，支持 `Command + 鼠标左键` 快速投放记号。记号用于标记图片上的精确位置，用户在 AI 对话或融图指令中提到“记号 1 / 记号 2 / 记号 XXX”时，系统必须把它解析为图片上的具体坐标，让 AI 能识别并按该位置执行编辑或融合。

## 一、用户需求

### 1.1 新增记号工具

用户希望在画布底部工具栏中，文本工具旁边新增一个“记号”工具。

正确位置：

```text
选择工具 / 画笔 / 文本 / 记号 / 形状
```

记号不是普通文字，也不是画笔点。它是一个专门用于“精准定位”的画布对象。

### 1.2 快捷投放方式

用户要求快捷键：

```text
Command + 鼠标左键
```

正确行为：

- 在画布任意工具状态下，按住 `Command` 并左键点击画布或图片，可以快速放置一个记号。
- 快捷投放不应该切换当前工具。
- 快捷投放不应该触发图片拖拽、框选、文本创建、画笔绘制或形状绘制。
- Windows / Linux 可用 `Ctrl + 鼠标左键` 作为等价 fallback，但 macOS 以 `Command` 为准。

### 1.3 记号用于图片精准定位

用户可以在图片上点击放置记号，例如：

```text
记号 1 放在人物的手上
记号 2 放在鞋子上
记号 3 放在目标背景里的地面位置
```

后续对话中用户可以说：

```text
把记号 1 这里改成红色
把记号 2 的鞋子放到记号 3 的位置
把图一记号 1 的物体融合到图二记号 2
记号 4 这里去掉
```

系统必须理解：

```text
“记号 1”不是文字内容，而是画布中某个 marker 节点。
“这里 / 这个位置 / 这个物体”指 marker 落在图片上的具体坐标。
```

### 1.4 记号必须能被 AI 对话识别

记号的核心价值不是视觉展示，而是 AI grounding。

AI 请求必须携带：

- 记号 label，例如 `记号 1`。
- 记号所在画布坐标。
- 如果记号落在图片上，携带对应图片 node id。
- 如果记号落在图片上，携带图片内相对坐标 `0..1`。
- 如果可获得图片资产尺寸，携带图片像素坐标。
- 对多图融合，携带 source marker 和 target marker 的对应关系。

最终生成图片中默认不能出现记号本身，除非用户明确要求“把记号画出来”。

## 二、当前代码定位

主要文件：

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasMarkerNode.tsx
src/components/canvas/canvas-node-utils.ts
src/components/canvas/canvas-clipboard-utils.ts
src/components/canvas/CanvasHistoryPreview.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/features/generation/types.ts
src/features/generation/canvas-instruction-context.ts
src/app/App.tsx
```

当前相关现状：

- `CanvasTool` 当前是：

```ts
export type CanvasTool = "select" | "brush" | "text" | "shape";
```

- 底部工具栏当前顺序为：选择、画笔、文案、形状。
- `CanvasViewport` 中 `handleBlankCanvasPointerDown()` 已处理 text / shape / brush / select。
- `CanvasViewport` 快捷键中已有 `V`、`B/P`、`T`、`R/L/O/S` 等工具切换。
- `CanvasAnnotationContext` 当前支持 `textNotes`、`arrows`、`brushMarks`。
- `CanvasSelectionContext` 当前支持多选图片、文字、箭头、画笔，但没有 marker。
- `createAnnotatedImageReferenceDataUrl()` 会把画笔、箭头、文字画进 AI 参考图，但没有 marker。

## 三、核心原则

### 3.1 记号是定位节点，不是装饰节点

记号必须保存结构化坐标，不能只渲染一个视觉点。

错误实现：

```text
只在 DOM 上画一个小圆点。
只把“记号 1”当成普通文本节点。
只把记号截图给 AI，但不传结构化坐标。
```

正确实现：

```text
记号是 CanvasNode 的一种，保存 label、画布坐标、关联图片、图片相对坐标。
```

### 3.2 记号落在图片上时要绑定图片

如果用户在图片内部放置记号，记号应该绑定这张图片。

正确行为：

```text
图片移动：记号跟随图片移动。
图片 resize：记号按图片相对坐标跟随缩放。
图片删除：记号变成孤立记号，或随图片一起删除，需按产品现有删除策略决定。
AI 对话：记号优先解释为该图片上的位置。
```

本次推荐：

```text
记号落在图片内时，保存 linkedImageNodeId + imageRelativePoint。
渲染和 AI 上下文优先根据 linkedImageNodeId + imageRelativePoint 反算当前 world 坐标。
如果关联图片不存在，再使用 marker 节点自己的 x/y 作为 fallback。
```

### 3.3 记号视觉不能污染最终生成图

记号用于告诉 AI 位置。

模型 prompt 中必须明确：

```text
Markers are visual instructions and coordinate anchors only.
Do not render marker labels, marker dots, outlines, UI, or annotation graphics in the final generated image unless explicitly requested.
```

### 3.4 用户文字优先，记号做 grounding

用户 prompt 是主指令，记号是精准定位辅助。

例如：

```text
把记号 1 这里的包改成黑色
```

系统不能只告诉模型“记号 1 坐标是 0.4, 0.6”，还要保留用户的编辑意图“包改成黑色”。

## 四、数据结构设计

### 4.1 新增 `CanvasMarkerNode`

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type CanvasMarkerNode = CanvasNodeBase & {
  type: "marker";
  label: string; // 默认：记号 1、记号 2
  markerIndex: number;
  color: string;
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number }; // 0..1
};
```

`CanvasNode` 扩展：

```ts
export type CanvasNode =
  | CanvasImageNode
  | CanvasTextNode
  | CanvasShapeNode
  | CanvasBrushNode
  | CanvasMarkerNode;
```

`CanvasNodePatch` 扩展：

```ts
export type CanvasNodePatch = Partial<CanvasNodeBase> &
  Partial<CanvasImageNode> &
  Partial<CanvasTextNode> &
  Partial<CanvasShapeNode> &
  Partial<CanvasBrushNode> &
  Partial<CanvasMarkerNode>;
```

`CanvasTool` 扩展：

```ts
export type CanvasTool = "select" | "brush" | "text" | "marker" | "shape";
```

### 4.2 坐标约定

对 marker 节点使用以下约定：

```text
node.x / node.y = 记号的画布世界坐标锚点，不是左上角。
node.width / node.height = 0 或最小 hit bounds 兼容值，不作为视觉尺寸来源。
linkedImageNodeId = 如果记号落在某张图片上，则保存该图片 id。
imageRelativePoint = 如果记号落在图片上，则保存相对坐标。
```

不要把 marker 当成常规矩形节点处理。需要新增专用 helper：

```ts
function getCanvasMarkerWorldPoint(
  marker: CanvasMarkerNode,
  nodesById: Map<string, CanvasNode>
): { x: number; y: number } {
  const linkedImage =
    marker.linkedImageNodeId && nodesById.get(marker.linkedImageNodeId);
  if (
    linkedImage?.type === "image" &&
    marker.imageRelativePoint
  ) {
    return {
      x: linkedImage.x + linkedImage.width * marker.imageRelativePoint.x,
      y: linkedImage.y + linkedImage.height * marker.imageRelativePoint.y
    };
  }

  return { x: marker.x, y: marker.y };
}
```

### 4.3 创建 marker helper

文件：

```text
src/components/canvas/canvas-node-utils.ts
```

新增：

```ts
export function isCanvasMarkerNode(node: CanvasNode): node is CanvasMarkerNode {
  return node.type === "marker";
}

export function createCanvasMarkerNode({
  x,
  y,
  markerIndex,
  linkedImageNodeId,
  imageRelativePoint
}: {
  x: number;
  y: number;
  markerIndex: number;
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number };
}): CanvasMarkerNode {
  return {
    id: createCanvasNodeId("marker"),
    type: "marker",
    x: Math.round(x),
    y: Math.round(y),
    width: 0,
    height: 0,
    label: `记号 ${markerIndex}`,
    markerIndex,
    color: "#f97316",
    linkedImageNodeId,
    imageRelativePoint
  };
}
```

### 4.4 marker 编号规则

创建新记号时：

```ts
const nextMarkerIndex =
  Math.max(0, ...nodes.filter(isCanvasMarkerNode).map((node) => node.markerIndex)) + 1;
```

规则：

- 默认 label 是 `记号 1`、`记号 2`、`记号 3`。
- 删除 `记号 2` 后，新建记号可以继续用 `记号 4`，不强制复用旧号。
- 不允许同一画布中存在两个相同 label。
- 本版本可以暂不做重命名；如果实现重命名，必须保证 label 唯一。

## 五、工具栏与快捷操作

### 5.1 底部工具栏新增按钮

文件：

```text
src/components/canvas/CanvasBottomToolbar.tsx
```

在文本按钮后面新增记号按钮。

推荐图标：

```ts
import { MapPin } from "lucide-react";
```

按钮：

```tsx
<ToolbarButton
  active={activeTool === "marker"}
  label="记号"
  onClick={() => onToolChange("marker")}
>
  <MapPin className="h-5 w-5" aria-hidden="true" />
</ToolbarButton>
```

要求：

- 按钮大小与文本、画笔、选择工具一致。
- hover / title / aria-label 都叫 `记号`。
- 位置必须在文本工具旁边。

### 5.2 marker 工具点击行为

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

`handleBlankCanvasPointerDown()` 中新增：

```ts
if (activeTool === "marker") {
  event.preventDefault();
  placeCanvasMarkerFromPointer(event);
  return;
}
```

marker 工具行为：

- 点击图片内部：创建绑定图片的 marker。
- 点击空白画布：创建未绑定图片的 marker。
- 点击后保持 `activeTool === "marker"`，方便用户连续打多个记号。
- 按 `Escape` 返回选择工具。

### 5.3 `Command + 鼠标左键` 快捷投放

在 pointer down 的最早阶段处理。

推荐入口：

```text
CanvasViewport.handleViewportPointerDown()
CanvasViewport.handleWorldPointerDown()
CanvasViewport.handleNodePointerDown()
```

要求：

```ts
function isMarkerShortcut(event: React.PointerEvent | React.MouseEvent) {
  return event.button === 0 && (event.metaKey || event.ctrlKey) && !event.altKey;
}
```

规则：

- 如果 `isMarkerShortcut(event)` 为 true，优先创建 marker。
- 创建 marker 后 `preventDefault()` + `stopPropagation()`。
- 不进入图片拖拽。
- 不进入 marquee select。
- 不进入 text / brush / shape 绘制。
- 不切换当前工具。
- 如果点击在已有 marker 上，优先选中 marker，不要叠放新 marker。

注意：

```text
macOS 下只需要保证 Command + 左键。
Ctrl + 左键作为跨平台 fallback，但不要破坏 macOS 的 Command 行为。
```

## 六、marker 命中与绑定图片

### 6.1 查找点击位置下的图片

新增 helper：

```ts
function findTopImageAtWorldPoint(
  nodes: CanvasNode[],
  point: { x: number; y: number }
): CanvasImageNode | null
```

规则：

- 只匹配 `type === "image"`。
- 点在图片 bounds 内才算命中。
- 多张图片重叠时选择视觉最上层的图片，即 `document.nodes` 中后出现或 z-index 更高的图片。

### 6.2 计算图片相对坐标

```ts
function getImageRelativePoint(
  imageNode: CanvasImageNode,
  point: { x: number; y: number }
) {
  return {
    x: clamp01((point.x - imageNode.x) / Math.max(imageNode.width, 1)),
    y: clamp01((point.y - imageNode.y) / Math.max(imageNode.height, 1))
  };
}
```

如果图片未来支持 rotation，需要再升级为 inverse transform。本版本可以按当前无 rotation 的 image bounds 处理。

### 6.3 marker 跟随图片移动和缩放

渲染 marker 时：

- 如果 `linkedImageNodeId` 存在且图片仍存在，使用 `imageRelativePoint` 计算显示位置。
- 如果图片不存在，使用 marker 自己的 `x/y`。

拖拽 marker 时：

- 拖拽结束后重新判断 marker 当前是否落在某张图片上。
- 如果落在图片上，更新 `linkedImageNodeId` 和 `imageRelativePoint`。
- 如果拖到空白区域，清空 `linkedImageNodeId` 和 `imageRelativePoint`，保存新的 `x/y`。

图片移动 / resize 时：

- 不需要同步改所有 marker 的 `x/y`。
- marker 的实际显示位置通过 `linkedImageNodeId + imageRelativePoint` 派生。
- 保存文档时仍保留 marker 的 fallback `x/y`，可在图片丢失时使用。

## 七、marker 视觉组件

### 7.1 新增 `CanvasMarkerNode`

文件：

```text
src/components/canvas/CanvasMarkerNode.tsx
```

职责：

- 渲染 marker 点和 label。
- 支持选中态。
- 支持拖拽选中。
- 支持固定屏幕尺寸显示。

推荐视觉：

```text
圆点直径：10px
外圈：24px
label：记号 1
label 字号：12px
label 背景：白色
label 边框：zinc-200
marker 颜色：orange-500 或项目内强调色
```

注意：

- marker 是定位工具，视觉应清晰但不能像大卡片。
- 不要遮挡图片太多。
- label 必须能读清楚。
- 选中态可以使用蓝色 ring 或小型边框。

### 7.2 固定屏幕尺寸

marker 的坐标在 world layer，但视觉尺寸应尽量固定屏幕像素，避免 zoom 后变成巨大或小到看不见。

做法之一：

```tsx
const scale = 1 / Math.max(viewport.zoom, 0.001);

<div
  className="absolute"
  style={{
    left: worldPoint.x,
    top: worldPoint.y,
    transform: `translate(-50%, -50%) scale(${scale})`,
    transformOrigin: "center"
  }}
>
  ...
</div>
```

也可以复用 v1.4.38 的 screen overlay 思路，但必须保证：

```text
marker 是持久画布节点。
AI annotated screenshot 能画出 marker。
marker 参与选中、拖拽、删除、历史。
```

### 7.3 marker 层级

marker 是标注定位，应显示在图片上方。

层级要求：

```text
图片 < 形状 < 文字/画笔/箭头/marker < 选中框和工具栏
```

不要让选中的图片本体盖住 marker。

## 八、选中、拖拽、删除、历史

### 8.1 选中

marker 可以被选中。

要求：

- 点击 marker：选中 marker。
- `Shift + 点击` 可加入多选，保持现有多选逻辑。
- 框选时 marker 可被框选。
- 选中 marker 时右侧对话应知道当前上下文包含 marker。

### 8.2 拖拽

marker 可拖拽移动。

拖拽命中区域建议：

```text
视觉点：24px
命中区域：32px 或 36px
```

拖拽后要重新绑定图片：

```text
落在图片内：绑定该图片。
落在空白：取消图片绑定。
```

### 8.3 删除

marker 选中后：

- `Backspace` 删除。
- `Delete` 删除。
- 多选删除时一起删除。

删除要写入 history：

```text
删除记号
```

### 8.4 创建历史

创建 marker 时记录：

```text
添加记号
```

拖拽 marker 时记录：

```text
移动记号
```

### 8.5 复制粘贴

如果项目已有画布节点复制粘贴：

- marker 应包含在 canvas clipboard payload 中。
- 粘贴 marker 时应生成新 id。
- markerIndex / label 需要重新分配，避免重复 label。
- 如果 marker 原本绑定的图片也被一起复制，则可重新绑定到新图片。
- 如果只复制 marker，不复制图片，则变成未绑定 marker。

## 九、AI 上下文结构

### 9.1 新增 marker context 类型

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type CanvasMarkerContext = {
  nodeId: string;
  label: string;
  markerIndex: number;
  x: number;
  y: number;
  linkedImageNodeId?: string;
  imageTarget?: { x: number; y: number };
  imageRelativeTarget?: { x: number; y: number };
};
```

扩展：

```ts
export type CanvasAnnotationContext = {
  imageNodeId: string;
  screenshotPathOrUrl?: string;
  textNotes: ...;
  arrows: ...;
  brushMarks: ...;
  markers: CanvasMarkerContext[];
};

export type CanvasSelectionContext = {
  ...
  markers: CanvasMarkerContext[];
};
```

### 9.2 收集 marker 上下文

文件：

```text
src/features/generation/canvas-instruction-context.ts
```

需要在这些函数中加入 marker：

```text
collectCanvasSelectionContext()
collectCanvasAnnotationContext()
collectNearbyAnnotationNodes()
toCanvasAnnotationContextFromSelection()
summarizeCanvasSelection()
hasAnnotationContext()
createAnnotatedImageReferenceDataUrl()
```

规则：

- 如果 marker 被框选，必须加入 `selectionContext.markers`。
- 如果 marker 未被框选但落在选中图片上或附近，也应作为 nearby annotation 加入。
- 如果用户 prompt 明确提到 `记号 1`，即使 marker 不在框选中，也要尝试从当前画布查找同名 marker 并加入上下文。
- 如果 marker 绑定图片，输出该图片的相对坐标。
- 如果 marker 落在图片上但没有绑定，收集时可以根据当前位置推断关联图片并补充上下文。

### 9.3 marker 转图片像素坐标

新增 helper：

```ts
function toMarkerContext(
  marker: CanvasMarkerNode,
  imageNode?: CanvasImageNode,
  asset?: GeneratedImageAsset,
  nodesById?: Map<string, CanvasNode>
): CanvasMarkerContext
```

如果 marker 关联当前图片：

```ts
imageRelativeTarget = marker.imageRelativePoint;
imageTarget = asset
  ? {
      x: marker.imageRelativePoint.x * asset.width,
      y: marker.imageRelativePoint.y * asset.height
    }
  : {
      x: marker.imageRelativePoint.x * imageNode.width,
      y: marker.imageRelativePoint.y * imageNode.height
    };
```

如果 marker 未绑定图片，但它的 world point 在当前图片内，则计算相对坐标后加入。

### 9.4 AI 参考图中绘制 marker

`createAnnotatedImageReferenceDataUrl()` 当前会绘制 brush / arrow / text。

新增：

```text
drawAnnotatedMarker()
```

绘制要求：

- 在图片像素坐标处画一个小圆点 / 十字。
- 旁边画 label，例如 `记号 1`。
- 颜色醒目，例如 orange。
- 文字有白色描边，确保模型看得见。
- 不要过大遮挡目标区域。

推荐尺寸：

```text
dot radius: max(5px, minDimension * 0.008)
ring radius: max(12px, minDimension * 0.02)
font size: max(14px, minDimension * 0.025)
```

### 9.5 promptForModel 注入规则

构建模型 prompt 时必须加入类似内容：

```text
Canvas marker grounding:
- 记号 1 is on image node img-a at relative point (0.42, 0.63), pixel point (430, 645).
- 记号 2 is on image node img-b at relative point (0.20, 0.78), pixel point (205, 798).

When the user says "记号 1", use that exact point as the location anchor.
Markers are instructions only. Do not include marker dots, marker labels, UI, arrows, or annotation graphics in the final generated image unless explicitly requested.
```

如果是中文模型 prompt，可以写：

```text
用户在画布上放置了定位记号：
- 记号 1：位于目标图片相对坐标 (0.42, 0.63)，像素坐标 (430, 645)。
- 记号 2：位于素材图片相对坐标 (0.20, 0.78)，像素坐标 (205, 798)。

当用户提到“记号 1”时，必须理解为这个精确位置。记号只是定位辅助，不要把记号点、记号文字或 UI 画进最终结果。
```

## 十、对话解析与融图定位

### 10.1 识别 prompt 中的记号引用

新增解析：

```ts
const MARKER_REFERENCE_PATTERN =
  /(?:记号|标记|marker)\s*([A-Za-z0-9一二三四五六七八九十]+)/gi;
```

需要支持：

```text
记号1
记号 1
标记2
marker 3
记号A
```

解析结果要能匹配：

```text
marker.label === "记号 1"
marker.markerIndex === 1
marker.label normalized 后相等
```

### 10.2 单图编辑

用户输入：

```text
把记号 1 这里改成红色
记号 2 这里去掉
在记号 3 这里加一个按钮
```

系统行为：

- 找到 `记号 1 / 2 / 3`。
- 找到它绑定的图片。
- 将 marker 坐标放进 `canvasAnnotationContext.markers`。
- `resolveCanvasAnnotationIntent()` 根据 prompt 返回：
  - `edit_marked_area`
  - `erase_marked_area`
  - `add_object_to_marked_area`
- 如果是擦除且没有 brush mask，使用 marker point 生成一个小圆形默认 mask。

默认 marker mask 建议：

```text
radius = clamp(min(asset.width, asset.height) * 0.06, 24, 96)
```

注意：marker 是点，不是大区域。如果用户需要精确区域，仍应使用橡皮擦或画笔圈选。marker mask 只用于“这里去掉”这种点位型需求。

### 10.3 多图融合

用户输入：

```text
把图一记号 1 的包放到图二记号 2
把记号 1 的鞋子穿到记号 3 的脚上
将记号 4 附近的物体融合到记号 5 的位置
```

系统行为：

- 识别所有 marker 引用。
- 判断 source marker 和 target marker：
  - “把 X 放到 Y”中，动词前的 marker 通常是 source，动词后的 marker 通常是 target。
  - 如果 marker 绑定不同图片，source/target 更明确。
  - 如果只有 target marker，source 仍可由选中素材图片 / 文本语义推断。
- 写入 `CanvasFusionPlacement`：

```ts
type CanvasFusionPlacement = {
  ...
  sourceMarkerNodeId?: string;
  targetMarkerNodeId?: string;
  sourcePoint?: { x: number; y: number };
  sourceRelativePoint?: { x: number; y: number };
  targetPoint?: { x: number; y: number };
  targetRelativePoint?: { x: number; y: number };
};
```

如果暂时不扩展 `CanvasFusionPlacement` 类型，也必须把 marker 信息写进 `description` 和 `promptForModel`，不能丢失。

### 10.4 冲突和缺失处理

如果用户提到不存在的记号：

```text
找不到“记号 7”，请先在画布上放置该记号。
```

不要静默忽略。

如果同名 marker 存在多个：

```text
画布中有多个“记号 1”，请删除重复记号或重命名后再试。
```

如果 marker 没有绑定图片，且 prompt 需要图片编辑：

```text
“记号 1”没有落在图片上，请把记号放到要编辑的图片位置。
```

## 十一、右侧对话与上下文展示

### 11.1 输入区上下文 chip

当当前选中内容包含 marker 时，右侧输入区应显示简洁提示：

```text
已选择 2 个记号
```

如果同时框选图片：

```text
已框选 2 张图片、2 个记号
```

不要在输入框里堆完整坐标。

### 11.2 聊天记录展示

发送后，对话列表中要保存发送时的 marker 上下文。

展示示例：

```text
基于框选内容 · 2 张图片、2 个记号
```

如果用户 prompt 明确引用 marker，可以在任务卡里展示：

```text
定位：记号 1、记号 2
```

### 11.3 错误提示

marker 缺失、marker 未绑定图片、marker 引用冲突，属于前置校验错误，应保留输入草稿，不创建 generation record。

错误提示显示在 composer 的轻提示位置即可。

## 十二、持久化与兼容

### 12.1 文档读写兼容

`CanvasDocument.nodes` 中新增 `type: "marker"` 后，需要确认：

- 项目保存 / 读取不丢 marker。
- 历史记录序列化不丢 marker。
- 旧项目没有 marker 时不受影响。
- `isCanvasNodeLike()` 能识别 marker。

### 12.2 历史预览

文件：

```text
src/components/canvas/CanvasHistoryPreview.tsx
```

历史预览可以简化显示 marker：

- 小橙点。
- 不必完整显示 label。
- 不应导致预览布局报错。

### 12.3 剪贴板兼容

文件：

```text
src/components/canvas/canvas-clipboard-utils.ts
```

要求：

- marker 可被复制粘贴。
- 粘贴时重新生成 id。
- 粘贴时重新分配 label，避免重复。
- marker 数据校验需要包括 `label`、`markerIndex`、`color`。

## 十三、React 与性能要求

按 `.codex/skills/vercel-react-best-practices/SKILL.md`：

- 不要在 `CanvasViewport` 函数组件内部定义新的 React 子组件。
- `CanvasMarkerNode` 单独放文件。
- marker 可见坐标从 `nodes + marker` 在 render 期间推导，不要用 effect 同步派生 state。
- marker 命中查找使用 helper，必要时用 `Map` 建索引，避免在 pointer move 热路径反复全量复杂计算。
- `Command + 点击` 的处理放在事件处理函数中，不要用 effect 监听全局点击来创建 marker。
- 多个独立异步上下文收集任务可以并发，但本次 marker 坐标收集本身应是同步纯计算。
- 不新增第三方依赖，图标使用已有 lucide-react。

## 十四、建议修改步骤

### 14.1 类型与工具函数

修改：

```text
src/features/generation/types.ts
src/components/canvas/canvas-node-utils.ts
```

完成：

- 新增 `CanvasMarkerNode`。
- `CanvasNode` / `CanvasNodePatch` / `CanvasTool` 扩展 marker。
- 新增 `isCanvasMarkerNode()`。
- 新增 `createCanvasMarkerNode()`。
- 新增 marker 坐标、绑定图片、label 编号 helper。

### 14.2 画布 UI

修改：

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasMarkerNode.tsx
```

完成：

- 工具栏新增记号按钮。
- marker 工具点击创建 marker。
- `Command + 鼠标左键` 快捷创建 marker。
- marker 渲染、选中、拖拽、删除。
- marker 在图片上方显示。

### 14.3 上下文与 AI grounding

修改：

```text
src/features/generation/canvas-instruction-context.ts
src/components/canvas/CanvasGenerationSidebar.tsx
src/app/App.tsx
```

完成：

- `CanvasAnnotationContext` / `CanvasSelectionContext` 加 markers。
- 收集 selected / nearby / prompt-referenced markers。
- AI 参考图绘制 marker。
- 模型 prompt 注入 marker 坐标说明。
- 单图编辑和多图融合都能使用 marker。

### 14.4 对话展示与历史兼容

修改：

```text
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasHistoryPreview.tsx
src/components/canvas/canvas-clipboard-utils.ts
```

完成：

- summary 中显示 marker 数量。
- 历史预览不报错。
- 复制粘贴支持 marker。

## 十五、不可接受的实现

以下做法不能算完成：

- 只新增一个普通文字“记号 1”，没有结构化坐标。
- 只截图 marker 给 AI，不传相对坐标 / 像素坐标。
- marker 放在图片上后，图片移动时 marker 留在原地。
- `Command + 点击` 同时触发图片拖拽或框选。
- 用户说“记号 1”时，系统仍然只把 prompt 原文发给模型，不解析 marker。
- 融图时 marker 只显示在画布上，但 `CanvasFusionPlan` / `promptForModel` 丢失 marker 定位。
- 最终生成图片里默认画出记号点或“记号 1”文字。
- 多个同名 marker 静默选第一个。
- marker 不进入历史、保存或复制粘贴。

## 十六、验收清单

### 16.1 工具栏

- [ ] 底部工具栏文本按钮旁边出现“记号”按钮。
- [ ] 图标使用 lucide-react，不手写 SVG。
- [ ] 按钮 hover / title / aria-label 都是“记号”。
- [ ] 点击记号按钮后进入 marker 工具。
- [ ] `Escape` 可回到选择工具。

### 16.2 创建 marker

- [ ] marker 工具下点击图片，生成 `记号 1`。
- [ ] 再点击生成 `记号 2`。
- [ ] marker 工具下点击空白画布，也能生成未绑定 marker。
- [ ] `Command + 鼠标左键` 可在任意工具状态下快速生成 marker。
- [ ] 快捷生成 marker 后，当前工具不改变。
- [ ] 快捷生成 marker 不触发拖拽、框选、文本、画笔或形状。

### 16.3 marker 跟随图片

- [ ] marker 放在图片上后，移动图片，marker 跟随移动。
- [ ] resize 图片后，marker 仍保持在图片相同相对位置。
- [ ] marker 拖到另一张图片上后，重新绑定新图片。
- [ ] marker 拖到空白区域后，变成未绑定 marker。

### 16.4 选中与删除

- [ ] 点击 marker 可选中。
- [ ] marker 可拖拽。
- [ ] marker 可框选。
- [ ] `Backspace` / `Delete` 可删除 marker。
- [ ] 创建、移动、删除 marker 都进入 history。

### 16.5 AI 单图编辑

- [ ] 在图片上放置 `记号 1`，输入“把记号 1 这里改成红色”，请求中包含 marker 相对坐标。
- [ ] 输入“记号 1 这里去掉”，系统识别为 marked area edit / erase。
- [ ] 如果需要 mask，marker 生成小圆形默认 mask。
- [ ] 最终生成结果不包含 marker 点和 marker 文案。

### 16.6 AI 多图融合

- [ ] 在图一放 `记号 1`，图二放 `记号 2`。
- [ ] 输入“把图一记号 1 的物体放到图二记号 2”，系统能识别 source 和 target。
- [ ] `CanvasFusionPlan` 或 `promptForModel` 中包含两个 marker 的坐标。
- [ ] 模型 prompt 明确不要把 marker 画进最终图。

### 16.7 错误处理

- [ ] 用户提到不存在的 `记号 7` 时，提示找不到该记号。
- [ ] 同名 marker 冲突时，不静默选择第一个。
- [ ] marker 没有落在图片上但用户要求图片编辑时，提示用户把 marker 放到图片上。
- [ ] 前置校验失败时，输入草稿保留。

### 16.8 回归

- [ ] 文本工具仍能正常创建文本。
- [ ] 画笔、形状、框选、多选仍能正常工作。
- [ ] 图片拖拽和 resize 不受 `Command + 点击` 以外的操作影响。
- [ ] 历史预览能显示包含 marker 的画布。
- [ ] 保存项目后重开，marker 不丢失。
- [ ] 复制粘贴 marker 不产生重复 id 或重复 label。

## 十七、验证命令

完成实现后，先检查 `package.json` 中已有脚本，并使用项目现有包管理器。至少运行与本次相关的检查：

```text
pnpm typecheck
pnpm lint
pnpm build
```

如果项目使用 npm / bun / yarn，以 `package.json` 和 lockfile 为准。

涉及 Tauri 数据边界或构建时，再运行：

```text
cargo check
pnpm tauri:build
```

## 十八、交付说明

完成后请在回复中说明：

- 新增了哪些 marker 类型和组件。
- `Command + 鼠标左键` 的触发入口在哪里。
- marker 如何绑定图片并跟随移动 / resize。
- AI 请求中如何携带 marker 坐标。
- 融图时如何解析 source marker 和 target marker。
- 是否确认最终生成图不会默认包含 marker UI。
- 运行了哪些检查命令，以及结果。

