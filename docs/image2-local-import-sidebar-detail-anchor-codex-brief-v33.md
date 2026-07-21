# Image2 本地导入卡住、侧栏展开热区与详情选中图首屏定位开发文档 v33

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中修复三个用户可直接感知的问题：本地文件夹导入导致客户端卡住转圈、侧栏“灵感采集/最近删除”展开热区过小且三角 icon 多余、灵感采集查看详情后选中图片没有稳定出现在瀑布流第一屏。

## 一、用户反馈

1. 每次选择“导入本地文件夹”后，客户端软件会卡住、转圈或进入异常状态。
2. 侧边栏里：
   - 点击“灵感采集”这一整片区域都应该能打开/关闭灵感采集文件夹列表，而不是只能点三角 icon。
   - 点击“最近删除”这一整片区域也应该能打开/关闭回收站列表。
   - “灵感采集”和“最近删除”右侧三角 icon 可以去掉。
3. 灵感采集查看图片详情仍有展示问题：
   - 用户点击瀑布流中的某张图片后，右侧详情打开了。
   - 但第一屏瀑布流中看不到刚刚选中的图片，需要用户继续下滑才能看到。
   - 预期：无论点击哪张图片查看详情，详情打开后，选中的图片都应该稳定出现在当前瀑布流第一屏可见区域内。
   - 如果用户自己手动滚动导致选中图片离开第一屏，这是允许的。

## 二、本阶段目标

1. “导入本地文件夹”不能让前端 UI 永久 loading，也不能因为大目录扫描/复制导致客户端卡死。
2. 本地导入要区分三种状态：
   - 用户取消选择文件夹。
   - 选择了文件夹但没有可导入的新图片/视频。
   - 成功导入图片/视频，同时可展示跳过数量。
3. 本地导入时避免重复点击、避免重复导入、避免递归扫描陷入符号链接或超大目录。
4. “灵感采集”侧栏行点击主区域即可展开/收起文件夹列表；右侧保留 `...` 更多菜单入口，但三角 icon 删除。
5. “最近删除”侧栏行点击主区域即可展开/收起回收站列表，三角 icon 删除。
6. 去掉三角 icon 后，仍保留可访问性语义：`aria-expanded`、清晰的 `aria-label` 或 `title`。
7. 灵感采集详情打开后，选中的素材卡片必须稳定锚定到瀑布流第一屏。
8. 主路由 `activeRoute === "inspiration"` 和首页内嵌灵感页 `homeScreen === "inspiration"` 两条路径都要验证。

## 三、当前代码定位

相关文件：

