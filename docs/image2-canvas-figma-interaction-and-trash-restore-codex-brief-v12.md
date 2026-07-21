# Image2 采集回收站恢复与无边画布 Figma 式交互开发文档 v12

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中修复两类问题：一是「采集回收站」图片右键恢复功能缺失；二是「无边画布」需要按 Figma 交互方式实现真正可移动、可拖拽、可缩放、无滚动条的无限画布。

## 一、本阶段目标

本阶段需要完成：

1. 采集回收站中，鼠标右键图片时展示 `恢复` 菜单，并能恢复图片。
2. 无边画布中，按住空格键进入抓手模式。
3. 按住空格 + 鼠标左键拖拽，可以平移整个画布视口，交互参考 Figma。
4. 点击画布中任意图片后，右侧对话栏展示该图片小图，提示用户当前选中图片，可针对它进行修改和调整。
5. 画布中的图片可以拖拽移动。
6. 画布中的图片可以放大或缩小。
7. 无边画布左边和下边不展示浏览器/容器滚动条。
8. 画布必须是真正的无边画布，不是根据图片数量撑开的普通滚动页面。

本阶段不要顺手开发：

- 画笔工具。
- 背景消除。
- 字体编辑。
- 多选框选。
- 对齐辅助线。
- 图层面板。
- 复杂快捷键系统。

可以为这些能力预留数据结构，但不要做不可用的假按钮堆叠。

## 二、优先查看文件

