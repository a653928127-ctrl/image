# Image2 无边画布图片拖拽/拉伸卡死根因排查与修复开发文档 v15

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只解决无边画布中图片拖拽、拉伸后容易卡死的问题。这个问题严重影响用户体验，必须优先修复到稳定可用。

## 一、用户反馈

当前在无边画布中：

- 选中图片后，拖拽图片位置或拉伸图片尺寸。
- 操作一段时间后，图片会突然卡住。
- 卡住后无法继续移动图片。
- 卡住后无法继续放大缩小图片。
- 必须退出到首页，再重新进入无边画布，才会恢复。

这说明问题很可能不是数据丢失，而是画布交互组件内部的临时交互状态没有正确释放。退出首页后组件卸载，`ref` 和内部状态被重置，所以看起来恢复了。

## 二、当前代码重点观察

重点文件：

- `src/components/canvas/CanvasViewport.tsx`
- `src/components/canvas/CanvasImageNode.tsx`
- `src/components/canvas/CanvasWorkspacePage.tsx`

当前实现中存在这些关键点：

1. `CanvasViewport.tsx` 使用：
   - `panSessionRef`
   - `dragSessionRef`
   - `resizeSessionRef`
   - `interactionMode`
   - `viewportRef.current?.setPointerCapture(event.pointerId)`

2. `handleNodePointerDown` 中有保护条件：

```ts
if (
  event.button !== 0 ||
  isSpacePressedRef.current ||
  resizeSessionRef.current !== null
) {
  return;
}
```

如果 `resizeSessionRef.current` 因异常没有清空，后续图片拖拽会直接被 return 掉。用户感受到的就是“图片没法动弹”。

3. `handleViewportPointerMove` 只挂在 viewport 上。如果 pointer capture 没有成功建立、被 WebView 丢失，或 pointerup 没回到 viewport，session 就可能残留。

4. `endPointerSession` 主要依赖：
   - viewport 的 `onPointerUp`
   - viewport 的 `onPointerCancel`
   - viewport 的 `onLostPointerCapture`
   - window blur

但实际桌面 WebView 中，拖拽/拉伸时 pointer 可能离开 viewport、进入右侧栏、进入窗口边界、触发系统级交互，导致 React 的 viewport pointerup 没有被可靠触发。

5. `CanvasWorkspacePage.tsx` 里的 `updateNode` 基于当前 render 的 `document` props 拼完整 document：

```ts
function updateNode(nodeId: string, patch: Partial<CanvasImageNode>) {
  updateCanvasDocument({
    nodes: document.nodes.map((node) =>
      node.id === nodeId ? { ...node, ...patch } : node
    )
  });
}
```

这在高频拖拽/缩放时容易产生 stale document 覆盖。尤其是选中状态、节点位置、viewport 更新都在快速发生时，旧 document 快照可能覆盖较新的 selectedNodeId、nodes 或 viewport。

## 三、根因判断

本问题大概率由多个因素叠加导致。

### 3.1 resize/drag session 残留

最核心风险是：

```ts
resizeSessionRef.current !== null
```

或：

```ts
dragSessionRef.current !== null
```

没有被清理。

一旦残留：

- 新的拖拽会被保护条件拦截。
- 新的 resize 可能和旧 session 冲突。
- interactionMode 可能停留在 `resizing-node` 或 `dragging-node`。
- 用户必须离开页面让组件卸载，才能清空 ref。

这和用户描述“必须退回首页再重新进入才能恢复”高度一致。

### 3.2 pointer capture 不够可靠

当前逻辑把 pointer capture 设在 `viewportRef.current` 上：

```ts
viewportRef.current?.setPointerCapture(event.pointerId);
```

理论上可行，但在 Tauri/macOS WebView 或复杂 DOM 更新过程中，可能出现：

- `setPointerCapture` 没成功。
- capture 被浏览器/WebView 取消。
- pointerup 没有回到 viewport。
- lostpointercapture 没有按预期经过 React handler。

只依赖 viewport 的 React pointer 事件不够稳。

### 3.3 缺少 window/document 级兜底监听

拖拽/缩放这种高风险交互必须在 session 开始时绑定全局兜底：

