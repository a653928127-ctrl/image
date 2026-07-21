# Image2 画布历史持久化、灵感详情首屏锚定与插件快捷采集修复开发文档 v28

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段不是新增概念功能，而是修复三个已经影响主工作流的闭环问题：画布历史退出后丢失、灵感详情打开后选中图片不在第一屏、浏览器插件 `Command + 右键` 与双击 `Command` 截屏保存仍失败。

## 一、任务背景

用户当前反馈：

1. 项目画布编辑时能看到历史记录，但退出项目、重新进入项目后，历史记录消失。历史记录应与项目文件一起保存，重新打开项目后仍可查看和回撤到之前任意步骤。
2. 灵感采集瀑布流详情仍有定位问题。点击靠下或尺寸特殊的图片后，右侧详情栏打开导致瀑布流宽度变小、列布局重排，刚点击的图片会被挤到第二屏甚至第三屏。正确行为是：用户点击图片打开详情后，选中的图片必须保持在当前列表第一屏可见；如果之后用户自己滚动列表，图片离开第一屏是允许的。
3. 浏览器插件仍有问题，无法 `Command + 右键` 快捷保存，也无法通过连续按两下 `Command` 触发截屏并保存成功。截图中出现：

```text
插件未授权连接 Image2，请重新注册本机桥接
保存失败
```

这说明采集链路至少有一处 Native Messaging 授权或快捷采集提交链路未闭环。

## 二、本阶段目标

1. 每个项目的画布历史记录跟随项目一起持久化。
2. 打开项目时恢复该项目上次保存的历史面板，包括过去步骤、未来步骤、当前状态。
3. 撤销、重做、点击历史面板任意步骤后，历史状态也继续保存。
4. 打开项目本身不应新增历史步骤。
5. 只选中图片、临时拖拽中状态、视图滚动等非内容变更不应污染历史。
6. 灵感采集页点击任意图片打开详情后，选中的图片在重排完成后仍处于第一屏可见区域。
7. 自动锚定只发生在“用户刚点击选择图片”这一刻；用户之后手动滚动时不要反复把图片拉回来。
8. `Command + 右键` 可保存鼠标下图片或视频素材。
9. 连续按两下 `Command` 可进入截图模式，框选区域后保存截图到灵感采集。
10. 插件授权异常时，用户能看到当前扩展 ID、精确修复命令和明确错误，不再只看到泛化的“保存失败”。

## 三、当前代码诊断

