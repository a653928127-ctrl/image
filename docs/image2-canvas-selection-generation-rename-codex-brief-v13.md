# Image2 无边画布选中图生成、交互稳定性与项目名同步开发文档 v13

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段继续优化无边画布：修复图片选中后无法拖拽/缩放的卡住问题，完善右侧对话框选中图展示，支持基于选中图继续生成并把新图放到选中图右侧，支持回车发送，以及实现画布顶部项目名编辑并同步到外部项目列表。

## 一、本阶段目标

需要完成以下功能：

1. 修复画布中图片已选中但无法放大缩小、无法移动位置的卡住问题。
2. 在右侧对话栏针对单独图片对话时，新生成的图片直接加入当前项目无边画布。
3. 基于选中图片生成的新图片，默认放在当前选中图片右侧。
4. 右侧对话框中按 `Enter` 直接发送，而不是换行。
5. `Shift + Enter` 才换行。
6. 选中图片展示样式参考 Codex：在对话框输入区上方展示选中图片缩略卡片，并带关闭符号。
7. 点击关闭符号后取消图片选择。
8. 画布顶部项目文件夹名字支持点击编辑。
9. 在画布中修改项目名后，首页最近项目、所有项目、侧边或其他引用该项目名的位置都同步更新。

本阶段不要顺手开发：

- 多选。
- 图层面板。
- 复杂历史撤销。
- 画笔/背景消除。
- 项目文件夹层级管理。

## 二、优先查看文件