- `window.pointermove`
- `window.pointerup`
- `window.pointercancel`
- `window.blur`
- `document.visibilitychange`
- 可选 `window.contextmenu`

当前没有 session 级全局 pointer 兜底监听，所以一旦 viewport 没收到结束事件，状态就会卡死。

### 3.4 高速更新时 document 快照可能互相覆盖

当前 `onUpdateNode`、`onDocumentChange` 是传完整 document 对象，而不是函数式更新。

风险：

- resize pointerdown 选中图片。
- 还没完成最新 render，pointermove 触发 `updateNode`。
- `updateNode` 使用旧 `document` 快照生成新 document。
- 旧快照覆盖新 selectedNodeId 或 viewport。
- UI 可能突然丢失选中框、handle 消失，或交互状态和 UI 状态不一致。

这不一定是唯一根因，但会放大卡死概率。

### 3.5 pending RAF patch 没有在结束时强制 flush

当前 `queueNodePatch` 使用 `requestAnimationFrame` 合批，但 `endPointerSession` 没有明确 flush 最后一笔 patch。

结果：

- pointerup 时最后一次位置/尺寸可能还在 pending。
- session 已清理但 UI 状态还没提交。
- 后续 render 与 pointer 状态可能短暂错位。

这通常不是主因，但会让拖拽/缩放手感和稳定性变差。

## 四、本阶段修复目标

修复后必须做到：

1. 任意拖拽/缩放 session 都能可靠结束。
2. pointer 离开画布、离开窗口、进入右侧栏、触发 cancel 时，状态都能恢复。
3. 旧 session 不会阻止新的拖拽/缩放。
4. 画布节点位置/尺寸更新不会覆盖选中状态或 viewport 状态。
5. 连续拖拽/缩放 50 次不需要退出页面恢复。

## 五、推荐修复方案总览

核心改造：

1. 把 drag/resize/pan 统一成单一 `activeInteractionRef`，避免多个 session ref 互相残留。
2. session 开始时绑定 window 级 pointer 监听。
3. session 结束时统一走 `endInteraction`，负责：
   - flush pending patch。
   - 清空 session。
   - 释放 pointer capture。
   - 移除全局监听。
   - 重置 interactionMode。
4. document 更新改为函数式 patch，避免 stale document 覆盖。
5. resize handle 和 node pointerdown 彻底隔离事件冒泡。
6. 增加异常恢复：新 pointerdown 时如果发现旧 session 且 `event.buttons === 0` 或 pointerId 不一致，先强制清理旧 session。

## 六、交互状态重构

### 6.1 新的状态类型

建议替换多个 session ref，统一为：

```ts
type CanvasInteraction =
  | { type: "idle" }
  | { type: "space-pan-ready" }
  | {
      type: "panning";
      pointerId: number;
      captureElement: HTMLElement | null;
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      type: "dragging-node";
      pointerId: number;
      captureElement: HTMLElement | null;
      nodeId: string;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      startZoom: number;
    }
  | {
      type: "resizing-node";
      pointerId: number;
      captureElement: HTMLElement | null;
      nodeId: string;
      handle: ResizeHandle;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      startWidth: number;
      startHeight: number;
      startZoom: number;
    };
```

同时保留一个 state 只用于 UI cursor：

```ts
const activeInteractionRef = useRef<CanvasInteraction>({ type: "idle" });
const [interactionViewState, setInteractionViewState] = useState<CanvasInteraction["type"]>("idle");
```

高频计算读 ref，不要靠 state。

### 6.2 不再同时维护多个 session ref

尽量移除：

- `panSessionRef`
- `dragSessionRef`
- `resizeSessionRef`

如果短期不想大改，也必须确保三个 ref 的清理在任何异常路径里同时执行。但推荐统一为一个 `activeInteractionRef`。

## 七、全局 pointer 兜底监听

### 7.1 session 开始时注册

拖拽、缩放、平移开始时：

```ts
function beginGlobalPointerTracking() {
  window.addEventListener("pointermove", handleGlobalPointerMove, true);
  window.addEventListener("pointerup", handleGlobalPointerUp, true);
  window.addEventListener("pointercancel", handleGlobalPointerCancel, true);
  window.addEventListener("blur", handleWindowBlur);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("contextmenu", handleContextMenuDuringInteraction, true);
}
```

