# Image2 最后打开项目加入生成、灵感详情定位与项目菜单开发文档 v26

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中解决三个重要工作流问题：记录最后打开项目并让「加入本次生成」真正写入该项目画布、灵感详情打开时让被点击图片保持在第一屏可见、每个项目卡片标题右侧提供重命名和删除菜单。

## 一、任务背景

当前 Image2 已有项目列表、灵感采集瀑布流、灵感图片详情侧栏和无边画布。但存在三处关键断点：

1. 打开项目后没有稳定记录“最后一次打开的是哪个项目”。灵感图片详情中的「加入本次生成」按钮目前只调用命令或标记状态，没有真正把图片加入最后打开项目文件。
2. 在灵感采集瀑布流中点击靠下图片打开详情时，右侧详情面板挤占宽度后瀑布流重排，刚点击的图片会被挤到下方甚至第一屏看不见。
3. 项目卡片缺少右侧操作菜单，不能直接重命名或删除项目。

本阶段目标是把这些工作流打通，确保用户从灵感图片到项目画布的路径是可预期、可验证、可恢复的。

## 二、本阶段目标

1. 不管项目是否被编辑，只要用户打开项目，就记录为“最后打开项目”。
2. 点击灵感详情中的「加入本次生成」后，该灵感图片被加入最后打开项目文件。
3. 再次打开最后打开项目时，无边画布中可以看到刚加入的图片节点。
4. 如果当前正在打开的就是最后打开项目，加入后当前画布应立即更新。
5. 如果没有最后打开项目，按钮给出清晰提示，引导先打开或新建项目。
6. 在灵感采集页点击图片打开详情后，被点击图片应滚动到当前列表第一屏可见位置。
7. 每个项目卡片标题最右侧有操作按钮，点击后展示 `重新命名` 和 `删除`。
8. 重命名会同步项目列表、项目画布标题和持久化数据。
9. 删除会从正常项目列表移除，不再作为最后打开项目目标。

## 三、当前代码现状

相关文件：

```text
src/app/App.tsx
src/lib/project/project-storage.ts
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/projects/RecentProjectsSection.tsx
src/features/projects/types.ts
src/features/generation/types.ts
src/components/canvas/canvas-document-utils.ts
```

当前现状：

- `handleOpenProject(projectId)` 会打开项目并构建 `CanvasDocument`，但没有持久化最后打开项目 id。
- `InspirationLibraryPage.handleAddToGeneration(asset)` 当前调用 `addAssetToCurrentGeneration({ assetId })`，但没有把图片写入项目数据或画布节点。
- `ProjectPreviewCard` 当前整个项目卡片是一个 `<button>`，标题右侧没有操作按钮。
- `AllProjectsPage` 定义在 `App.tsx` 内部，只接收 `projects` 和 `onOpenProject`。
- `RecentProjectsSection` 只接收打开项目和新建项目回调。
- 灵感瀑布流的详情面板出现后，主区域宽度改变，瀑布流重新分列，被点击图片没有做滚动定位。

## 四、数据设计：最后打开项目

### 4.1 新增本地存储

文件：

```text
src/lib/project/project-storage.ts
```

新增 storage key：

```ts
const LAST_OPEN_PROJECT_STORAGE_KEY = "image2.projects.lastOpenProjectId.v1";
```

新增方法：

```ts
export function loadLastOpenProjectId() {
  if (!canUseLocalStorage()) {
    return null;
  }

  const value = window.localStorage.getItem(LAST_OPEN_PROJECT_STORAGE_KEY);
  return value && value.trim() ? value : null;
}

export function saveLastOpenProjectId(projectId: string) {
  if (!canUseLocalStorage()) {
    return false;
  }

  window.localStorage.setItem(LAST_OPEN_PROJECT_STORAGE_KEY, projectId);
  return true;
}

export function clearLastOpenProjectId() {
  if (!canUseLocalStorage()) {
    return false;
  }

  window.localStorage.removeItem(LAST_OPEN_PROJECT_STORAGE_KEY);
  return true;
}
```

