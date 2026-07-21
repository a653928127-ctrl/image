# Image2 项目画布自动保存与 200 步撤销开发文档 v21

## 目标

修复项目画布编辑状态丢失问题，并为项目编辑增加撤销/重做能力。

用户要求：

1. 打开项目后对图片进行移动、缩放、生成追加、重命名等编辑，退出项目再重新打开时，必须展示上一次编辑后的样式。
2. 在项目中进行编辑或其他可逆操作后，需要支持回撤后退，最多后退 200 步。
3. 撤销/重做要接近 Figma、设计工具的使用体验，不能因为拖拽、缩放等高频交互导致卡顿或历史栈爆炸。

## 必须参考

本项目是 React + Tauri + shadcn/ui + Tailwind CSS。修改 React 代码时必须参考：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

重点遵守：

- 不要在父组件函数体内部定义子组件。
- 能从 state/props 推导的数据不要用 effect 重复同步。
- 状态更新依赖旧值时必须用函数式 setState。
- 高频拖拽、缩放、画布平移不要每一帧都写入历史栈或持久化层。
- 自动保存要 debounce/throttle，不能每个 pointermove 都写 localStorage/Tauri command。
- Tauri 持久化命令要有类型明确的 request/response，React 层不要直接处理高权限文件系统逻辑。

## 当前根因

重点检查：

```text
src/app/App.tsx
src/features/generation/types.ts
src/features/projects/types.ts
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
```

当前 `App.tsx` 里打开项目的逻辑是：

```ts
function handleOpenProject(projectId: string) {
  const project = projects.find((item) => item.id === projectId);
  if (!project) {
    return;
  }

  const document = createCanvasDocumentFromProject(project);
  setCanvasDocument(document);
  setActiveRoute("canvas");
}
```

而 `createCanvasDocumentFromProject(project)` 每次都是根据 `project.generatedImages` 重新创建 `nodes`：

```ts
nodes: createCanvasNodes(
  project.generatedImages.map(...),
  120,
  120
),
selectedNodeId: null,
viewport: createInitialCanvasViewport(),
```

所以用户在画布中对图片做过的移动、缩放、尺寸、视图位置等编辑，只存在于当前 `canvasDocument` state 中。退出项目再打开时，系统重新用生成图片列表构造默认画布，之前编辑状态自然丢失。

另一个问题是：

```ts
function handleCanvasDocumentChange(updater: CanvasDocumentUpdater) {
  setCanvasDocument((currentDocument) => {
    if (!currentDocument) {
      return currentDocument;
    }

    return typeof updater === "function" ? updater(currentDocument) : updater;
  });
}
```

这里只更新 `canvasDocument`，没有同步写回 `projects`，也没有持久化到 Tauri/localStorage。

## 总体设计

需要把项目画布状态变成项目数据的一部分，并引入两个独立机制：

1. **自动保存 Auto Save**：负责退出项目、关闭页面、重新进入后不丢画布状态。
2. **撤销/重做 History**：负责当前编辑会话内的后退和前进，最多 200 步。

两者不要混在一起：

- 自动保存保存的是当前最终状态。
- 撤销栈保存的是可回退快照或 patch。
- 高频交互期间可以实时更新 UI，但只在一次交互结束时记录历史点。

## 数据模型修改

### 1. 给项目增加画布快照

建议在：

```text
src/features/projects/types.ts
```

新增：

```ts
import type { CanvasDocument } from "@/features/generation/types";

export type ProjectCanvasSnapshot = Omit<CanvasDocument, "selectedNodeId"> & {
  schemaVersion: 1;
  selectedNodeId?: string | null;
};
```

然后扩展：

```ts
export type GeneratedProject = Project & {
  generatedImages: GeneratedProjectImage[];
  canvasDocument?: ProjectCanvasSnapshot;
};
```

说明：

- `canvasDocument` 是项目画布状态的持久化来源。
- `generatedImages` 继续保留，用于最近项目封面、项目列表、生成记录等。
- `canvasDocument.assets` 和 `generatedImages` 会有一定重复，短期可以接受。后续可以再做资产表归一化。
- `selectedNodeId` 可以保存，也可以打开项目时重置为 `null`。本次重点是画布视觉状态不丢，建议打开项目时默认清空选中态，避免重进项目后右侧对话栏误以为用户仍在编辑某张图。

### 2. 创建项目时立即写入空画布快照