相关文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/CanvasHistoryPreview.tsx
src/components/canvas/canvas-document-utils.ts
src/features/canvas-history/types.ts
src/features/projects/types.ts
src/lib/project/project-storage.ts
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
src-tauri/native-host/image2-capture-host/src/save_capture.rs
src-tauri/native-host/image2-capture-host/src/protocol.rs
```

已观察到的现状：

- `canvasHistory` 目前是 `App.tsx` 内的 React state，结构为 `{ past, future, limit }`。
- `ProjectCanvasSnapshot` 当前只保存 `CanvasDocument` 内容，没有保存 `CanvasHistoryState`。
- `toProjectCanvasSnapshot(document)` 和 `syncProjectFromCanvasDocument(project, document)` 不接收历史记录参数。
- `handleOpenProject(projectId)` 每次打开项目都会 `resetCanvasHistory()`，这会直接丢掉项目之前的历史。
- `InspirationLibraryPage` 已有 `scrollSelectedAssetIntoFirstScreen`，但只在两次 `requestAnimationFrame` 后执行一次 `smooth` 滚动。详情栏打开后主区域宽度变化、瀑布流重新分列，单次 smooth scroll 很容易在布局稳定前结束，导致目标图片再次被挤走。
- `InspirationMasonryItem` 已有 `data-inspiration-asset-id={asset.id}`，可以作为锚点选择器继续使用。
- 插件 content script 已有 `Command/Alt + 右键`、拖拽角标、双击 Command 截图模式的部分逻辑。
- `manifest.json` 的 content script 当前是 `run_at: "document_idle"`，快捷监听较晚注入，容易在复杂站点上不稳定。
- 插件错误 toast 对 `NATIVE_HOST_ACCESS_FORBIDDEN` 只提示“重新注册本机桥接”，但用户仍然不知道当前扩展 ID 和应执行的精确命令。
- Native host Rust 端已经允许 `("screenshot", "double-meta")`，但仍需端到端验证扩展构建、host manifest 授权、截图提交和客户端导入。

## 四、P0：项目画布历史记录持久化

### 4.1 数据结构

文件：

```text
src/features/canvas-history/types.ts
src/features/projects/types.ts
src/components/canvas/canvas-document-utils.ts
```

新增持久化历史类型。不要直接把 UI transient 状态混进去，历史里的 document 应去掉当前选中节点。

建议结构：

```ts
export type PersistedCanvasHistoryState = {
  schemaVersion: 1;
  past: CanvasHistoryEntry[];
  future: CanvasHistoryEntry[];
  limit: number;
};
```

更新 `ProjectCanvasSnapshot`：

```ts
export type ProjectCanvasSnapshot = Omit<CanvasDocument, "selectedNodeId"> & {
  schemaVersion: 1;
  selectedNodeId?: string | null;
  history?: PersistedCanvasHistoryState;
};
```

注意：

- `history` 必须是可选字段，兼容旧项目。
- 旧项目没有 `history` 时恢复为空历史，不报错。
- `selectedNodeId` 不应作为历史恢复后的默认选中项，打开项目后仍然置空。
- 如果历史 entry 中的 `before/after` 存在 `selectedNodeId`，序列化时统一置为 `null`。

### 4.2 序列化与恢复 helper

在 `canvas-document-utils.ts` 新增或扩展 helper：

```ts
export function toProjectCanvasSnapshot(
  document: CanvasDocument,
  history?: CanvasHistoryState
): ProjectCanvasSnapshot
```

`history` 存在时写入：

```ts
history: serializeCanvasHistory(history)
```

新增：

```ts
export function serializeCanvasHistory(
  history: CanvasHistoryState
): PersistedCanvasHistoryState

export function restoreCanvasHistory(
  snapshot?: PersistedCanvasHistoryState
): CanvasHistoryState
```

实现要求：

- `restoreCanvasHistory(undefined)` 返回 `{ past: [], future: [], limit: CANVAS_HISTORY_LIMIT }`。
- 恢复时校验 `past`、`future` 必须是数组，非法则丢弃历史但保留项目打开。
- 恢复时按 `limit` 裁剪，避免旧数据无限膨胀。
- 序列化时用 `sanitizeHistoryDocument(document)` 去掉选中态，并确保 `projectId`、`id`、`assets`、`nodes` 基础字段存在。

### 4.3 App 状态收敛

文件：

```text
src/app/App.tsx
```

当前历史更新散落在 `pushCanvasHistory`、`handleUndoCanvas`、`handleRedoCanvas`、`handleJumpToCanvasHistoryStep`，并且项目保存只拿到了 `document`。本阶段应收敛为“画布文档 + 历史状态”一起提交，避免 React state 异步导致项目 snapshot 写入旧历史。

建议新增 ref：

```ts
const latestCanvasHistoryRef = useRef<CanvasHistoryState>({
  past: [],
  future: [],
  limit: CANVAS_HISTORY_LIMIT
});
```

新增统一提交函数：

```ts
function commitCanvasSession(
  nextDocument: CanvasDocument,
  nextHistory: CanvasHistoryState,
  autosave: CanvasDocumentChangeOptions["autosave"] = "schedule"
) {
  latestCanvasDocumentRef.current = nextDocument;
  latestCanvasHistoryRef.current = nextHistory;
  setCanvasDocument(nextDocument);
  setCanvasHistory(nextHistory);
  commitProjects(
    (currentProjects) =>
      currentProjects.map((project) =>
        project.id === nextDocument.projectId
          ? syncProjectFromCanvasDocument(project, nextDocument, nextHistory)
          : project
      ),
    autosave
  );
}
```

然后让 `syncProjectFromCanvasDocument` 接收可选历史：

```ts
export function syncProjectFromCanvasDocument(
  project: GeneratedProject,
  document: CanvasDocument,
  history?: CanvasHistoryState
): GeneratedProject
```

内部调用：

```ts
canvasDocument: toProjectCanvasSnapshot(document, history)
```

### 4.4 打开项目时恢复历史

`handleOpenProject(projectId)` 不应再无条件 `resetCanvasHistory()`。正确逻辑：

```ts
const document = project.canvasDocument
  ? fromProjectCanvasSnapshot(project.canvasDocument, project)
  : createCanvasDocumentFromProject(project);