### 4.2 App 状态

文件：

```text
src/app/App.tsx
```

新增 state：

```ts
const [lastOpenProjectId, setLastOpenProjectId] = useState<string | null>(() =>
  loadLastOpenProjectId()
);
```

新增 helper：

```ts
function rememberLastOpenProject(projectId: string) {
  setLastOpenProjectId(projectId);
  saveLastOpenProjectId(projectId);
}
```

打开项目时必须调用：

```ts
function handleOpenProject(projectId: string) {
  const project = projects.find((item) => item.id === projectId && !item.deletedAt);
  if (!project) {
    return;
  }

  rememberLastOpenProject(projectId);
  // 原有打开逻辑...
}
```

创建新项目并进入画布时，也应记录：

```ts
rememberLastOpenProject(project.id);
```

原因：用户新建项目后也等价于“最后打开项目”。

### 4.3 删除项目后的 lastOpen 处理

如果删除的是 `lastOpenProjectId`：

- 优先切换到最近未删除项目 id。
- 如果没有未删除项目，清空 last open。
- 如果删除的是当前打开的项目，离开画布回到项目页或新建页。

规则示例：

```ts
const nextLastOpenProject = remainingProjects.find((project) => !project.deletedAt);
```

## 五、加入本次生成写入最后打开项目

### 5.1 改造 props 流

当前 `InspirationLibraryPage` 自己调用 `addAssetToCurrentGeneration`。本阶段应把“写入项目”提升到 `App.tsx`，因为只有 App 拥有完整 `projects`、`canvasDocument`、`lastOpenProjectId`。

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
```

新增 prop：

```ts
onAddAssetToLastOpenProject: (asset: InspirationAsset) => Promise<{
  ok: boolean;
  projectName?: string;
  message: string;
}>;
```

替换 `handleAddToGeneration` 内部逻辑：

```ts
const result = await onAddAssetToLastOpenProject(asset);
if (!result.ok) {
  setActionMessage(result.message);
  return;
}