修改 `createBlankGeneratedProject` 或调用处，让新项目一创建就带上空画布：

```ts
const project = createBlankGeneratedProject({ canvasId, now, projectId });
const document = createBlankCanvasDocument({ project, now });

const projectWithCanvas = {
  ...project,
  canvasDocument: toProjectCanvasSnapshot(document)
};
```

### 3. 生成图片创建项目时保存画布快照

当前生成成功后会：

```ts
const document = {
  ...createCanvasDocumentFromAssets(generatedAssets),
  id: canvasId,
  name: getProjectNameFromPrompt(request.prompt),
  projectId
};

setCanvasDocument(document);
setProjects((currentProjects) => [
  createProjectFromGeneratedAssets(...),
  ...currentProjects
]);
```

需要改成：

```ts
const project = createProjectFromGeneratedAssets(...);
const projectWithCanvas = {
  ...project,
  canvasDocument: toProjectCanvasSnapshot(document)
};
```

### 4. 打开项目时优先读取保存过的画布快照

替换 `handleOpenProject` 逻辑：

```ts
function handleOpenProject(projectId: string) {
  const project = projects.find((item) => item.id === projectId);
  if (!project) {
    return;
  }

  const document = project.canvasDocument
    ? fromProjectCanvasSnapshot(project.canvasDocument, project)
    : createCanvasDocumentFromProject(project);

  setCanvasDocument({
    ...document,
    selectedNodeId: null
  });
  resetCanvasHistory(document);
  setActiveRoute("canvas");
}
```

兼容逻辑：

- 老项目没有 `canvasDocument` 时，继续用 `createCanvasDocumentFromProject(project)` 构造一次。
- 构造完成后要自动写回 `project.canvasDocument`，避免下次仍然重建。

## 自动保存设计

### 1. 每次画布文档变化都同步到项目内存状态

修改 `handleCanvasDocumentChange`：

```ts
function handleCanvasDocumentChange(
  updater: CanvasDocumentUpdater,
  options?: CanvasDocumentChangeOptions
) {
  setCanvasDocument((currentDocument) => {
    if (!currentDocument) {
      return currentDocument;
    }

    const nextDocument =
      typeof updater === "function" ? updater(currentDocument) : updater;

    const normalizedDocument = {
      ...nextDocument,
      updatedAt: nextDocument.updatedAt ?? new Date().toISOString()
    };

    setProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === normalizedDocument.projectId
          ? syncProjectFromCanvasDocument(project, normalizedDocument)
          : project
      )
    );

    if (options?.history !== "skip") {
      pushCanvasHistory(currentDocument, normalizedDocument, options);
    }

    schedulePersistProjectCanvas(normalizedDocument.projectId, normalizedDocument);

    return normalizedDocument;
  });
}
```

注意：

- `setProjects` 在 `setCanvasDocument` 内部调用虽然可行，但要保持逻辑简单。也可以封装成 reducer，让项目和画布一起更新。
- 如果项目后续变复杂，建议把 `projects + canvasDocument + history` 收敛到 `useReducer`。
- `schedulePersistProjectCanvas` 只负责持久化，不负责 UI 更新。

### 2. 同步项目封面和图片列表

实现：

```ts
function syncProjectFromCanvasDocument(
  project: GeneratedProject,
  document: CanvasDocument
): GeneratedProject {
  return {
    ...project,
    name: document.name,
    canvasId: document.id,
    canvasDocument: toProjectCanvasSnapshot(document),
    generatedImages: mergeGeneratedProjectImages(project.generatedImages, document.assets),
    coverAssetIds: getCoverAssetIdsFromCanvas(document),
    updatedAt: document.updatedAt
  };
}
```

封面规则：

- 优先按画布 `nodes` 的显示顺序取前 4 个 node 对应的 assetId。
- 如果画布没有 node，则使用项目已有 `coverAssetIds`。
- 最近项目和所有项目展示要继续和项目数据一致。

```ts
function getCoverAssetIdsFromCanvas(document: CanvasDocument) {
  return document.nodes.slice(0, 4).map((node) => node.assetId);
}
```

### 3. 持久化层

短期可以先用 localStorage，后续必须迁移到 Tauri command。

#### 短期 localStorage

新增：

```text
src/lib/project/project-storage.ts
```

示例：

