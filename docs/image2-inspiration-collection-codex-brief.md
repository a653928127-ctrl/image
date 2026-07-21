# Image2 灵感采集模块 Codex 开发任务书

> 用途：这份文档可以直接发给 Codex，用于在当前 Image2 桌面客户端中开发“灵感采集栏”和“图片详情侧栏”。  
> 项目路径：`<PROJECT_ROOT>`  
> 原型图 1：`<PROJECT_ROOT>/MacBook Pro 14_ - 2.png`  
> 原型图 2：`<PROJECT_ROOT>/MacBook Pro 14_ - 3.png`  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前项目中开发 Image2 的灵感采集模块。该模块不是展示页，而是一个真实可用的素材管理工作台。开发目标是让用户可以浏览、缩放、筛选、排序、搜索、查看详情、管理标签、选择文件夹、加入当前生成项目并下载灵感图片。

开发前必须先读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

当前仓库已经存在 React + Tauri 项目，不要重新初始化项目。优先基于现有文件继续开发：

```text
src/components/inspiration/HomeInspirationScreen.tsx
src/components/inspiration/InspirationGrid.tsx
src/components/inspiration/CaptureImportDropzone.tsx
src/features/inspiration/types.ts
src/app/mock-data.ts
src/app/App.tsx
src/components/app-shell/Sidebar.tsx
```

开发时必须遵循：

- React 组件保持小而聚焦。
- 不在父组件函数体内定义子组件。
- 能 render 推导的值不要再用 effect 同步进 state。
- 高频交互值，例如瀑布流缩放、滚动位置、图片 hover 状态，避免引起大范围重渲染。
- 搜索、排序、过滤逻辑要可扩展，避免到处散落条件判断。
- 独立异步任务使用 `Promise.all`。
- 图片详情、AI 搜索、以图搜图等后续重功能要拆分组件，必要时 lazy import。
- Tauri 原生能力，例如下载、打开外链、读取图片文件、写入素材库，必须通过 typed command wrapper。
- UI 必须贴近原型图：浅色、克制、留白明确、类似 Figma/素材库工作台。

## 1. 模块目标

灵感采集模块需要实现两个主要界面状态：

1. 灵感采集瀑布流页面。
2. 点击某张图片后的图片详情侧栏页面。

核心功能必须包括：

- 图片瀑布流展示。
- 图片缩小/放大能力。
- 颜色选择搜索。
- 标签排序与标签筛选，支持收缩。
- 加入时间排序与时间搜索。
- 文字 AI 搜索，按自然语言搜索相关图片。
- 以图搜图。
- 点击图片后显示右侧详情栏。
- 详情栏展示大图预览。
- 展示抓取图片来源链接。
- 展示 AI 自动标签。
- 支持新增/删除标签。
- 支持文件夹选择。
- 支持加入本次生成项目。
- 支持下载图片。

## 2. 原型图 1：灵感采集瀑布流页面拆解

页面结构：

- 左侧沿用现有固定侧边栏。
- 右侧是灵感采集主工作区。
- 主工作区顶部是一行工具栏。
- 工具栏下方是多列瀑布流图片网格。

### 2.1 顶部工具栏

从左到右：

1. 标题：`灵感采集`
2. 图片缩放控制：
   - 文案：`缩小`
   - slider
   - 文案：`放大`
3. 颜色搜索
4. 标签排序
5. 时间排序
6. 搜索框：
   - 左侧 search icon
   - placeholder：`AI搜索、以图搜图`

工具栏视觉：

- 高度约 64px。
- 横向对齐。
- 文案颜色使用浅灰，当前标题使用黑色加粗。
- 搜索框是浅灰圆角 pill。
- 缩放 slider 简洁，不需要复杂刻度。

交互：

- 缩放 slider 控制瀑布流 item 宽度。
- 颜色搜索点击后打开颜色选择浮层。
- 标签排序点击后打开标签筛选/排序浮层。
- 时间排序点击后打开时间排序/时间范围浮层。
- 搜索框输入文字后进行 AI 语义搜索。
- 搜索框支持上传图片或粘贴图片触发以图搜图。