说明：

- 使用 capture phase `true`，尽早收到事件。
- 即使 pointer capture 丢失，也能收到 window 级 pointerup/pointercancel。
- `contextmenu` 用于防止拖拽时右键或系统菜单导致 session 残留。

### 7.2 session 结束时移除

```ts
function stopGlobalPointerTracking() {
  window.removeEventListener("pointermove", handleGlobalPointerMove, true);
  window.removeEventListener("pointerup", handleGlobalPointerUp, true);
  window.removeEventListener("pointercancel", handleGlobalPointerCancel, true);
  window.removeEventListener("blur", handleWindowBlur);
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  window.removeEventListener("contextmenu", handleContextMenuDuringInteraction, true);
}
```

注意：

- handler 必须是稳定引用。
- 不要每次 render 创建一组移除不掉的函数。
- 可以用 ref 保存最新 document/viewport/nodes。

### 7.3 全局 move/up handler

把核心 pointermove 逻辑从 React event 中抽成普通函数：

```ts
type CanvasPointerLikeEvent = {
  pointerId: number;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  buttons: number;
  preventDefault: () => void;
};
```

然后 React `onPointerMove` 和 window `pointermove` 都调用同一个函数：

```ts
function handleInteractionPointerMove(event: CanvasPointerLikeEvent) {
  const interaction = activeInteractionRef.current;

  if (interaction.type === "idle" || interaction.type === "space-pan-ready") {
    return;
  }

  if (interaction.pointerId !== event.pointerId) {
    return;
  }

  if (event.buttons === 0) {
    endInteraction("buttons-released-without-up");
    return;
  }

  event.preventDefault();

  // panning / dragging-node / resizing-node 分支
}
```

这是防止卡死的关键：如果浏览器漏发了 pointerup，但下一次 move 显示 `buttons === 0`，立即结束 session。

## 八、统一结束函数

### 8.1 endInteraction 必须负责全部清理

```ts
function endInteraction(reason: string) {
  flushPendingNodePatch();

  const interaction = activeInteractionRef.current;
  const captureElement =
    interaction.type === "idle" || interaction.type === "space-pan-ready"
      ? null
      : interaction.captureElement;
  const pointerId =
    interaction.type === "idle" || interaction.type === "space-pan-ready"
      ? null
      : interaction.pointerId;

  if (captureElement && pointerId != null) {
    try {
      if (captureElement.hasPointerCapture(pointerId)) {
        captureElement.releasePointerCapture(pointerId);
      }
    } catch {
      // WebView 中 release 可能因 pointer 已结束而抛错，吞掉即可
    }
  }

  stopGlobalPointerTracking();
  activeInteractionRef.current = isSpacePressedRef.current
    ? { type: "space-pan-ready" }
    : { type: "idle" };
  setInteractionViewState(activeInteractionRef.current.type);
}
```

### 8.2 所有结束路径都必须调用它

必须覆盖：

- viewport `pointerup`
- viewport `pointercancel`
- viewport `lostpointercapture`
- window `pointerup`
- window `pointercancel`
- window `blur`
- document `visibilitychange`
- Escape
- component unmount
- 新 session 开始前发现旧 session 残留

不要在不同地方各自清 ref。

## 九、开始新 session 前先清理旧 session

在任何 pointerdown 开始新操作前：

```ts
function ensureNoStaleInteraction() {
  const interaction = activeInteractionRef.current;
  if (interaction.type !== "idle" && interaction.type !== "space-pan-ready") {
    endInteraction("start-new-session-clears-stale-session");
  }
}
```

节点拖拽 pointerdown：

```ts
function handleNodePointerDown(node, event) {
  if (event.button !== 0 || isSpacePressedRef.current) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  ensureNoStaleInteraction();
  onSelectNode(node.id);
  startDraggingNode(node, event);
}
```

resize handle pointerdown：

```ts
function handleResizePointerDown(node, handle, event) {
  if (event.button !== 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  ensureNoStaleInteraction();
  onSelectNode(node.id);
  startResizingNode(node, handle, event);
}
```

这能避免旧 ref 残留后永久挡住新交互。

## 十、节点更新必须改成函数式