const documentForSession = { ...document, selectedNodeId: null };
const restoredHistory = restoreCanvasHistory(project.canvasDocument?.history);

lastCanvasHistorySignatureRef.current = "";
latestCanvasDocumentRef.current = documentForSession;
latestCanvasHistoryRef.current = restoredHistory;
setCanvasDocument(documentForSession);
setCanvasHistory(restoredHistory);
setActiveRoute("canvas");
```

如果项目是旧数据，没有 `canvasDocument`，可创建初始 snapshot 并保存空历史：

```ts
syncProjectFromCanvasDocument(item, documentForSession, restoredHistory)
```

### 4.5 新建项目与生成项目

新建项目和新生成项目使用空历史：

```ts
const emptyHistory = createEmptyCanvasHistory();
setCanvasHistory(emptyHistory);
commitProjects((currentProjects) => [
  {
    ...project,
    canvasDocument: toProjectCanvasSnapshot(document, emptyHistory)
  },
  ...currentProjects
]);
```

新增 helper：

```ts
function createEmptyCanvasHistory(): CanvasHistoryState {
  return {
    past: [],
    future: [],
    limit: CANVAS_HISTORY_LIMIT
  };
}
```

### 4.6 编辑、撤销、重做、跳转历史

`handleCanvasDocumentChange` 需要在记录历史时计算出 `nextHistory`，并与 `normalizedDocument` 一起提交。

建议新增纯函数：

```ts
function reduceCanvasHistoryAfterChange(args: {
  history: CanvasHistoryState;
  before: CanvasDocument;
  after: CanvasDocument;
  label: string;
  signature: string;
}): CanvasHistoryState
```

撤销、重做、点击任意步骤也应以纯函数计算：

```ts
function getUndoCanvasSession(history, currentDocument)
function getRedoCanvasSession(history, currentDocument)
function getJumpCanvasSession(history, stepIndex, currentDocument)
```

每个函数返回：

```ts
{
  document: CanvasDocument;
  history: CanvasHistoryState;
} | null
```

然后统一：

```ts
const nextSession = getUndoCanvasSession(latestCanvasHistoryRef.current);
if (nextSession) {
  lastCanvasHistorySignatureRef.current = "";
  commitCanvasSession(
    { ...nextSession.document, selectedNodeId: null },
    nextSession.history
  );
}
```

这样可以保证回到某一步后，项目文件里的 `past/future/current` 与 UI 一致。

### 4.7 自动保存与 Tauri 边界

当前 `persistProjects(projectsToSave)` 会保存 localStorage，并调用：

```ts
saveProjectCanvas({
  projectId: currentCanvasDocument.projectId,
  canvasDocument: toProjectCanvasSnapshot(currentCanvasDocument)
});
```

必须改为带历史：

```ts
canvasDocument: toProjectCanvasSnapshot(
  currentCanvasDocument,
  latestCanvasHistoryRef.current
)
```

如果补齐 Tauri `save_project_canvas` / `get_project_canvas` 命令，则 Rust 端先用 `serde_json::Value` 接收 `canvasDocument`，不要因为新增 `history` 字段导致反序列化失败。React 层仍以 localStorage 的项目 envelope 作为当前可用数据源，不要让缺失的 Tauri 命令阻断前端持久化。

### 4.8 验收标准

1. 新建项目，添加或移动图片三次，历史面板显示至少 4 个状态。
2. 返回所有项目，再打开同一项目，历史面板仍显示之前步骤。
3. 关闭应用或刷新页面后重新打开项目，历史面板仍存在。
4. 点击历史面板任意旧步骤，画布恢复到该步骤，未来步骤仍展示。
5. 再次编辑画布时，未来步骤被清空，新的历史继续保存。
6. 单纯选中图片、取消选中、滚动画布不新增历史。

## 五、P0：灵感详情打开后选中图片保持第一屏

### 5.1 根因

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
```

