# Image2 灵感采集文件夹归属、拖拽移动与来源链接修复开发文档 v22

## 目标

一次性修复灵感采集里三个重要问题：

1. 浏览器插件采集下来的图片，默认必须进入「总采集」，不要自动进入「品牌设计」「视觉素材」「UI 灵感」等分类文件夹。只有用户手动移动后，才可以在对应文件夹中展示。
2. 在客户端里支持用户把瀑布流图片直接拖拽到左侧侧边栏文件夹，松手后移动到该文件夹。
3. 图片详情里网页链接旁边的外链 icon 必须可以点击，并跳转到对应来源网页。

这次修复的重点是让 `asset.folderId` 成为素材文件夹归属的唯一真相，避免出现“详情里显示在品牌设计，但品牌设计文件夹里没有”这种不一致。

## 必须参考

本项目是 React + Tauri + shadcn/ui + Tailwind CSS。修改 React 代码时必须参考：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

重点遵守：

- 不要在父组件函数体内部定义子组件。
- 用户交互触发的逻辑放在事件处理函数中，不要用 effect 绕一圈同步。
- 状态更新依赖旧值时使用函数式 state 更新。
- 高频拖拽交互中不要制造无意义重渲染；拖拽中的临时状态优先用小 state 或 ref。
- Tauri command 失败时要转为用户可理解的 UI 状态，不要直接吞掉错误。

## 当前相关文件

重点检查和修改：

```text
src/app/App.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationFolderSelect.tsx
src/components/inspiration/inspiration-utils.ts
src/lib/tauri/commands.ts
src/features/inspiration/types.ts
```

当前浏览器采集导入逻辑在：

```text
src/app/App.tsx
createInspirationAssetFromBrowserCapture(...)
```

当前文件夹选择逻辑在：

```text
src/components/inspiration/InspirationLibraryPage.tsx
handleFolderChange(...)
```

当前来源链接打开逻辑在：

```text
src/components/inspiration/InspirationDetailPanel.tsx
onOpenSource(asset)

src/components/inspiration/InspirationLibraryPage.tsx
handleOpenSource(asset)

src/lib/tauri/commands.ts
openExternalUrl(...)
```

## 一、浏览器采集默认进入「总采集」

### 现状问题

当前 `createInspirationAssetFromBrowserCapture` 里有类似逻辑：

```ts
folderId: pendingCapture.folderId || "all",
```

这会导致如果 native host、插件或历史数据传了 `folderId`，浏览器采集图片可能直接进入「品牌设计」等文件夹。

用户期望不是这样。

正确逻辑是：

- 浏览器插件采集的图片默认都进入「总采集」。
- 不要根据 AI 标签、网页标题、来源站点、图片内容自动分配到具体文件夹。
- 只有用户在客户端中通过详情下拉选择，或拖拽到左侧文件夹，才改变图片的文件夹归属。

### 数据语义

当前系统中 `folderId: "all"` 表示素材初始归属在「总采集」。

注意区分：

- 「总采集」作为左侧栏目时，是汇总入口，应该展示所有 active 素材。
- 每个素材仍然要有一个当前归属 `folderId`。
- 浏览器采集刚进入客户端时，当前归属必须是 `"all"`。
- 用户移动到「品牌设计」后，`folderId` 才变成 `"brand-design"`。

### 需要修改

在 `src/app/App.tsx` 中修改：

```ts
function createInspirationAssetFromBrowserCapture(
  pendingCapture: PendingBrowserCapture
): InspirationAsset {
  // ...
  return {
    // ...
    sourceType: "browser-extension",
    folderId: "all",
    previousFolderId: null,
    // ...
  };
}
```

不要继续使用：

```ts
folderId: pendingCapture.folderId || "all"
```

除非未来插件明确增加“采集时指定目标文件夹”的产品能力。本阶段没有这个能力，所以浏览器采集一律进总采集。

### 防止历史脏数据继续混乱

如果当前已经有浏览器采集素材被错误放入了非 `all` 文件夹，可以在导入 pending captures 时做一次保护：

```ts
const normalizedAsset = {
  ...createInspirationAssetFromBrowserCapture(item),
  folderId: "all",
  previousFolderId: null
};
```

