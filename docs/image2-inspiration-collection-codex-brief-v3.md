# Image2 灵感采集模块 Codex 开发任务书 v3

> 用途：这份文档可以直接发给 Codex，用于开发 Image2 电脑客户端的灵感采集瀑布流、文件夹管理、图片详情侧栏、AI 提示词、筛选排序和真实来源链接能力。  
> 项目路径：`<PROJECT_ROOT>`  
> 参考原型：用户提供的灵感采集页面、图片详情侧栏，以及带红色箭头标注的修正图。  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前 Image2 桌面客户端中继续开发“灵感采集”模块。当前项目已经有 React + Tauri 代码，不要重新初始化项目。

开发前必须读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

开发原则：

- 这是桌面产品工作台，不是营销页。
- React 组件保持小而聚焦，不在父组件函数体内定义子组件。
- 能从 render 推导的数据不要用 effect 再同步进 state。
- 高频交互值，例如滚动、缩放、hover、选中状态，要避免大范围重渲染。
- 搜索、筛选、排序逻辑要结构化，不要散落在 JSX 中。
- Tauri 原生能力，例如下载、打开外链、文件保存，必须通过 typed command wrapper。
- 优先使用 shadcn/ui、Tailwind CSS 和 lucide icons。
- icon-only 控件必须有 tooltip 或 `title`，并有 `aria-label`。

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

## 1. v3 最新修正口径

以下要求覆盖旧文档里的冲突描述：

1. 左侧侧边栏中“灵感采集”和“最近删除”两个栏目默认都是合起状态，点击后才展开。
2. 顶部工具栏里的三个功能 icon，鼠标 hover 或键盘 focus 时必须展示该 icon 的功能名称。
3. 左侧侧边栏顶部搜索区域直接删除，不再展示。
4. 灵感采集瀑布流默认展示 4 列。这个大小对应放大/缩小功能的中间位置。
5. 缩放区域去掉放大和缩小 icon，也不显示“缩小/放大”文字，只保留简洁 slider 功能区。
6. 图片详情中的来源链接必须是真实可跳转链接，不允许使用虚拟链接、mock 链接、`#`、`javascript:`、`example.com` 或 `pin/mock-001`。
7. 首页向下滚动进入的“灵感采集”区域，就是完整瀑布流采集页，不是介绍区或空状态页。
8. 左侧“灵感采集”旁边的 `+` 是新增文件夹按钮，不是新增图片按钮。
9. “总采集、品牌设计、视觉素材、UI 灵感”等都是文件夹。用户可以把任意采集图片移动到任意文件夹。
10. 文件夹右侧数字是该文件夹内收藏/采集图片数量，必须从数据推导。
11. 图片详情里的 AI 内容区域展示当前选中图片对应的 AI 提示词，不同图片必须不同。
12. 瀑布流应使用真实 Pinterest 设计图或真实设计图素材填充展示，不能只用灰色占位块完成最终效果。

## 2. 页面入口与主体验

灵感采集瀑布流有两个入口，但必须复用同一套核心组件：

- 入口 A：点击左侧侧边栏的“灵感采集”导航。
- 入口 B：首页“新建项目”页面向下滚动后，右侧主内容进入同一套瀑布流灵感采集页。

要求：

- 左侧侧边栏保持固定。
- 首页下滑时只有右侧主内容区域进入瀑布流视图。
- 不再单独维护一个介绍式 `HomeInspirationScreen` 主体。
- `HomeInspirationScreen` 可以保留，但必须复用 `InspirationLibraryPage`，或者成为很薄的 wrapper。
- 点击侧边栏“灵感采集”和首页下滑看到的核心瀑布流必须一致。

## 3. 左侧侧边栏

### 3.1 删除顶部搜索框

箭头 3 指向的侧边栏搜索区域需要删除。

要求：

- 不显示侧边栏顶部的搜索 input。
- 删除搜索 icon、placeholder 和输入框容器。
- 删除后侧边栏导航整体上移，留白保持自然。
- 顶部仍保留 Image2 品牌和窗口按钮区域。
- 顶部主内容区的 AI 搜索框仍然保留，两者不要混淆。

### 3.2 折叠栏目默认状态

箭头 1 指向的“灵感采集”和“最近删除”栏目默认合起。

默认状态：