```ts
const PROJECT_STORAGE_KEY = "image2.projects.v1";

export function loadStoredProjects(): GeneratedProject[] {
  const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return validateProjects(parsed);
  } catch {
    return [];
  }
}

export function saveStoredProjects(projects: GeneratedProject[]) {
  localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(projects));
}
```

要求：

- 必须有 `schemaVersion`。
- 解析失败不要让应用崩溃。
- 如果 localStorage 内容损坏，回退到 mock/default 数据并给开发日志。

#### 正式 Tauri command

在 `src/lib/tauri/commands.ts` 预留：

```ts
export type SaveProjectCanvasRequest = {
  projectId: string;
  canvasDocument: ProjectCanvasSnapshot;
};

export function saveProjectCanvas(request: SaveProjectCanvasRequest) {
  return invokeCommand<ProjectCanvasSnapshot>("save_project_canvas", { request });
}

export function getProjectCanvas(request: { projectId: string }) {
  return invokeCommand<ProjectCanvasSnapshot | null>("get_project_canvas", {
    request
  });
}
```

Tauri 后端要求：

- 存储位置放在应用数据目录，不要写到 React 代码可直接访问的任意路径。
- request 入参必须校验 projectId、canvasDocument.id、nodes、assets、viewport。
- 保存失败要返回可处理错误码，React 层展示“自动保存失败，可稍后重试”。

### 4. 自动保存节流策略

不要每次拖拽 pointermove 都持久化。

实现一个 debounce：

```ts
const autosaveTimerRef = useRef<number | null>(null);
const pendingAutosaveDocumentRef = useRef<CanvasDocument | null>(null);

function schedulePersistProjectCanvas(projectId: string, document: CanvasDocument) {
  pendingAutosaveDocumentRef.current = document;

  if (autosaveTimerRef.current !== null) {
    window.clearTimeout(autosaveTimerRef.current);
  }

  autosaveTimerRef.current = window.setTimeout(() => {
    autosaveTimerRef.current = null;
    const pendingDocument = pendingAutosaveDocumentRef.current;
    pendingAutosaveDocumentRef.current = null;
    if (!pendingDocument) {
      return;
    }

    persistProjectCanvas(projectId, pendingDocument);
  }, 600);
}
```

退出项目、切换路由、窗口隐藏前必须 flush：

```ts
function flushProjectCanvasAutosave() {
  if (autosaveTimerRef.current !== null) {
    window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = null;
  }

  const pendingDocument = pendingAutosaveDocumentRef.current;
  pendingAutosaveDocumentRef.current = null;
  if (pendingDocument) {
    persistProjectCanvas(pendingDocument.projectId, pendingDocument);
  }
}
```

监听：

```ts
useEffect(() => {
  function handleBeforeUnload() {
    flushProjectCanvasAutosave();
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "hidden") {
      flushProjectCanvasAutosave();
    }
  }

  window.addEventListener("beforeunload", handleBeforeUnload);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    window.removeEventListener("beforeunload", handleBeforeUnload);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    flushProjectCanvasAutosave();
  };
}, []);
```

## 撤销/重做设计

### 1. 历史栈类型

新增：

```text
src/features/canvas-history/types.ts
```

或放在：

```text
src/features/generation/types.ts
```

建议：

```ts
export type CanvasHistoryEntry = {
  id: string;
  label: string;
  before: CanvasDocument;
  after: CanvasDocument;
  createdAt: string;
};

export type CanvasHistoryState = {
  past: CanvasHistoryEntry[];
  future: CanvasHistoryEntry[];
  limit: number;
};
```

历史栈最大数量：

```ts
export const CANVAS_HISTORY_LIMIT = 200;
```

### 2. 不要把所有变化都入历史

以下操作需要进入历史：

- 移动图片节点。
- 缩放图片节点。
- 删除图片节点。
- 新增生成图片到画布。
- 改项目名称。
- 改图片锁定、旋转、图层顺序等后续编辑操作。
- 批量导入/加入图片到画布。

以下操作默认不进入历史：

- 选中/取消选中图片。
- 仅移动画布视口 pan。
- 仅缩放画布视口 zoom。
- 打开/关闭模型选择弹窗。
- 输入框临时输入内容。

说明：

- 视口平移和缩放是否入历史，设计工具通常不入历史。本项目当前需求是“编辑或者其他操作后可回撤”，建议先不把视口导航放入历史，避免用户按撤销时画面乱跳。

### 3. 高频拖拽和缩放只记录一次历史