```text
src/app/App.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/app-shell/InspirationMoreMenu.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/HomeInspirationScreen.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

已观察到的关键现状：

- `App.handleImportLocalFolder()` 直接调用 `importLocalMediaFolder()`，没有导入中状态、没有防重复点击、没有 `finally` 清理状态。
- `src/lib/tauri/commands.ts` 中 `importLocalMediaFolder()` 直接 invoke `import_local_media_folder`，不传参数。
- `src-tauri/src/lib.rs` 中 `import_local_media_folder(app)` 做了两件事：
  - 使用 `blocking_pick_folder()` 打开系统文件夹选择器。
  - 选择文件夹后同步递归 `read_dir`，并对每个媒体文件同步 `fs::copy`。
- Rust 侧 `collect_local_media_assets()` 是无上限递归，没有最大深度、最大文件数、符号链接保护、超大文件保护。
- `Sidebar.tsx` 当前引入并使用 `ChevronDown`、`ChevronRight` 作为 `灵感采集` 和 `最近删除` 的 `trailingIcon`。
- `SidebarNavItem.tsx` 把主点击区域和 trailing icon 拆成两个 button，因此用户只能点三角 icon 才能展开/收起。
- `InspirationLibraryPage.tsx` 已有 `anchorSelectedAssetIntoFirstScreen()` 和 `scheduleSelectedAssetAnchor()`，但主应用直接打开灵感采集路由时没有传 `scrollRef`，导致 `scrollRef?.current` 为空，锚定函数直接返回。
- 首页 `NewProjectPage` 内嵌灵感采集路径有 `inspirationScrollRef`，但 `activeRoute === "inspiration"` 路径没有。

## 四、P0：修复本地文件夹导入卡住转圈

### 4.1 根因判断

本地导入现在容易卡住的原因不是单点问题，而是多个风险叠加：

1. Rust command 同时负责系统文件夹选择器和导入扫描，前端很难区分“正在选文件夹”和“正在导入”。
2. 使用 `blocking_pick_folder()`，如果命令执行线程和 UI 事件调度有冲突，用户会感知为客户端卡住。
3. 选择文件夹后同步递归扫描并同步复制文件，大目录会长时间占用命令线程并产生大量 IPC 数据。
4. 递归扫描没有限制：
   - 没有最大导入数量。
   - 没有最大扫描数量。
   - 没有最大递归深度。
   - 没有符号链接/别名保护。
   - 没有单文件大小保护。
5. 前端没有 `isImportingLocalFolder` 状态，重复点击可能发起多个 command。
6. 前端没有 `try/finally`，一旦 command 卡住、报错或组件状态变化，loading 状态容易无法恢复。

### 4.2 推荐改造方向

把本地导入拆成两个更稳定的阶段：

1. 选择文件夹：只负责让用户选择一个路径。
2. 导入文件夹：拿到路径后在 Rust 后台线程里扫描和复制，返回有限数量的结果。

如果当前不方便引入前端 Tauri dialog API，可以先在 Rust 侧拆成两个 command：

```rust
#[tauri::command]
fn pick_local_media_folder(app: tauri::AppHandle) -> CommandResult<Option<String>> {
    let folder_path = app
        .dialog()
        .file()
        .set_title("选择要导入 Image2 的本地文件夹")
        .blocking_pick_folder();

    let Some(folder_path) = folder_path else {
        return CommandResult::ok(None);
    };

    match PathBuf::try_from(folder_path) {
        Ok(path) => CommandResult::ok(Some(path.to_string_lossy().to_string())),
        Err(_) => CommandResult::err("INVALID_LOCAL_FOLDER", "无法读取所选文件夹，请重新选择。", false),
    }
}
```

然后导入 command 接收路径：

```rust
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFolderRequest {
    root_path: String,
    max_assets: Option<usize>,
    max_scanned_files: Option<usize>,
}

#[tauri::command]
async fn import_local_media_folder(
    request: ImportLocalMediaFolderRequest,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    let root = PathBuf::from(request.root_path);
    let max_assets = request.max_assets.unwrap_or(500).min(1000);
    let max_scanned_files = request.max_scanned_files.unwrap_or(5000).min(20000);

    match tauri::async_runtime::spawn_blocking(move || {
        import_local_media_folder_from_path(root, max_assets, max_scanned_files)
    })
    .await
    {
        Ok(result) => result,
        Err(_) => CommandResult::err("LOCAL_IMPORT_FAILED", "导入任务异常中断，请重试。", true),
    }
}
```

说明：

- 文件夹选择可以暂时仍用 blocking picker，但选择和导入分离后，前端能明确知道用户是否取消。
- 递归扫描和复制必须放进 `spawn_blocking`，不要在 command 主路径上长时间同步执行。
- 后续更好方案是使用 Tauri 前端 dialog API 选择目录，但不要为本阶段额外新增依赖；如果项目已经可用 `@tauri-apps/plugin-dialog` 前端 API，可以直接在前端 pick folder。

### 4.3 Rust 侧导入扫描必须加保护

文件：

```text
src-tauri/src/lib.rs
```

新增扫描配置：

```rust
const LOCAL_IMPORT_MAX_DEPTH: usize = 8;
const LOCAL_IMPORT_MAX_FILE_BYTES: u64 = 200 * 1024 * 1024;
```

改造递归函数，不要继续使用无限递归：

```rust
struct LocalImportScanState {
    assets: Vec<InspirationAsset>,
    skipped_count: usize,
    scanned_count: usize,
    max_assets: usize,
    max_scanned_files: usize,
    partial: bool,
}