### 2.2 瀑布流图片网格

布局参考原型：

- 多列 masonry。
- 图片卡片是浅灰占位块或真实图片。
- 图片圆角约 18px 到 22px。
- 列间距约 20px。
- 不显示厚重卡片边框。
- 图片高度不一致，形成瀑布流节奏。

交互：

- hover 时轻微变暗或显示细边框。
- 点击图片选中，并打开右侧详情栏。
- 选中的图片有黑色描边，参考原型图 2。
- 支持键盘 Esc 关闭详情栏。
- 图片加载失败时显示占位图标。

缩放要求：

- 缩小时：列数增加，item 宽度变小。
- 放大时：列数减少，item 宽度变大。
- 缩放不应导致整个页面卡顿。
- 推荐将缩放值映射为 CSS column width 或 grid column width。

推荐实现：

```ts
type InspirationZoomLevel = 0 | 1 | 2 | 3 | 4;

const zoomToColumnWidth: Record<InspirationZoomLevel, number> = {
  0: 150,
  1: 180,
  2: 220,
  3: 260,
  4: 320
};
```

## 3. 原型图 2：图片详情侧栏拆解

点击某张图片后：

- 中间瀑布流区域宽度缩小。
- 被点击图片出现黑色描边。
- 右侧出现详情侧栏。

### 3.1 详情侧栏布局

右侧详情栏宽度建议：

- 桌面端：`300px` 到 `340px`。
- 原型中接近 `320px`。

从上到下：

1. 大图预览。
2. 来源链接输入/展示区域。
3. AI 文本描述或 AI 提示词摘要。
4. 标签区域。
5. 文件夹选择。
6. 加入本次生成按钮。
7. 下载按钮。

### 3.2 大图预览

要求：

- 位于详情栏顶部。
- 圆角约 8px 到 12px。
- 使用真实缩略图或 mock 占位。
- 保持图片比例，不能拉伸。
- 图片加载失败显示图片占位 icon。

### 3.3 来源链接

展示抓取图片来源链接：

- 例如：`https://www.pinterest...`
- 右侧有链接 icon。
- 点击链接 icon 调用 Tauri command 打开浏览器。
- 链接文本过长时截断，不换行撑破布局。

后续 Tauri command：

```text
open_external_url(request)
```

### 3.4 AI 描述与提示词摘要

详情栏中部需要展示 AI 自动生成的描述或提示词摘要。

内容包括：

- 图片风格描述。
- 视觉元素。
- 可能适用的生成提示词。
- 材质、构图、色彩、场景等。

当前阶段可以先使用 mock 文案，后续接入 AI 视觉理解。

数据字段建议：

```ts
aiDescription?: string;
aiPromptSummary?: string;
```

### 3.5 AI 标签

标签区域：

- 标题：`标签`
- 右侧加号按钮。
- 标签 pill 展示。
- 每个标签右侧有删除按钮。

原型示例：

- 蓝色
- 噪点风格
- C4D渲染

要求：

- 标签来自 AI 自动识别和用户手动添加。
- AI 标签和用户标签需要字段区分。
- 删除标签只从当前素材移除，不删除全局标签。
- 加号点击后可打开添加标签输入框或弹出层。

### 3.6 文件夹选择

区域标题：`文件夹`

下方是 select/popup：

- 当前值：`视觉素材`
- 点击后可选择：
  - 总采集
  - 品牌设计
  - 视觉素材
  - UI 灵感

要求：

- 改变文件夹后更新 asset 的 `folderId` 或 `categoryId`。
- UI 状态和数据状态保持一致。
- 失败时回滚或提示错误。

### 3.7 加入本次生成项目

按钮：`加入本次生成`

功能：

- 将当前灵感图片加入当前生成项目的参考图列表。
- 如果当前没有活跃生成项目，则创建临时 draft project 或提示用户先新建项目。
- 加入成功后按钮状态变为已加入或显示 toast。

数据建议：

```ts
currentGenerationReferenceAssetIds: string[];
```

### 3.8 下载

按钮：`下载`

功能：

- 下载当前图片到用户选择的位置。
- 初期可先调用浏览器下载或 Tauri save dialog。
- Tauri 版本建议通过 command 处理文件复制和权限。