```ts
const [inspirationExpanded, setInspirationExpanded] = useState(false);
const [trashExpanded, setTrashExpanded] = useState(false);
```

交互要求：

- 点击“灵感采集”父级行或其展开箭头时，展开/收起文件夹列表。
- 点击“最近删除”父级行或其展开箭头时，展开/收起回收站列表。
- 处于合起状态时，不显示子项：
  - 总采集
  - 品牌设计
  - 视觉素材
  - UI 灵感
  - 用户新增文件夹
  - 项目回收站
  - 采集回收站
- 展开状态下再显示子项。
- 父级行 active 状态仍可表示当前在灵感采集模块。

### 3.3 灵感采集旁边的 `+`

“灵感采集”右侧 `+` 是新增文件夹。

要求：

- 点击 `+` 只打开新增文件夹弹窗或 inline 输入框。
- 点击 `+` 不应该触发展开/收起，也不应该新增图片。
- `+` 需要 `aria-label="新增文件夹"` 和 tooltip/title。
- 新增文件夹后，如果“灵感采集”当前是合起状态，可以自动展开，方便用户看到新文件夹。

### 3.4 文件夹与数量

文件夹：

- 总采集：系统聚合文件夹，显示全部未删除采集图片数量。
- 品牌设计：默认文件夹。
- 视觉素材：默认文件夹。
- UI 灵感：默认文件夹。
- 包装参考等用户新增文件夹：用户可创建。

计数规则：

- `总采集`：所有未删除素材数量。
- 普通文件夹：`asset.folderId === folder.id` 的未删除素材数量。
- 数量必须从 assets 数据推导，不要写死。
- 移动图片后原文件夹数量减 1，新文件夹数量加 1。
- 删除图片后对应文件夹和总采集数量同步减少。

## 4. 顶部工具栏

### 4.1 工具栏结构

从左到右：

1. 标题：`灵感采集`
2. 缩放 slider 功能区
3. 颜色搜索 icon
4. 标签排序 icon
5. 时间排序 icon
6. AI 搜索 / 以图搜图输入框

### 4.2 缩放功能区

箭头 4 指向的瀑布流默认是 4 列，这个大小对应缩放功能的中间值。

要求：

- 默认 `zoomLevel = 2`。
- 默认瀑布流是 4 列。
- 缩放区域只保留 slider，不显示 ZoomOut / ZoomIn icon。
- 不显示“缩小”“放大”文案。
- slider 左右可以留空白或用极简轨道，不要再放 icon。
- slider 改变后调整瀑布流列宽和列数。

推荐映射：

```ts
export type InspirationZoomLevel = 0 | 1 | 2 | 3 | 4;

export const zoomToGridColumns: Record<InspirationZoomLevel, number> = {
  0: 6,
  1: 5,
  2: 4,
  3: 3,
  4: 2
};
```

也可以使用 CSS grid minmax，但必须保证默认中位值呈现 4 列。

### 4.3 三个筛选 icon

箭头 2 指向的三个 icon 分别表示：

- 颜色搜索
- 标签排序
- 时间排序

要求：

- 这三个功能必须用 icon 表达，不显示常驻文字。
- hover 时展示功能名称。
- keyboard focus 时也能展示或至少有 `aria-label`。
- 推荐先用 `title` 兜底，若项目已有 Tooltip 组件则使用 Tooltip。

推荐 lucide icons：

```text
Palette   颜色搜索
Tags      标签排序
Clock3    时间排序
```

示例：

```tsx
<button
  type="button"
  aria-label="颜色搜索"
  title="颜色搜索"
>
  <Palette aria-hidden="true" />
</button>
```

### 4.4 AI 搜索框

顶部 AI 搜索框保留：

- 左侧 Search icon。
- placeholder：`AI搜索、以图搜图`。
- 右侧可保留 `ImagePlus` icon 用于以图搜图。

注意：

- 只删除左侧侧边栏搜索，不删除顶部 AI 搜索。

## 5. 瀑布流布局

### 5.1 默认四列

瀑布流默认必须是 4 列，接近用户最新截图中的比例。

要求：

- 默认列数为 4。
- 默认图片卡片尺寸对应缩放中位值。
- 打开详情侧栏后，中间可视区域变窄，但仍应尽量保持瀑布流节奏。
- 图片之间间距接近原型。
- 图片圆角约 18px 到 22px。
- 选中图片显示黑色描边。