fn collect_local_media_assets(
    root: &PathBuf,
    depth: usize,
    state: &mut LocalImportScanState,
) {
    if depth > LOCAL_IMPORT_MAX_DEPTH || state.assets.len() >= state.max_assets {
        state.partial = true;
        return;
    }

    let Ok(entries) = fs::read_dir(root) else {
        state.skipped_count += 1;
        return;
    };

    for entry in entries.flatten() {
        if state.assets.len() >= state.max_assets || state.scanned_count >= state.max_scanned_files {
            state.partial = true;
            break;
        }

        let Ok(file_type) = entry.file_type() else {
            state.skipped_count += 1;
            continue;
        };

        if file_type.is_symlink() {
            state.skipped_count += 1;
            continue;
        }

        let path = entry.path();
        if file_type.is_dir() {
            collect_local_media_assets(&path, depth + 1, state);
            continue;
        }

        if !file_type.is_file() {
            state.skipped_count += 1;
            continue;
        }

        state.scanned_count += 1;
        match create_local_media_asset(&path, state.assets.len()) {
            Some(asset) => state.assets.push(asset),
            None => state.skipped_count += 1,
        }
    }
}
```

`create_local_media_asset()` 必须在复制前做便宜判断：

1. 先检查扩展名是否支持。
2. 再读取 metadata。
3. 文件过大直接跳过。
4. 再执行 `fs::copy`。

示例：

```rust
fn create_local_media_asset(path: &PathBuf, index: usize) -> Option<InspirationAsset> {
    let extension = path.extension()?.to_string_lossy().to_lowercase();
    let media_type = get_local_media_type(&extension)?;

    let metadata = fs::metadata(path).ok()?;
    if metadata.len() > LOCAL_IMPORT_MAX_FILE_BYTES {
        return None;
    }

    // 再继续复制和创建 asset
}
```

### 4.4 Response 增加状态字段

当前 response：

```rust
struct ImportLocalMediaFolderResponse {
    assets: Vec<InspirationAsset>,
    skipped_count: usize,
}
```

建议改为：

```rust
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFolderResponse {
    assets: Vec<InspirationAsset>,
    skipped_count: usize,
    scanned_count: usize,
    partial: bool,
}
```

前端类型同步：

```ts
export type ImportLocalMediaFolderResponse = {
  assets: InspirationAsset[];
  skippedCount: number;
  scannedCount: number;
  partial: boolean;
};
```

### 4.5 前端 command wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增：

```ts
export function pickLocalMediaFolder() {
  return invokeCommand<string | null>("pick_local_media_folder");
}

export function importLocalMediaFolder(request: {
  rootPath: string;
  maxAssets?: number;
  maxScannedFiles?: number;
}) {
  return invokeCommand<ImportLocalMediaFolderResponse>(
    "import_local_media_folder",
    { request }
  );
}
```

注意：

- 用户取消选择文件夹时，`pickLocalMediaFolder()` 应返回 `{ ok: true, data: null }`，不要当作错误。
- `invokeCommand` catch 里目前会吞掉原始错误，建议至少 `console.warn("[tauri-command] failed", command, error)`，但 UI 仍给用户友好提示。

### 4.6 App 层导入状态

文件：

```text
src/app/App.tsx
```

新增状态：

```ts
type LocalImportStatus = "idle" | "picking" | "importing";

const [localImportStatus, setLocalImportStatus] =
  useState<LocalImportStatus>("idle");
```

改造 `handleImportLocalFolder()`：

```ts
async function handleImportLocalFolder() {
  if (localImportStatus !== "idle") {
    return;
  }

  setLocalImportStatus("picking");
  try {
    const picked = await pickLocalMediaFolder();
    if (!picked.ok) {
      setToastMessage(picked.error.message);
      return;
    }

    if (!picked.data) {
      setToastMessage("已取消导入。");
      return;
    }

    setLocalImportStatus("importing");
    setToastMessage("正在导入本地图片和视频。");

    const result = await importLocalMediaFolder({
      rootPath: picked.data,
      maxAssets: 500,
      maxScannedFiles: 5000
    });

    if (!result.ok) {
      setToastMessage(result.error.message);
      return;
    }

    const importedAssets = result.data.assets.map(normalizeLocalImportedAssetUrl);
    // 保留现有去重逻辑，但要避免重复扫描 latestAssetsRef 多次
    // 后续 setAssets / setManagedTags 使用函数式更新
  } finally {
    setLocalImportStatus("idle");
  }
}
```

说明：

- `finally` 是必须项，保证失败/取消/异常都能恢复。
- 导入中再次点击菜单项应直接 return，不发起第二个任务。
- 大量素材 setState 可用 `startTransition` 包裹非紧急 UI 更新，但不要把 Tauri command 本身放进 transition。

### 4.7 菜单展示导入中状态

文件：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/InspirationMoreMenu.tsx
```