当前 `CanvasViewport.tsx` 中拖拽和缩放会通过 `queueNodePatch` 在 pointermove 中不断更新节点。不能每次 `queueNodePatch` 都 push history。

正确方式：

1. pointerdown 开始交互时，记录交互前的 `beforeDocument` 到 ref。
2. pointermove 期间只更新 UI，不入历史。
3. pointerup / pointercancel / lostpointercapture / window blur 结束交互时，比较 `beforeDocument` 和最终 `afterDocument`。
4. 如果节点位置或尺寸真的变化了，再 push 一条历史。

示例：

```ts
const interactionBeforeDocumentRef = useRef<CanvasDocument | null>(null);

function beginInteraction(interaction: CanvasInteraction) {
  interactionBeforeDocumentRef.current = latestDocumentRef.current;
  // existing logic...
}

function endInteraction(reason: string) {
  flushPendingNodePatch();

  const beforeDocument = interactionBeforeDocumentRef.current;
  const afterDocument = latestDocumentRef.current;
  interactionBeforeDocumentRef.current = null;

  if (beforeDocument && shouldRecordCanvasHistory(beforeDocument, afterDocument)) {
    onCommitHistory?.({
      before: beforeDocument,
      after: afterDocument,
      label: getHistoryLabel(activeInteractionRef.current)
    });
  }

  // existing cleanup...
}
```

更推荐的接口是把历史提交集中在 `App.tsx`，`CanvasViewport` 只告诉外部“这次交互结束了”：

```ts
onCommitDocumentChange(beforeDocument, afterDocument, {
  label: "移动图片"
});
```

### 4. App 层历史管理

在 `App.tsx` 中维护：

```ts
const [canvasHistory, setCanvasHistory] = useState<CanvasHistoryState>({
  past: [],
  future: [],
  limit: CANVAS_HISTORY_LIMIT
});
```

打开项目或新建项目时重置历史：

```ts
function resetCanvasHistory() {
  setCanvasHistory({
    past: [],
    future: [],
    limit: CANVAS_HISTORY_LIMIT
  });
}
```

push 历史：

```ts
function pushCanvasHistory(
  before: CanvasDocument,
  after: CanvasDocument,
  label: string
) {
  if (!hasMeaningfulCanvasChange(before, after)) {
    return;
  }

  setCanvasHistory((history) => {
    const entry: CanvasHistoryEntry = {
      id: createId("history"),
      label,
      before,
      after,
      createdAt: new Date().toISOString()
    };

    return {
      past: [...history.past, entry].slice(-history.limit),
      future: [],
      limit: history.limit
    };
  });
}
```

撤销：

```ts
function undoCanvasChange() {
  setCanvasHistory((history) => {
    const entry = history.past.at(-1);
    if (!entry) {
      return history;
    }

    applyCanvasDocumentFromHistory(entry.before);

    return {
      ...history,
      past: history.past.slice(0, -1),
      future: [entry, ...history.future].slice(0, history.limit)
    };
  });
}
```

重做：

```ts
function redoCanvasChange() {
  setCanvasHistory((history) => {
    const entry = history.future[0];
    if (!entry) {
      return history;
    }

    applyCanvasDocumentFromHistory(entry.after);

    return {
      ...history,
      past: [...history.past, entry].slice(-history.limit),
      future: history.future.slice(1)
    };
  });
}
```

应用历史快照时必须跳过再次入历史：

```ts
function applyCanvasDocumentFromHistory(document: CanvasDocument) {
  handleCanvasDocumentChange(document, {
    history: "skip",
    autosave: "schedule"
  });
}
```

### 5. 快捷键

在 `CanvasWorkspacePage` 或 `App.tsx` 中监听：

```ts
useEffect(() => {
  function handleKeyDown(event: KeyboardEvent) {
    if (isEditableTarget(event.target)) {
      return;
    }

    const isUndo =
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === "z";
    const isRedo =
      (event.metaKey || event.ctrlKey) &&
      ((event.shiftKey && event.key.toLowerCase() === "z") ||
        event.key.toLowerCase() === "y");

    if (isUndo) {
      event.preventDefault();
      undoCanvasChange();
      return;
    }

    if (isRedo) {
      event.preventDefault();
      redoCanvasChange();
    }
  }

  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, [undoCanvasChange, redoCanvasChange]);
```

快捷键要求：