当前逻辑的问题是：

- 点击图片后，右侧详情栏出现，左侧瀑布流宽度变小。
- `InspirationMasonryGrid` 根据新宽度重新计算列数与每列内容。
- 目标图片的位置在重排完成前后会变化。
- 当前只延迟两帧并执行一次 `smooth` 滚动，可能滚动到旧位置，随后布局稳定后图片又被挤走。

### 5.2 行为规则

必须遵守：

1. 只有用户点击图片导致 `selectedAssetId` 变化时，触发自动锚定。
2. 自动锚定目标是“选中图片的顶部出现在滚动容器第一屏内”，建议距滚动容器顶部 `16px`。
3. 详情栏打开、瀑布流宽度变化、图片加载造成的布局微调，都应在短时间内重复校正。
4. 用户主动滚动之后，不要继续强制把图片拉回第一屏。
5. 用户再次点击另一张图片时，重新开始新的锚定请求。

### 5.3 推荐实现：一次选择请求 + 有界重复校正

在 `InspirationLibraryPage.tsx` 中替换当前 `pendingScrollToAssetIdRef` + 双 rAF 方案，改成带 request id 的自动锚定。

新增 refs：

```ts
const selectionAnchorRequestRef = useRef<{
  assetId: string;
  requestId: number;
  startedAt: number;
  cancelledByUser: boolean;
} | null>(null);
const selectionAnchorRequestIdRef = useRef(0);
const anchorTimersRef = useRef<number[]>([]);
const isProgrammaticScrollRef = useRef(false);
```

点击选择时：

```ts
function handleSelectAsset(assetId: string) {
  setSelectedAssetId((currentAssetId) => {
    const nextAssetId = currentAssetId === assetId ? null : assetId;
    if (nextAssetId) {
      selectionAnchorRequestIdRef.current += 1;
      selectionAnchorRequestRef.current = {
        assetId: nextAssetId,
        requestId: selectionAnchorRequestIdRef.current,
        startedAt: performance.now(),
        cancelledByUser: false
      };
    } else {
      selectionAnchorRequestRef.current = null;
    }
    return nextAssetId;
  });
}
```

监听用户主动滚动：

```ts
useEffect(() => {
  const container = scrollRef?.current;
  if (!container) {
    return;
  }

  function handleUserScrollIntent() {
    if (isProgrammaticScrollRef.current) {
      return;
    }

    if (selectionAnchorRequestRef.current) {
      selectionAnchorRequestRef.current.cancelledByUser = true;
    }
  }

  container.addEventListener("wheel", handleUserScrollIntent, { passive: true });
  container.addEventListener("touchmove", handleUserScrollIntent, { passive: true });
  return () => {
    container.removeEventListener("wheel", handleUserScrollIntent);
    container.removeEventListener("touchmove", handleUserScrollIntent);
  };
}, [scrollRef]);
```

自动锚定函数使用同步滚动，不用 smooth：

```ts
function anchorSelectedAssetIntoFirstScreen(assetId: string) {
  const container = scrollRef?.current;
  if (!container) {
    return false;
  }

  const target = container.querySelector<HTMLElement>(
    `[data-inspiration-asset-id="${CSS.escape(assetId)}"]`
  );
  if (!target) {
    return false;
  }

  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const firstScreenTop = containerRect.top + 16;
  const firstScreenBottom = containerRect.top + Math.min(containerRect.height * 0.72, 560);

  if (targetRect.top >= firstScreenTop && targetRect.top <= firstScreenBottom) {
    return true;
  }

  isProgrammaticScrollRef.current = true;
  container.scrollTop = Math.max(
    0,
    container.scrollTop + targetRect.top - containerRect.top - 16
  );
  window.setTimeout(() => {
    isProgrammaticScrollRef.current = false;
  }, 80);
  return true;
}
```

选择后安排多次校正：