如果项目已有本地持久化的旧数据，不要强制把所有历史 browser-extension 素材重置到 all，否则会覆盖用户后续手动整理过的文件夹。只对“新导入的 pending capture”强制归属 `all`。

## 二、文件夹筛选和数量必须一致

### 文件夹过滤规则

在 `src/components/inspiration/inspiration-utils.ts` 中确认：

```ts
if (
  filters.activeFolderId !== "all" &&
  asset.folderId !== filters.activeFolderId
) {
  continue;
}
```

这个规则是正确的：

- activeFolderId 为 `"all"` 时展示所有 active 素材。
- activeFolderId 为具体文件夹时，只展示 `asset.folderId` 等于该文件夹的素材。

不要把标签、AI 关键词、`sourceType`、`sourceSite` 混入文件夹筛选逻辑。

### 文件夹数量规则

`getFolderCounts` 应保持：

```ts
let allCount = 0;
for (const asset of assets) {
  if (asset.status === "trashed" || asset.deletedAt) {
    continue;
  }

  allCount += 1;
  counts.set(asset.folderId, (counts.get(asset.folderId) ?? 0) + 1);
}

counts.set("all", allCount);
```

含义：

- 「总采集」数量 = 所有未删除素材数量。
- 具体文件夹数量 = 当前归属该文件夹的素材数量。

如果某个素材详情显示在「品牌设计」，但「品牌设计」列表里没有，说明 `asset.folderId`、筛选条件或详情面板显示的数据不是同一份状态，需要统一。

## 三、详情面板文件夹选择需要更新同一份状态

当前 `InspirationLibraryPage.handleFolderChange` 可以继续作为唯一入口：

```ts
function handleFolderChange(assetId: string, folderId: InspirationFolderId) {
  onAssetsChange((currentAssets) =>
    currentAssets.map((asset) =>
      asset.id === assetId
        ? {
            ...asset,
            folderId,
            updatedAt: new Date().toISOString()
          }
        : asset
    )
  );
  setActionMessage(`已移动到「${getFolderName(folders, folderId)}」，当前栏目保持不变。`);
}
```

要求：

- 详情下拉选择文件夹时，只修改 `asset.folderId`。
- 不要切换当前 activeFolderId。
- 不要自动跳转到目标文件夹。
- 如果当前在「总采集」，移动后图片仍然可以在「总采集」看到，因为总采集是汇总。
- 如果当前在「品牌设计」，把图片移动到「视觉素材」后，当前列表可以自然少一张，但路由仍留在「品牌设计」。

### 下拉选择的显示

`InspirationFolderSelect` 当前过滤掉 `all`：

```ts
folders.filter((folder) => folder.id !== "all")
```

这会导致默认在「总采集」的浏览器采集素材，详情面板下拉框没有对应 option，可能出现 select 值不在选项里，从而视觉混乱。

需要改成：

```tsx
{folders.map((folder) => (
  <option key={folder.id} value={folder.id}>
    {folder.name}
  </option>
))}
```

也就是说，详情面板里允许用户把素材移回「总采集」。

## 四、支持拖拽图片到左侧文件夹

### 交互要求

用户在灵感采集瀑布流里：

1. 鼠标按住某张图片。
2. 拖拽到左侧侧边栏的某个文件夹。
3. 文件夹行出现轻微高亮反馈。
4. 松手后，该图片移动到对应文件夹。
5. 操作完成后展示轻量提示，例如：`已移动到「品牌设计」`。

支持目标：

- 总采集
- 品牌设计
- 视觉素材
- UI 灵感
- 用户新增的文件夹

禁止目标：

- 灵感采集父级标题本身，除非明确作为总采集入口处理。
- 最近删除
- 项目回收站
- 采集回收站
- 新建项目、所有项目、提示词模板库、账号设置。

### 推荐实现方式

本阶段使用 HTML Drag and Drop 即可，复杂自定义 pointer 拖拽可以后续再做。

#### 1. 扩展 `InspirationMasonryItem`

在 `src/components/inspiration/InspirationMasonryItem.tsx` 中新增 props：

