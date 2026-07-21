# Image2 v1.4.4 无边画布工具 Figma 级交互修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代只聚焦无边画布编辑工具的关键交互修复，尤其是箭头工具、画笔选中态、底部工具栏同步和工具模式保持。这几个点直接决定无边画布是否像真正的设计工具一样可用，不能再泛泛优化。

## 一、版本信息

- 建议版本号：`v1.4.4`
- 模块：无边画布 / 底部工具栏 / 形状工具 / 画笔工具
- 优先级：P0
- 当前日期：2026-06-01
- Figma 参考链接：`https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=153-2&p=f&t=Fsm3AAuxgPyopJf5-0`

## 二、本次问题不是“样式微调”

这次要修的是工具交互模型。当前无边画布的问题主要来自四个底层偏差：

1. 箭头/线条被当作“矩形盒子里的 shape”处理，而不是从起点到终点的 vector line。
2. 单击时 `createCanvasShapeNode` 会给箭头兜底默认尺寸，导致误生成箭头。
3. 画笔选中态复用了图片/矩形那种外框逻辑，导致自由线条外面出现大框。
4. 底部 shape 主按钮图标写死为矩形，和当前选中的 shape 子工具不同步。

本次修复必须让箭头工具接近 Figma 的使用感：按下确定起点，拖动时跟随鼠标实时变化长度和角度，松开后生成；选中后可以拖拽端点继续改变长度和方向。

## 三、当前代码定位

相关文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasBrushNode.tsx
src/components/canvas/canvas-node-utils.ts
src/features/generation/types.ts
src/app/App.tsx
```

当前观察到：

- `CanvasViewport.tsx` 里 `drawing-shape` 只保存 `startWorldX/startWorldY/currentWorldX/currentWorldY`，但最终统一调用 `createCanvasShapeNode`。
- `canvas-node-utils.ts` 中 `getShapeGeometry` 对 `line` 和 `arrow` 做了默认尺寸 fallback：
  - 拖动距离小于 8px 时，`arrow` 默认生成 `180 x 16` 的水平箭头。
  - 这正是“单击一次出现箭头”的根源。
- `CanvasShapeNode.tsx` 中 `ShapeSvg` 对 `line/arrow` 使用一个 bbox 内的 `<line>`，没有端点 handle，也没有真正的端点编辑状态。
- `CanvasShapeNode.tsx` 的箭头 marker 是填充三角形，不像 Figma 默认箭头的开放式箭头线尾。
- `CanvasBottomToolbar.tsx` 中 shape 主按钮永远渲染 `<Square />`，所以选中 `Arrow` 后底部仍显示矩形 icon。
- `CanvasBrushNode.tsx` 在 selected 时给 button 加了：

```text
rounded-md ring-1 ring-blue-500 ring-offset-2
```

这就是画笔线条外面出现大框的根源。

## 四、目标行为

### 4.1 箭头工具

选中箭头工具后：

1. 底部 shape 主按钮必须显示箭头 icon。
2. 鼠标按下的位置是箭头起点。
3. 鼠标拖动时箭头终点跟随鼠标，长度、角度实时变化。
4. 可以向任意方向拖动，箭头可以任意旋转。
5. 松开鼠标后生成箭头。
6. 拖动距离低于阈值时，不生成箭头，避免误触产生一堆默认箭头。
7. 松开后工具仍保持箭头模式，用户可以连续画多个箭头。
8. 按 `V` 或点击选择工具才回到选择模式。
9. 按 `Esc` 取消当前绘制，或退出到选择工具。
10. 按住 `Shift` 拖动时，角度吸附到 45 度增量。

### 4.2 线条工具

线条和箭头使用同一套 vector line 交互：

1. 鼠标按下确定起点。
2. 拖动终点实时跟随。
3. 松开后生成。
4. 小于阈值不生成。
5. `Shift` 吸附 45 度。

区别只在于 `line` 没有箭头尾端，`arrow` 有箭头尾端。

### 4.3 画笔工具

选中画笔线条后：

1. 不展示外面的大矩形选中框。
2. 允许线条本身变蓝表示选中。
3. 不展示 resize handles。
4. 允许通过拖拽线条本身移动整条画笔线。
5. 点击线条外部空白区域取消选中。

### 4.4 底部工具栏

当 shape 子工具变化时，底部 shape 主按钮要同步变化：

- `Rectangle`：显示矩形 icon。
- `Line`：显示线条 icon。
- `Arrow`：显示箭头 icon。
- `Ellipse`：显示圆形 icon。
- `Polygon`：显示多边形 icon。
- `Star`：显示星形 icon。

当前选中 `Arrow` 时，下方主按钮绝不能还显示矩形。

### 4.5 工具模式保持

选中某个工具后，工具状态应该稳定：

1. 选中 `Arrow` 后，连续拖拽可以连续画多个箭头。
2. 单击空白区域不应该生成默认箭头，也不应该自动切回选择模式。
3. 只有以下动作会退出当前工具：
   - 点击选择工具。
   - 按 `V`。
   - 按 `Esc`。
   - 进入文字输入等明确需要结束工具的场景。

## 五、数据模型修复方向

### 5.1 不建议大改 CanvasNode 联合类型

第一版不需要把 `line`/`arrow` 拆成新 node 类型，避免影响历史记录、保存、回收站和项目文档结构。

继续使用：

```ts
export type CanvasShapeNode = CanvasNodeBase & {
  type: "shape";
  shape: CanvasShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  points?: CanvasBrushPoint[];
};
```

但要明确约定：

- 当 `shape === "line"` 或 `shape === "arrow"` 时，`points` 必须包含两个点：
  - `points[0]`：线段起点，坐标为 node bbox 内局部坐标。
  - `points[1]`：线段终点，坐标为 node bbox 内局部坐标。
- `x/y/width/height` 只是包围盒，不能再用它决定线条方向。
- 渲染、命中、端点编辑都必须以 `points` 为准。

### 5.2 新增 helper

文件：

```text
src/components/canvas/canvas-node-utils.ts
```

新增：

```ts
const LINE_DRAW_THRESHOLD = 4;
const LINE_HIT_PADDING = 12;

