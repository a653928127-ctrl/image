# Image2 灵感采集模块 Codex 开发任务书 v2

> 用途：这份文档可以直接发给 Codex，用于开发 Image2 电脑客户端的灵感采集瀑布流、文件夹管理、图片详情侧栏、AI 提示词和搜索筛选能力。  
> 项目路径：`<PROJECT_ROOT>`  
> 参考原型：用户提供的灵感采集页面、图片详情侧栏，以及最新两张带红色箭头标注的修正图。  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前 Image2 桌面客户端中开发“灵感采集”模块。当前项目已经存在 React + Tauri 代码，不要重新初始化项目。请基于现有结构继续开发。

开发前必须读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

重点遵循：

- 这是桌面产品工作台，不是营销页。
- React 组件小而聚焦，不在父组件函数体内定义子组件。
- 能在 render 期间推导的数据不要用 effect 再同步到 state。
- 高频滚动、缩放、hover、拖拽状态要谨慎处理，避免大范围重渲染。
- 搜索、筛选、排序要结构化，不要散落在组件 JSX 中。
- Tauri 原生能力，例如下载、打开外链、文件系统保存、浏览器插件通信，必须通过 typed command wrapper。
- 优先使用 shadcn/ui、Tailwind CSS 和 lucide icons。
- icon-only 控件必须有 tooltip 和 `aria-label`。

当前相关文件：

```text
src/app/App.tsx
src/app/mock-data.ts
src/app/routes.ts
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/inspiration/HomeInspirationScreen.tsx
src/components/inspiration/InspirationGrid.tsx
src/components/inspiration/CaptureImportDropzone.tsx
src/features/inspiration/types.ts
src/lib/tauri/commands.ts
```

## 1. 最新修正口径

以下是必须执行的最新产品口径：

1. 首页向下滚动后进入的“灵感采集”区域，就是完整瀑布流灵感采集页，不是介绍区、空状态页或简单最近采集列表。
2. 左侧侧边栏中“灵感采集”旁边的 `+` 是新增文件夹按钮。
3. 左侧“总采集、品牌设计、视觉素材、UI 灵感”等都是文件夹。用户可以把任意采集图片放进任意文件夹。
4. 左侧文件夹右侧数字是该文件夹内收藏/采集图片数量。新增、删除、移动图片后需要同步变化。
5. 顶部工具栏中的颜色搜索、标签排序、时间排序必须用 icon 表达，不使用可见文案。
6. 缩小和放大也必须用 icon 表达，不显示“缩小”“放大”文字。
7. 点击图片后，详情侧栏中的 AI 内容区域是“当前选中图片对应的 AI 提示词”。每张图片必须有不同 AI 提示词。
8. 瀑布流图片需要用真实 Pinterest 上的设计图或真实设计图素材填充展示。不能只用灰色占位块作为最终效果。

## 2. 页面入口与整体关系

灵感采集瀑布流有两个入口，但必须复用同一套核心组件：

- 入口 A：点击左侧侧边栏的“灵感采集”。
- 入口 B：在首页“新建项目”页面向下滚动，右侧主内容进入瀑布流灵感采集页。

要求：

- 左侧侧边栏保持固定。
- 首页第一屏向下滚动时，只有右侧主内容区域切换/滚动到灵感采集瀑布流。
- 不要为首页第二屏再做一套不同的“灵感采集介绍页”。
- `HomeInspirationScreen` 如果继续保留，必须改造成复用 `InspirationLibraryPage` 的轻封装，或者被替换为完整瀑布流视图。
- 点击侧边栏“灵感采集”和首页下滑进入的灵感采集，视觉和功能应保持一致。

## 3. 左侧文件夹与数量逻辑

### 3.1 文件夹定义

左侧“智能知识库”下方：

- 灵感采集：父级入口，旁边 `+` 用于新增文件夹。
- 总采集：系统文件夹，显示全部采集图片数量。
- 品牌设计：默认文件夹。
- 视觉素材：默认文件夹。
- UI 灵感：默认文件夹。

后续用户可新增更多文件夹。

### 3.2 新增文件夹

点击“灵感采集”右侧 `+`：

- 打开新增文件夹弹窗或 inline 输入框。
- 用户输入文件夹名称。
- 创建成功后在侧边栏文件夹列表中显示。
- 初始数量为 0。
- 文件夹名不能为空，不能与同级已有文件夹重名。
- `总采集` 不允许删除或重命名。

