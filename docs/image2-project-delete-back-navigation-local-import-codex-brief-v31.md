# Image2 项目删除、侧栏展开、画布返回来源与本地导入开发文档 v31

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中修复四个用户可直接感知的问题：项目删除菜单点击无效、灵感采集侧栏展开/关闭按钮无效、画布返回应回到打开项目的来源页、新增本地导入/重复扫描/导入文档入口。

## 一、用户反馈

1. 在所有项目页点击项目卡片菜单里的“删除”没有反应，项目也没有出现在项目回收站。
2. 侧边栏“灵感采集”右侧的展开/关闭按钮点击后没有效果，应该能展开和收起文件夹列表。
3. 从不同入口打开项目后，画布左上角返回按钮应该回到原来的入口：
   - 从“所有项目”打开某个项目，返回应回到“所有项目”。
   - 从“新建项目”页的最近项目打开某个项目，返回应回到“新建项目”。
   - 后续如果从项目回收站恢复后打开，也应按打开前来源返回。
4. 灵感采集侧栏中原来的 `+` icon 要改为 `...` 类更多操作 icon。点击后出现小引导栏，包含：
   - `导入本地文件夹`
   - `扫描重复文件`
   - `导入文档`
   其中本版本实现“导入本地文件夹”和“扫描重复文件”；“导入文档”只展示入口，点击提示“此版本暂未开放”。

## 二、本阶段目标

1. 项目卡片菜单里的删除按钮点击后一定触发删除流程。
2. 删除项目为软删除，写入 `deletedAt`，项目从所有项目/最近项目消失，并出现在项目回收站。
3. 项目回收站数量真实更新，刷新后仍保留。
4. 灵感采集行的 chevron 按钮可以单独展开/收起，不被当前路由强制展开覆盖。
5. 点击“灵感采集”文字/主区域仍进入灵感采集总采集页。
6. 画布返回按钮根据打开来源返回，不再固定回到 `new-project`。
7. 本地导入文件夹只导入图片和视频，忽略其他格式。
8. 扫描重复文件在所有灵感采集文件夹中查找重复素材，并把结果展示到瀑布流区域。
9. 导入文档入口存在但禁用或提示暂未开放。

## 三、当前代码定位

相关文件：

```text
src/app/App.tsx
src/app/routes.ts
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/trash/ProjectTrashPage.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/features/inspiration/types.ts
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
src/lib/inspiration/inspiration-storage.ts
```

已观察到的现状：

- `handleDeleteProject` 代码已经有软删除雏形，但用户侧点击没有生效，说明要重点排查项目卡片菜单事件链路、确认框流程、状态持久化和 `projectTrashCount` 派生数据。
- `ProjectPreviewCard` 菜单使用 `fixed inset-0` backdrop + `absolute right-0 top-full` 菜单，删除按钮在项目卡片结构内。需要确保删除按钮不会被外层打开项目按钮、backdrop、事件冒泡或层级覆盖影响。
- `Sidebar` 中 `isInspirationExpanded = inspirationExpanded || activeSidebarKey === "inspiration"`。这会导致当前在灵感页时，即使用户点击 chevron 关闭，也会被 `activeSidebarKey === "inspiration"` 强制展开，看起来“点击没效果”。
- `CanvasWorkspacePage` 返回按钮当前固定 `onRouteChange("new-project")`。
- `App.handleOpenProject(projectId)` 只接收 projectId，没有记录打开来源。
- 灵感采集侧栏 `SidebarNavItem` 支持一个 `actionIcon`，当前灵感采集行用的是 `Plus`，点击直接打开新建文件夹弹窗。
- 当前 Tauri commands 没有本地文件夹导入和重复扫描命令。

## 四、P0：修复项目删除点击无效

### 4.1 先检查事件链路

文件：

```text
src/components/projects/ProjectPreviewCard.tsx
src/app/App.tsx
```

必须确认：

1. 点击项目卡片右侧 `MoreHorizontal` 能打开菜单。
2. 点击菜单中的“删除”会执行 `props.onDelete?.(project.id)`。
3. `onDeleteProject={handleDeleteProject}` 从 `AllProjectsPage`、`RecentProjectsSection` 都传到了 `ProjectPreviewCard`。
4. 点击删除按钮不会触发外层打开项目按钮。
5. 菜单的 fixed backdrop 不盖住菜单本身。

建议调整菜单 DOM 结构，降低事件冲突：