把 `localImportStatus` 从 `AppShell -> Sidebar -> InspirationMoreMenu` 传下去。

`InspirationMoreMenu` 菜单项：

- `localImportStatus === "picking"` 时，导入本地文件夹项 disabled，文案可为 `正在选择...`。
- `localImportStatus === "importing"` 时，导入本地文件夹项 disabled，文案可为 `正在导入...`。
- disabled 时不能重复触发 click。

如果不想改文案，也至少要 disabled，并通过 toast 告知“正在导入”。

### 4.8 本地导入验收

必须验证：

1. 点击 `... -> 导入本地文件夹`，系统选择器打开。
2. 点击取消，客户端不再转圈，toast 显示“已取消导入”或静默恢复。
3. 选择一个空文件夹，不崩溃，提示没有新图片或视频。
4. 选择一个包含图片/视频的小文件夹，导入成功，瀑布流出现素材。
5. 连续快速点击导入菜单，不会发起多个导入任务。
6. 选择一个大目录时，客户端仍可响应，最终返回 partial/skipped 提示，不会无限卡住。
7. 不支持的格式被跳过，不进入瀑布流。
8. 重复导入同一个文件夹，不重复产生素材。

## 五、P1：侧栏展开/关闭热区扩大，并去掉三角 icon

### 5.1 当前问题

文件：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
```

当前 `灵感采集` 行：

```tsx
<SidebarNavItem
  label="灵感采集"
  actionIcon={MoreHorizontal}
  trailingIcon={isInspirationExpanded ? ChevronDown : ChevronRight}
  onClick={() => {
    onFolderSelect("all");
  }}
  onTrailingClick={() => {
    setInspirationTouched(true);
    setInspirationExpanded((current) => !current);
  }}
/>
```

这导致：

- 点击文字区域是进入总采集，不负责展开/收起。
- 只有点击三角按钮才展开/收起。
- 用户需要精确点小 icon，体验不符合预期。

当前 `最近删除` 行也同理，视觉上依赖三角 icon。

### 5.2 删除三角 icon

文件：

```text
src/components/app-shell/Sidebar.tsx
```

删除 import：

```ts
ChevronDown,
ChevronRight,
```

`灵感采集` 不再传：

```tsx
trailingIcon={...}
trailingLabel={...}
onTrailingClick={...}
```

`最近删除` 不再传：

```tsx
trailingIcon={...}
```

### 5.3 点击整行主区域切换展开

`灵感采集` 推荐逻辑：

```tsx
<SidebarNavItem
  icon={Lightbulb}
  label="灵感采集"
  actionIcon={MoreHorizontal}
  actionLabel="灵感采集更多操作"
  expanded={isInspirationExpanded}
  active={activeSidebarKey === "inspiration"}
  collapsed={sidebarCollapsed}
  onClick={() => {
    if (sidebarCollapsed) {
      onFolderSelect("all");
      return;
    }

    setInspirationTouched(true);
    setInspirationExpanded((current) => {
      const nextExpanded = !current;
      if (nextExpanded) {
        onFolderSelect("all");
      }
      return nextExpanded;
    });
  }}
  onActionClick={(event) => {
    event.preventDefault();
    event.stopPropagation();
    setInspirationMoreOpen((open) => !open);
  }}
  actionButtonRef={inspirationMoreButtonRef}
/>
```

注意：

- 点击 `...` 只打开更多菜单，不展开/收起文件夹。
- 如果当前收起，点击主区域展开并进入 `总采集`。
- 如果当前展开，点击主区域收起；是否切换路由由产品决定。推荐不强制离开当前灵感页，只收起侧栏分组。
- `inspirationTouched` 保留，用来避免路由自动展开覆盖用户手动收起。

`最近删除` 推荐逻辑：

```tsx
<SidebarNavItem
  icon={Trash2}
  label="最近删除"
  expanded={isTrashExpanded}
  active={
    activeSidebarKey === "project-trash" ||
    activeSidebarKey === "collection-trash"
  }
  collapsed={sidebarCollapsed}
  onClick={() => {
    if (!sidebarCollapsed) {
      setTrashExpanded((current) => !current);
    }
  }}