- macOS：`Command + Z` 撤销，`Command + Shift + Z` 重做。
- Windows/Linux：`Ctrl + Z` 撤销，`Ctrl + Y` 或 `Ctrl + Shift + Z` 重做。
- 光标在输入框、textarea、contenteditable 中时，不要拦截快捷键。

### 6. UI 按钮

建议在画布顶部标题栏加入两个 icon 按钮：

- Undo：`Undo2`
- Redo：`Redo2`

来自 `lucide-react`。

按钮状态：

```ts
const canUndo = canvasHistory.past.length > 0;
const canRedo = canvasHistory.future.length > 0;
```

UI 要求：

- 无历史时置灰 disabled。
- hover tooltip 显示“撤销 Command+Z”“重做 Command+Shift+Z”。
- 不要用大段文字按钮。

## 哪些现有函数需要调整

### `handleCanvasDocumentChange`

必须支持 options：

```ts
type CanvasDocumentChangeOptions = {
  history?: "record" | "skip";
  historyLabel?: string;
  autosave?: "schedule" | "skip";
};
```

默认：

```ts
history: "record"
autosave: "schedule"
```

但注意：不要让选择节点、视口移动这些操作默认进入历史。可以在调用方显式传：

```ts
onDocumentChange(updater, { history: "skip" });
```

### `CanvasWorkspacePage.updateNode`

当前：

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

需要改成：

```ts
function updateNode(
  nodeId: string,
  patch: Partial<CanvasImageNode>,
  options?: CanvasDocumentChangeOptions
) {
  onDocumentChange(
    (currentDocument) => ({
      ...currentDocument,
      nodes: currentDocument.nodes.map((node) =>
        node.id === nodeId ? { ...node, ...patch } : node
      ),
      updatedAt: new Date().toISOString()
    }),
    options
  );
}
```

### `handleSelectNode`

选中状态不进历史，但可以自动保存也可以不保存。建议不保存：

```ts
onDocumentChange(
  (currentDocument) => ({
    ...currentDocument,
    selectedNodeId: nodeId
  }),
  { history: "skip", autosave: "skip" }
);
```

### `CanvasViewport.queueNodePatch`

拖拽和缩放中的 `onUpdateNode` 需要传 `{ history: "skip", autosave: "skip" }`，交互结束时统一提交最终状态。

建议改接口：

```ts
onUpdateNode: (
  nodeId: string,
  patch: Partial<CanvasImageNodeType>,
  options?: CanvasDocumentChangeOptions
) => void;
```

### `appendAssetsToCanvasDocument`

生成结果加入画布必须入历史：

```ts
handleCanvasDocumentChange(
  (currentDocument) => appendAssetsToCanvasDocument(...),
  { history: "record", historyLabel: "生成图片" }
);
```

如果是在新建空项目里第一次生成，历史也要记录，这样用户可以撤销这次生成加入画布。

### `handleRenameProject`

项目重命名需要自动保存，也建议入历史：

```ts
handleCanvasDocumentChange(
  (currentDocument) =>
    currentDocument.projectId === projectId
      ? { ...currentDocument, name: normalizedName, updatedAt }
      : currentDocument,
  { history: "record", historyLabel: "重命名项目" }
);
```

同时同步 `projects` 中的 `name`。

## 变化比较函数

为了避免无意义历史，新增：

```text
src/components/canvas/canvas-document-utils.ts
```

实现：

```ts
export function hasMeaningfulCanvasChange(
  before: CanvasDocument,
  after: CanvasDocument
) {
  if (before.name !== after.name) {
    return true;
  }

  if (before.assets.length !== after.assets.length) {
    return true;
  }

  if (before.nodes.length !== after.nodes.length) {
    return true;
  }

  const beforeNodes = new Map(before.nodes.map((node) => [node.id, node]));

  for (const afterNode of after.nodes) {
    const beforeNode = beforeNodes.get(afterNode.id);
    if (!beforeNode) {
      return true;
    }

    if (
      beforeNode.x !== afterNode.x ||
      beforeNode.y !== afterNode.y ||
      beforeNode.width !== afterNode.width ||
      beforeNode.height !== afterNode.height ||
      beforeNode.rotation !== afterNode.rotation ||
      beforeNode.locked !== afterNode.locked
    ) {
      return true;
    }
  }

  return false;
}
```

不要把 `selectedNodeId`、`viewport.panX`、`viewport.panY`、`viewport.zoom` 放进默认 meaningful change，除非产品决定视口也支持撤销。