setCurrentGenerationReferenceAssetIds((current) =>
  current.includes(asset.id) ? current : [...current, asset.id]
);
setActionMessage(result.message);
```

保留审核判断：

```ts
if (asset.moderationStatus === "blocked") {
  setActionMessage("该素材未通过审核，不能加入生成项目。");
  return;
}
```

### 5.2 灵感图片转项目图片

文件：

```text
src/app/App.tsx
```

新增转换函数：

```ts
function createProjectImageFromInspirationAsset(
  asset: InspirationAsset,
  createdAt: string
): GeneratedProjectImage {
  return {
    id: `inspiration-${asset.id}`,
    url: asset.imageUrl,
    width: asset.width,
    height: asset.height,
    prompt: asset.aiPromptTitle || asset.title,
    providerId: "inspiration",
    modelId: "reference",
    createdAt,
    aiGenerated: true
  };
}
```

注意：

- 当前 `GeneratedProjectImage.aiGenerated` 类型是 `true`，不能随意传 `false`，除非同步调整类型。
- id 必须稳定，避免重复加入同一素材生成多个重复图片。
- 图片 URL 优先使用 `asset.imageUrl`，如果存在 `thumbnailUrl` 只能做预览，不应替代画布原图。

### 5.3 灵感图片转画布 asset

当前 `CanvasDocument.assets` 使用 `GeneratedImageAsset` 结构。

新增：

```ts
function createCanvasAssetFromInspirationAsset(
  asset: InspirationAsset,
  createdAt: string
): GeneratedImageAsset {
  return {
    id: `inspiration-${asset.id}`,
    url: asset.imageUrl,
    width: asset.width,
    height: asset.height,
    prompt: asset.aiPromptTitle || asset.title,
    providerId: "inspiration",
    modelId: "reference",
    createdAt,
    aiGenerated: true,
    moderationStatus: asset.moderationStatus === "blocked" ? "blocked" : "passed"
  };
}
```

### 5.4 插入画布节点

新增 helper：

```ts
function appendInspirationAssetToCanvasDocument(
  document: CanvasDocument,
  asset: InspirationAsset,
  now: string
): CanvasDocument {
  const canvasAsset = createCanvasAssetFromInspirationAsset(asset, now);
  const existingAsset = document.assets.some((item) => item.id === canvasAsset.id);
  const existingNode = document.nodes.some((node) => node.assetId === canvasAsset.id);
  const insertionPoint = getVisibleCanvasInsertionPoint(document);
  const node = createCanvasNodeForAsset(canvasAsset, insertionPoint.x, insertionPoint.y);

  return {
    ...document,
    assets: existingAsset ? document.assets : [canvasAsset, ...document.assets],
    nodes: existingNode ? document.nodes : [node, ...document.nodes],
    selectedNodeId: existingNode ? document.selectedNodeId : node.id,
    updatedAt: now
  };
}
```

需要新增单图 node helper，复用 `createCanvasNodes` 的尺寸逻辑：

```ts
function createCanvasNodeForAsset(
  asset: GeneratedImageAsset,
  x: number,
  y: number
): CanvasImageNode {
  const maxWidth = 320;
  const ratio = asset.height / asset.width;
  const width = asset.width > asset.height ? maxWidth : 260;
  const height = Math.round(width * ratio);

  return {
    id: `node-${asset.id}`,
    type: "image",
    assetId: asset.id,
    x,
    y,
    width,
    height
  };
}
```

插入位置：

- 如果当前打开的是目标项目，使用 `getVisibleCanvasInsertionPoint(currentDocument)`，让图片出现在当前视口附近。
- 如果目标项目未打开，使用其已有 `canvasDocument.viewport` 或默认 viewport 推导一个可见插入点。
- 如果目标项目没有 `canvasDocument`，先用 `createCanvasDocumentFromProject(project)` 创建，再插入。

### 5.5 写入项目文件

新增 App handler：

```ts
async function handleAddInspirationAssetToLastOpenProject(asset: InspirationAsset) {
  const targetProjectId = lastOpenProjectId;
  if (!targetProjectId) {
    return {
      ok: false,
      message: "请先打开一个项目，再加入本次生成。"
    };
  }

  const targetProject = latestProjectsRef.current.find(
    (project) => project.id === targetProjectId && !project.deletedAt
  );
  if (!targetProject) {
    clearLastOpenProjectId();
    setLastOpenProjectId(null);
    return {
      ok: false,
      message: "最后打开的项目不存在，请重新打开一个项目。"
    };
  }

  const now = new Date().toISOString();
  // 更新项目和画布
}
```

更新项目时：

```ts
commitProjects((currentProjects) =>
  currentProjects.map((project) => {
    if (project.id !== targetProjectId) {
      return project;
    }

    const projectImage = createProjectImageFromInspirationAsset(asset, now);
    const nextImages = project.generatedImages.some((image) => image.id === projectImage.id)
      ? project.generatedImages
      : [projectImage, ...project.generatedImages];

    const baseCanvasDocument = project.canvasDocument
      ? fromProjectCanvasSnapshot(project.canvasDocument, project)
      : createCanvasDocumentFromProject({ ...project, generatedImages: nextImages });
    const nextCanvasDocument = appendInspirationAssetToCanvasDocument(
      baseCanvasDocument,
      asset,
      now
    );

    if (latestCanvasDocumentRef.current?.projectId === project.id) {
      setCanvasDocument(nextCanvasDocument);
    }

    return {
      ...project,
      generatedImages: nextImages,
      coverAssetIds: Array.from(new Set([projectImage.id, ...project.coverAssetIds])).slice(0, 12),
      inspirationAssetIds: Array.from(new Set([asset.id, ...project.inspirationAssetIds])),
      canvasDocument: toProjectCanvasSnapshot(nextCanvasDocument),
      updatedAt: now
    };
  })
);
```

返回 message：

```ts
return {
  ok: true,
  projectName: targetProject.name,
  message: `已加入「${targetProject.name}」，打开项目即可在画布中查看。`
};
```

如果当前就在该项目，可更明确：

```ts
message: `已加入当前项目「${targetProject.name}」。`
```

### 5.6 仍可调用 Tauri command 吗

可以保留 `addAssetToCurrentGeneration` 作为后端同步或未来接口，但不能依赖它完成 UI 状态。

建议：

- P0：App 本地状态和 localStorage 必须真实写入。
- 可选：写入成功后 fire-and-forget 调 `addAssetToCurrentGeneration({ assetId })`。
- 如果 Tauri command 失败，不应回滚本地已加入项目的结果，只显示“本地已加入，桌面同步暂不可用”。

## 六、灵感详情打开时保持点击图片第一屏可见

### 6.1 问题原因

当前点击瀑布流靠下图片时：

1. `selectedAssetId` 被设置。
2. 右侧 `InspirationDetailPanel` 出现，占据 `320px`。
3. 主瀑布流宽度变窄。
4. Masonry 重新分列，图片位置改变。
5. 原本点击的图片可能被推到可视区域下方。

### 6.2 实现策略

在点击图片后，等待详情面板渲染和 Masonry 重排完成，再把被点击 item 滚到滚动容器第一屏可见位置。

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
```