开发前先查看现有实现，按当前结构改：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/components/canvas/*`
- `src/components/generation/*`
- `src/components/trash/*`
- `src/components/inspiration/*`
- `src/features/generation/types.ts`
- `src/features/canvas/*`
- `src/app/mock-data.ts`

如果没有 `src/features/canvas`，本阶段可以新增。不要把画布交互逻辑全部塞进 `App.tsx`。

## 三、采集回收站右键恢复

### 3.1 当前问题

采集回收站页面目前能看到瀑布流，但鼠标右键图片没有展示 `恢复` 功能。

### 3.2 目标交互

在 `采集回收站` 页面中：

- 鼠标右键任意图片。
- 弹出右键菜单。
- 菜单中只展示一个业务动作：`恢复`。
- 点击 `恢复` 后：
  - 该图片从采集回收站瀑布流中移除。
  - 图片恢复到原来的采集文件夹。
  - 如果原文件夹不存在，恢复到 `总采集`。
  - 左侧 `采集回收站` 数量减 1。
  - 原文件夹数量加 1。
  - 用户仍停留在采集回收站页面。

### 3.3 实现建议

优先使用 shadcn/ui `ContextMenu`：

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>
    <button
      type="button"
      className="block w-full overflow-hidden rounded-lg text-left"
      aria-label="打开采集图片操作菜单"
    >
      <img
        src={asset.url}
        alt={asset.alt || ""}
        className="block w-full rounded-lg object-cover"
        loading="lazy"
      />
    </button>
  </ContextMenuTrigger>

  <ContextMenuContent>
    <ContextMenuItem onSelect={() => onRestore(asset.id)}>
      <RotateCcw className="mr-2 size-4" />
      恢复
    </ContextMenuItem>
  </ContextMenuContent>
</ContextMenu>
```

注意：

- 不要用普通 `onClick` 替代右键菜单。
- 如果项目没有 ContextMenu 组件，按 shadcn/ui 项目约定补齐。
- 图标优先用 `lucide-react` 的 `RotateCcw`。
- 菜单中不要放 `删除`、`下载`、`详情` 等其他项。

### 3.4 恢复数据逻辑

恢复时建议通过统一 handler：

```ts
function restoreCollectedAsset(assetId: string) {
  setAssets((currentAssets) =>
    currentAssets.map((asset) => {
      if (asset.id !== assetId) {
        return asset;
      }

      return {
        ...asset,
        status: "active",
        folderId: asset.previousFolderId ?? DEFAULT_COLLECTION_FOLDER_ID,
        previousFolderId: null,
        deletedAt: undefined,
      };
    }),
  );
}
```

如果项目已有 Tauri command 或数据库操作，应把恢复动作接入现有数据层，不要只改前端假状态。

## 四、无边画布核心设计

### 4.1 当前问题

现在画布更像一个普通滚动页面：

- 图片纵向排列。
- 左边/下边有滚动条。
- 画布大小似乎由图片数量撑开。
- 按空格没有抓手模式。
- 不能像 Figma 一样自由移动视口和图片。

### 4.2 目标效果

画布应该是一个固定视口中的无限坐标空间：

- 画布容器占据中间区域。
- 容器自身 `overflow: hidden`，不展示横向或纵向滚动条。
- 所有节点使用世界坐标 `x/y/width/height`。
- 视口通过 `panX/panY/zoom` 把世界坐标映射到屏幕坐标。
- 画布背景使用无限点阵或网格纹理，不依赖 DOM 内容撑开。
- 图片节点可以放在任意坐标。
- 用户通过抓手移动的是视口，不是页面滚动条。

## 五、画布数据结构

建议新增或统一：

```ts
export type CanvasViewportState = {
  panX: number;
  panY: number;
  zoom: number;
};

export type CanvasImageNode = {
  id: string;
  type: "image";
  assetId: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  locked?: boolean;
};

export type CanvasDocument = {
  id: string;
  name: string;
  nodes: CanvasImageNode[];
  selectedNodeId?: string | null;
  viewport: CanvasViewportState;
  createdAt: string;
  updatedAt: string;
};
```

坐标说明：

- `x/y/width/height` 是画布世界坐标。
- `panX/panY` 是视口平移。
- `zoom` 是缩放倍率。
- 屏幕位置由 CSS transform 表达，不通过滚动条表达。

## 六、画布 DOM 结构建议

建议结构：

```tsx
<div className="canvas-shell">
  <div className="canvas-topbar" />

  <div
    ref={viewportRef}
    className="canvas-viewport"
    tabIndex={0}
  >
    <div className="canvas-background" />
    <div
      className="canvas-world"
      style={{
        transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
        transformOrigin: "0 0",
      }}
    >
      {nodes.map((node) => (
        <CanvasImageNodeView key={node.id} node={node} />
      ))}
    </div>
  </div>
</div>
```

关键 CSS：

```css
.canvas-viewport {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 100%;
  overscroll-behavior: none;
  touch-action: none;
}

.canvas-world {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  will-change: transform;
}
```

注意：

- 不要让 `.canvas-world` 宽高等于图片内容总宽高。
- 不要用 `overflow: auto` 实现画布移动。
- 不要展示左侧或底部滚动条。
- 如页面根容器出现滚动条，需要检查外层布局高度是否正确，例如使用 `h-screen`、`min-h-0`、`overflow-hidden`。

## 七、空格抓手与画布平移

### 7.1 交互规则

参考 Figma：

- 用户按住空格键时，鼠标 cursor 变为 `grab`。
- 按住空格 + 鼠标左键按下时，cursor 变为 `grabbing`。
- 拖动鼠标时，平移整个画布视口。
- 松开鼠标后，如果空格仍按住，回到 `grab`。
- 松开空格后，回到默认选择 cursor。
- 在输入框、textarea、contenteditable 中按空格，不应该触发画布抓手。

### 7.2 事件实现建议

在 `CanvasViewport` 中监听 keyboard 和 pointer 事件。

高频临时值用 `useRef`，不要每一帧都 setState：

```ts
type PanSession = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startPanX: number;
  startPanY: number;
};
```

建议状态：

```ts
const [isSpacePressed, setIsSpacePressed] = useState(false);
const [isPanning, setIsPanning] = useState(false);
const panSessionRef = useRef<PanSession | null>(null);
```

键盘事件：

- `keydown Space`：如果事件目标不是输入类元素，设置 `isSpacePressed = true` 并 `preventDefault()`。
- `keyup Space`：设置 `isSpacePressed = false`。

pointer 事件：

- `pointerdown`：
  - 如果 `isSpacePressed` 且 `event.button === 0`，开始 pan。
  - `setPointerCapture(event.pointerId)`。
- `pointermove`：
  - 如果正在 pan，计算 delta。
  - 更新 `panX/panY`。
- `pointerup/pointercancel`：
  - 结束 pan。
  - 释放 pointer capture。

组件卸载时必须清理全局 keydown/keyup 监听。

## 八、图片选中与右侧对话栏反馈

### 8.1 点击图片选中

点击画布中任意图片：

- 设置 `selectedNodeId`。
- 图片显示选中描边。
- 右侧对话栏顶部或对话输入上方显示选中图片的小图。
- 文案提示用户：`已选中此图片，可针对它继续修改。`

### 8.2 右侧对话栏展示内容

右侧对话栏在有选中图片时展示：

- 选中图片缩略图。
- 图片名称或生成来源。
- 简短状态文案。
- 可选按钮：`取消选择`。

示例结构：

```tsx
{selectedNode ? (
  <div className="selected-reference">
    <img src={selectedNode.url} alt="" />
    <div>
      <p>已选中此图片</p>
      <p>接下来的修改会以它作为参考。</p>
    </div>
    <button type="button" onClick={onClearSelection}>
      取消
    </button>
  </div>
) : null}
```

要求：

- 小图必须来自当前画布选中的真实图片。
- 选中另一张图片时，右侧小图同步更新。
- 点击画布空白处可以取消选中。
- 在空格抓手平移时，不应该误触发选中或取消选中。

## 九、图片拖拽移动

### 9.1 交互规则

参考 Figma：

- 鼠标悬停图片时 cursor 可为 `move` 或默认选择 cursor。
- 鼠标左键按住图片并拖动，可以移动图片。
- 拖动时该图片保持选中状态。
- 图片移动是改变节点世界坐标 `x/y`。
- 当前画布 zoom 不是 1 时，拖动距离需要除以 zoom。

### 9.2 实现建议

拖拽 session：

```ts
type NodeDragSession = {
  pointerId: number;
  nodeId: string;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
};
```

移动计算：

```ts
const dx = (event.clientX - session.startClientX) / viewport.zoom;
const dy = (event.clientY - session.startClientY) / viewport.zoom;

updateNode(session.nodeId, {
  x: session.startX + dx,
  y: session.startY + dy,
});
```

注意：

- 当空格按下时，优先进入画布 pan，不要拖动图片。
- 图片拖拽时使用 pointer capture，避免拖出图片区域后丢失事件。
- 拖拽中的高频 session 信息用 ref。
- 节点位置更新可以用 requestAnimationFrame 合批，避免卡顿。

## 十、图片放大缩小

### 10.1 交互规则

点击画布中任意图片后，可以放大或缩小图片。

本阶段推荐实现最小可用的 Figma 式缩放：

- 选中图片后显示 8 个 resize handle。
- 拖动四角 handle 等比缩放。
- 拖动边缘 handle 可改变宽高。
- 按住 Shift 时固定比例缩放，或四角默认固定比例。
- 图片最小尺寸限制，例如 `minWidth = 48`、`minHeight = 48`。

如果为了控制范围，可以先只实现四角等比缩放，但文档和代码注释要明确。

### 10.2 Resize 数据结构

```ts
type ResizeHandle =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "top"
  | "right"
  | "bottom"
  | "left";

type ResizeSession = {
  pointerId: number;
  nodeId: string;
  handle: ResizeHandle;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
};
```

缩放时同样要考虑 zoom：

```ts
const dx = (event.clientX - session.startClientX) / viewport.zoom;
const dy = (event.clientY - session.startClientY) / viewport.zoom;
```

### 10.3 Resize UI

选中节点时显示：

- 外层选中边框。
- 角点 handle。
- 可选边缘 handle。

样式要求：

- handle 不要太大，避免遮挡图片。
- 在不同 zoom 下 handle 应保持屏幕可点击大小，不要随图片缩得过小。
- 可以通过把 selection overlay 放在未缩放层，或对 handle 使用反向 scale 实现。

MVP 可以先让 handle 跟随 zoom，但必须保证常用 zoom 下可点击。

## 十一、真正无边画布

### 11.1 禁止做法

不要用以下方式假装无边画布：

- 通过给内容容器设置很大宽高再用滚动条移动。
- 图片有多少，画布就撑多高。
- 让浏览器滚动条承担画布移动。
- 在左边和下边展示滚动条。

### 11.2 正确做法

画布视口固定，世界坐标无限：

- 画布内容使用 absolute positioning。
- 节点坐标可以为负数。
- pan 改变世界层 transform。
- zoom 改变世界层 scale。
- 背景网格根据 pan/zoom 偏移绘制，制造无限延展感。

背景可以用 CSS radial-gradient：

```css
.canvas-background {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(circle, rgba(0, 0, 0, 0.08) 1px, transparent 1px);
  background-size: 24px 24px;
  background-position: var(--grid-x) var(--grid-y);
}
```

根据 pan 和 zoom 更新：

```tsx
style={{
  "--grid-x": `${viewport.panX % (24 * viewport.zoom)}px`,
  "--grid-y": `${viewport.panY % (24 * viewport.zoom)}px`,
  backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
}}
```

## 十二、滚动条处理

无边画布区域：

- 不展示左边滚动条。
- 不展示底部滚动条。
- 中间画布容器设置 `overflow: hidden`。
- 页面整体如果有滚动条，应检查外层布局，不要依赖隐藏 scrollbar hack 掩盖布局错误。

建议布局：

```tsx
<main className="flex h-screen min-h-0 overflow-hidden">
  <AppSidebar />
  <section className="flex min-w-0 flex-1 overflow-hidden">
    <CanvasWorkspace />
    <CanvasChatSidebar />
  </section>
</main>
```

画布区域：

```tsx
<div className="relative min-h-0 flex-1 overflow-hidden">
  <CanvasViewport />
</div>
```

## 十三、画布缩放补充

本阶段用户重点提的是图片缩放，不是画布 zoom。但为了 Figma 式无边画布，建议至少预留画布 zoom：

- 鼠标滚轮默认可垂直平移或不处理。
- `Command/Ctrl + wheel` 可以缩放画布。
- zoom 范围建议 `0.2` 到 `4`。
- zoom 以鼠标指针为中心缩放，后续可实现。

如果本阶段时间紧，可以先实现：

- 画布 pan。
- 图片拖拽。
- 图片 resize。

画布 zoom 可以先保留 state 和工具函数，但不要影响图片拖拽计算。

## 十四、右侧对话栏与选中图生成联动

当存在 `selectedNodeId` 时，用户在右侧对话框输入新需求，业务语义应变成：

```text
基于当前选中图片继续修改/生成
```

提交生成请求时，应附带：

```ts
export type CanvasGenerationRequest = {
  prompt: string;
  selectedNodeId?: string | null;
  referenceAssetId?: string | null;
  canvasDocumentId: string;
  providerId: string;
};
```

本阶段不一定要真的接模型编辑接口，但 UI 和请求结构要为后续准备好。

## 十五、状态管理建议

画布状态建议集中在画布页面或 canvas store 中，不要散落多个组件互相同步。

推荐最小状态：

```ts
const [viewport, setViewport] = useState<CanvasViewportState>({
  panX: 0,
  panY: 0,
  zoom: 1,
});

const [nodes, setNodes] = useState<CanvasImageNode[]>(initialNodes);
const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
```

更新节点：

```ts
function updateNode(nodeId: string, patch: Partial<CanvasImageNode>) {
  setNodes((currentNodes) =>
    currentNodes.map((node) =>
      node.id === nodeId ? { ...node, ...patch } : node,
    ),
  );
}
```

高频拖拽优化：

- drag session 用 ref。
- pointermove 中可用 `requestAnimationFrame` 合批 setState。
- 不要把 pointermove 的每个临时值都写入多个 state。
- 组件卸载时取消 pending animation frame。

## 十六、可访问性与输入冲突

必须处理：

- 输入框中按空格不能触发抓手。
- 右侧对话框输入时，画布快捷键不应抢焦点。
- 拖拽时阻止图片原生 drag ghost：`draggable={false}`。
- 图片节点使用 `button` 或带 `role="button"` 的元素时，要有合适 `aria-label`。
- Escape 可取消选中，推荐实现。

判断输入目标：

```ts
function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}
```

## 十七、验收标准

### 17.1 采集回收站

1. 进入 `采集回收站` 页面后能看到回收站图片。
2. 鼠标右键任意图片，会出现菜单。
3. 菜单中有且只有一个业务动作：`恢复`。
4. 点击 `恢复` 后，该图片从回收站消失。
5. 图片恢复到原文件夹；没有原文件夹则恢复到 `总采集`。
6. 恢复后仍停留在采集回收站页面。

### 17.2 无边画布

1. 无边画布区域没有左侧滚动条。
2. 无边画布区域没有底部滚动条。
3. 按住空格后，cursor 变为抓手状态。
4. 按住空格 + 鼠标左键拖动，可以平移画布。
5. 松开空格后，退出抓手状态。
6. 在右侧输入框中按空格，不会触发画布抓手。
7. 点击任意图片后，该图片出现选中状态。
8. 点击图片后，右侧对话栏展示该图片小图。
9. 选中另一张图片后，右侧小图同步切换。
10. 点击画布空白区域可以取消选中。
11. 拖动画布中的图片，可以改变图片位置。
12. 拖动图片时不会同时平移画布。
13. 选中图片后可以通过 resize handle 放大/缩小图片。
14. 缩放图片时保持最小尺寸限制，不会缩成 0 或负数。
15. 画布不是由图片数量撑开的普通页面；新增很多图片后，画布仍是固定视口 + 世界坐标。
16. 图片可以放在负坐标或远离初始视口的位置，仍可通过 pan 找回。

## 十八、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉和交互验证：

- 启动本地开发服务。
- 进入采集回收站，右键图片测试恢复。
- 进入无边画布。
- 测试空格抓手。
- 测试空格 + 左键平移。
- 测试点击图片后右侧对话栏小图。
- 测试拖拽图片。
- 测试缩放图片。
- 缩小和放大客户端窗口，确认画布没有出现左侧或底部滚动条。

## 十九、实现注意事项

- 不要用浏览器滚动条模拟 Figma 画布。
- 不要让画布 DOM 尺寸由图片数量决定。
- 不要在父组件内部定义子组件。
- 不要在 effect 中同步派生 selected node，小图可以在 render 阶段通过 `selectedNodeId` 查找。
- 事件监听必须清理。
- 高频拖拽值优先用 ref。
- 图片拖拽时必须设置 `draggable={false}`，避免浏览器原生拖拽干扰。
- 所有 pointer 交互都要考虑 `pointercancel`。