推荐组件：

```text
InspirationFolderCreateDialog
InspirationFolderList
InspirationFolderItem
```

### 3.3 文件夹数量

箭头 3 指向的数字是不同文件夹里的图片数量。

计数规则：

- `总采集`：所有未删除采集图片数量。
- 普通文件夹：`asset.folderId === folder.id` 的未删除图片数量。
- 待审核如果作为筛选项，则统计 `moderationStatus === "pending"` 的图片数量。

要求：

- 移动图片到其他文件夹后，原文件夹数量减 1，新文件夹数量加 1。
- 新增采集图片后，对应文件夹数量加 1，`总采集` 加 1。
- 删除图片进入采集回收站后，当前文件夹数量减 1，`总采集` 减 1。
- 数量不要写死在 Sidebar 里，要从数据推导。

### 3.4 图片移动到文件夹

图片详情侧栏的“文件夹”下拉用于移动图片到指定文件夹。

要求：

- 用户可以把任意图片移动到任意文件夹。
- 移动后详情侧栏 select 显示新文件夹。
- 侧边栏数量实时更新。
- 如果保存失败，需要恢复原文件夹并给出提示。
- 该操作后续应调用 Tauri command：`update_inspiration_asset`。

## 4. 顶部工具栏 icon 化

### 4.1 工具栏布局

从左到右：

1. 标题：`灵感采集`
2. 缩放控制：
   - `ZoomOut` icon
   - slider
   - `ZoomIn` icon
3. 颜色搜索 icon-only button
4. 标签排序 icon-only button
5. 时间排序 icon-only button
6. 搜索框：
   - `Search` icon
   - placeholder：`AI搜索、以图搜图`
   - 右侧可放 `ImagePlus` icon，用于以图搜图

不允许常驻显示以下文案：

- `缩小`
- `放大`
- `颜色搜索`
- `标签排序`
- `时间排序`

这些能力都必须通过 icon 表达。

### 4.2 推荐 lucide icons

```text
ZoomOut        缩小图片
ZoomIn         放大图片
Palette        颜色搜索
Tags           标签排序/标签筛选
Clock3         时间排序
Search         AI 文本搜索
ImagePlus      以图搜图
SlidersHorizontal  高级筛选备用
```

### 4.3 可访问性和 tooltip

icon-only button 必须具备：

```tsx
aria-label="颜色搜索"
title="颜色搜索"
```

如果项目已有 Tooltip 组件，使用 Tooltip；如果没有，先用 `title` 兜底。

## 5. 瀑布流灵感采集页

### 5.1 主布局

右侧主内容：

- 顶部固定或 sticky 工具栏。
- 下方是 masonry 瀑布流。
- 点击图片后，右侧出现详情侧栏，中间瀑布流区域收窄。

建议结构：

```text
InspirationLibraryPage
  InspirationToolbar
  InspirationContent
    InspirationMasonryGrid
    InspirationDetailPanel
```

### 5.2 图片展示

要求：

- 使用真实设计图填充展示，优先 Pinterest 设计图。
- 不要只用灰色占位块完成最终界面。
- 图片必须有不同宽高比例，形成瀑布流。
- 图片圆角约 18px 到 22px。
- 选中图片显示黑色描边。
- hover 时可显示轻微遮罩或细边框。
- 图片加载失败时显示占位 icon。

### 5.3 Pinterest 图片要求

用户明确要求图片可以用真实 Pinterest 上的设计图填充展示。

实现建议：

- mock 数据中保留真实 Pinterest `sourceUrl`，例如 pin 页面链接。
- `imageUrl` / `thumbnailUrl` 尽量使用可稳定访问的图片链接。
- 如果 Pinterest 图片直链不稳定或涉及访问限制，可以使用本地示例设计图或可访问图片 CDN 作为 `imageUrl`，但 `sourceUrl` 仍保留 Pinterest 来源链接。
- 不要在 UI 中删除来源信息。
- 后续采集插件保存 Pinterest 图片时，需要记录页面 URL、图片 URL、标题和采集时间。

数据字段：

```ts
imageUrl: string;
thumbnailUrl?: string;
sourceUrl: string;
sourceSite: "pinterest.com" | string;
sourceTitle?: string;
```

### 5.4 缩放能力

slider 控制图片基础宽度。