### 6.3 给 item 加稳定定位属性

`InspirationMasonryItem` 的根节点加：

```tsx
<div className="relative" data-inspiration-asset-id={asset.id}>
```

不要把属性加在图片内部，因为 button/image 层级可能变化。

### 6.4 点击后滚动到第一屏

`InspirationLibraryPage` 增加 ref：

```ts
const pendingScrollToAssetIdRef = useRef<string | null>(null);
const scrollFrameRef = useRef<number | null>(null);
```

在 `handleSelectAsset` 中：

```ts
function handleSelectAsset(assetId: string) {
  setSelectedAssetId((currentAssetId) => {
    const nextAssetId = currentAssetId === assetId ? null : assetId;
    pendingScrollToAssetIdRef.current = nextAssetId;
    return nextAssetId;
  });
}
```

新增 effect：

```ts
useEffect(() => {
  const assetId = pendingScrollToAssetIdRef.current;
  if (!assetId || !selectedAsset) {
    return;
  }

  if (scrollFrameRef.current !== null) {
    window.cancelAnimationFrame(scrollFrameRef.current);
  }

  scrollFrameRef.current = window.requestAnimationFrame(() => {
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      scrollSelectedAssetIntoFirstScreen(assetId);
      pendingScrollToAssetIdRef.current = null;
    });
  });

  return () => {
    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
  };
}, [selectedAsset, visibleAssets.length, tileWidth]);
```

滚动函数：

```ts
function scrollSelectedAssetIntoFirstScreen(assetId: string) {
  const container = scrollRef?.current;
  if (!container) {
    return;
  }

  const target = container.querySelector<HTMLElement>(
    `[data-inspiration-asset-id="${CSS.escape(assetId)}"]`
  );
  if (!target) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const firstScreenTop = containerRect.top + 16;
  const firstScreenBottom = containerRect.top + containerRect.height * 0.72;

  if (targetRect.top >= firstScreenTop && targetRect.bottom <= firstScreenBottom) {
    return;
  }

  const nextTop =
    container.scrollTop + targetRect.top - containerRect.top - 16;
  container.scrollTo({
    top: Math.max(0, nextTop),
    behavior: "smooth"
  });
}
```

说明：

- 使用两层 `requestAnimationFrame` 是为了等详情面板占位和 Masonry ResizeObserver 宽度测量完成。
- 只在选择打开详情时滚动，取消选择不滚动。
- 滚动容器是 `scrollRef?.current`，当前它已经传给灵感页滚动容器。