```tsx
<article className="group relative min-w-0 text-left">
  <button ...>封面</button>
  <div className="mt-4 flex ...">
    <button ...>标题区域</button>
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen((open) => !open);
      }}
    >
      ...
    </button>
  </div>
  {menuOpen ? (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 cursor-default"
        onClick={() => setMenuOpen(false)}
      />
      <div
        className="absolute right-0 top-[calc(100%-48px)] z-50 ..."
        onClick={(event) => event.stopPropagation()}
      >
        ...
      </div>
    </>
  ) : null}
</article>
```

更稳的做法：

- 菜单按钮、菜单内容不要放进任何打开项目的 `<button>` 内。
- 菜单内容加 `onPointerDown={(event) => event.stopPropagation()}` 和 `onClick={(event) => event.stopPropagation()}`。
- 删除按钮里先 `setMenuOpen(false)`，再调用 `props.onDelete?.(project.id)`。

删除按钮建议：

```tsx
<button
  type="button"
  onClick={(event) => {
    event.preventDefault();
    event.stopPropagation();
    setMenuOpen(false);
    props.onDelete?.(project.id);
  }}
>
  删除
</button>
```

### 4.2 删除流程必须写入 deletedAt

文件：

```text
src/app/App.tsx
```

`handleDeleteProject` 必须是软删除：

```ts
function handleDeleteProject(projectId: string) {
  const project = latestProjectsRef.current.find((item) => item.id === projectId);
  if (!project || project.deletedAt) {
    return;
  }

  const deletedAt = new Date().toISOString();
  const nextProjects = latestProjectsRef.current.map((item) =>
    item.id === projectId
      ? { ...item, deletedAt, updatedAt: deletedAt }
      : item
  );

  commitProjects(nextProjects);
  setToastMessage("已移入项目回收站");
  // 后续清理 lastOpenProjectId 和当前 canvas
}
```

确认 `activeProjects` 是：

```ts
projects.filter((project) => !project.deletedAt)
```

确认 `trashedProjects` 是：

```ts
projects.filter((project) => project.deletedAt)
```

确认 `projectTrashCount = trashedProjects.length` 传入了 `AppShell -> Sidebar`。

### 4.3 不要让 confirm 误导成“没反应”

如果保留 `window.confirm`，macOS/浏览器环境下有时用户会漏看系统确认框。建议本阶段至少加明确的 UI toast 或替换成项目内确认弹窗。

最低要求：

- 点击删除后如果弹出 confirm，文案是 `确定将「项目名」移入项目回收站吗？`
- 用户点击取消，不做删除。
- 用户点击确认，项目立刻从当前列表消失。

更推荐：

新增 `ProjectDeleteConfirmDialog`，用现有 `ProjectRenameDialog` 风格实现。这样能避免系统 confirm 被忽略。

### 4.4 删除当前打开项目

如果删除的是当前画布项目：

```ts
if (latestCanvasDocumentRef.current?.projectId === projectId) {
  latestCanvasDocumentRef.current = null;
  setCanvasDocument(null);
  resetCanvasHistory();
  setActiveRoute("project-trash");
}
```

还要清理最后打开项目：

```ts
if (lastOpenProjectId === projectId) {
  const nextProjectId = nextProjects.find((item) => !item.deletedAt)?.id ?? null;
  ...
}
```

### 4.5 验收

1. 在“所有项目”页打开项目菜单，点击删除。
2. 确认后项目从所有项目消失。
3. 侧边栏项目回收站数量从 0 变 1。
4. 点击项目回收站，可以看到刚删除项目。
5. 刷新应用后，项目仍在回收站。
6. 从新建项目页最近项目中删除，也进入回收站。

## 五、P0：修复灵感采集展开/关闭按钮无效

### 5.1 根因

文件：

```text
src/components/app-shell/Sidebar.tsx
```

当前逻辑：

```ts
const isInspirationExpanded =
  inspirationExpanded || activeSidebarKey === "inspiration";
```

当用户已经在灵感采集页时，`activeSidebarKey === "inspiration"` 永远为 true，所以点击 chevron 把 `inspirationExpanded` 改成 false，也仍然展开。视觉上就像按钮无效。

### 5.2 正确状态模型

新增状态：

```ts
const [inspirationExpanded, setInspirationExpanded] = useState(false);
const [inspirationTouched, setInspirationTouched] = useState(false);
```

计算：

```ts
const isInspirationExpanded =
  inspirationTouched ? inspirationExpanded : activeSidebarKey === "inspiration";
```

或者更简单：

```ts
const isInspirationExpanded = inspirationExpanded;

useEffect(() => {
  if (activeSidebarKey === "inspiration") {
    setInspirationExpanded(true);
  }
}, [activeSidebarKey]);
```