export function isLineLikeShape(shape: CanvasShapeKind) {
  return shape === "line" || shape === "arrow";
}

export function createLineLikeShapeNode(args: {
  shape: "line" | "arrow";
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  shiftKey?: boolean;
}): CanvasShapeNode | null;

export function updateLineLikeEndpoint(args: {
  node: CanvasShapeNode;
  endpoint: "start" | "end";
  worldX: number;
  worldY: number;
  shiftKey?: boolean;
}): CanvasNodePatch;
```

规则：

- `createLineLikeShapeNode` 如果拖动距离 `< LINE_DRAW_THRESHOLD`，返回 `null`。
- `Shift` 约束角度到 45 度增量。
- bbox 只负责容纳线条和命中 padding。
- `points` 要保留准确的起点和终点局部坐标。

不要再让 `line/arrow` 走 `DEFAULT_SHAPE_SIZES` fallback。

## 六、箭头绘制流程

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

### 6.1 drawing-shape 状态补充

当前：

```ts
{
  type: "drawing-shape";
  shape: CanvasShapeKind;
  startWorldX: number;
  startWorldY: number;
  currentWorldX: number;
  currentWorldY: number;
}
```

建议补充：

```ts
hasMovedBeyondThreshold: boolean;
```

或在 commit 时用距离计算，不一定放进状态。

### 6.2 pointer down

当 `activeTool === "shape"` 且 `activeShape === "arrow"`：

1. 只记录起点，不立刻创建默认箭头。
2. 不立刻 `addCanvasNode`。
3. `setDraftShape(null)` 或创建一个长度为 0 的不可见 draft。

### 6.3 pointer move

当正在绘制 `arrow`：

1. 计算当前鼠标世界坐标。
2. 如果距离起点小于阈值，不展示 draft。
3. 距离超过阈值后，调用 `createLineLikeShapeNode` 生成 draft。
4. draft 必须从起点指向鼠标当前点。
5. 按住 `Shift` 时实时吸附角度。

### 6.4 pointer up

当结束绘制 `arrow`：

1. 如果距离小于阈值：
   - 清空 draft。
   - 不添加 node。
   - 不记录历史。
   - 保持 `activeTool === "shape"` 和 `activeShape === "arrow"`。
2. 如果距离足够：
   - 添加最终 arrow node。
   - 选中新 node。
   - 记录历史：`添加箭头`。
   - 保持 `activeTool === "shape"` 和 `activeShape === "arrow"`，方便连续画箭头。

不要在 `commitShapeInteraction` 里调用 `setActiveTool("select")`。

## 七、箭头渲染与命中

文件：

```text
src/components/canvas/CanvasShapeNode.tsx
```

### 7.1 使用 path 渲染线条

`line/arrow` 不要用 bbox 中心线兜底。必须使用 `points[0]` 和 `points[1]`：

```tsx
<path
  d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`}
  fill="none"
  stroke={stroke}
  strokeWidth={strokeWidth}
  strokeLinecap="round"
  markerEnd={shape === "arrow" ? `url(#${markerId})` : undefined}
/>
```

### 7.2 箭头尾端要接近 Figma

当前 filled triangle 不够像 Figma。改成开放式箭头：

```tsx
<marker
  id={markerId}
  markerWidth="12"
  markerHeight="12"
  refX="10"
  refY="6"
  orient="auto"
  markerUnits="strokeWidth"
>
  <path
    d="M 2 2 L 10 6 L 2 10"
    fill="none"
    stroke={stroke}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
</marker>
```

marker id 必须稳定唯一，不能只用宽高拼接。建议传入 `node.id`：

```ts
markerId={`canvas-arrow-${node.id}`}
```

避免多个箭头同尺寸时 marker 冲突，导致选中颜色或箭头样式错乱。

### 7.3 选中态

`line/arrow` 选中时：

1. 线条和箭头变蓝。
2. 不展示矩形选择框。
3. 起点和终点显示小圆点 handle。
4. 拖拽起点或终点可以改变方向和长度。

建议新增 props：

```ts
onLineEndpointPointerDown?: (
  node: CanvasShapeNodeType,
  endpoint: "start" | "end",
  event: React.PointerEvent<HTMLButtonElement>
) => void;
```

handle 样式：

```text
6px 蓝色圆点，白色描边，命中区域 14px。
```

### 7.4 命中区域

为了让细线容易点中，可以渲染一条透明 hit path：

```tsx
<path
  d={linePath}
  fill="none"
  stroke="transparent"
  strokeWidth={Math.max(12, strokeWidth + 10)}
  pointerEvents="stroke"
/>
```

真实 path 只负责视觉，透明 path 负责命中。不要让整块 bbox 都能被点中，否则用户点线条附近空白也会误选。

## 八、箭头端点编辑

文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/canvas-node-utils.ts
```

### 8.1 新增 interaction

在 `CanvasInteraction` 中新增：

```ts
| {
    type: "editing-line-endpoint";
    pointerId: number;
    captureElement: HTMLElement | null;
    nodeId: string;
    endpoint: "start" | "end";
    startWorldX: number;
    startWorldY: number;
    oppositeWorldX: number;
    oppositeWorldY: number;
    startZoom: number;
  }
```

### 8.2 pointer move

拖拽 endpoint 时：

1. 把鼠标 client 坐标转为 world 坐标。
2. 如果按住 `Shift`，以 opposite endpoint 为起点做 45 度吸附。
3. 调用 `updateLineLikeEndpoint` 生成 patch。
4. `queueNodePatch` 更新，保持流畅。

### 8.3 pointer up

结束 endpoint 编辑时：

1. 记录历史：`调整箭头` 或 `调整线条`。
2. 不切换工具。
3. 不丢失选中态。

## 九、画笔选中态修复

文件：

```text
src/components/canvas/CanvasBrushNode.tsx
```

删除 selected 时的外框 class：

```diff
- selected && "rounded-md ring-1 ring-blue-500 ring-offset-2",
```

选中态改为：

```tsx
stroke={selected ? "#2563eb" : node.stroke}
```

如果需要更好命中，也给画笔添加透明 hit path：

```tsx
<path
  d={pointsToSvgPath(node.points)}
  fill="none"
  stroke="transparent"
  strokeWidth={Math.max(12, node.strokeWidth + 10)}
  strokeLinecap="round"
  strokeLinejoin="round"
  pointerEvents="stroke"
/>
```

要求：

- 画笔选中后只看到线条变蓝。
- 不允许出现大矩形框。
- 不允许出现图片那种 resize handles。

## 十、底部工具栏图标同步

文件：

```text
src/components/canvas/CanvasBottomToolbar.tsx
```

当前 shape 主按钮写死：

```tsx
<Square className="h-5 w-5" />
```

改成：

```ts
const shapeIconMap = {
  rectangle: Square,
  line: Minus,
  arrow: ArrowUpRight,
  ellipse: Circle,
  polygon: Triangle,
  star: Star
} satisfies Record<CanvasShapeKind, LucideIcon>;
```

渲染：

```tsx
const ActiveShapeIcon = shapeIconMap[activeShape];

<ToolbarButton
  active={activeTool === "shape"}
  label={`形状工具：${shapeLabels[activeShape]}`}
  onClick={() => onToolChange("shape")}
>
  <ActiveShapeIcon className="h-5 w-5" aria-hidden="true" />
</ToolbarButton>
```

注意：

- `CanvasShapeToolMenu.tsx` 和 `CanvasBottomToolbar.tsx` 最好共享同一个 `shapeToolItems` 常量，避免菜单 icon 和底部 icon 未来再次不一致。
- 可以新增：

```text
src/components/canvas/canvas-tool-items.ts
```

## 十一、工具状态机修复

文件：

```text
src/components/canvas/CanvasViewport.tsx
```

### 11.1 明确工具切换来源

只允许这些事件主动切换工具：

- 用户点击底部工具按钮。
- 快捷键：
  - `V`：选择。
  - `B`/`P`：画笔。
  - `T`：文字。
  - `R`：矩形。
  - `L`：线条。
  - `Shift + L`：箭头。
  - `O`：椭圆。
  - `S`：星形。
- `Esc`：取消当前绘制或退出到选择工具。

形状绘制完成不应该自动切回 `select`。

### 11.2 单击不生成箭头

针对 `line/arrow`：

- `pointerdown + pointerup` 且移动距离小于阈值：视为取消绘制。
- 不生成默认 node。
- 不记录历史。
- 不切换到选择模式。

针对 `rectangle/ellipse/polygon/star`：

- 按 Figma 工具交互处理：按下并拖动创建，拖动过程中实时预览大小。
- 单击且移动距离低于阈值时，不生成默认图形，避免误触污染画布。
- `Shift` 约束比例：矩形变正方形、椭圆变正圆、多边形/星形等比例缩放。
- `Alt/Option` 从中心向外创建或缩放。
- 松开后工具保持当前 shape，不自动切回选择模式。

## 十二、历史记录与持久化

修复时要确保：

1. 添加箭头记录一次历史。
2. 取消小距离绘制不记录历史。
3. 拖拽箭头端点结束后记录一次历史，不要 pointermove 每帧记录。
4. 移动整条箭头记录一次历史。
5. 老项目里已有的 `arrow/line` 节点仍能正常显示。
6. 老节点没有 `points` 时，使用兼容逻辑生成水平默认线，但不要让新建节点继续走这个 fallback。

## 十三、验收清单

### 13.1 箭头工具

1. 打开无边画布。
2. 点击底部形状菜单，选择 `Arrow`。
3. 底部 shape 主按钮立刻变成箭头 icon。
4. 在画布按下鼠标并向右上拖动，拖动过程中箭头从起点指向鼠标。
5. 向左、向下、右下等任意方向拖动，箭头都能正确旋转。
6. 松开鼠标后箭头生成。
7. 工具仍保持 `Arrow`，可以继续画第二个箭头。
8. 只单击一次画布，不生成默认箭头，不切换选择模式。
9. 按住 `Shift` 拖动，箭头角度吸附到 0/45/90/135 度等方向。
10. 选中箭头后拖拽端点，可以调整长度和方向。

### 13.2 线条工具

1. 选择 `Line` 后，底部主按钮变成线条 icon。
2. 按下拖动生成任意方向线条。
3. 单击不误生成默认线条。
4. `Shift` 吸附角度。
5. 选中后可拖拽端点调整。

### 13.3 画笔工具

1. 用画笔画一条自由线。
2. 切到选择工具。
3. 选中该线。
4. 线条变蓝。
5. 外面没有大矩形框。
6. 可以拖动线条移动。

### 13.4 底部工具栏

1. 选择 `Rectangle`，底部显示矩形。
2. 选择 `Arrow`，底部显示箭头。
3. 选择 `Ellipse`，底部显示圆形。
4. 菜单里 check mark 和底部主按钮始终一致。

### 13.5 回归

1. 图片拖拽移动不受影响。
2. 图片 resize 不受影响。
3. 文案工具不受影响。
4. 矩形工具仍可正常绘制。
5. 历史记录不会因 pointermove 暴涨。

### 13.6 Polygon / Star / Ellipse

1. 选择 `Polygon` 后，底部主按钮变成多边形 icon。
2. 按下并拖动画布，实时生成多边形预览，松开后落到画布。
3. 选择 `Star` 后，底部主按钮变成星形 icon。
4. 按下并拖动画布，实时生成星形预览，松开后落到画布。
5. 选择 `Ellipse` 后，底部主按钮变成圆形 icon。
6. 按住 `Shift` 拖动时，椭圆变正圆，多边形/星形保持等比例。
7. 单击不拖动时，不生成默认小图形。

## 十四、建议实现顺序

1. 先改 `CanvasBottomToolbar.tsx`，让当前工具 icon 同步，这是最小闭环。
2. 改 `CanvasBrushNode.tsx`，移除画笔选中外框。
3. 在 `canvas-node-utils.ts` 新增 line/arrow 专用 geometry helper。
4. 改 `CanvasViewport.tsx` 的 shape drawing 状态机，先解决“单击误生成”和“工具自动切回选择”。
5. 改 `CanvasShapeNode.tsx` 的 arrow 渲染为开放式箭头，并增加 endpoint handles。
6. 增加 `editing-line-endpoint` interaction，完成选中后端点编辑。
7. 最后做历史记录和老数据兼容检查。

## 十五、注意事项

- 不要通过 CSS rotate 一个固定箭头图标来假装箭头工具，必须保存真实起点和终点。
- 不要把箭头做成图片或绝对定位 icon。
- 不要让单击默认生成水平箭头，这会继续污染画布。
- 不要给画笔线条加矩形选择框。
- 不要把 shape 菜单里的 active 状态和底部主按钮拆成两套状态。
- pointermove 高频更新要走 ref + requestAnimationFrame，不要每一帧记录历史。
- 所有全局 pointer/keyboard listener 必须在组件卸载时清理。

## 十六、Figma 工具交互对照要求

用户给的 Figma 链接不是让 Codex 抽图层或读设计稿，而是让开发者把 Figma 当作交互标杆，亲自使用 Figma 的 Arrow、Line、Rectangle、Ellipse、Polygon、Star、Pen/Pencil 等工具，确认这些工具的创建和选中行为。

开发前必须手动打开 Figma，并逐项试以下交互：

1. `Arrow`：选择工具后，在画布上按下确定起点，拖动确定终点，拖动过程中箭头实时跟随鼠标改变长度和角度，松开后生成。
2. `Line`：和 Arrow 同样从起点拖到终点，只是不显示箭头尾端。
3. `Rectangle`：按下并拖动创建矩形，拖动过程中实时预览大小；`Shift` 约束为正方形。
4. `Ellipse`：按下并拖动创建椭圆，拖动过程中实时预览大小；`Shift` 约束为正圆。
5. `Polygon`：按下并拖动创建多边形，拖动过程中实时预览大小；`Shift` 保持等比例。
6. `Star`：按下并拖动创建星形，拖动过程中实时预览大小；`Shift` 保持等比例。
7. `Alt/Option`：从中心向外创建或缩放。
8. `Shift`：线条/箭头吸附角度，面形工具约束比例。
9. 选中线条/箭头后，查看是否可以拖拽端点改变方向和长度。
10. 画笔/自由线条选中时，确认 Figma 不用大矩形框表达自由线本身的选中态。
11. 创建完成后，确认工具是否保持当前工具，方便连续创建。
12. 单击不拖动时，确认不会误生成一堆默认尺寸的箭头或线条。

如果 Figma 实测结果和本文某个细节冲突，以 Figma 实测为准，但本次产品要求中明确指出的点不能退让：箭头必须从起点跟随鼠标自由缩放旋转；画笔不能有外部大框；底部图标必须同步；单击不能误生成一堆默认箭头或默认图形。