## 七、项目卡片标题右侧操作菜单

### 7.1 交互要求

每个项目文件夹/项目卡片标题最右侧展示一个按钮：

- 图标：`MoreHorizontal`
- 按钮位置：标题行最右侧
- 点击按钮展示菜单
- 菜单项：
  - `重新命名`
  - `删除`

要求：

- 点击项目卡片其他区域仍打开项目。
- 点击菜单按钮不能触发打开项目。
- 菜单关闭后焦点行为正常。
- 删除需要确认，避免误删。

### 7.2 ProjectPreviewCard props

文件：

```text
src/components/projects/ProjectPreviewCard.tsx
```

扩展 project variant props：

```ts
type ProjectPreviewCardProjectProps = {
  project: GeneratedProject;
  variant?: "project";
  onClick?: () => void;
  onRename?: (projectId: string) => void;
  onDelete?: (projectId: string) => void;
};
```

标题区域从纯文本改为：

```tsx
<div className="mt-4 flex min-w-0 items-start gap-2">
  <div className="min-w-0 flex-1">
    <div className="truncate text-lg font-medium text-zinc-950">
      {project.name}
    </div>
    <div className="mt-1 truncate text-sm text-zinc-500">
      {formatProjectUpdatedAt(project.updatedAt)}
    </div>
  </div>
  <button
    type="button"
    className="..."
    aria-label={`打开项目操作菜单：${project.name}`}
    onClick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen((open) => !open);
    }}
  >
    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
  </button>
</div>
```

注意：当前整个卡片是 `<button>`，HTML 不允许 button 内再放 button。必须重构：

- 外层改成 `<article>` 或 `<div>`。
- 封面和标题主体用一个 button 负责打开项目。
- 菜单按钮作为 sibling，不嵌套在打开按钮里。

### 7.3 菜单实现

项目里没有 DropdownMenu 组件，只有 `ContextMenu`。可以用轻量自定义菜单，类似 `InspirationMasonryItem` 当前 fixed 菜单实现，或新增 shadcn DropdownMenu。

本阶段建议轻量自定义：

```ts
const [menuOpen, setMenuOpen] = useState(false);
```

菜单：

```tsx
{menuOpen ? (
  <>
    <button
      type="button"
      className="fixed inset-0 z-40 cursor-default"
      aria-label="关闭项目操作菜单"
      onClick={() => setMenuOpen(false)}
    />
    <div className="absolute right-0 top-full z-50 mt-2 w-36 rounded-xl border border-zinc-200 bg-white p-1 shadow-[0_16px_50px_rgba(15,23,42,0.16)]">
      <button type="button" ...>
        <Pencil className="h-4 w-4" />
        重新命名
      </button>
      <button type="button" className="text-red-600 ..." ...>
        <Trash2 className="h-4 w-4" />
        删除
      </button>
    </div>
  </>
) : null}
```

图标：

```ts
import { Image, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
```

### 7.4 重命名项目

App 已有：

```ts
function handleRenameProject(projectId: string, nextName: string)
```

但当前它只服务画布标题编辑。项目卡片菜单需要 UI 输入。

建议新增 state：

```ts
const [projectRenameTargetId, setProjectRenameTargetId] = useState<string | null>(null);
```

新增 `ProjectRenameDialog`：

```text
src/components/projects/ProjectRenameDialog.tsx
```

样式可参考：

```text
src/components/inspiration/InspirationFolderCreateDialog.tsx
```

要求：

- 打开时 input 默认项目名。
- 空名称禁止保存。
- 保存调用 `handleRenameProject(projectId, nextName)`。
- 保存后关闭。
- Esc/取消关闭。

也可以临时使用 `window.prompt`，但不推荐；这是产品 UI，应该使用项目内现有 dialog 风格。

### 7.5 删除项目