```ts
type InspirationMasonryItemProps = {
  asset: InspirationAsset;
  selected: boolean;
  onSelect: (assetId: string) => void;
  onDelete: (assetId: string) => void;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};
```

卡片按钮或外层元素加：

```tsx
draggable
onDragStart={(event) => {
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("application/x-image2-asset-id", asset.id);
  event.dataTransfer.setData("text/plain", asset.id);
  onDragStartAsset?.(asset.id);
}}
onDragEnd={() => onDragEndAsset?.()}
```

注意：

- 图片 `<img>` 建议设置 `draggable={false}`，避免浏览器默认拖图片地址干扰自定义拖拽。
- 拖拽中不要触发删除、选择混乱。
- 如果拖拽和 click 冲突，可以用 ref 记录 dragStarted，dragEnd 后短时间忽略 click。

#### 2. 扩展 `InspirationMasonryGrid`

新增 props 并透传：

```ts
type InspirationMasonryGridProps = {
  // existing...
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};
```

传给每个 item。

#### 3. 在 `InspirationLibraryPage` 中接收拖拽状态

新增 props：

```ts
type InspirationLibraryPageProps = {
  // existing...
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};
```

传给 `InspirationMasonryGrid`。

#### 4. App 层维护正在拖拽的素材 id

在 `src/app/App.tsx`：

```ts
const [draggingInspirationAssetId, setDraggingInspirationAssetId] =
  useState<string | null>(null);
```

传给：

```tsx
<AppShell
  draggingInspirationAssetId={draggingInspirationAssetId}
  onDropInspirationAssetToFolder={handleDropInspirationAssetToFolder}
  // ...
/>;

<InspirationLibraryPage
  onDragStartAsset={setDraggingInspirationAssetId}
  onDragEndAsset={() => setDraggingInspirationAssetId(null)}
  // ...
/>;
```

实现移动：

```ts
function handleDropInspirationAssetToFolder(assetId: string, folderId: string) {
  const now = new Date().toISOString();
  let moved = false;

  setAssets((currentAssets) =>
    currentAssets.map((asset) => {
      if (asset.id !== assetId || asset.status === "trashed") {
        return asset;
      }

      if (asset.folderId === folderId) {
        return asset;
      }

      moved = true;
      return {
        ...asset,
        folderId,
        updatedAt: now
      };
    })
  );

  setDraggingInspirationAssetId(null);
  setToastMessage(
    moved
      ? `已移动到「${getFolderDisplayName(folders, folderId)}」`
      : "素材已在当前文件夹"
  );
}
```

注意：

- 不要改变 activeFolderId。
- 不要跳转路由。
- 如果拖到当前文件夹，只提示或静默，不要重复更新。
- 如果 asset 已经在回收站，不允许移动。

#### 5. 扩展 Sidebar 和 SidebarNavItem 支持 drop

`src/components/app-shell/Sidebar.tsx` 新增 props：

```ts
type SidebarProps = {
  // existing...
  draggingInspirationAssetId?: string | null;
  onDropInspirationAssetToFolder?: (assetId: string, folderId: string) => void;
};
```

给每个 folder item 传：

```tsx
<SidebarNavItem
  // existing...
  dropEnabled={Boolean(draggingInspirationAssetId)}
  onDragOver={(event) => {
    if (!draggingInspirationAssetId) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }}
  onDrop={(event) => {
    event.preventDefault();
    const assetId =
      event.dataTransfer.getData("application/x-image2-asset-id") ||
      draggingInspirationAssetId;

    if (assetId) {
      onDropInspirationAssetToFolder?.(assetId, folder.id);
    }
  }}
/>
```

`SidebarNavItem` 新增：

```ts
dropEnabled?: boolean;
onDragEnter?: (event: React.DragEvent<HTMLDivElement>) => void;
onDragLeave?: (event: React.DragEvent<HTMLDivElement>) => void;
onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void;
onDrop?: (event: React.DragEvent<HTMLDivElement>) => void;
```

外层 `<div>` 绑定 drag/drop 事件。

视觉反馈：

```tsx
className={cn(
  // existing...
  dropEnabled ? "outline outline-1 outline-transparent" : undefined,
  isDragOver ? "bg-blue-50 text-blue-700 outline-blue-200" : undefined
)}
```