开发前先查看这些文件，按现有结构改：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/app/mock-data.ts`
- `src/components/canvas/*`
- `src/components/generation/*`
- `src/components/projects/*`
- `src/features/canvas/*`
- `src/features/generation/types.ts`
- `src/features/projects/*`

如果项目还没有 `features/canvas` 或 `features/projects`，可以新增，但不要把所有交互状态都塞进 `App.tsx`。

## 三、修复图片拖拽/缩放卡住问题

### 3.1 问题现象

目前有时图片已经被选中，但：

- resize handle 拖不动。
- 图片不能移动。
- 鼠标像被某个状态卡住。
- 可能需要重新点击或切页面才恢复。

这通常来自以下原因：

- `pointerup` 或 `pointercancel` 没有正确释放 session。
- `setPointerCapture` 后没有 `releasePointerCapture`。
- 空格抓手模式、节点拖拽模式、resize 模式优先级冲突。
- 拖拽时事件冒泡到了画布，导致同时触发 pan 或取消选中。
- 右侧面板或 overlay 盖住了画布节点。
- resize handle 在 zoom 下变得不可点击或 z-index 太低。

### 3.2 交互模式状态机

建议统一画布交互模式，不要多个 boolean 互相打架。

```ts
export type CanvasInteractionMode =
  | { type: "idle" }
  | { type: "space-pan-ready" }
  | { type: "panning"; pointerId: number }
  | { type: "dragging-node"; pointerId: number; nodeId: string }
  | { type: "resizing-node"; pointerId: number; nodeId: string; handle: ResizeHandle };
```

优先级：

1. 正在 resize 时，只处理 resize。
2. 正在拖拽节点时，只处理节点拖拽。
3. 正在 panning 时，只处理画布平移。
4. 空格按下时，点击画布进入 panning，点击节点不进入节点拖拽。
5. 空格没按下时，点击节点进入选中或节点拖拽。

### 3.3 Pointer session 必须完整释放

每个 pointer session 都必须处理：

- `pointerdown`
- `pointermove`
- `pointerup`
- `pointercancel`
- `lostpointercapture`

建议封装：

```ts
function endPointerSession(pointerId?: number) {
  dragSessionRef.current = null;
  resizeSessionRef.current = null;
  panSessionRef.current = null;
  setInteractionMode(isSpacePressedRef.current ? { type: "space-pan-ready" } : { type: "idle" });

  if (pointerId != null && viewportRef.current?.hasPointerCapture(pointerId)) {
    viewportRef.current.releasePointerCapture(pointerId);
  }
}
```

注意：

- 释放 capture 前要检查 `hasPointerCapture`。
- `pointercancel` 和 `lostpointercapture` 也要调用清理。
- 组件卸载时取消 pending `requestAnimationFrame`。

### 3.4 节点和 handle 的事件隔离

图片节点：

- `draggable={false}`。
- `onPointerDown` 中 `event.stopPropagation()`。
- 如果按住空格，不进入节点拖拽，把事件交给画布 pan。
- 不要让图片原生拖拽 ghost 出现。

resize handle：

- `onPointerDown` 中 `event.preventDefault()`。
- `event.stopPropagation()`。
- 设置更高 `z-index`。
- pointer capture 可以设置在 handle 或统一设置在 viewport，但要保证 move/up 能收到。

### 3.5 验收

- 连续拖拽同一张图片 20 次，不会卡住。
- 连续缩放同一张图片 20 次，不会卡住。
- 拖拽过程中鼠标离开图片区域再松开，也能释放状态。
- resize 过程中鼠标离开画布再松开，也能释放状态。
- 空格抓手和节点拖拽不会互相抢状态。

## 四、选中图片在对话框内展示

### 4.1 样式目标

参考 Codex 的图片上下文展示方式：

- 选中图片后，不是在右侧栏顶部做大卡片。
- 而是在右侧对话框输入区上方显示一个紧凑的选中图卡片。
- 卡片包含：
  - 图片小缩略图。
  - 文案：`已选中此图片`
  - 辅助文案：`接下来的生成会参考这张图`
  - 关闭按钮 `×`

### 4.2 推荐组件

新增或改造：

- `src/components/canvas/SelectedImageContextChip.tsx`
- 或放在 `CanvasGenerationSidebar` 内部，但不要在父组件函数体里定义子组件。

示例 props：

```ts
type SelectedImageContextChipProps = {
  imageUrl: string;
  title?: string;
  onClear: () => void;
};
```

示例结构：

```tsx
<div className="mb-3 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
  <img
    src={imageUrl}
    alt=""
    className="size-14 rounded-lg object-cover"
    draggable={false}
  />
  <div className="min-w-0 flex-1">
    <p className="truncate text-sm font-medium text-zinc-950">已选中此图片</p>
    <p className="truncate text-xs text-zinc-500">接下来的生成会参考这张图</p>
  </div>
  <button
    type="button"
    aria-label="取消选择图片"
    onClick={onClear}
    className="rounded-full p-1 text-zinc-400 hover:bg-white hover:text-zinc-700"
  >
    <X className="size-4" />
  </button>
</div>
```

要求：

- 选中图片时展示。
- 未选中图片时不占位。
- 点击 `×` 取消选中，画布中的选中框也消失。
- 换选另一张图时，小图同步更新。

## 五、基于选中图片继续生成

### 5.1 业务规则

在右侧对话框里，如果当前有选中图片：

- 用户输入 prompt。
- 点击发送或按 Enter。
- 请求应带上选中图片作为 reference。
- 生成成功后，新图片加入当前项目的无边画布。
- 新图片默认放在选中图片右侧。
- 选中状态可以切到新生成图片，也可以保留原图；推荐切到新图，方便用户继续编辑。

如果当前没有选中图片：

- 生成成功后，新图片加入当前画布的可视区域中心或默认插入位置。

### 5.2 请求结构

建议生成请求包含：

```ts
export type CanvasGenerationRequest = {
  projectId: string;
  canvasDocumentId: string;
  prompt: string;
  providerId: string;
  referenceNodeId?: string | null;
  referenceAssetId?: string | null;
};
```

生成结果：

```ts
export type CanvasGenerationResult = {
  assets: GeneratedImageAsset[];
};
```

### 5.3 新图插入位置

如果有选中节点：

```ts
const GAP = 48;

const newNode = {
  x: selectedNode.x + selectedNode.width + GAP,
  y: selectedNode.y,
  width: resultWidth,
  height: resultHeight,
};
```

如果右侧空间已被其他图占用，本阶段可以先不做碰撞避让；但仍要放在选中图右侧。

如果没有选中节点：

- 把屏幕中心点转换为世界坐标。
- 新图中心对齐当前视口中心。

```ts
function screenToWorld(point: { x: number; y: number }, viewport: CanvasViewportState) {
  return {
    x: (point.x - viewport.panX) / viewport.zoom,
    y: (point.y - viewport.panY) / viewport.zoom,
  };
}
```

### 5.4 更新画布

生成成功后：

- 追加 asset。
- 追加 image node。
- 更新项目 `updatedAt`。
- 更新项目封面可用图片数据。
- 推荐选中新生成的第一张图。
- 右侧对话区展示 `生成完成，已放入画布。`

不要生成后只在聊天里显示，不加入画布。

## 六、对话框 Enter 发送

### 6.1 交互规则

右侧对话框：

- `Enter`：发送。
- `Shift + Enter`：换行。
- 输入为空时，Enter 不发送。
- 发送中时，Enter 不重复提交。
- 中文输入法组合输入过程中按 Enter 不应误发送，需要检查 `event.nativeEvent.isComposing`。

### 6.2 实现建议

```tsx
function handlePromptKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (event.nativeEvent.isComposing) {
    return;
  }

  if (event.key !== "Enter") {
    return;
  }

  if (event.shiftKey) {
    return;
  }

  event.preventDefault();
  submitPrompt();
}
```

要求：

- 首页生成对话框如也使用同一组件，可以同步遵循这个规则。
- 若只改画布右侧对话框，避免影响其他多行输入场景。

## 七、画布顶部项目名编辑

### 7.1 当前需求

画布上方项目文件夹名字需要可编辑。用户在画布里修改后，外部所有引用该项目的位置都要统一更新。

例如：

- 画布顶部标题。
- 首页最近项目卡片。
- 所有项目列表。
- 侧边或面包屑中引用的项目名。

### 7.2 数据规则

项目名应属于项目主数据，而不是只存在 canvas document 里。

建议项目类型：

```ts
export type GeneratedProject = {
  id: string;
  name: string;
  updatedAt: string;
  canvasDocumentId?: string;
  generatedImages: GeneratedProjectImage[];
};
```

如果 canvas document 也有 `name`：

- 可以显示项目名。
- 但保存时应同步更新项目主数据。
- 不要出现项目卡片叫 A，画布顶部叫 B。

### 7.3 UI 交互

顶部标题区域：

- 默认显示项目名和编辑图标。
- 点击项目名或编辑图标进入编辑态。
- 编辑态使用 input。
- `Enter` 保存。
- `Escape` 取消。
- blur 时保存，或按当前产品习惯处理；推荐 blur 保存。

### 7.4 校验规则

- 去掉首尾空格。
- 空名称不保存，恢复旧名称。
- 最大长度建议 60 字符。
- 超过长度时截断或提示；推荐提示。

### 7.5 状态更新

React 更新建议：

```ts
function renameProject(projectId: string, nextName: string) {
  const trimmedName = nextName.trim();

  if (!trimmedName) {
    return;
  }

  setProjects((currentProjects) =>
    currentProjects.map((project) =>
      project.id === projectId
        ? { ...project, name: trimmedName, updatedAt: new Date().toISOString() }
        : project,
    ),
  );
}
```

如果项目已接 Tauri 数据库：

- 调用 `renameProject` command。
- 成功后更新前端状态。
- 失败时恢复旧名称，并显示错误。

不要只改画布局部 state。

## 八、状态来源与同步

本阶段需要避免多个状态源打架。

推荐：

- `projects` 是项目名称、更新时间、生成图片的唯一来源。
- `canvasDocument.nodes` 是画布节点位置/尺寸的来源。
- `selectedNodeId` 是当前画布选择的来源。
- 右侧 `SelectedImageContextChip` 通过 `selectedNodeId` 派生当前图片，不单独保存一份图片对象。

不要：

- 在 effect 中把 selected node 复制到另一个 state。
- 在右侧栏维护一个和画布不同步的 selected image。
- 修改项目名只改 canvas topbar 的 local state。

## 九、性能与稳定性要求

按 `vercel-react-best-practices` 执行：

- 拖拽/缩放 session 用 ref。
- 高频 pointermove 可用 `requestAnimationFrame` 合批。
- 节点查找如果频繁，可以从 nodes 派生 `Map`，但别过度抽象。
- selected node 可以在 render 阶段由 `selectedNodeId` 和 `nodes` 派生。
- 事件处理逻辑放事件 handler，不要放 effect 里触发。
- 全局 keydown/keyup、pointer listeners、Tauri event listeners 必须清理。
- 更新项目名、节点位置、生成结果时使用函数式 state update。

## 十、验收标准

### 10.1 画布交互稳定性

1. 选中图片后，可以拖拽移动。
2. 选中图片后，可以通过 handle 放大/缩小。
3. 连续拖拽 20 次不出现卡住。
4. 连续缩放 20 次不出现卡住。
5. 拖拽中鼠标离开图片区域再松开，状态能恢复。
6. 缩放中鼠标离开画布再松开，状态能恢复。
7. 空格抓手不会和图片拖拽/缩放冲突。

### 10.2 选中图对话体验

1. 点击画布图片后，对话框输入区上方出现选中图卡片。
2. 卡片展示真实选中图片缩略图。
3. 卡片有关闭符号。
4. 点击关闭符号后取消选择。
5. 取消选择后画布图片选中框消失。
6. 切换选中图片后，卡片缩略图同步切换。

### 10.3 生成结果落到画布

1. 选中图片后，在右侧对话框输入需求并发送。
2. 生成请求包含选中图片引用。
3. 生成成功后，新图片出现在当前无边画布。
4. 新图片位置在选中图片右侧。
5. 新图片加入当前项目，不会创建无关新项目。
6. 生成成功后，项目更新时间更新。
7. 最近项目/所有项目封面能使用新生成图片。

### 10.4 Enter 发送

1. 对话框输入内容后按 `Enter` 会发送。
2. `Shift + Enter` 会换行。
3. 输入为空时按 `Enter` 不发送。
4. 中文输入法组合输入时按 Enter 不误发送。
5. 发送中按 Enter 不重复提交。

### 10.5 项目名编辑同步

1. 点击画布顶部项目名或编辑图标进入编辑态。
2. 输入新名字并按 Enter 后保存。
3. blur 保存或按设计规则保存。
4. 空名字不会覆盖原项目名。
5. 修改后画布顶部显示新名称。
6. 返回首页后，最近项目显示新名称。
7. 进入所有项目后，同一项目显示新名称。
8. 不出现画布名和项目卡片名不一致。

## 十一、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉和交互验证：

- 启动本地开发服务。
- 进入无边画布。
- 选中图片，连续拖拽和缩放。
- 在右侧对话框确认选中图片卡片。
- 点击卡片关闭按钮取消选择。
- 选中图片后输入 prompt，按 Enter 发送。
- 确认生成图落在选中图右侧。
- 修改顶部项目名，回到首页和所有项目确认同步。

## 十二、实现注意事项

- 不要只通过 CSS 修“卡住”，要检查 pointer session 生命周期。
- 不要在右侧栏复制 selected image state，使用 selectedNodeId 派生。
- 不要生成后只显示聊天消息，必须创建 canvas node。
- 不要让 Enter 默认变成换行；画布对话框默认 Enter 是发送。
- 不要只改画布顶部本地标题，项目名必须更新项目主数据。
- 图片节点必须 `draggable={false}`。
- resize handle 必须有足够 z-index 和 pointer target。