后续 Tauri command：

```text
download_asset(request)
```

## 4. 数据类型升级

扩展 `src/features/inspiration/types.ts`。

建议类型：

```ts
export type InspirationFolderId =
  | "all"
  | "brand-design"
  | "visual-assets"
  | "ui-inspiration";
```

```ts
export type InspirationTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  color?: string;
};
```

```ts
export type InspirationAsset = {
  id: string;
  title: string;
  filePath: string;
  thumbnailPath?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  sourceSite?: string;
  width: number;
  height: number;
  dominantColors: string[];
  tags: InspirationTag[];
  folderId: InspirationFolderId;
  aiDescription?: string;
  aiPromptSummary?: string;
  embeddingStatus: "none" | "pending" | "ready" | "failed";
  moderationStatus: "not_required" | "pending" | "passed" | "warned" | "blocked";
  capturedAt: string;
  updatedAt: string;
  deletedAt?: string;
};
```

```ts
export type InspirationSortMode =
  | "created_desc"
  | "created_asc"
  | "tag_count_desc"
  | "tag_name_asc"
  | "color_match";
```

```ts
export type InspirationSearchMode = "text" | "image";
```

```ts
export type InspirationFilters = {
  query: string;
  searchMode: InspirationSearchMode;
  selectedColor?: string;
  selectedTagIds: string[];
  folderId?: InspirationFolderId;
  sortMode: InspirationSortMode;
  capturedAfter?: string;
  capturedBefore?: string;
};
```

保留现有 `InspirationCapture` 兼容首页第二屏，但新的完整采集页应优先使用 `InspirationAsset`。

## 5. 推荐组件拆分