```ts
export type InspirationZoomLevel = 0 | 1 | 2 | 3 | 4;

export const zoomToColumnWidth: Record<InspirationZoomLevel, number> = {
  0: 150,
  1: 190,
  2: 240,
  3: 300,
  4: 360
};
```

要求：

- 缩放时瀑布流列数和 item 尺寸变化。
- 选中图片保持选中状态。
- 详情侧栏打开时仍能缩放左侧瀑布流。
- slider 拖动不应导致明显卡顿。

## 6. 图片详情侧栏

点击任意图片后打开右侧详情栏。

### 6.1 详情栏结构

从上到下：

1. 大图预览。
2. 来源链接。
3. 当前图片的 AI 提示词。
4. 标签区域。
5. 文件夹选择。
6. `加入本次生成` 按钮。
7. `下载` 按钮。

### 6.2 大图预览

要求：

- 显示当前选中图片。
- 保持比例，不拉伸。
- 使用圆角。
- 加载失败显示图片 icon。

### 6.3 来源链接

要求：

- 显示抓取图片来源链接。
- 链接过长时截断。
- 右侧显示外链 icon。
- 点击外链 icon 调用 Tauri command 打开浏览器。
- 只允许打开 `http` 和 `https` URL。

预留 command：

```text
open_external_url
```

### 6.4 AI 提示词区域

箭头 5 指向的区域是每张图独立的 AI 提示词。

要求：

- 字段不是统一介绍文案，而是当前图片专属提示词。
- 切换选中图片后，标题和提示词内容都要变化。
- 提示词内容应能直接辅助用户后续生成图片。
- 可以包含色彩、风格、构图、材质、镜头、光照、设计用途、关键词、色值等。

示例：

```text
蓝色噪点 C4D 构图

蓝色噪点 C4D 构图，包含蓝色、噪点风格、C4D 渲染、柔和光照等视觉特征，适合用于生成参考、moodboard 和设计资产归档。

蓝色噪点 C4D 构图，#dbeafe #60a5fa #f8fafc 色彩，克制构图，细腻质感，适合商业设计图片生成。
```

推荐字段：

```ts
aiPromptTitle: string;
aiPrompt: string;
aiPromptKeywords: string[];
```

### 6.5 标签区域

要求：

- 展示 AI 标签和用户标签。
- 标签 pill 右侧有删除 icon。
- 右上角 `+` 用于新增标签。
- 删除标签只影响当前图片。
- AI 标签和用户标签字段区分。

### 6.6 文件夹选择

要求：

- 下拉选择当前图片所在文件夹。
- 默认文件夹包括：总采集、品牌设计、视觉素材、UI 灵感。
- 用户新增的文件夹也要出现在下拉中。
- 选择新文件夹后移动当前图片。
- 侧边栏计数同步更新。

### 6.7 加入本次生成

功能：

- 将当前图片加入当前生成项目的参考图列表。
- 如果没有当前生成项目，创建 draft 或提示用户先新建项目。
- 加入后按钮显示已加入状态或 toast。
- 被审核拦截的素材不能加入生成。

预留 command：

```text
add_asset_to_current_generation
```

### 6.8 下载

功能：

- 下载当前图片。
- 优先通过 Tauri save dialog 或后端文件复制实现。
- React 不直接处理任意文件系统路径。
- 下载前保留来源和版权提示能力。

预留 command：

```text
download_asset
```

## 7. 搜索、筛选和排序

### 7.1 颜色搜索

入口：顶部 `Palette` icon。

功能：

- 点击打开颜色面板。
- 展示颜色 swatches。
- 支持输入 hex。
- 选择颜色后筛选 `dominantColors` 相近的图片。

### 7.2 标签排序和筛选

入口：顶部 `Tags` icon。

功能：

- 点击打开标签面板。
- 支持多选标签。
- 支持按标签数量排序。
- 支持按标签名称排序。
- 面板支持展开/收缩。

要求：

- 多标签匹配使用 `Set`。
- 标签数量从图片数据中推导。
- 选中标签应有清除入口。

### 7.3 时间排序和搜索

入口：顶部 `Clock3` icon。

功能：

- 最新加入优先。
- 最早加入优先。
- 今天。
- 最近 7 天。
- 最近 30 天。
- 自定义时间范围预留。

要求：

- 使用 ISO 字段 `capturedAt` 排序。
- 不依赖中文时间文案排序。

### 7.4 文字 AI 搜索

入口：搜索框输入文字。

目标：

- 用户输入自然语言，例如“蓝色噪点 C4D 风格”，返回对应图片。