```ts
function scheduleSelectedAssetAnchor(assetId: string, requestId: number) {
  clearAnchorTimers();
  const delays = [0, 32, 96, 180, 320, 520];

  for (const delay of delays) {
    const timerId = window.setTimeout(() => {
      const request = selectionAnchorRequestRef.current;
      if (
        !request ||
        request.requestId !== requestId ||
        request.assetId !== assetId ||
        request.cancelledByUser
      ) {
        return;
      }

      window.requestAnimationFrame(() => {
        const activeRequest = selectionAnchorRequestRef.current;
        if (!activeRequest || activeRequest.requestId !== requestId) {
          return;
        }
        anchorSelectedAssetIntoFirstScreen(assetId);
      });
    }, delay);
    anchorTimersRef.current.push(timerId);
  }
}
```

触发点：

```ts
useEffect(() => {
  const request = selectionAnchorRequestRef.current;
  if (!request || !selectedAsset) {
    return;
  }

  scheduleSelectedAssetAnchor(request.assetId, request.requestId);
  return clearAnchorTimers;
}, [
  selectedAsset?.id,
  gridSelectedAssetId,
  tileWidth,
  visibleAssets.length
]);
```

### 5.4 Grid 布局稳定信号

如果上面的有界重复校正仍不够稳定，在 `InspirationMasonryGrid` 增加 `onLayoutVersionChange` 或 `layoutVersion` 回调：

```ts
type InspirationMasonryGridProps = {
  // ...
  onLayoutSettled?: () => void;
};
```

在 `ResizeObserver` 更新 `containerWidth` 后的下一帧调用：

```ts
requestAnimationFrame(() => onLayoutSettled?.());
```

`InspirationLibraryPage` 收到后，如果当前存在未取消的 `selectionAnchorRequestRef`，再执行一次 `anchorSelectedAssetIntoFirstScreen`。

不要为了锚定在 render 期间读 DOM。DOM 读取应只出现在事件、effect、rAF 中。

### 5.5 验收标准

1. 点击截图中箭头指向的那张中下位置图片，详情栏打开后，选中图片仍在列表第一屏可见。
2. 点击第一列、第二列、最后一列、长图、方图、横图，都能保持第一屏可见。
3. 调整缩放滑块后重新点击图片，仍能锚定。
4. 用户点击图片后立刻用滚轮滚动，系统不再持续拉回。
5. 关闭详情或按 Escape 不应触发滚动抖动。

## 六、P0：插件 `Command + 右键` 与双击 `Command` 截图保存修复

### 6.1 先确认真实根因

用户截图里的错误：

```text
插件未授权连接 Image2，请重新注册本机桥接
```

对应 Chrome Native Messaging：

```text
Access to the specified native messaging host is forbidden.
```

含义不是图片识别失败，而是当前扩展 ID 没有被 `com.image2.capture` native host manifest 授权。

开发时必须同时修两层：

1. 授权修复与诊断体验：用户能明确修复当前扩展 ID。
2. 快捷采集链路：`Command + 右键` 与截图保存都必须复用同一条可靠提交链路，并在授权正确时成功。

### 6.2 Native host 授权修复

文件：

```text
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/src/content/page-overlay.ts
```

必须确认安装脚本写出的 manifest：

```json
{
  "name": "com.image2.capture",
  "description": "Image2 browser capture bridge",
  "path": "/absolute/path/to/image2_capture_host",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://当前扩展ID/"]
}
```

要求：

- `allowed_origins` 必须包含尾部 `/`。
- `path` 必须是绝对路径。
- host binary 必须存在并可执行。
- `image2_capture_host --health-check` 必须返回 `{ "ok": true, "name": "com.image2.capture" }`。
- 支持 `--browser chrome|canary|chromium|edge`。
- `doctor:capture-host` 失败时必须输出一条可复制的修复命令。

用户现场修复命令：

```bash
npm run build:extension
npm run install:capture-host -- <chrome://extensions 中当前 Image2 Capture 的扩展ID> --browser chrome
npm run doctor:capture-host -- <同一个扩展ID> --browser chrome
```

然后在 `chrome://extensions` 里重载 Image2 Capture。若当前浏览器是 Canary 或 Edge，替换 `--browser` 参数。