### 5.2 真实图片

要求：

- 瀑布流使用真实设计图展示。
- 优先使用真实 Pinterest 设计图。
- 如果 Pinterest 图片直链不稳定，可以使用可访问的图片 CDN 或本地示例图作为 `imageUrl`，但 `sourceUrl` 必须是真实 Pinterest pin 或真实来源页。
- 不要只用灰色占位块作为最终效果。
- 加载失败时才显示灰色占位。

### 5.3 图片数据字段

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

## 6. 图片详情侧栏

点击图片后打开右侧详情栏。

结构：

1. 大图预览。
2. 真实来源链接。
3. 当前图片专属 AI 提示词。
4. 标签。
5. 文件夹选择。
6. 加入本次生成。
7. 下载。

### 6.1 真实来源链接

箭头 5 最新要求：详情中的链接必须是真实可跳转链接。

要求：

- `sourceUrl` 必须是真实 URL。
- `sourceUrl` 必须以 `https://` 或 `http://` 开头。
- 优先使用真实 Pinterest pin URL，例如 `https://www.pinterest.com/pin/...`。
- 不允许使用：
  - `#`
  - 空字符串
  - `javascript:`
  - `example.com`
  - `mock`
  - `https://www.pinterest.com/pin/mock-001`
- 链接文本过长时截断。
- 点击外链 icon 通过 Tauri command 打开系统浏览器。
- 打开前校验 URL 协议，只允许 `http` 和 `https`。

预留 command：

```text
open_external_url
```

前端 wrapper：

```ts
openExternalUrl({ url: asset.sourceUrl })
```

### 6.2 AI 提示词区域

详情栏中部展示当前图片对应的 AI 提示词。

要求：

- 每张图片的 `aiPromptTitle` 和 `aiPrompt` 必须不同。
- 切换选中图片时，提示词内容同步切换。
- 提示词内容应能直接辅助后续生成图片。
- 可以包含色彩、风格、构图、材质、光照、用途、关键词、色值。

示例：

```text
蓝色噪点 C4D 构图

蓝色噪点 C4D 构图，包含蓝色、噪点风格、C4D 渲染、柔和光照等视觉特征，适合用于生成参考、moodboard 和设计资产归档。使用 #dbeafe #60a5fa #f8fafc 色彩，克制构图，细腻质感，适合商业设计图片生成。
```

### 6.3 标签

要求：

- 展示 AI 标签和用户标签。
- 标签 pill 可删除。
- `+` 可新增标签。
- 删除标签只影响当前图片。

### 6.4 文件夹选择

要求：

- 当前图片可以移动到任意文件夹。
- 下拉中包含默认文件夹和用户新增文件夹。
- 切换后更新 `asset.folderId`。
- 侧边栏数量同步更新。
- 保存失败时回滚或提示。

### 6.5 加入本次生成

要求：

- 将当前图片加入当前生成项目的参考图列表。
- 没有当前项目时提示用户先新建项目或创建 draft。
- 被审核拦截素材不能加入生成。

预留 command：

```text
add_asset_to_current_generation
```

### 6.6 下载

要求：

- 下载当前图片。
- 通过 Tauri save dialog 或后端复制实现。
- React 不直接处理任意文件系统路径。

预留 command：

```text
download_asset
```

## 7. 文件夹与数据类型

### 7.1 文件夹类型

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

- `all` 是聚合文件夹，不作为普通图片实际 `folderId`。
- 普通图片的 `folderId` 应为普通文件夹 id。

### 7.2 标签类型

```ts
export type InspirationTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  color?: string;
};
```

### 7.3 筛选状态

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

## 8. 推荐组件拆分

新增或重构：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationZoomSlider.tsx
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