但是用户手动点击关闭后，不应被当前路由立即重新打开。推荐第一种 `touched` 方案。

### 5.3 拆分主点击和 chevron 点击

当前 `SidebarNavItem` 只有整体 `onClick` 和 `onActionClick`。灵感采集行同时有：

- 主体：进入灵感采集总采集页。
- chevron：展开/收起文件夹。
- 更多按钮：打开导入/扫描菜单。

建议扩展 `SidebarNavItem`：

```ts
trailingLabel?: string;
onTrailingClick?: () => void;
```

渲染 trailing icon 时：

```tsx
{TrailingIcon && !collapsed ? (
  <button
    type="button"
    className="..."
    onClick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onTrailingClick?.();
    }}
    aria-label={trailingLabel}
  >
    <TrailingIcon ... />
  </button>
) : null}
```

灵感采集行：

```tsx
<SidebarNavItem
  icon={Lightbulb}
  label="灵感采集"
  actionIcon={MoreHorizontal}
  actionLabel="灵感采集更多操作"
  trailingIcon={isInspirationExpanded ? ChevronDown : ChevronRight}
  trailingLabel={isInspirationExpanded ? "收起灵感文件夹" : "展开灵感文件夹"}
  onClick={() => onFolderSelect("all")}
  onTrailingClick={() => {
    setInspirationTouched(true);
    setInspirationExpanded((current) => !current);
  }}
  onActionClick={handleInspirationMoreClick}
/>
```

### 5.4 验收

1. 在灵感采集页点击 chevron，可以收起文件夹列表。
2. 再点 chevron，可以展开文件夹列表。
3. 点击“灵感采集”文字区域，进入总采集页，不改变为“无效点击”。
4. 点击更多按钮不会触发展开/收起，也不会误进入其他页面。

## 六、P0：画布返回按钮回到打开来源

### 6.1 新增返回来源类型

文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
```

新增类型：

```ts
type ProjectOpenSource =
  | { route: "new-project"; homeScreen: HomeScreen }
  | { route: "all-projects" }
  | { route: "project-trash" }
  | { route: "inspiration"; activeFolderId: string };
```

新增 ref：

```ts
const projectReturnTargetRef = useRef<ProjectOpenSource>({
  route: "new-project",
  homeScreen: "generation"
});
```

### 6.2 打开项目前记录来源

把 `handleOpenProject(projectId)` 改为：

```ts
function handleOpenProject(projectId: string, source?: ProjectOpenSource) {
  projectReturnTargetRef.current =
    source ?? getCurrentProjectOpenSource();
  ...
}
```

新增：

```ts
function getCurrentProjectOpenSource(): ProjectOpenSource {
  if (activeRoute === "new-project") {
    return { route: "new-project", homeScreen };
  }
  if (activeRoute === "all-projects") {
    return { route: "all-projects" };
  }
  if (activeRoute === "inspiration") {
    return { route: "inspiration", activeFolderId };
  }
  if (activeRoute === "project-trash") {
    return { route: "project-trash" };
  }
  return { route: "new-project", homeScreen: "generation" };
}
```

传递时：

```tsx
<NewProjectPage
  onOpenProject={(projectId) =>
    handleOpenProject(projectId, { route: "new-project", homeScreen })
  }
/>

<AllProjectsPage
  onOpenProject={(projectId) =>
    handleOpenProject(projectId, { route: "all-projects" })
  }