新增或重构以下组件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationZoomControl.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationTagEditor.tsx
src/components/inspiration/InspirationFolderSelect.tsx
```

现有文件处理：

- `HomeInspirationScreen.tsx`：保留给首页第二屏使用，不要把完整采集页全部塞进去。
- `InspirationGrid.tsx`：可以保留为首页简化网格，或重构为兼容简化模式。
- `App.tsx`：`activeRoute === "inspiration"` 时改为渲染 `InspirationLibraryPage`。

## 6. 状态设计

页面状态建议集中在 `InspirationLibraryPage`：

```ts
const [zoomLevel, setZoomLevel] = useState<InspirationZoomLevel>(2);
const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
const [filters, setFilters] = useState<InspirationFilters>(defaultFilters);
```

派生数据：

- `selectedAsset`
- `visibleAssets`
- `availableTags`
- `availableColors`

这些优先用 render 推导或适度 `useMemo`。只有当数据量明显变大或计算昂贵时才使用 `useMemo`。

性能要求：

- 标签查找使用 `Map` 或 `Set`。
- 多条件过滤避免多次 `filter().map().sort()` 链式扫描，可以在一个循环内完成匹配。
- 搜索输入使用 `useDeferredValue` 或 debounce，避免输入时频繁计算。
- 大量图片时后续引入虚拟列表或 masonry virtualization。

## 7. 搜索与筛选功能细节

### 7.1 图片缩放

控件：

- slider 最小值 0，最大值 4。
- 默认值 2。
- 左右文案为 `缩小` 和 `放大`。

效果：

- 改变 masonry item 基础宽度。
- 已选中图片保持选中状态。
- 详情栏打开时仍可缩放左侧瀑布流。

### 7.2 颜色选择搜索

入口：顶部 `颜色搜索`。

功能：

- 打开颜色面板。
- 展示常用颜色 swatch。
- 支持输入 hex。
- 点击颜色后筛选 dominantColors 相近的图片。

当前阶段：

- 可先用 mock dominantColors 做精确或简单近似匹配。
- 后续再接入图片主色提取。

建议函数：

```ts
function isColorMatch(assetColors: string[], selectedColor: string): boolean
```

### 7.3 标签排序与收缩

入口：顶部 `标签排序`。

功能：

- 打开标签面板。
- 支持选择多个标签。
- 支持按标签名排序。
- 支持按标签数量排序。
- 面板支持收缩和展开。

要求：

- 多标签筛选使用 `Set`。
- 标签数量显示。
- 选中标签在搜索框或工具栏中有清除入口。

### 7.4 加入时间排序和搜索

入口：顶部 `时间排序`。

功能：

- 最新加入优先。
- 最早加入优先。
- 今天。
- 最近 7 天。
- 最近 30 天。
- 自定义时间范围预留。

要求：

- 日期比较使用 ISO 时间字段 `capturedAt`。
- 不要依赖中文展示文案做排序。

### 7.5 文字 AI 搜索对应图片

入口：搜索框输入文本。

目标：

- 用户输入自然语言，例如“蓝色噪点 C4D 风格”，返回相关图片。

第一阶段实现：

- 使用本地 mock 语义搜索。
- 匹配字段包括：
  - title
  - sourceSite
  - sourceTitle
  - tags.label
  - aiDescription
  - aiPromptSummary

后续真实实现：

- 采集入库时为图片生成 embedding。
- 查询文本生成 embedding。
- 使用本地向量索引或远程服务做相似度检索。

预留 command：

```text
search_inspiration_by_text(request)
```

### 7.6 以图搜图

入口：

- 搜索框支持粘贴图片。
- 搜索框右侧后续可加图片上传 icon。
- 拖入图片到搜索框区域。

第一阶段实现：

- 选择图片后进入 image search 模式。
- 使用 mock 逻辑按 dominantColors、tags、宽高比例做相似匹配。

后续真实实现：

- 上传查询图片到 Tauri 后端。
- 提取 embedding。
- 与素材库图片 embedding 做相似度搜索。

预留 command：

```text
search_inspiration_by_image(request)
```

## 8. Mock 数据要求

扩展 `src/app/mock-data.ts`，新增不少于 20 条 `InspirationAsset` mock 数据。

每条数据需要包括：

- 不同宽高比例。
- 不同 folderId。
- 不同 capturedAt。
- 不同 dominantColors。
- 2 到 5 个 tags。
- sourceUrl。
- aiDescription。
- aiPromptSummary。

不要只放 4 条数据，因为瀑布流无法体现原型效果。

示例：

```ts
{
  id: "inspiration-visual-001",
  title: "蓝色噪点 C4D 构图",
  filePath: "",
  thumbnailPath: "",
  sourceUrl: "https://www.pinterest.com/pin/mock-001",
  sourceTitle: "Blue grainy C4D composition",
  sourceSite: "pinterest.com",
  width: 900,
  height: 1200,
  dominantColors: ["#7ea0c8", "#d6d6d6"],
  tags: [
    { id: "tag-blue", label: "蓝色", source: "ai" },
    { id: "tag-noise", label: "噪点风格", source: "ai" },
    { id: "tag-c4d", label: "C4D渲染", source: "ai" }
  ],
  folderId: "visual-assets",
  aiDescription: "蓝灰色调的抽象 C4D 视觉素材，带有细腻噪点和柔和光照。",
  aiPromptSummary: "蓝色抽象 C4D 形体，柔和光照，细腻噪点，极简构图。",
  embeddingStatus: "ready",
  moderationStatus: "passed",
  capturedAt: "2026-05-24T10:30:00.000Z",
  updatedAt: "2026-05-24T10:30:00.000Z"
}
```

## 9. Tauri Command 预留

当前阶段可以先 mock，但 wrapper 应预留。

在 `src/lib/tauri/commands.ts` 中补充或预留：

```ts
export async function listInspirationAssets(request: ListInspirationAssetsRequest): Promise<CommandResult<InspirationAsset[]>>;
export async function updateInspirationAsset(request: UpdateInspirationAssetRequest): Promise<CommandResult<InspirationAsset>>;
export async function openExternalUrl(request: OpenExternalUrlRequest): Promise<CommandResult<void>>;
export async function downloadAsset(request: DownloadAssetRequest): Promise<CommandResult<void>>;
export async function addAssetToCurrentGeneration(request: AddAssetToCurrentGenerationRequest): Promise<CommandResult<void>>;
export async function searchInspirationByText(request: SearchInspirationByTextRequest): Promise<CommandResult<InspirationAsset[]>>;
export async function searchInspirationByImage(request: SearchInspirationByImageRequest): Promise<CommandResult<InspirationAsset[]>>;
```

后端 command 名称建议：

```text
list_inspiration_assets
update_inspiration_asset
open_external_url
download_asset
add_asset_to_current_generation
search_inspiration_by_text
search_inspiration_by_image
```

安全要求：

- 打开外链前校验 URL 必须是 http 或 https。
- 下载文件路径由 Tauri save dialog 或安全目录选择获得。
- 不信任 React 传入的 filePath，需要后端校验 asset 是否存在。
- 搜索接口不记录完整用户隐私文本到远程日志，除非用户明确开启诊断上传。

## 10. 开发阶段任务

### Phase A：数据与类型升级

目标：为完整灵感采集页准备类型和 mock 数据。

任务：

- 扩展 `src/features/inspiration/types.ts`。
- 新增 `InspirationAsset`、`InspirationTag`、`InspirationFilters` 等类型。
- 扩展 `src/app/mock-data.ts`，新增不少于 20 条素材。
- 保留现有 `InspirationCapture`，避免破坏首页第二屏。

验收：

- TypeScript 类型通过。
- 首页第二屏不报错。
- 新数据能表达宽高、颜色、标签、来源、AI 描述、文件夹和加入时间。

### Phase B：完整灵感采集页面

目标：按原型图 1 实现主页面。

任务：

- 新增 `InspirationLibraryPage.tsx`。
- 新增 `InspirationToolbar.tsx`。
- 新增 `InspirationZoomControl.tsx`。
- 新增 `InspirationSearchBox.tsx`。
- 新增 `InspirationMasonryGrid.tsx`。
- 新增 `InspirationMasonryItem.tsx`。
- 在 `App.tsx` 中让 `activeRoute === "inspiration"` 渲染 `InspirationLibraryPage`。

验收：

- 右侧主区域与原型图 1 布局一致。
- 瀑布流至少 5 列，随着窗口和缩放变化。
- 缩放 slider 可改变图片尺寸。
- 点击图片可选中。
- 页面不出现营销文案式大 hero。

### Phase C：筛选、排序和搜索

目标：实现顶部工具栏所有核心能力。

任务：

- 实现颜色搜索面板。
- 实现标签排序/筛选面板，支持收缩。
- 实现时间排序面板。
- 实现搜索框文本搜索。
- 实现粘贴图片或上传图片进入以图搜图模式。
- 实现清除筛选。

验收：

- 颜色搜索能筛选图片。
- 标签筛选能多选。
- 时间排序能按加入时间排序。
- 输入文字能搜索相关图片。
- 以图搜图模式有明确 UI 状态和 mock 结果。

### Phase D：图片详情侧栏

目标：按原型图 2 实现点击图片后的详情侧栏。

任务：

- 新增 `InspirationDetailPanel.tsx`。
- 新增 `InspirationTagEditor.tsx`。
- 新增 `InspirationFolderSelect.tsx`。
- 点击图片打开详情栏。
- 当前图片显示黑色描边。
- 详情栏展示大图、来源链接、AI 描述、标签、文件夹、按钮。
- Esc 可关闭详情栏。

验收：

- 详情栏视觉接近原型图 2。
- 链接超长不撑破布局。
- 标签可删除和新增。
- 文件夹可切换。
- 加入本次生成按钮有状态反馈。
- 下载按钮有 mock 或 command 调用反馈。

### Phase E：Tauri command wrapper 与真实能力预留

目标：把下载、打开链接、加入生成项目等行为收口到 command wrapper。

任务：

- 在 `src/lib/tauri/commands.ts` 中新增 wrapper。
- 当前没有后端实现时，先提供 mock fallback 或 TODO 明确标注。
- 后续在 `src-tauri/src/lib.rs` 或 commands 模块中补充真实实现。

验收：

- React 组件不直接写 Tauri `invoke`。
- 链接打开、下载、加入生成项目都有统一入口。
- 错误能转换为用户可理解提示。

## 11. 交互细节

### 11.1 空状态

如果没有素材：

- 显示导入入口。
- 提示可通过浏览器插件、拖拽、粘贴保存灵感。
- 不显示大型营销文案。

### 11.2 加载状态

素材加载中：

- 显示 skeleton masonry。
- 顶部工具栏仍可见。

### 11.3 错误状态

错误类型：

- 图片加载失败。
- 来源链接打不开。
- 下载失败。
- 加入生成失败。
- 搜索失败。

要求：

- 展示短提示。
- 不暴露底层原始错误。
- 可重试的操作提供重试入口。

### 11.4 键盘操作

必须支持：

- Esc 关闭详情栏。
- Enter 在搜索框中触发搜索。

建议支持：

- 方向键切换选中图片。
- Delete 移入采集回收站，后续阶段实现。

## 12. 合规与日志要求

该模块涉及采集和下载，必须为合规能力预留。

采集素材必须保留：

- sourceUrl。
- sourceTitle。
- sourceSite。
- capturedAt。

操作日志建议记录：

- 查看详情。
- 打开来源链接。
- 修改标签。
- 修改文件夹。
- 加入本次生成。
- 下载。
- 文字搜索。
- 以图搜图。

日志字段建议：

```ts
type InspirationAuditEvent = {
  id: string;
  action:
    | "view_detail"
    | "open_source_url"
    | "update_tags"
    | "update_folder"
    | "add_to_generation"
    | "download"
    | "search_text"
    | "search_image";
  assetId?: string;
  queryHash?: string;
  createdAt: string;
};
```

注意：

- 搜索原文涉及隐私，日志中优先保存 hash 或摘要，不默认上传。
- 下载和打开链接要提醒用户确认素材版权和来源。
- 被审核拦截的素材不得加入生成项目。

## 13. UI 验收清单

完成后必须检查：

- 左侧侧边栏与现有应用一致。
- 顶部工具栏位置、层级、留白接近原型。
- 缩放 slider 可以使用。
- 瀑布流是多列高低错落布局。
- 图片圆角和间距接近原型。
- 详情栏宽度稳定。
- 选中图片有黑色描边。
- 来源链接不溢出。
- AI 描述卡片不挤压按钮区域。
- 标签换行后仍美观。
- 文件夹选择区域不溢出。
- 两个底部按钮宽度一致。
- 窄屏下内容不重叠。

## 14. 性能验收清单

开发完成后检查：

- 缩放 slider 拖动时没有明显卡顿。
- 搜索输入时没有大范围不必要重渲染。
- 多标签筛选使用 Set。
- 时间排序不依赖展示文案。
- 图片尺寸使用 width/height 或 aspect-ratio，避免布局跳动。
- 详情栏打开不重新创建所有 item 的重型数据。
- 没有在组件内部定义子组件。
- 没有把可推导状态放进 effect 再同步。

## 15. 验证命令

开发完成后运行：

```bash
npm run typecheck
npm run lint
npm run build
```

如果改动涉及 Tauri command 后端，再运行：

```bash
npm run tauri:build
```

如果某个命令失败，需要修复后再交付。若失败来自项目既有问题，需要在最终回复中明确说明。

## 16. 首次开发建议

建议 Codex 第一轮按这个顺序执行：

1. 读取 `AGENTS.md`。
2. 读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。
3. 查看现有 `src/components/inspiration` 和 `src/features/inspiration/types.ts`。
4. 先完成类型和 mock 数据扩展。
5. 实现 `InspirationLibraryPage` 和顶部工具栏。
6. 实现 masonry 瀑布流和缩放。
7. 接入点击选中和详情侧栏。
8. 再实现颜色、标签、时间、AI 文本搜索、以图搜图。
9. 最后补 command wrapper 和验证命令。

## 17. 不做事项

本阶段不要做：

- 不要重写整个 AppShell。
- 不要重新初始化 Tauri 项目。
- 不要引入大型状态管理库，除非现有状态已经难以维护。
- 不要把浏览器插件完整实现塞进本阶段。
- 不要接入真实 embedding 服务，先预留接口和 mock 逻辑。
- 不要把 API key、下载路径、文件系统访问放在 React 层。