调整：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/app/App.tsx
src/app/mock-data.ts
src/features/inspiration/types.ts
src/lib/tauri/commands.ts
```

## 9. 搜索、筛选和排序

### 9.1 颜色搜索

入口：顶部 `Palette` icon。

功能：

- 点击打开颜色面板。
- 展示颜色 swatches。
- 支持输入 hex。
- 根据 `dominantColors` 过滤图片。

### 9.2 标签排序和筛选

入口：顶部 `Tags` icon。

功能：

- 点击打开标签面板。
- 多选标签。
- 按标签数量排序。
- 按标签名称排序。
- 面板可展开/收起。

要求：

- 多标签匹配使用 `Set`。
- 标签数量从数据推导。

### 9.3 时间排序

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
- 不依赖中文展示文案排序。

### 9.4 文字 AI 搜索

入口：顶部 AI 搜索框。

第一阶段：

- 本地 mock 搜索。
- 匹配字段：
  - title
  - sourceTitle
  - sourceSite
  - tags.label
  - aiPromptTitle
  - aiPrompt
  - aiPromptKeywords

后续预留 command：

```text
search_inspiration_by_text
```

### 9.5 以图搜图

入口：

- 搜索框右侧 `ImagePlus` icon。
- 粘贴图片到搜索框。
- 拖拽图片到搜索框。

第一阶段：

- mock 相似匹配。
- 根据 dominantColors、tags、宽高比例返回相似图片。

后续预留 command：

```text
search_inspiration_by_image
```

## 10. Mock 数据要求

更新 `src/app/mock-data.ts`。

必须提供：

- 不少于 20 张 `InspirationAsset`。
- 默认四列瀑布流下视觉效果接近原型。
- 每张图片有真实或可稳定访问的 `imageUrl`。
- 每张图片有真实可跳转 `sourceUrl`。
- 优先使用真实 Pinterest pin URL 作为 `sourceUrl`。
- 不允许使用虚拟 sourceUrl。
- 每张图片有不同宽高比例。
- 每张图片有不同 AI 提示词。
- 每张图片 2 到 5 个标签。
- 每张图片有 `dominantColors`。
- 不同 `capturedAt`，用于时间排序。

示例：

```ts
{
  id: "inspiration-001",
  title: "蓝色噪点 C4D 构图",
  imageUrl: "https://images.unsplash.com/...",
  thumbnailUrl: "https://images.unsplash.com/...",
  sourceUrl: "https://www.pinterest.com/pin/真实pin数字/",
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
    "蓝色噪点 C4D 构图，包含蓝色、噪点风格、C4D 渲染、柔和光照等视觉特征，适合用于生成参考、moodboard 和设计资产归档。",
  aiPromptKeywords: ["蓝色", "噪点风格", "C4D渲染", "柔和光照"],
  embeddingStatus: "ready",
  moderationStatus: "passed",
  capturedAt: "2026-05-24T10:30:00.000Z",
  updatedAt: "2026-05-24T10:30:00.000Z"
}
```

注意：上面的 `sourceUrl` 示例不能照抄成“真实pin数字”，开发时必须换成真实可打开链接。

## 11. 状态设计

建议在 `InspirationLibraryPage` 或上层 feature store 管理：

```ts
const [zoomLevel, setZoomLevel] = useState<InspirationZoomLevel>(2);
const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
const [activeFolderId, setActiveFolderId] = useState<string>("all");
const [filters, setFilters] = useState<InspirationFilters>(defaultFilters);
const [folders, setFolders] = useState<InspirationFolder[]>(initialFolders);
const [assets, setAssets] = useState<InspirationAsset[]>(initialAssets);
const [inspirationExpanded, setInspirationExpanded] = useState(false);
const [trashExpanded, setTrashExpanded] = useState(false);
```

派生数据：

- `folderCounts`
- `visibleAssets`
- `selectedAsset`
- `availableTags`
- `availableColors`

要求：

- `folderCounts` 从 assets 推导。
- 多标签筛选使用 `Set`。
- 搜索输入可用 `useDeferredValue`。
- 移动图片用函数式 state 更新。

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

- `open_external_url` 只允许 `http` 和 `https`。
- 下载路径必须由 Tauri save dialog 或安全目录选择获得。
- React 传入的 asset id 需要后端校验。
- 搜索日志不要默认记录完整隐私文本。

## 13. 开发阶段任务

### Phase A：类型和 mock 数据

任务：

- 更新 `src/features/inspiration/types.ts`。
- 新增 `InspirationFolder`、`InspirationAsset`、`InspirationFilters`。
- 更新 `src/app/mock-data.ts`。
- 准备不少于 20 张设计图素材数据。
- 每张图片必须有独立 AI 提示词。
- 每张图片必须有真实可跳转 `sourceUrl`。

验收：

- TypeScript 通过。
- 数据不使用虚拟来源链接。
- 默认四列瀑布流有真实图片视觉效果。

### Phase B：侧边栏

任务：

- 删除侧边栏搜索框。
- “灵感采集”默认折叠。
- “最近删除”默认折叠。
- `+` 实现新增文件夹。
- 文件夹列表数据驱动。
- 文件夹数量从 assets 推导。

验收：

- 默认看不到灵感采集子文件夹和回收站子项。
- 点击后展开。
- 点击 `+` 新增文件夹，不触发展开/收起。
- 文件夹数量正确。

### Phase C：首页下滑复用瀑布流

任务：

- 首页下滑进入完整 `InspirationLibraryPage`。
- 不再展示介绍式灵感采集主体。
- 侧边栏保持固定。

验收：

- 首页下滑后看到瀑布流。
- 点击侧边栏“灵感采集”和首页下滑是同一套核心视图。

### Phase D：顶部工具栏

任务：

- 实现 `InspirationToolbar`。
- 缩放区域只保留 slider。
- 默认 `zoomLevel = 2`。
- 默认 4 列。
- 颜色、标签、时间使用 icon-only。
- icon hover/focus 展示功能名称。
- 保留顶部 AI 搜索框。

验收：

- 没有常驻“颜色搜索/标签排序/时间排序/缩小/放大”文案。
- 缩放两侧没有放大/缩小 icon。
- 三个筛选 icon hover 后显示名称。

### Phase E：瀑布流

任务：

- 实现 masonry 或 grid 瀑布流。
- 默认四列。
- 真实图片展示。
- 选中描边。
- 加载失败占位。

验收：

- 默认视觉接近截图中的四列。
- 缩放中位值对应四列。
- 图片不是纯灰占位。

### Phase F：详情侧栏

任务：

- 展示当前图片。
- 展示真实可跳转来源链接。
- 展示当前图片专属 AI 提示词。
- 标签新增/删除。
- 文件夹选择和移动。
- 加入本次生成。
- 下载。

验收：

- 链接真实可打开。
- 切换图片后 AI 提示词变化。
- 移动文件夹后数量变化。
- 下载和打开外链走 command wrapper。

### Phase G：搜索筛选排序

任务：

- 颜色筛选。
- 标签筛选/排序。
- 时间排序。
- 文字 AI 搜索。
- 以图搜图 mock。

验收：

- 颜色筛选有效。
- 标签多选有效。
- 时间排序使用 `capturedAt`。
- 文本搜索能匹配 AI 提示词。
- 以图搜图有明确 UI 状态和 mock 结果。

## 14. 验收清单

完成后检查：

- 侧边栏顶部搜索框已删除。
- “灵感采集”默认折叠。
- “最近删除”默认折叠。
- 点击栏目后展开。
- `+` 是新增文件夹。
- 文件夹数量从数据推导。
- 首页下滑进入瀑布流。
- 默认瀑布流是 4 列。
- 缩放 slider 中位值对应 4 列。
- 缩放区域没有放大/缩小 icon。
- 三个筛选 icon hover/focus 显示功能名称。
- 瀑布流使用真实图片。
- 详情来源链接真实可跳转。
- 每张图片 AI 提示词不同。
- 移动图片后文件夹数量同步。

## 15. 性能清单

完成后检查：

- 缩放 slider 拖动不卡顿。
- 搜索输入不明显卡顿。
- 文件夹计数不写死。
- 标签筛选使用 `Set`。
- 时间排序使用 ISO 时间。
- 图片有 width/height 或 aspect-ratio，避免布局跳动。
- 详情栏打开不重建所有重型数据。
- 没有在组件内部定义子组件。
- 没有把可推导状态用 effect 同步。

## 16. 验证命令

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

## 17. 不做事项

本阶段不要做：

- 不要重新初始化项目。
- 不要恢复侧边栏搜索框。
- 不要让“灵感采集”和“最近删除”默认展开。
- 不要把 `+` 做成新增图片。
- 不要把首页下滑灵感采集做成介绍页。
- 不要给缩放 slider 加放大/缩小 icon。
- 不要用常驻文案代替三个筛选 icon。
- 不要使用虚拟来源链接。
- 不要让所有图片共用同一段 AI 提示词。
- 不要只用灰色占位块完成瀑布流。