/>
```

如果当前 route 是 `project-trash` 或 `collection-trash`，`isTrashExpanded` 仍应自动为 true，避免进入回收站页面时子项消失。

### 5.4 SidebarNavItem 支持 expanded 语义

文件：

```text
src/components/app-shell/SidebarNavItem.tsx
```

新增 prop：

```ts
expanded?: boolean;
```

主 button 上增加：

```tsx
aria-expanded={expanded ?? undefined}
```

如果需要更清晰的提示：

```tsx
title={expanded === undefined ? label : `${label}${expanded ? "，已展开" : "，已收起"}`}
```

`onActionClick` 建议改成接收 event，保证更多菜单不会触发行级逻辑：

```ts
onActionClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
```

Action button：

```tsx
onClick={(event) => {
  event.preventDefault();
  event.stopPropagation();
  onActionClick?.(event);
}}
```

### 5.5 侧栏验收

必须验证：

1. `灵感采集` 行右侧不再显示三角 icon。
2. 点击 `灵感采集` 文字、icon、行内空白区域，都能展开/收起文件夹列表。
3. 点击 `灵感采集` 右侧 `...` 只打开更多菜单，不触发展开/收起。
4. `最近删除` 行右侧不再显示三角 icon。
5. 点击 `最近删除` 文字、icon、行内空白区域，都能展开/收起项目回收站/采集回收站列表。
6. 进入 `项目回收站` 或 `采集回收站` 页面后，最近删除分组仍保持展开。
7. 侧栏整体收起状态下不出现布局错乱。

## 六、P1：修复详情打开后选中图不在第一屏

### 6.1 当前根因

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/app/App.tsx
src/components/generation/NewProjectPage.tsx
```

`InspirationLibraryPage` 当前有：

```ts
const anchorSelectedAssetIntoFirstScreen = useCallback((assetId: string) => {
  const container = scrollRef?.current;
  if (!container) {
    return false;
  }
  ...
}, [scrollRef]);
```

但是在主路由：

```tsx
{activeRoute === "inspiration" ? (
  <InspirationLibraryPage
    assets={assets}
    ...
  />
) : null}
```

这里没有传 `scrollRef`。因此用户在主灵感采集页点击素材时，锚定函数拿不到滚动容器，直接返回，选中卡片不会被滚到第一屏。

首页内嵌灵感页通过 `NewProjectPage -> HomeInspirationScreen` 传了 `scrollRef`，但主路由没有。这就是为什么问题会反复出现：锚定逻辑存在，但关键路径没接上。

### 6.2 在 InspirationLibraryPage 内置 fallback scrollRef

不要要求每个调用方都必须传 `scrollRef`。`InspirationLibraryPage` 自己应该有 fallback ref。

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
```

新增：

```ts
const internalScrollRef = useRef<HTMLDivElement | null>(null);
const effectiveScrollRef = scrollRef ?? internalScrollRef;
```

所有读取容器的位置改用 `effectiveScrollRef`：

```ts
const container = effectiveScrollRef.current;
```

滚动容器 ref：

```tsx
<div
  ref={effectiveScrollRef}
  className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-6 pt-5"
>
```

这样：

- 主路由没传 `scrollRef` 时，内部 ref 生效。
- 首页内嵌灵感页传了 `scrollRef` 时，外部仍可控制滚动。

### 6.3 锚定判断要看“目标是否出现在第一屏”，而不是只看 top

当前逻辑：

```ts
const firstScreenTop = containerRect.top + 16;
const firstScreenBottom =
  containerRect.top + Math.min(containerRect.height * 0.72, 560);
if (
  targetRect.top >= firstScreenTop &&
  targetRect.top <= firstScreenBottom
) {
  return true;
}
```

问题：

- 只判断 `targetRect.top`，没有考虑右侧详情打开后瀑布流重排。
- 如果目标卡片很高，或布局重排后 top 短时间内还没稳定，判断会过早返回。
- 用户要求的是第一屏看得到选中图片，因此建议把目标 top 控制在第一屏上半部分。

推荐改成：

```ts
function isTargetInFirstScreen(
  targetRect: DOMRect,
  containerRect: DOMRect
) {
  const safeTop = containerRect.top + 16;
  const safeBottom = containerRect.top + Math.min(containerRect.height * 0.55, 420);
  return targetRect.top >= safeTop && targetRect.top <= safeBottom;
}
```

然后：

```ts
const desiredTop =
  container.scrollTop + targetRect.top - containerRect.top - 16;