### 6.3 Popup 必须提供一键复制修复命令

当前 popup 已展示扩展 ID 和命令，但还不够强。新增：

- “复制修复命令”按钮。
- “复制扩展 ID”按钮。
- `doctor` 命令也展示出来。

示例展示：

```text
当前扩展 ID：abcdefghijklmnopabcdefghijklmnop

安装/重装桥接：
npm run install:capture-host -- abcdefghijklmnopabcdefghijklmnop --browser chrome

检查桥接：
npm run doctor:capture-host -- abcdefghijklmnopabcdefghijklmnop --browser chrome
```

如果 `navigator.clipboard.writeText` 不可用，选中命令文本即可，不要报错。

### 6.4 错误 toast 不要只显示“保存失败”

`content/page-overlay.ts` 当前 toast 宽度较短，错误会被截断。对 native host 错误：

- toast 可保持短提示；
- 但错误消息中应出现“打开扩展弹窗复制修复命令”；
- `NATIVE_HOST_ACCESS_FORBIDDEN` 不应落入默认“保存失败”。

`getCaptureErrorMessage` 建议：

```ts
if (response?.errorCode === "NATIVE_HOST_ACCESS_FORBIDDEN") {
  return "插件未授权连接 Image2，请打开插件弹窗复制修复命令";
}
```

同时 service worker 的 `getNativeHostErrorResponse` 中可附带当前扩展 ID：

```ts
message: `Image2 插件未被授权连接本机桥接。当前扩展 ID：${runtime.id}`
```

### 6.5 `Command + 右键` 快捷保存链路

文件：

```text
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/shared/image-target.ts
browser-extension/image2-capture/src/background/service-worker.ts
```

修改要求：

1. 将 content script 注入时机改为：

```json
"run_at": "document_start"
```

2. 因为 `document_start` 更早，所有向 `document.documentElement` append host 的逻辑必须有安全封装：

```ts
function appendInjectedHost(host: HTMLElement) {
  const root = document.documentElement || document.body;
  if (root) {
    root.append(host);
    return;
  }

  document.addEventListener(
    "DOMContentLoaded",
    () => document.documentElement.append(host),
    { once: true }
  );
}
```

3. `contextmenu` 使用 capture 监听，保留：

```ts
window.addEventListener("contextmenu", handler, { capture: true });
```

4. 只有 `event.metaKey` 或 `event.altKey` 时阻止默认菜单，避免普通右键被插件劫持。
5. 找不到图片时显示“未识别到可采集素材”，不要提交空请求。
6. 采集成功与截图采集一样走 `submitCaptureRequest`。
7. `submitCaptureRequest` 必须把 native host 的错误码映射成明确文案。

验收时要在普通图片站、Pinterest/Instagram 类瀑布流站点、视频封面上分别测试。

### 6.6 双击 Command 截图保存链路

当前 content script 已有截图框选雏形，继续补齐并验证：

1. 截图快捷键只在顶层 frame 安装：

```ts
if (window.self === window.top) {
  installScreenshotSelectionCapture();
}
```

2. 双击 Command 检测使用 `performance.now()`，窗口建议 `420ms`。
3. 输入框、textarea、select、contenteditable 中不触发。
4. 截图模式 active 时再次双击 Command 不重复创建 overlay。
5. `Esc` 取消并清理所有 listener。
6. 框选区域小于 `12px x 12px` 时提示区域太小。
7. 保存前隐藏插件 overlay、右侧采集角标和截图框本身，再调用 `chrome.tabs.captureVisibleTab`。
8. 使用 `OffscreenCanvas` 裁剪可见区域，得到 PNG data URL。
9. 截图请求的 userAction 必须是：

```ts
{
  modifier: "double-meta",
  mouseButton: "screenshot",
  clientX,
  clientY,
  rect
}
```

10. Native host Rust 端必须允许：

```rust
("screenshot", "double-meta")
```

11. 截图保存成功后，Image2 客户端通过 `consumePendingBrowserCaptures()` 导入灵感采集。

截图语义说明：本功能保存的是框选区域的网页可见截图。因此框选区域里的图片、视频当前帧、文字和网页视觉都会被保存成一张 PNG 图片；不是下载视频原文件。