建议在 `SidebarNavItem` 内部维护 `isDragOver`，或由 `Sidebar` 维护当前 hover folder id。

交互细节：

- 拖拽到可投放文件夹时，行背景变成很浅蓝色或浅灰色。
- 鼠标离开恢复。
- drop 后恢复。
- 侧边栏收起时也要能拖到 icon 上；若实现成本高，本阶段至少展开状态必须可用。

## 五、来源链接 icon 必须可跳转

### 当前逻辑

详情面板里现在有：

```tsx
<Button
  type="button"
  variant="ghost"
  size="icon"
  onClick={() => onOpenSource(asset)}
  aria-label="打开来源链接"
>
  <ExternalLink />
</Button>
```

`InspirationLibraryPage.handleOpenSource`：

```ts
async function handleOpenSource(asset: InspirationAsset) {
  if (!asset.sourceUrl) {
    setActionMessage("当前素材没有来源链接。");
    return;
  }

  const result = await openExternalUrl({ url: asset.sourceUrl });
  setActionMessage(result.ok ? "正在打开来源链接。" : result.error.message);
}
```

如果现在点击没有反应，需要从下面几个方面修复。

### 1. 取链接时要有 fallback

来源网页优先级：

```ts
function getInspirationSourceUrl(asset: InspirationAsset) {
  return (
    asset.sourceUrl ||
    asset.capturedMetadata?.page.url ||
    asset.sourceOrigin ||
    ""
  );
}
```

实际打开时只能打开 http/https：

```ts
const sourceUrl = getInspirationSourceUrl(asset);
if (!sourceUrl) {
  setActionMessage("当前素材没有来源链接。");
  return;
}
```

注意：

- `originalImageUrl` 是原图地址，不是页面来源地址。
- 图标旁边展示的应该优先是页面 URL，即 `asset.sourceUrl` 或 `capturedMetadata.page.url`。

### 2. `openExternalUrl` 需要 web/dev fallback

当前 `openExternalUrl` 只调用：

```ts
return invokeCommand<void>("open_external_url", { request });
```

如果 Tauri command 未实现、开发环境不在 Tauri 内、或 command 报错，用户会感觉“点了没反应”。

修改 `src/lib/tauri/commands.ts`：

```ts
export async function openExternalUrl(request: OpenExternalUrlRequest) {
  if (!isSafeHttpUrl(request.url)) {
    return {
      ok: false,
      error: {
        code: "INVALID_EXTERNAL_URL",
        message: "来源链接格式不正确，只能打开 http 或 https 链接。"
      }
    } satisfies CommandResult<void>;
  }

  if (!isTauri()) {
    window.open(request.url, "_blank", "noopener,noreferrer");
    return { ok: true, data: undefined } satisfies CommandResult<void>;
  }

  const result = await invokeCommand<void>("open_external_url", { request });
  if (result.ok) {
    return result;
  }

  // 开发或 Tauri command 暂不可用时兜底，避免 icon 点击无反馈。
  window.open(request.url, "_blank", "noopener,noreferrer");
  return { ok: true, data: undefined } satisfies CommandResult<void>;
}
```

如果 `commands.ts` 里不能直接访问 `window`，需要先确认当前模块在前端运行；本项目这个文件已经被 React 前端 import，可以使用。

### 3. Tauri 后端必须实现 open_external_url

如果后端尚未实现，Tauri command 需要调用 shell open：

```rust
#[tauri::command]
async fn open_external_url(request: OpenExternalUrlRequest) -> Result<(), AppError> {
    validate_http_url(&request.url)?;
    tauri_plugin_opener::open_url(request.url, None::<&str>)
        .map_err(|_| AppError::new("OPEN_EXTERNAL_URL_FAILED", "无法打开来源链接"))?;
    Ok(())
}
```

要求：

- 只允许 http/https。
- 不允许 file、javascript、data 等协议。
- 失败时返回可读错误。

### 4. icon 交互要求

详情面板里的外链 icon：

- hover 时有轻微背景。
- tooltip/title：`打开来源链接`。
- click 后打开系统默认浏览器或当前 dev browser 新 tab。
- 链接无效时展示 actionMessage 或 toast。
- 不要只复制链接，不要只展开文本。