### 10.1 当前风险

`CanvasWorkspacePage.tsx` 中的 `updateNode` 使用当前 render 的 `document`，高频操作可能把旧 document 写回去。

### 10.2 推荐 API

把 `onDocumentChange` 从“传完整 document”升级成支持函数式更新：

```ts
type CanvasDocumentUpdater =
  | CanvasDocument
  | ((current: CanvasDocument) => CanvasDocument);

type CanvasWorkspacePageProps = {
  onDocumentChange: (updater: CanvasDocumentUpdater) => void;
};
```

App 层：

```ts
function handleCanvasDocumentChange(updater: CanvasDocumentUpdater) {
  setCanvasDocument((current) => {
    if (!current) {
      return current;
    }

    return typeof updater === "function" ? updater(current) : updater;
  });
}
```

### 10.3 updateNode 函数式实现

```ts
function updateNode(nodeId: string, patch: Partial<CanvasImageNode>) {
  onDocumentChange((currentDocument) => ({
    ...currentDocument,
    nodes: currentDocument.nodes.map((node) =>
      node.id === nodeId ? { ...node, ...patch } : node
    ),
    updatedAt: new Date().toISOString()
  }));
}
```

### 10.4 selectNode 函数式实现

```ts
function selectNode(nodeId: string | null) {
  onDocumentChange((currentDocument) => ({
    ...currentDocument,
    selectedNodeId: nodeId,
    updatedAt: new Date().toISOString()
  }));
}
```

这样可以避免节点移动时覆盖选中状态，或选中状态覆盖节点位置。

## 十一、pending RAF patch 必须 flush

### 11.1 当前问题

`queueNodePatch` 保存最后一个 patch 到 RAF，但 session 结束时没有强制提交。

### 11.2 修复

新增：

```ts
function flushPendingNodePatch() {
  if (animationFrameRef.current !== null) {
    window.cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = null;
  }

  const pendingPatch = pendingNodePatchRef.current;
  pendingNodePatchRef.current = null;

  if (!pendingPatch) {
    return;
  }

  onUpdateNode(pendingPatch.nodeId, pendingPatch.patch);
}
```

在 `endInteraction` 的第一步调用。

## 十二、resize 计算必须锁定 session 初始 zoom

### 12.1 当前风险

当前 resize 使用当前 render 的 `viewport.zoom`。如果缩放画布、组件 rerender 或 zoom 改变，计算可能抖动。

### 12.2 修复

drag/resize session 开始时记录：

```ts
startZoom: latestDocumentRef.current.viewport.zoom
```

计算时使用：

```ts
const dx = (event.clientX - session.startClientX) / session.startZoom;
const dy = (event.clientY - session.startClientY) / session.startZoom;
```

拖拽和 resize 都这样处理。

## 十三、resize handle 层级和事件隔离

在 `CanvasImageNode.tsx` 中确认：

- 图片 `draggable={false}`。
- 图片和节点按钮加 `select-none`。
- selection overlay `pointer-events-none`。
- resize handle `pointer-events-auto`。
- resize handle `z-index` 高于图片。
- resize handle pointerdown `preventDefault + stopPropagation`。

建议 resize handle 不使用 `<button>` 的默认 focus 行为干扰拖拽，或在 pointerdown 中明确 prevent default。

如果使用 button，保持：

```tsx
onPointerDown={(event) => {
  event.preventDefault();
  event.stopPropagation();
  onResizePointerDown(node, handle.id, event);
}}
```

## 十四、加调试日志和断言

本 bug 是交互状态卡死，建议只在开发环境加入 debug 日志：

```ts
const DEBUG_CANVAS_INTERACTION =
  import.meta.env.DEV && import.meta.env.VITE_DEBUG_CANVAS_INTERACTION === "true";

function debugInteraction(message: string, payload?: unknown) {
  if (!DEBUG_CANVAS_INTERACTION) {
    return;
  }
  console.debug(`[canvas-interaction] ${message}`, payload);
}
```

记录：

- begin drag
- begin resize
- begin pan
- move while buttons === 0
- endInteraction reason
- lostpointercapture
- pointercancel
- window blur
- stale session cleared

不要在生产环境输出这些日志。