container.scrollTo({
  top: Math.max(0, desiredTop),
  behavior: "auto"
});
```

这里不要使用 smooth，因为右侧详情打开会触发布局变化，smooth 动画期间容易被 masonry 重算打断。

### 6.4 锚定应在详情面板打开和瀑布流重排后执行

右侧详情面板出现会改变瀑布流可用宽度，`InspirationMasonryGrid` 会通过 `ResizeObserver` 重新计算列数。锚定必须在这些 DOM 布局变化之后再执行。

当前已有多次 delay：

```ts
const delays = [0, 32, 96, 180, 320, 520, 760];
```

建议保留，但再加两个改进：

1. 第一次点击选中素材后，先记录 request，不立即认定完成。
2. 每次 delay 内使用双层 `requestAnimationFrame`，等一次 layout 和一次 paint：

```ts
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    anchorSelectedAssetIntoFirstScreen(assetId);
  });
});
```

3. delay 可以扩展到 `1100`，应对图片尺寸懒加载和 masonry 宽度变化：

```ts
const delays = [0, 32, 96, 180, 320, 520, 760, 1100];
```

### 6.5 用户手动滚动后停止自动锚定

用户明确说：如果选中图片后，用户自己用鼠标滑动瀑布流导致图片没在第一屏，这是允许的。

保留当前逻辑：

```ts
container.addEventListener("wheel", handleUserScrollIntent, { passive: true });
container.addEventListener("touchmove", handleUserScrollIntent, { passive: true });
```

但要确保它绑定到 `effectiveScrollRef.current`，不是可能为空的 `scrollRef?.current`。

可以额外监听：

```ts
container.addEventListener("pointerdown", handleUserScrollIntent, { passive: true });
```

但注意：点击素材本身也会 pointerdown，如果过早取消锚定，会导致锚定失效。更稳妥的做法是只监听 `wheel` 和 `touchmove`，本阶段不要加 pointerdown。

### 6.6 选择素材时清理旧请求

`handleSelectAsset(assetId)` 中已经有 requestId。需要确认：

- 选中新素材时，旧 timers 全部清理。
- 取消选中时，清理 request 和 timers。
- Escape 关闭详情时，清理 request 和 timers。

推荐：

```ts
function handleSelectAsset(assetId: string) {
  setSelectedAssetId((currentAssetId) => {
    const nextAssetId = currentAssetId === assetId ? null : assetId;

    clearAnchorTimers();
    if (nextAssetId) {
      selectionAnchorRequestIdRef.current += 1;
      selectionAnchorRequestRef.current = {
        assetId: nextAssetId,
        requestId: selectionAnchorRequestIdRef.current,
        cancelledByUser: false
      };
    } else {
      selectionAnchorRequestRef.current = null;
    }

    return nextAssetId;
  });
}
```

### 6.7 依赖项修正

相关 hooks 依赖需要从 `scrollRef` 改为 `effectiveScrollRef`。但 `effectiveScrollRef` 是 ref 对象，通常稳定；如果直接写在组件里：

```ts
const effectiveScrollRef = scrollRef ?? internalScrollRef;
```

`anchorSelectedAssetIntoFirstScreen` dependency 可写：

```ts
}, [effectiveScrollRef]);
```

如果 lint 对 ref 依赖有意见，也可以直接在 callback 外写普通函数或保留 ref 对象依赖。不要把 `effectiveScrollRef.current` 写进依赖。

### 6.8 详情锚定验收

必须验证两条入口：

1. 主侧栏进入：
   - 点击侧栏 `灵感采集`。
   - 在主灵感采集页点击第一屏靠下或第二屏的素材。
   - 右侧详情打开后，瀑布流第一屏能看到被选中的素材，并且素材有选中 ring。
2. 首页内嵌进入：
   - 在 `新建项目` 首页切到灵感采集。
   - 点击靠下素材。
   - 详情打开后，第一屏能看到被选中的素材。

还要验证：

- 点击不同高度的素材，包括横图、竖图、视频。
- 点击当前第一屏已经可见的素材，不发生明显跳动。
- 点击素材后立刻滚动鼠标，自动锚定停止，不抢用户滚动。
- 改变缩放滑杆后，当前选中素材仍尽量留在第一屏。
- 打开重复扫描 banner 后，点击素材仍能锚定到 banner 下方第一屏。

## 七、建议实现顺序

1. 先修本地导入：
   - 拆 command。
   - 后台线程扫描。
   - 加上扫描上限和 finally。
   - 加导入中状态，防重复触发。
2. 再修侧栏：
   - 删除 `ChevronDown/ChevronRight` 使用。
   - `灵感采集` 和 `最近删除` 主区域点击切换展开。
   - `...` 菜单阻止事件冒泡。
3. 最后修详情锚定：
   - `InspirationLibraryPage` 加内部 fallback scroll ref。
   - 所有锚定/用户滚动监听使用 effective scroll ref。
   - 调整第一屏判断和锚定时机。
4. 跑类型检查和 lint。
5. 用 Tauri dev 手动验证本地文件夹选择器和导入。

## 八、React/Tauri 实现注意事项

按项目规范和 `vercel-react-best-practices`：

1. 独立异步任务尽早启动、尽晚 await；但用户选择文件夹和导入扫描是有顺序依赖的，不能并发。
2. 导入中状态必须用 `try/finally` 恢复。
3. 高频或临时值继续用 ref，例如锚定 request、timer id、滚动取消标记。
4. 不要在组件内部定义子组件。
5. 不要用 effect 同步能在 render 期间派生的值。
6. Tauri 后端是权限边界，文件系统扫描、复制、路径校验都放 Rust 层。
7. Rust 层不要 `unwrap` 文件系统结果；所有失败都计入 skipped 或返回用户可理解错误。
8. 大目录导入不要把无限数据一次性塞进前端；本阶段至少加导入上限。
9. UI 里不要新增大段说明文字；用 toast、disabled 状态、短文案即可。

## 九、建议运行命令

先运行：

```bash
npm run typecheck
npm run lint
```

如果改了 Rust/Tauri command，继续运行：

```bash
npm run tauri:dev
```

如果需要完整构建验证：

```bash
npm run build
```

注意：

- `npm run build` 只覆盖前端 TypeScript 和 Vite 构建，不等于完整验证 Tauri 文件夹选择器。
- 本地导入必须在 `tauri:dev` 的客户端里手动走一遍。

## 十、最终验收清单

### 本地导入

- 点击 `灵感采集 ... -> 导入本地文件夹` 后不会永久转圈。
- 取消系统文件夹选择器后状态恢复。
- 选择空文件夹后状态恢复，并给出合理提示。
- 选择含图片/视频的小文件夹后导入成功。
- 选择大目录不会卡死，达到上限后返回 partial/skipped 提示。
- 重复点击导入菜单不会开启多个任务。

### 侧栏

- `灵感采集` 行没有三角 icon。
- 点击 `灵感采集` 行主区域任意位置能展开/收起。
- 点击 `...` 只打开更多菜单。
- `最近删除` 行没有三角 icon。
- 点击 `最近删除` 行主区域任意位置能展开/收起。
- 回收站页面下最近删除仍能正确展开。

### 详情首屏定位

- 主灵感采集页点击任意素材，右侧详情打开后，选中素材出现在瀑布流第一屏。
- 首页内嵌灵感采集页同样成立。
- 用户点击后主动滚动，系统不再强行把素材拉回第一屏。
- 缩放滑杆、重复扫描 banner、不同图片比例下都稳定。

## 十一、完成后的交付说明模板

完成后给用户的说明建议包含：

```text
已完成三处修复：

- 本地文件夹导入拆分为选择路径和后台导入，增加导入中状态、重复点击保护、扫描上限和失败恢复，避免客户端卡住转圈。
- 侧栏“灵感采集”和“最近删除”去掉三角 icon，点击整行主区域即可展开/收起，更多菜单仍由 ... 独立触发。
- 灵感采集详情打开后，选中素材会稳定锚定到瀑布流第一屏；主灵感页和首页内嵌灵感页都已覆盖。

验证：已运行 npm run typecheck / npm run lint，并在 tauri:dev 中手动验证本地导入。
```