自动保存仍然可以保存 viewport，因为用户重进项目时可以回到上次视角。但撤销栈默认不把视口变化当作可撤销编辑。

## 历史快照内存控制

最多 200 步，但每步存整份 `CanvasDocument` 可能变大。当前项目图片数量有限时可以先用整份快照，简单稳定。

必须加限制：

```ts
past: [...history.past, entry].slice(-200)
```

后续如果画布上图片很多，再改成 patch/diff：

```ts
type CanvasHistoryEntry =
  | { type: "node_patch"; nodeId: string; before: CanvasImageNode; after: CanvasImageNode }
  | { type: "document_snapshot"; before: CanvasDocument; after: CanvasDocument };
```

本阶段优先完整可靠，不要过早引入复杂 diff。

## 自动保存状态提示

建议在画布顶部右侧加轻量状态：

```text
已保存
保存中...
保存失败
```

要求：

- 状态要克制，不要打断用户。
- 保存失败时可以显示 toast，但不要阻塞继续编辑。
- 下次保存成功后恢复“已保存”。

状态类型：

```ts
type AutosaveStatus = "idle" | "saving" | "saved" | "error";
```

## 验收标准

### 自动保存

必须验证：

1. 新建项目进入空画布，生成一张图，返回首页，再打开该项目，图片仍在画布中。
2. 在画布中拖动图片位置，返回首页，再打开项目，图片位置保持拖动后的位置。
3. 在画布中缩放图片，返回首页，再打开项目，图片尺寸保持缩放后的尺寸。
4. 修改项目名称，返回首页和所有项目页，项目名称都更新。
5. 重新打开项目后，项目名称也保持更新。
6. 连续生成多张图后，返回首页最近项目封面展示和画布内容一致。
7. 刷新页面或重启 Tauri 客户端后，项目画布仍保持上次保存状态。
8. 保存失败时不应导致 UI 崩溃，要有可理解提示。

### 撤销/重做

必须验证：

1. 拖动图片一次，按 `Command/Ctrl + Z`，图片回到拖动前位置。
2. 拖动图片一次，拖动过程中不会生成几十条历史；一次拖动只消耗一步撤销。
3. 缩放图片一次，按撤销，尺寸回到缩放前。
4. 生成图片加入画布后，按撤销，新生成的图片从画布移除。
5. 撤销后按重做，图片重新出现或恢复到后一个位置。
6. 连续执行超过 200 次可撤销操作，最多只能回退最近 200 步，应用不卡顿。
7. 选中图片、取消选中图片、打开模型弹窗不进入撤销栈。
8. 在输入框内按 `Command/Ctrl + Z` 时，只撤销输入框文字，不触发画布撤销。
9. 切换到另一个项目时，撤销栈重置，不会把 A 项目的历史应用到 B 项目。
10. 撤销/重做后自动保存生效，返回再打开项目展示撤销/重做后的最终状态。

## 建议实施顺序

1. 扩展 `GeneratedProject` 类型，加入 `canvasDocument`。
2. 实现 `toProjectCanvasSnapshot`、`fromProjectCanvasSnapshot`、`syncProjectFromCanvasDocument`。
3. 修改新建项目、生成项目、打开项目逻辑，确保打开项目优先使用 `project.canvasDocument`。
4. 修改 `handleCanvasDocumentChange`，让画布变化同步到项目内存状态。
5. 增加 localStorage 或 Tauri command 持久化，先保证重启后不丢。
6. 增加 autosave debounce 和 flush。
7. 增加 canvas history 类型和 push/undo/redo 方法。
8. 改造 `CanvasViewport`，拖拽/缩放过程中跳过历史，交互结束后提交一条历史。
9. 给画布顶部加撤销/重做 icon 按钮和快捷键。
10. 跑类型检查、lint/build，并按验收标准手测。

## 关键提醒

这次修复的核心不是“保存 generatedImages”，而是保存整个 `CanvasDocument`。

如果继续用 `createCanvasDocumentFromProject(project)` 每次重建画布，用户所有编辑都会丢。正确方向是：

```text
项目打开时：project.canvasDocument -> CanvasDocument
项目编辑时：CanvasDocument -> project.canvasDocument -> 持久化
```

撤销/重做也必须围绕 `CanvasDocument` 做，而不是围绕 DOM 或图片元素做。这样才能保证移动、缩放、生成、删除、重命名这些操作都可以统一管理。