## 十五、建议实现步骤

### 步骤 1：先加稳定复现保护

- 在现有实现中加 window pointerup/pointercancel 兜底。
- 在 pointermove 中发现 `event.buttons === 0` 时强制 `endPointerSession`。
- 在 node/resize pointerdown 前，如果已有旧 session，先清理。

这一步能快速降低卡死概率。

### 步骤 2：重构为单一 activeInteractionRef

- 用 `activeInteractionRef` 替代多个 session ref。
- 所有开始/移动/结束都走一个状态机。
- 删除互相冲突的 session 判断。

### 步骤 3：改 document 更新为函数式

- `onDocumentChange` 支持 updater function。
- `updateNode/selectNode/commitViewport` 都改函数式。
- 避免高频拖拽时旧 document 覆盖新 document。

### 步骤 4：补齐 RAF flush 和 zoom 锁定

- `endInteraction` flush pending patch。
- session 记录 `startZoom`。
- resize/drag 使用 session 的 `startZoom`。

### 步骤 5：回归测试

- 连续拖拽。
- 连续缩放。
- 鼠标移出画布后松开。
- 鼠标移出窗口后松开。
- 缩放时快速切换选中图片。
- 按 Escape 中断。
- 切换页面后回来。

## 十六、验收标准

必须全部通过：

1. 选中图片后可以移动。
2. 选中图片后可以拉伸。
3. 连续移动同一张图片 50 次，不会卡住。
4. 连续拉伸同一张图片 50 次，不会卡住。
5. 移动图片时鼠标拖到画布外再松开，状态能恢复。
6. 拉伸图片时鼠标拖到画布外再松开，状态能恢复。
7. 移动图片时鼠标拖到右侧对话栏再松开，状态能恢复。
8. 拉伸图片时鼠标拖到右侧对话栏再松开，状态能恢复。
9. 拖拽或拉伸中按 Escape，状态能恢复。
10. 拖拽或拉伸中窗口失焦，状态能恢复。
11. 卡住后不需要退回首页即可继续操作。
12. 图片不会因为拖拽/拉伸丢失选中态。
13. 图片不会因为拖拽/拉伸突然跳回旧位置。
14. console 中没有 pointer capture 相关未捕获异常。

## 十七、建议自动/半自动测试

如果项目已有 Playwright，新增或补充交互测试：

```ts
test("canvas image can be dragged repeatedly without freezing", async ({ page }) => {
  // 进入画布
  // 选中图片
  // 循环 drag 20-50 次
  // 断言图片位置变化
  // 再 drag 一次确认仍可操作
});

test("canvas image can be resized repeatedly without freezing", async ({ page }) => {
  // 进入画布
  // 选中图片
  // 找到右下 resize handle
  // 循环拖拽 resize 20-50 次
  // 断言宽高变化
  // 再 resize 一次确认仍可操作
});

test("canvas interaction recovers when pointer is released outside viewport", async ({ page }) => {
  // pointerdown 在图片或 handle
  // pointermove 到右侧栏或窗口边缘
  // pointerup
  // 再次拖动图片
  // 断言没有卡死
});
```

如果没有 Playwright，至少人工按验收标准逐条验证。

## 十八、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果有测试：

```bash
npm test
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

## 十九、关键注意事项

- 不要只调 z-index 或 handle 大小，这不是根治。
- 不要通过返回首页重置状态作为解决方案。
- 不要继续让旧 resizeSessionRef 有机会残留。
- 不要只依赖 viewport 的 React pointerup。
- 必须有 window/document 级兜底结束机制。
- 必须使用函数式 document 更新，避免高频操作时旧状态覆盖新状态。
- 必须在 session 结束时 flush pending RAF patch。
- 必须处理 `pointercancel`、`lostpointercapture`、`blur`、`visibilitychange`。

## 二十、最终修复判断

这个 bug 修好后的体感应该是：

- 图片像 Figma 一样，怎么拖都能继续拖。
- resize handle 不会突然失效。
- 鼠标拖出画布或窗口边缘再回来，也不会把图片锁死。
- 不需要退回首页恢复。

如果仍然需要退回首页恢复，说明还有交互 session 残留或 document 状态覆盖问题，没有真正修好。