/>
```

### 6.3 Canvas 返回按钮调用专用函数

新增：

```ts
function handleReturnFromCanvas() {
  flushProjectAutosave();
  const target = projectReturnTargetRef.current;

  if (target.route === "new-project") {
    setHomeScreen(target.homeScreen);
    setActiveRoute("new-project");
    return;
  }

  if (target.route === "inspiration") {
    setActiveFolderId(target.activeFolderId);
    setActiveRoute("inspiration");
    return;
  }

  setActiveRoute(target.route);
}
```

`CanvasWorkspacePage` props 改为：

```ts
onBack: () => void;
```

返回按钮：

```tsx
onClick={onBack}
aria-label="返回项目来源"
```

不要再固定：

```tsx
onRouteChange("new-project")
```

### 6.4 验收

1. 从所有项目打开项目，画布返回后回到所有项目。
2. 从新建项目页最近项目打开项目，画布返回后回到新建项目。
3. 从新建项目页灵感首页切到项目再打开，返回后保持对应 homeScreen。
4. 返回前项目自动保存仍执行。

## 七、P1：灵感采集更多操作菜单

### 7.1 icon 改为更多操作

文件：

```text
src/components/app-shell/Sidebar.tsx
```

把灵感采集行 action icon 从：

```ts
Plus
```

改为：

```ts
MoreHorizontal
```

lucide import：

```ts
import { MoreHorizontal } from "lucide-react";
```

按钮 label：

```text
灵感采集更多操作
```

### 7.2 新增更多操作弹出栏

新增组件建议：

```text
src/components/app-shell/InspirationMoreMenu.tsx
```

props：

```ts
type InspirationMoreMenuProps = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onImportLocalFolder: () => void;
  onScanDuplicates: () => void;
  onImportDocument: () => void;
};
```

菜单内容：

```text
导入本地文件夹
扫描重复文件
导入文档
```

交互：

- 点击更多按钮打开/关闭。
- 点击菜单外关闭。
- Escape 关闭。
- 点击“导入文档”显示 toast：`导入文档将在后续版本开放。`

也可以直接在 `Sidebar` 内实现，但不要把复杂 JSX 嵌在 render 内太深；推荐抽组件。

### 7.3 Sidebar props

`SidebarProps` 新增：

```ts
onImportLocalFolder: () => void;
onScanDuplicateAssets: () => void;
onImportDocumentClick: () => void;
```

`AppShellProps` 同步新增并传给 `Sidebar`。

`App.tsx` 实现对应 handler。

## 八、P1：导入本地文件夹

### 8.1 Tauri 命令设计

文件：

```text
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
src/features/inspiration/types.ts
```

新增前端 request/response：

```ts
export type ImportLocalMediaFolderResponse = {
  assets: InspirationAsset[];
  skippedCount: number;
};

export function importLocalMediaFolder() {
  return invokeCommand<ImportLocalMediaFolderResponse>("import_local_media_folder");
}
```

Rust 端命令：

```rust
#[tauri::command]
fn import_local_media_folder() -> CommandResult<ImportLocalMediaFolderResponse>
```

本版本要求：

- 弹出系统文件夹选择器。
- 遍历所选文件夹。
- 只导入图片和视频。
- 支持常见图片：jpg、jpeg、png、webp、gif、avif、bmp、tiff。
- 支持常见视频：mp4、webm、mov、m4v、avi、mkv。
- 其他文件忽略。
- 每个导入 asset 的 `sourceType` 为 `"local-upload"`。
- `folderId` 默认 `"all"`。
- `status` 为 `"active"`。

如果 Tauri 当前缺少 dialog plugin，可先用 fallback：

- 前端在非 Tauri/命令不可用时显示 `本地文件夹导入需要桌面环境支持。`
- 但最终桌面产品必须走 Tauri 文件夹选择，不要用浏览器 `<input webkitdirectory>` 作为主路径。

### 8.2 生成 InspirationAsset

每个导入文件生成：

```ts
{
  id: `local-${hashOrTimestamp}`,
  mediaType: "image" | "video",
  title: fileName,
  imageUrl: convertFileSrc(filePath) 或后端返回可访问 URL,
  thumbnailUrl: video 可先用同 url 或空,
  filePath,
  sourceUrl: filePath,
  sourceTitle: fileName,
  sourceSite: "本地文件",
  sourceType: "local-upload",
  width,
  height,
  dominantColors: ["#e5e7eb", "#a1a1aa"],
  tags: [],
  folderId: "all",
  status: "active",
  aiPromptTitle: "本地导入素材",
  aiPrompt: "从本地文件夹导入的图片或视频素材。",
  aiPromptKeywords: [],
  embeddingStatus: "none",
  moderationStatus: "not_required",
  capturedAt: now,
  updatedAt: now
}
```

图片/视频宽高：

- 图片尽量后端读取元数据。
- 若暂时不读，前端可用默认 `1200 x 800`，图片加载后后续再补。
- 视频可默认 `1280 x 720`。

### 8.3 前端合并

`App.tsx`：

```ts
async function handleImportLocalFolder() {
  const result = await importLocalMediaFolder();
  if (!result.ok) {
    setToastMessage(result.error.message);
    return;
  }

  setAssets((currentAssets) => mergeImportedAssets(currentAssets, result.data.assets));
  setActiveFolderId("all");
  setActiveRoute("inspiration");
  setToastMessage(`已导入 ${result.data.assets.length} 个素材`);
}
```

合并时避免重复：

- 如果 `filePath` 相同，不重复添加。
- 如果后端能提供 hash，按 hash 去重。

## 九、P1：扫描重复文件

### 9.1 数据结构

新增 UI 状态，不要直接破坏原 filters：

```ts
const [duplicateAssetIds, setDuplicateAssetIds] = useState<Set<string> | null>(null);
```

或用模式：

```ts
type InspirationViewMode = "normal" | "duplicates";
```

建议在 `App.tsx` 维护：

```ts
const [duplicateScanAssetIds, setDuplicateScanAssetIds] = useState<Set<string> | null>(null);
```

传给 `InspirationLibraryPage`：

```ts
duplicateAssetIds={duplicateScanAssetIds}
onClearDuplicateScan={() => setDuplicateScanAssetIds(null)}
```

### 9.2 扫描规则

本版本先做可解释的本地规则：

重复判断优先级：

1. `filePath` 相同。
2. `originalImageUrl` / `imageUrl` 相同。
3. `capturedMetadata.image.sha256` 相同。
4. `title + width + height + byteSize` 相同。

实现 helper：

```text
src/components/inspiration/duplicate-assets.ts
```

```ts
export function findDuplicateInspirationAssetIds(assets: InspirationAsset[]) {
  const groups = new Map<string, InspirationAsset[]>();
  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }
    for (const key of getDuplicateKeys(asset)) {
      const group = groups.get(key) ?? [];
      group.push(asset);
      groups.set(key, group);
    }
  }
  return new Set(
    Array.from(groups.values())
      .filter((group) => group.length > 1)
      .flatMap((group) => group.map((asset) => asset.id))
  );
}
```

### 9.3 展示到瀑布流区域

`InspirationLibraryPage` 接收：

```ts
duplicateAssetIds?: Set<string> | null;
onClearDuplicateScan?: () => void;
```

在过滤前或后处理：

```ts
const duplicateScopedAssets = duplicateAssetIds
  ? filteredAssets.filter((asset) => duplicateAssetIds.has(asset.id))
  : filteredAssets;