第一阶段：

- 本地 mock 搜索。
- 搜索字段包括：
  - title
  - sourceTitle
  - sourceSite
  - tags.label
  - aiPromptTitle
  - aiPrompt
  - aiPromptKeywords

后续：

- 接入 embedding。
- 采集入库时生成图片 embedding。
- 查询文本生成 embedding。
- 本地或远程向量检索。

预留 command：

```text
search_inspiration_by_text
```

### 7.5 以图搜图

入口：

- 搜索框右侧 `ImagePlus` icon。
- 粘贴图片到搜索框。
- 拖拽图片到搜索框。

第一阶段：

- 使用 mock 相似匹配。
- 根据 dominantColors、tags、宽高比例返回相似图片。

后续：

- 查询图片生成 embedding。
- 与素材库 embedding 做相似度匹配。

预留 command：

```text
search_inspiration_by_image
```

## 8. 数据类型设计

更新 `src/features/inspiration/types.ts`。

### 8.1 文件夹

```ts
export type InspirationFolder = {
  id: string;
  name: string;
  system: boolean;
  createdAt: string;
  updatedAt: string;
};
```

默认文件夹：

```ts
export const DEFAULT_INSPIRATION_FOLDERS = [
  { id: "all", name: "总采集", system: true },
  { id: "brand-design", name: "品牌设计", system: true },
  { id: "visual-assets", name: "视觉素材", system: true },
  { id: "ui-inspiration", name: "UI 灵感", system: true }
] as const;
```

说明：

- `all` 是系统聚合文件夹，不应该直接作为图片的实际 folderId。
- 普通图片的 `folderId` 应是 `brand-design`、`visual-assets`、`ui-inspiration` 或用户新增文件夹 id。

### 8.2 标签

```ts
export type InspirationTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  color?: string;
};
```

### 8.3 素材

```ts
export type InspirationAsset = {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl?: string;
  sourceUrl: string;
  sourceTitle?: string;
  sourceSite?: string;
  width: number;
  height: number;
  dominantColors: string[];
  tags: InspirationTag[];
  folderId: string;
  aiPromptTitle: string;
  aiPrompt: string;
  aiPromptKeywords: string[];
  embeddingStatus: "none" | "pending" | "ready" | "failed";
  moderationStatus: "not_required" | "pending" | "passed" | "warned" | "blocked";
  capturedAt: string;
  updatedAt: string;
  deletedAt?: string;
};
```

### 8.4 筛选状态

```ts
export type InspirationSortMode =
  | "created_desc"
  | "created_asc"
  | "tag_count_desc"
  | "tag_name_asc"
  | "color_match";

export type InspirationSearchMode = "text" | "image";

export type InspirationFilters = {
  query: string;
  searchMode: InspirationSearchMode;
  selectedColor?: string;
  selectedTagIds: string[];
  activeFolderId: string;
  sortMode: InspirationSortMode;
  capturedAfter?: string;
  capturedBefore?: string;
};
```

## 9. 推荐组件拆分

新增或重构：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationZoomControl.tsx
src/components/inspiration/InspirationIconButton.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationTagEditor.tsx
src/components/inspiration/InspirationFolderSelect.tsx
src/components/inspiration/InspirationFolderCreateDialog.tsx
```

侧边栏相关：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
```

需要调整：

- “灵感采集”右侧 `+` 绑定新增文件夹。
- 文件夹列表由数据驱动。
- 文件夹数量由素材数据推导。
- 点击文件夹切换 `activeFolderId`。

## 10. Mock 数据要求

扩展 `src/app/mock-data.ts`。

必须提供：

- 不少于 20 张 `InspirationAsset`。
- 不少于 4 个默认文件夹。
- 每张图片不同宽高比例。
- 每张图片不同 `aiPromptTitle` 和 `aiPrompt`。
- 每张图片有真实或拟真的 Pinterest `sourceUrl`。
- 尽量提供真实设计图 `imageUrl`。
- 每张图片 2 到 5 个标签。
- 每张图片有 dominantColors。
- 不同 capturedAt，用于时间排序。

示例：