## 六、持久化和 Tauri command

文件夹移动后必须持久化，否则重启后又乱。

当前如果项目还没有完整 inspiration asset 持久化，至少要保持 React state 一致；正式版本应调用：

```ts
updateInspirationAsset({
  assetId,
  patch: {
    folderId,
    updatedAt: now
  }
});
```

建议在 `handleFolderChange` 和 `handleDropInspirationAssetToFolder` 中共用一个函数：

```ts
function moveInspirationAssetToFolder(assetId: string, folderId: string) {
  const now = new Date().toISOString();

  setAssets((currentAssets) =>
    currentAssets.map((asset) =>
      asset.id === assetId
        ? { ...asset, folderId, updatedAt: now }
        : asset
    )
  );

  void updateInspirationAsset({
    assetId,
    patch: { folderId, updatedAt: now }
  });
}
```

如果 Tauri command 失败：

- 不要回滚 UI，除非后端明确失败且本地没有持久化。
- 展示“移动已在本地完成，云端/本地数据库同步失败”一类可理解提示。
- 后续可加入 retry 队列。

## 七、验收标准

### 浏览器采集默认归属

必须验证：

1. 在浏览器插件中采集一张新图。
2. 回到客户端后，该图片出现在「总采集」。
3. 不应该自动出现在「品牌设计」「视觉素材」「UI 灵感」等文件夹。
4. 详情面板的文件夹下拉显示「总采集」。
5. 图片标签可以显示“浏览器采集”“品牌视觉”等，但标签不影响文件夹归属。

### 详情下拉移动

必须验证：

1. 在「总采集」中选中新采集图片。
2. 右侧文件夹下拉选择「品牌设计」。
3. 当前页面不跳转。
4. 点击左侧「品牌设计」，可以看到该图片。
5. 点击左侧「视觉素材」，不应该看到该图片。
6. 再从详情面板改回「总采集」，具体文件夹里不再展示，总采集仍展示。

### 拖拽到文件夹

必须验证：

1. 在瀑布流中拖拽一张图片到左侧「品牌设计」文件夹。
2. 拖到文件夹行上时有浅色高亮反馈。
3. 松手后提示“已移动到「品牌设计」”。
4. 点击「品牌设计」能看到该图片。
5. 拖到当前所属文件夹不会重复更新，也不会报错。
6. 拖到最近删除、项目回收站、采集回收站等非目标区域不会移动。
7. 图片拖拽后不会误触发右键菜单或删除。

### 来源链接 icon

必须验证：

1. 选中浏览器采集图片。
2. 点击详情面板链接右侧外链 icon。
3. 系统默认浏览器打开对应网页。
4. 如果是 Pinterest 页面，打开的是 Pinterest 页面 URL，而不是本地缓存图片地址。
5. 链接为空或非法时，客户端显示明确提示。
6. 在 Tauri 客户端和普通浏览器 dev 环境都能打开或有 fallback。

## 建议实施顺序

1. 修改 `createInspirationAssetFromBrowserCapture`，新浏览器采集强制 `folderId: "all"`。
2. 修改 `InspirationFolderSelect`，允许显示和选择「总采集」。
3. 抽出统一的 `moveInspirationAssetToFolder(assetId, folderId)`，详情下拉和拖拽 drop 共用。
4. 给 `InspirationMasonryItem`、`InspirationMasonryGrid`、`InspirationLibraryPage` 增加 drag start/end 透传。
5. 给 `AppShell`、`Sidebar`、`SidebarNavItem` 增加可投放文件夹 drop 能力。
6. 修复 `openExternalUrl` fallback，并确认 Tauri 后端 command 可用。
7. 按验收标准手动测试。

## 最重要的实现原则

这次不要让多个字段同时表达文件夹归属。

唯一真相：

```text
asset.folderId
```

浏览器采集默认：

```text
asset.folderId = "all"
```

用户移动后：

```text
asset.folderId = targetFolderId
```

列表展示、详情下拉、文件夹数量、拖拽投放都必须围绕同一个 `asset.folderId` 工作。只要做到这一点，就不会再出现“看起来在某个文件夹，但点进去没有”的混乱状态。