```

顶部显示状态条：

```text
已扫描到 X 个疑似重复素材
清除扫描
```

如果没有重复：

```text
未发现重复素材
```

扫描入口 handler：

```ts
function handleScanDuplicateAssets() {
  const duplicateIds = findDuplicateInspirationAssetIds(assets);
  setDuplicateScanAssetIds(duplicateIds);
  setActiveFolderId("all");
  setActiveRoute("inspiration");
  setToastMessage(
    duplicateIds.size > 0
      ? `发现 ${duplicateIds.size} 个疑似重复素材`
      : "未发现重复素材"
  );
}
```

### 9.4 验收

1. 点击“扫描重复文件”，跳转/停留在灵感采集页。
2. 瀑布流只展示疑似重复素材。
3. 页面有清除扫描入口，清除后恢复正常瀑布流。
4. 回收站素材不参与重复扫描。
5. 不同文件夹中的重复素材也能被识别。

## 十、P2：导入文档入口

本版本只做入口：

点击：

```ts
setToastMessage("导入文档将在后续版本开放。");
```

不要实现文档解析，不要新增复杂依赖。

## 十一、验证命令

```bash
npm run typecheck
npm run build
```

如果新增或修改 Rust/Tauri 命令：

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

如果引入 Tauri dialog plugin，确认 `src-tauri/Cargo.toml` 和 capability 配置正确，并补充说明。

## 十二、手动验收清单

项目删除：

- 所有项目页删除项目，项目进入回收站。
- 新建项目页最近项目删除项目，项目进入回收站。
- 刷新后回收站仍显示该项目。

侧栏展开：

- 在灵感采集页点击 chevron 能收起。
- 再点 chevron 能展开。
- 点击更多按钮打开操作菜单，不影响展开状态。

画布返回：

- 从所有项目打开项目，返回到所有项目。
- 从新建项目打开项目，返回到新建项目。
- 返回前项目保存状态正常。

导入：

- 更多菜单显示三个入口。
- 导入本地文件夹只导入图片和视频。
- 扫描重复文件能在瀑布流展示重复结果。
- 导入文档只提示暂未开放。

## 十三、交付说明模板

完成后回复用户：

```text
已完成：
1. 项目删除菜单链路已修复，删除会进入项目回收站并持久化。
2. 灵感采集展开/收起按钮可独立控制，不再被当前页面状态强制展开。
3. 画布返回按钮会回到打开项目的来源页。
4. 灵感采集更多操作已改成 ... 菜单，并加入导入本地文件夹、扫描重复文件、导入文档入口。

已验证：
- npm run typecheck
- npm run build
```

如果没有完成 Tauri 本地文件夹导入实测，必须明确说明。