```ts
{
  id: "inspiration-001",
  title: "蓝色噪点 C4D 构图",
  imageUrl: "https://...",
  thumbnailUrl: "https://...",
  sourceUrl: "https://www.pinterest.com/pin/123456789/",
  sourceTitle: "Blue grainy C4D poster design",
  sourceSite: "pinterest.com",
  width: 900,
  height: 1200,
  dominantColors: ["#dbeafe", "#60a5fa", "#f8fafc"],
  tags: [
    { id: "tag-blue", label: "蓝色", source: "ai" },
    { id: "tag-noise", label: "噪点风格", source: "ai" },
    { id: "tag-c4d", label: "C4D渲染", source: "ai" }
  ],
  folderId: "visual-assets",
  aiPromptTitle: "蓝色噪点 C4D 构图",
  aiPrompt:
    "蓝色噪点 C4D 构图，包含蓝色、噪点风格、C4D 渲染、柔和光照等视觉特征，适合用于生成参考、moodboard 和设计资产归档。蓝色噪点 C4D 构图，#dbeafe #60a5fa #f8fafc 色彩，克制构图，细腻质感，适合商业设计图片生成。",
  aiPromptKeywords: ["蓝色", "噪点风格", "C4D渲染", "柔和光照"],
  embeddingStatus: "ready",
  moderationStatus: "passed",
  capturedAt: "2026-05-24T10:30:00.000Z",
  updatedAt: "2026-05-24T10:30:00.000Z"
}
```

## 11. 状态设计

建议状态集中在 `InspirationLibraryPage`：

```ts
const [zoomLevel, setZoomLevel] = useState<InspirationZoomLevel>(2);
const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
const [activeFolderId, setActiveFolderId] = useState<string>("all");
const [filters, setFilters] = useState<InspirationFilters>(defaultFilters);
const [folders, setFolders] = useState<InspirationFolder[]>(initialFolders);
const [assets, setAssets] = useState<InspirationAsset[]>(initialAssets);
```

派生数据：

- `folderCounts`
- `visibleAssets`
- `selectedAsset`
- `availableTags`
- `availableColors`

要求：

- `folderCounts` 从 assets 推导，不手写常量。
- 多标签筛选使用 `Set`。
- 搜索输入可以使用 `useDeferredValue`。
- 简单派生值不需要过度使用 `useMemo`，只有明显昂贵的过滤/排序可以 memo。
- 移动图片时使用函数式 state 更新。

## 12. Tauri Command 预留

React 组件不要直接调用 `invoke`，统一走 `src/lib/tauri/commands.ts`。

预留 wrapper：

```ts
listInspirationAssets(request)
listInspirationFolders(request)
createInspirationFolder(request)
updateInspirationFolder(request)
updateInspirationAsset(request)
openExternalUrl(request)
downloadAsset(request)
addAssetToCurrentGeneration(request)
searchInspirationByText(request)
searchInspirationByImage(request)
```

后端 command 名：

```text
list_inspiration_assets
list_inspiration_folders
create_inspiration_folder
update_inspiration_folder
update_inspiration_asset
open_external_url
download_asset
add_asset_to_current_generation
search_inspiration_by_text
search_inspiration_by_image
```

安全要求：

- 打开外链前校验 URL 必须是 `http` 或 `https`。
- 下载路径必须由 Tauri save dialog 或安全目录选择获得。
- React 传入的 asset id 需要后端校验。
- 搜索日志不要默认记录完整隐私文本。

## 13. 开发阶段任务

### Phase A：类型和 mock 数据

任务：

- 更新 `src/features/inspiration/types.ts`。
- 新增 `InspirationFolder`、`InspirationAsset`、`InspirationFilters`。
- 扩展 `src/app/mock-data.ts`。
- 准备不少于 20 张设计图素材数据。
- 每张图片必须有独立 AI 提示词。

验收：

- TypeScript 通过。
- 数据包含真实或拟真的 Pinterest 来源 URL。
- 不再只依赖灰色占位块。

### Phase B：侧边栏文件夹管理

任务：

- 将侧边栏灵感文件夹改为数据驱动。
- `+` 实现新增文件夹。
- 显示每个文件夹图片数量。
- 点击文件夹切换当前文件夹。
- 图片移动后数量更新。

验收：

- `+` 不再代表新增图片，而是新增文件夹。
- 默认文件夹数量来自素材数据。
- 新增文件夹后出现新条目。
- 移动图片后计数正确。

### Phase C：首页下滑复用瀑布流

任务：

- 首页第一屏下滑进入完整瀑布流页面。
- `HomeInspirationScreen` 复用 `InspirationLibraryPage` 或成为轻封装。
- 移除/弱化介绍式采集区作为主体。

验收：