新增 handler：

```ts
function handleDeleteProject(projectId: string) {
  const deletedAt = new Date().toISOString();
  const remainingProjects = latestProjectsRef.current.filter(
    (project) => project.id !== projectId
  );

  commitProjects(remainingProjects);

  if (lastOpenProjectId === projectId) {
    const nextProjectId = remainingProjects[0]?.id ?? null;
    setLastOpenProjectId(nextProjectId);
    if (nextProjectId) {
      saveLastOpenProjectId(nextProjectId);
    } else {
      clearLastOpenProjectId();
    }
  }

  if (latestCanvasDocumentRef.current?.projectId === projectId) {
    setCanvasDocument(null);
    setActiveRoute("all-projects");
  }
}
```

是否硬删除还是软删除：

- 当前 `GeneratedProject` 有 `deletedAt` 字段，但项目页没有项目回收站。
- 本阶段建议从正常列表硬移除，减少后续加入最后打开项目时误命中删除项目。
- 如果后续有项目回收站，再改为软删除。

删除确认：

- 最低要求：使用 `window.confirm("确定删除这个项目吗？")`。
- 推荐：新增 `ProjectDeleteDialog`，但本阶段可以先用 confirm，文档验收以“不误删”为准。

### 7.6 回调传递

需要改：

```text
src/components/projects/RecentProjectsSection.tsx
src/app/App.tsx 的 AllProjectsPage
src/components/generation/NewProjectPage.tsx
```

`RecentProjectsSectionProps` 新增：

```ts
onRenameProject: (projectId: string) => void;
onDeleteProject: (projectId: string) => void;
```

传给每个 `ProjectPreviewCard`。

`NewProjectPage` 也要接收并传递这两个 props，因为它渲染最近项目。

`AllProjectsPageProps` 新增同样回调。

## 八、文件修改清单

必须修改：

```text
src/lib/project/project-storage.ts
src/app/App.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/generation/NewProjectPage.tsx
```

建议新增：

```text
src/components/projects/ProjectRenameDialog.tsx
```

可选修改：

```text
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/features/projects/types.ts
src/lib/tauri/commands.ts
```

## 九、实现顺序

建议按以下顺序开发：

1. 在 `project-storage.ts` 增加最后打开项目 id 的 load/save/clear。
2. 在 `App.tsx` 增加 `lastOpenProjectId` state，并在新建/打开项目时记录。
3. 在 `App.tsx` 实现 `handleAddInspirationAssetToLastOpenProject` 和转换 helper。
4. 把加入逻辑从 `InspirationLibraryPage` 提升为 prop。
5. 给灵感瀑布流 item 加 `data-inspiration-asset-id`，并实现点击后滚动定位。
6. 重构 `ProjectPreviewCard`，支持标题右侧 More 菜单。
7. 新增或接入重命名 dialog。
8. 在 App 实现项目删除，并处理当前项目和最后打开项目。
9. 把重命名/删除回调传给首页最近项目和所有项目页。
10. 运行检查并手动验证三个工作流。

## 十、验收标准

### 10.1 最后打开项目与加入本次生成

必须全部通过：

1. 打开任意项目后刷新应用，最后打开项目 id 仍存在。
2. 打开项目但不编辑，也会记录为最后打开项目。
3. 新建项目进入画布后，该项目成为最后打开项目。
4. 在灵感详情点击「加入本次生成」，按钮反馈成功。
5. 打开最后打开项目，无边画布中能看到刚加入的灵感图片。
6. 如果当前已经在最后打开项目，点击加入后画布立即出现图片节点。
7. 同一张灵感图片重复点击加入，不生成重复画布节点。
8. 加入后项目卡片封面/更新时间更新。
9. 没有最后打开项目时，点击加入给出明确提示。
10. 最后打开项目被删除后，点击加入不会写入已删除项目。

### 10.2 灵感详情点击定位

必须全部通过：