### 6.7 Service worker 截图权限

`captureVisibleTab` 失败时，不要吞掉错误。`IMAGE2_CAPTURE_VISIBLE_REGION` 返回的 message 需要包含 Chrome lastError，例如：

```text
Cannot access contents of the page. Extension manifest must request permission...
```

manifest 必须保留：

```json
"permissions": ["nativeMessaging", "storage", "notifications", "activeTab"],
"host_permissions": ["<all_urls>"]
```

如果测试发现 `captureVisibleTab` 在某些页面仍提示权限不足，再评估是否需要额外 `"tabs"` permission。不要先盲目加权限。

### 6.8 端到端验收

1. 加载 `browser-extension/image2-capture/dist` 到 Chrome。
2. 打开插件 popup，确认扩展 ID 与修复命令展示正确。
3. 执行：

```bash
npm run build:extension
npm run install:capture-host -- <当前扩展ID> --browser chrome
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

4. 重载扩展。
5. 在网页图片上 `Command + 右键`，toast 显示保存成功。
6. 回到 Image2 应用，触发 focus 或 visibility visible 后，新素材出现在灵感采集。
7. 连续按两下 `Command`，出现截图遮罩。
8. 框选包含图片或视频画面的区域，松开后保存成功。
9. 回到 Image2 应用后，截图作为新灵感素材出现。
10. 故意用错误扩展 ID 安装 host 后，快捷采集应提示授权错误，并引导打开插件弹窗复制修复命令，不再只显示“保存失败”。

## 七、开发顺序

建议按以下顺序执行，便于定位问题：

1. 先完成画布历史类型、序列化、打开项目恢复和保存项目 snapshot。
2. 跑通画布历史退出重进的手动验收。
3. 修复灵感详情选图自动锚定，先验证用户截图中的中下位置图片。
4. 构建插件，修复 popup、toast、manifest 注入时机。
5. 执行 native host install/doctor，确认授权错误消失。
6. 分别验证 `Command + 右键`、拖拽角标、双击 `Command` 截图。
7. 最后跑项目检查命令。

## 八、验证命令

先查看 `package.json`，使用项目已有脚本。建议最少运行：

```bash
npm run typecheck
npm run build
npm run build:extension
cargo test --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml
```

插件本机桥接验证：

```bash
npm run install:capture-host -- <当前扩展ID> --browser chrome
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

如果本阶段只改前端文档或类型而未触碰 Rust，可说明未运行 cargo；如果触碰 native host，必须至少跑 `cargo test` 或 `cargo build --release --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml`。

## 九、回归清单

画布：

- 新建项目后历史为空。
- 生成、拖动、缩放、重命名会产生历史。
- 选中、取消选中不产生历史。
- 退出项目再进入，历史仍在。
- 点击历史面板旧步骤后刷新，仍保持该历史分支状态。

灵感详情：

- 选中任意瀑布流图片，详情打开后选中图在第一屏。
- 用户手动滚动后不被自动拉回。
- 缩放滑块变化后仍可正确锚定。
- Escape 关闭详情不抖动。

插件：

- Popup 能看到当前扩展 ID、安装命令、检查命令。
- `doctor:capture-host` 通过。
- `Command + 右键` 成功保存。
- 双击 `Command` 截图成功保存。
- 授权错误、host 不存在、host 退出、截图权限失败都有明确提示。
- 原有拖拽角标采集不回退。

## 十、交付说明模板

完成后给用户回复时，说明：

```text
已完成：
1. 画布历史已随项目持久化，退出重进仍可查看和回撤。
2. 灵感详情打开后，选中图片会在布局稳定后锚定到第一屏；用户主动滚动不会被强行拉回。
3. 插件快捷采集链路已修复，Command + 右键与双击 Command 截图都走同一条 native host 保存链路，并补齐授权诊断。

已验证：
- npm run typecheck
- npm run build
- npm run build:extension
- npm run doctor:capture-host -- <扩展ID> --browser chrome
```

如果没有实际扩展 ID 或无法在本机 Chrome 验证，必须明确说明“未完成浏览器端手动验收”，不要假装通过。