- 首页下滑后看到的是瀑布流灵感采集。
- 左侧侧边栏不动。
- 点击侧边栏“灵感采集”和首页下滑看到的是同一套核心视图。

### Phase D：顶部工具栏 icon 化

任务：

- 实现 `InspirationToolbar`。
- 缩小/放大使用 `ZoomOut` / `ZoomIn`。
- 颜色搜索使用 icon-only。
- 标签排序使用 icon-only。
- 时间排序使用 icon-only。
- 搜索框保留 placeholder：`AI搜索、以图搜图`。
- 所有 icon-only button 添加 tooltip 和 `aria-label`。

验收：

- 顶部没有常驻显示“缩小/放大/颜色搜索/标签排序/时间排序”这些文案。
- icon 交互清晰。
- hover/focus 有提示。

### Phase E：瀑布流和缩放

任务：

- 实现 masonry 多列布局。
- 接入真实设计图展示。
- 实现缩放 slider。
- 实现选中描边。
- 实现图片加载失败状态。

验收：

- 页面有真实图片视觉效果。
- 瀑布流高低错落。
- 缩放流畅。
- 选中图片有黑色描边。

### Phase F：详情侧栏

任务：

- 实现 `InspirationDetailPanel`。
- 展示当前图片。
- 展示来源链接。
- 展示当前图片对应 AI 提示词。
- 实现标签新增/删除。
- 实现文件夹选择和移动。
- 实现加入本次生成。
- 实现下载。

验收：

- 切换图片后 AI 提示词同步变化。
- 文件夹选择能移动图片。
- 数量同步更新。
- 来源链接不溢出。
- 底部按钮布局接近原型。

### Phase G：搜索、筛选、排序

任务：

- 颜色搜索。
- 标签筛选和排序。
- 时间排序。
- 文字 AI 搜索。
- 以图搜图 mock。

验收：

- 颜色筛选有效。
- 标签多选有效。
- 时间排序有效。
- 文本搜索能匹配 AI 提示词。
- 以图搜图有明确 UI 状态和结果。

## 14. 合规与日志

该模块涉及采集、来源、下载和生成引用，必须保留合规字段。

素材必须保留：

- sourceUrl
- sourceTitle
- sourceSite
- capturedAt

操作建议记录：

- 新增文件夹。
- 移动图片到文件夹。
- 打开图片详情。
- 打开来源链接。
- 修改标签。
- 加入本次生成。
- 下载。
- 文字 AI 搜索。
- 以图搜图。

注意：

- 不默认上传用户搜索原文。
- Pinterest 来源不要删除。
- 下载前后续可提示用户确认版权和用途。

## 15. UI 验收清单

完成后检查：

- 首页下滑进入的是瀑布流灵感采集。
- 侧边栏“灵感采集”旁边 `+` 是新增文件夹。
- 文件夹数量正确。
- 图片可以移动到任意文件夹。
- 顶部筛选和排序都使用 icon，不是文案。
- 缩放控件两侧是 icon，不是文字。
- 瀑布流使用真实设计图展示。
- 选中图片有黑色描边。
- 详情栏显示当前图片专属 AI 提示词。
- 切换图片后 AI 提示词变化。
- 来源链接显示且不溢出。
- 标签、文件夹、按钮布局接近原型。

## 16. 性能验收清单

完成后检查：

- 缩放 slider 拖动不卡顿。
- 搜索输入不会触发明显卡顿。
- 文件夹计数从数据推导，不手写。
- 标签筛选使用 Set。
- 时间排序使用 ISO 时间。
- 图片有 width/height 或 aspect-ratio，避免布局跳动。
- 详情栏打开不重建所有重型数据。
- 没有在组件内部定义子组件。
- 没有把可推导状态用 effect 同步。

## 17. 验证命令

开发完成后运行：

```bash
npm run typecheck
npm run lint
npm run build
```

如果修改 Tauri 后端，再运行：

```bash
npm run tauri:build
```

如果命令失败，修复后再交付。若失败来自既有问题，需要在最终回复中说明。

## 18. 不做事项

本阶段不要做：

- 不要重新初始化项目。
- 不要把 `+` 做成新增图片。
- 不要把首页下滑灵感采集做成介绍页。
- 不要用常驻文案代替工具栏 icon。
- 不要让所有图片共用同一段 AI 提示词。
- 不要只用灰色占位块完成瀑布流。
- 不要在 React 层直接处理文件系统下载路径。