1. 在瀑布流靠下位置点击图片打开详情。
2. 右侧详情面板出现后，被点击图片仍在第一屏可见区域。
3. 如果图片已经在第一屏内，不发生明显跳动。
4. 再点击另一张靠下图片，滚动定位更新到新图片。
5. 关闭详情或点同一张取消选择，不强制滚动。
6. 搜索、筛选、调整 tile width 后，选中图片定位仍可用。

### 10.3 项目卡片重命名和删除

必须全部通过：

1. 每个项目卡片标题最右侧都有 More 操作按钮。
2. 点击项目卡片封面或主体仍打开项目。
3. 点击 More 不打开项目，只展示菜单。
4. 菜单包含 `重新命名` 和 `删除`。
5. 重命名后首页最近项目、所有项目、画布标题都同步更新。
6. 空名称不能保存。
7. 删除前有确认。
8. 删除后项目从最近项目和所有项目列表消失。
9. 删除当前打开项目后，不停留在已删除画布。
10. 删除最后打开项目后，lastOpenProjectId 被切换或清空。

## 十一、验证命令

先确认脚本：

```bash
cat package.json
```

本项目已有：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉和交互改动需要本地验证：

```bash
npm run dev
```

如需要验证 Tauri 外壳：

```bash
npm run tauri:dev
```

## 十二、React 与性能注意事项

- 不要在父组件函数体内部定义新组件；新增 `ProjectRenameDialog` 等组件应独立文件。
- `lastOpenProjectId` 用 lazy state initializer 从 localStorage 读取，避免每次 render 读 storage。
- 加入项目时使用函数式 state 更新，避免闭包里的项目列表过期。
- 查找项目可以用 `latestProjectsRef.current`，不要依赖异步 setState 后立即读取新 state。
- 灵感详情滚动定位用 ref 和 rAF，不要用 effect 同步多份滚动 state。
- 瀑布流滚动定位只在选择图片时触发，不要在每次 Masonry resize 都滚动。
- 项目菜单状态保持在卡片内部即可，不要把所有菜单 open state 提升到 App。
- 菜单按钮必须阻止冒泡，避免触发打开项目。
- 删除和重命名都要同步 `updatedAt` 与持久化。

## 十三、常见风险

### 13.1 加入按钮只改了状态，没有写项目

这是最重要的风险。验收必须打开项目画布确认图片节点存在，只显示 `已加入本次生成` 不算完成。

### 13.2 写入了 generatedImages 但没写 canvasDocument

项目卡片可能能看到封面，但打开画布看不到图片。必须同时更新：

```text
project.generatedImages
project.coverAssetIds
project.inspirationAssetIds
project.canvasDocument.assets
project.canvasDocument.nodes
```

### 13.3 当前画布没立即更新

如果目标项目就是当前画布项目，必须同步 `setCanvasDocument(nextCanvasDocument)`，否则用户会以为加入失败。

### 13.4 项目卡片 button 嵌套 button

当前 `ProjectPreviewCard` 外层是 button。加 More 按钮前必须重构外层结构，避免非法 HTML 和点击冒泡问题。

### 13.5 详情定位时机太早

详情面板出现后 Masonry 会重排。滚动定位需要等布局稳定，建议两层 `requestAnimationFrame` 或在 grid 宽度更新后再执行。

## 十四、最终交付说明模板

完成后最终回复应包含：

```text
已完成：
- 打开/新建项目会记录最后打开项目。
- 灵感详情「加入本次生成」会把图片写入最后打开项目画布。
- 打开灵感详情时，被点击图片会保持在第一屏可见。
- 项目卡片右侧菜单支持重新命名和删除。

已验证：
- npm run typecheck
- npm run lint
- npm run build
- 加入图片后重新打开项目能在画布看到图片
- 靠下图片打开详情后仍可见
- 项目重命名和删除

未验证：
- 如未能启动 Tauri 或未手动覆盖某场景，在这里说明。
```

