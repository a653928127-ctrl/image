# Image2 灵感采集体验打磨 Codex 开发任务书 v5

> 用途：这份文档可以直接发给 Codex，用于修正 Image2 灵感采集页的图片缩放、侧边栏层级、AI 提示词一致性、详情栏固定操作区、响应式搜索框、窗口缩放行为和文件夹切换体验。  
> 项目路径：`<PROJECT_ROOT>`  
> 参考原型：用户最新发送的灵感采集截图，红色箭头 1 到 4，以及文字补充 5 到 9。  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前 Image2 桌面客户端中继续打磨“灵感采集”模块。当前项目已经存在 React + Tauri 代码，不要重新初始化项目。

开发前必须读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

当前重点修改文件：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationZoomControl.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationFolderSelect.tsx
src/components/inspiration/inspiration-utils.ts
src/app/mock-data.ts
src/features/inspiration/types.ts
```

开发原则：

- 这是桌面产品工作台，不是营销页。
- React 组件保持小而聚焦，不在父组件函数体内定义子组件。
- 能从 render 推导的数据不要用 effect 再同步进 state。
- 图片缩放、窗口 resize、瀑布流布局、详情栏滚动都要避免大范围不必要重渲染。
- 用户交互触发的逻辑放在事件处理函数中。
- 全局监听和 resize observer 必须 cleanup。
- UI 要贴近原型，保持克制、清晰、可扫描。

## 1. v5 最新修正口径

以下要求覆盖旧文档中冲突的描述：

1. 箭头 1：图片放大缩小现在是阶梯式卡点，体验有顿挫感。需要改成连续、顺滑、无明显卡点的缩放。
2. 箭头 2：“最近删除”功能栏和“灵感采集”“新建项目”是同一级，需要调整字体字重、颜色，并加上 icon。
3. 箭头 3：图片详情中的 AI 提示词和选中图片内容不一致。需要重新整理 mock 数据，每张图的 AI 提示词必须和图片内容一致。
4. 箭头 4：“加入本次生成”和“下载”按钮需要固定在详情侧栏底部区域，不随详情内容上下滚动。
5. 点击图片后右侧详情栏顶部图片没有展示完整，需要完整展示图片，不能裁切关键内容。
6. 在右侧详情栏把图片移动到其他文件夹时，瀑布流不做栏目跳转，仍保持当前选中的栏目。
7. 客户端窗口放大缩小时，灵感采集瀑布流里的图片不应该跟着窗口缩放而改变尺寸；图片大小只由用户手动拖动缩放 slider 控制。
8. 左侧边栏底部“插件已准备好”卡片去掉。
9. 客户端左右缩小后，灵感采集顶部搜索框会突出原位置并盖住详情栏图片。窗口变窄时，搜索框只保留 icon。

## 2. 连续顺滑图片缩放

### 2.1 当前问题

现有缩放大概率使用离散枚举：

```ts
type InspirationZoomLevel = 0 | 1 | 2 | 3 | 4;
zoomToGridColumns[zoomLevel]
```

这会造成几个固定卡点，用户拖动 slider 时图片尺寸阶梯式跳变。

### 2.2 目标体验

- slider 拖动时，图片宽度连续变化。
- 没有明显跳档、卡点或突然列数变化。
- 默认大小仍接近当前原型中的 4 列视觉。
- 缩放只影响图片基础宽度，不影响详情栏宽度。

### 2.3 推荐实现

将缩放状态改为连续数值：

```ts
type InspirationZoomValue = number;

const MIN_TILE_WIDTH = 150;
const MAX_TILE_WIDTH = 300;
const DEFAULT_TILE_WIDTH = 220;
```

slider：

```tsx
<input
  type="range"
  min={MIN_TILE_WIDTH}
  max={MAX_TILE_WIDTH}
  step={1}
  value={tileWidth}
  onChange={(event) => onTileWidthChange(Number(event.currentTarget.value))}
/>
```

瀑布流容器建议使用 CSS columns 或 grid auto-fit，但不要让窗口宽度直接决定图片宽度。

推荐 CSS columns：

```tsx
<div
  className="inspiration-masonry"
  style={{
    columnWidth: `${tileWidth}px`,
    columnGap: 20
  }}
>
  ...
</div>
```

或 CSS grid：

```tsx
<div
  style={{
    gridTemplateColumns: `repeat(auto-fill, ${tileWidth}px)`,
    gap: 20
  }}
>
  ...
</div>
```

### 2.4 性能要求

- slider 拖动时不做昂贵数据过滤或排序。
- 过滤后的 assets 列表不应因为缩放重新计算。
- 缩放值只传给 masonry layout。
- 必要时用 CSS variable：`--inspiration-tile-width`。

### 2.5 验收

- slider 从左到右拖动时图片尺寸连续变化。
- 没有明显几个固定档位跳变。
- 默认值接近当前截图中的中等图片尺寸。
- 不影响搜索、筛选和详情栏。

## 3. 最近删除层级调整

### 3.1 当前问题

箭头 2 指向“最近删除”。它现在视觉上像次级分组标题，层级低于“灵感采集”“新建项目”。

### 3.2 目标

“最近删除”应和以下项目保持同级：

- 新建项目
- 所有项目
- 提示词模板库
- 灵感采集
- 最近删除

### 3.3 UI 要求

- “最近删除”使用同一级 nav item 样式。
- 字体字重、字号、颜色与“灵感采集”父级一致。
- 左侧增加 icon。
- 右侧可保留展开箭头。
- 默认仍然可以是合起状态。
- 展开后显示：
  - 项目回收站
  - 采集回收站

推荐 lucide icon：

```text
Trash2 或 ArchiveRestore
```

### 3.4 验收

- 最近删除不再像弱化分组标题。
- 最近删除和灵感采集同级。
- 有 icon。
- 点击后展开/收起回收站子项。

## 4. AI 提示词必须和图片一致

### 4.1 当前问题

箭头 3 显示：选中图片是人物照片，但详情里的 AI 提示词却是“聚焦宽虹字体海报 3”，明显不匹配。

### 4.2 目标

每一张图片的：

- `title`
- `tags`
- `aiPromptTitle`
- `aiPrompt`
- `aiPromptKeywords`
- `dominantColors`

必须与图片内容一致。

### 4.3 修改要求

更新 `src/app/mock-data.ts` 中的 `InspirationAsset` 数据。

例子：

如果图片是海边人像：

```ts
title: "海边自然光人像参考",
tags: ["人像", "自然光", "海边", "灰色卫衣"],
aiPromptTitle: "海边自然光人像参考",
aiPrompt:
  "海边自然光人像参考，年轻女性侧脸，灰色拉链卫衣，浅蓝天空和海岸背景，柔和自然光，真实摄影质感，适合用于人物摄影、生活方式视觉和品牌 moodboard。",
aiPromptKeywords: ["人像", "自然光", "海边", "生活方式", "灰色卫衣"]
```

如果图片是字体海报：

```ts
title: "聚焦字体海报排版",
tags: ["海报", "字体排版", "蓝色", "网格"],
aiPromptTitle: "聚焦字体海报排版",
aiPrompt:
  "聚焦字体海报排版，以大面积字体、蓝色主视觉和网格结构为核心，画面保留清晰主体和强视觉层级，适合活动海报和品牌视觉探索。",
aiPromptKeywords: ["字体排版", "海报", "蓝色", "网格"]
```

### 4.4 验收

- 点击任意图片，详情提示词与图片视觉一致。
- 不出现人像图对应海报提示词、包装图对应 C4D 提示词等错配。
- 文本搜索时可以搜索到对应图片。

## 5. 详情栏底部按钮固定

### 5.1 当前问题

箭头 4 指向“加入本次生成”和“下载”按钮。这两个按钮不应该随着详情栏内容上下滚动。

### 5.2 目标布局

详情栏拆成三块：

1. 顶部图片预览。
2. 中间可滚动内容：来源链接、AI 提示词、标签、文件夹。
3. 底部固定操作区：加入本次生成、下载。

### 5.3 推荐结构

```tsx
<aside className="flex h-full w-[...px] flex-col">
  <div className="shrink-0 p-4">
    图片预览
  </div>

  <div className="min-h-0 flex-1 overflow-y-auto px-4">
    来源链接
    AI 提示词
    标签
    文件夹
  </div>

  <div className="shrink-0 border-t border-zinc-100 bg-zinc-50/95 p-4">
    加入本次生成
    下载
  </div>
</aside>
```

### 5.4 要求

- 底部按钮始终固定在详情栏底部可见。
- 中间内容滚动时，按钮不跟随内容滚走。
- 窄高窗口下仍能看到底部按钮。
- 底部固定区不能遮住文件夹选择内容；中间滚动区底部需要留 padding。

### 5.5 验收

- 滚动详情栏内容时，“加入本次生成”和“下载”始终可见。
- 按钮区域位置稳定。
- 不遮挡标签和文件夹选择。

## 6. 详情图片完整展示

### 6.1 当前问题

点击图片后，右侧详情栏顶部图片没有展示完整，可能使用了 `object-cover` 导致裁切。

### 6.2 目标

详情栏顶部图片必须完整展示。

### 6.3 修改要求

详情图使用：

```tsx
className="h-full w-full object-contain"
```

而不是：

```tsx
object-cover
```

容器建议：

```tsx
<div className="flex max-h-[300px] min-h-[220px] items-center justify-center overflow-hidden rounded-xl bg-zinc-100">
  <img className="h-full w-full object-contain" />
</div>
```

要求：

- 人像、海报、横图、竖图都完整显示。
- 可以留白，但不能裁切主体。
- 背景使用浅灰或图片主色弱化背景。

### 6.4 验收

- 详情栏中图片主体完整。
- 横图不被上下裁掉。
- 竖图不被左右裁掉。

## 7. 移动文件夹不跳转当前栏目

### 7.1 当前问题

在详情栏把图片换到其他文件夹后，瀑布流不应该自动跳转到目标文件夹。

### 7.2 目标

修改图片文件夹时：

- 更新图片的 `folderId`。
- 更新左侧文件夹计数。
- `activeFolderId` 保持不变。
- 瀑布流仍然处于当前选中的栏目。
- 不自动切换到目标文件夹。

### 7.3 交互细节

如果当前栏目是“总采集”：

- 移动文件夹后，图片仍在总采集中可见。

如果当前栏目是“品牌设计”，用户把图片移动到“视觉素材”：

- 不要自动切到“视觉素材”。
- 当前栏目仍是“品牌设计”。
- 移动后的图片因为不再属于“品牌设计”，可以从当前瀑布流中消失。
- 详情栏可以短暂保留当前图片详情，或显示“已移动到视觉素材”的状态提示。

### 7.4 实现要求

不要在 folder change handler 中写：

```ts
setActiveFolderId(nextFolderId)
```

只更新 asset：

```ts
setAssets((current) =>
  current.map((asset) =>
    asset.id === assetId ? { ...asset, folderId: nextFolderId } : asset
  )
);
```

### 7.5 验收

- 移动图片到其他文件夹后，左侧 active 栏目不变。
- 瀑布流不自动跳转到新文件夹。
- 文件夹数量正确更新。

## 8. 客户端窗口缩放不改变图片大小

### 8.1 当前问题

当用户调整客户端窗口宽度时，灵感采集瀑布流图片不应该跟着窗口自动放大或缩小。

### 8.2 目标

图片尺寸只由手动缩放 slider 控制。

窗口变宽：

- 可以显示更多列。
- 单张图片宽度不变。

窗口变窄：

- 可以显示更少列。
- 单张图片宽度不变。
- 容器不够时横向/纵向布局应自然收缩，不让搜索框或详情栏压住图片。

### 8.3 实现建议

避免这种写法：

```css
grid-template-columns: repeat(4, 1fr);
```

因为 `1fr` 会随窗口变化改变每张图片宽度。

建议用固定 tile width：

```tsx
style={{
  gridTemplateColumns: `repeat(auto-fill, ${tileWidth}px)`
}}
```

或 CSS columns：

```tsx
style={{
  columnWidth: `${tileWidth}px`
}}
```

如果使用 columns，浏览器会根据容器宽度决定列数，但单列目标宽度由 `tileWidth` 控制。

### 8.4 验收

- 手动拖动 slider 时图片变大/变小。
- 调整客户端窗口宽度时，单张图片尺寸基本保持不变。
- 窗口变窄只减少列数，不把图片压小。

## 9. 移除“插件已准备好”卡片

### 9.1 当前问题

左侧侧边栏底部有“插件已准备好”卡片，需要去掉。

### 9.2 修改要求

在 `Sidebar.tsx` 中删除或隐藏该卡片：

```text
采集插件已准备好
可拖拽、粘贴或保存链接
查看
```

保留：

- 账号设置 & key
- 必要的导航项

### 9.3 验收

- 左侧底部不再出现“插件已准备好”卡片。
- 账号设置仍在底部。
- 侧边栏视觉更简洁。

## 10. 窄宽度下搜索框收缩为 icon

### 10.1 当前问题

客户端左右缩小时，灵感采集顶部搜索框会突出原有位置，盖住右侧详情栏图片。

### 10.2 目标

当可用宽度不足时：

- 搜索框收缩。
- 最窄状态只保留搜索 icon 或 image search icon。
- 不盖住详情栏。
- 不覆盖详情图。

### 10.3 推荐布局

工具栏使用可收缩布局：

```tsx
<header className="flex min-w-0 items-center">
  <h1 className="shrink-0">灵感采集</h1>
  <div className="shrink-0">slider</div>
  <div className="shrink-0">icons</div>
  <div className="ml-auto min-w-0">
    <InspirationSearchBox />
  </div>
</header>
```

搜索框 CSS：

```text
宽屏：w-[340px]
中等：max-w-[260px]
窄屏：w-10，只显示 icon
```

可用 CSS：

```tsx
className="h-10 w-10 lg:w-[260px] xl:w-[340px]"
```

窄屏时：

- 隐藏 placeholder 文案。
- 隐藏输入区域或让 input width 为 0。
- 只保留搜索 icon / 以图搜图 icon。
- 点击 icon 可以展开弹层搜索，或临时 expand。

### 10.4 验收

- 窗口变窄时搜索框不覆盖详情栏图片。
- 搜索框最窄状态只显示 icon。
- 宽屏时仍显示完整搜索框和 placeholder。

## 11. 开发阶段任务

### Phase A：连续缩放

任务：

- 将离散 `InspirationZoomLevel` 改为连续 tile width。
- 改造 `InspirationZoomControl`。
- 改造 `InspirationMasonryGrid`。
- 确保窗口 resize 不改变单张图片宽度。

验收：

- slider 无明显卡点。
- 手动缩放顺滑。
- 窗口缩放不改变图片尺寸。

### Phase B：侧边栏层级和卡片

任务：

- 调整“最近删除”为一级 nav 样式。
- 加 icon。
- 调整字体字重和颜色。
- 删除“插件已准备好”卡片。

验收：

- 最近删除和灵感采集同级。
- 底部卡片消失。

### Phase C：数据一致性

任务：

- 检查所有 `InspirationAsset`。
- 更新 title、tags、aiPromptTitle、aiPrompt、aiPromptKeywords。
- 确保提示词和图片内容一致。

验收：

- 任意选图，提示词和图片匹配。

### Phase D：详情栏布局

任务：

- 详情图改为完整展示。
- 详情栏改为 flex column。
- 中间内容可滚动。
- 底部按钮固定。

验收：

- 图片不裁切。
- 按钮固定。

### Phase E：文件夹移动体验

任务：

- 文件夹切换时只更新 asset.folderId。
- 不改变 activeFolderId。
- 更新计数。
- 给用户状态提示。

验收：

- 移动后不跳转栏目。

### Phase F：响应式搜索框

任务：

- 工具栏布局增加 min-width 约束。
- 搜索框窄屏只保留 icon。
- 防止覆盖详情栏。

验收：

- 窄宽度下搜索框不盖住图片详情。

## 12. 验收清单

完成后逐项检查：

- 图片缩放是连续的，没有阶梯卡点。
- 最近删除和灵感采集、新建项目同级，有 icon。
- 图片提示词与图片内容一致。
- 加入本次生成和下载按钮固定在详情栏底部。
- 详情栏图片完整展示，不裁切。
- 移动文件夹后当前栏目不跳转。
- 客户端窗口缩放不会改变灵感图片尺寸。
- 左侧“插件已准备好”卡片已移除。
- 窄宽度下搜索框只保留 icon，不盖住详情图。
- 原有 v4 的侧边栏收起、整屏阻尼切换、最近项目真实图仍然保留。

## 13. 性能清单

完成后检查：

- slider 拖动不触发筛选和排序重算。
- 图片尺寸变化尽量交给 CSS。
- 文件夹计数从数据推导。
- 标签筛选继续使用 `Set`。
- 窗口 resize 不频繁 setState。
- 详情栏固定按钮不造成布局抖动。
- 没有在组件内部定义子组件。
- 没有把可推导状态用 effect 同步。

## 14. 验证命令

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

## 15. 不做事项

本阶段不要做：

- 不要继续使用离散列数作为缩放体验。
- 不要让窗口 resize 自动缩放单张图片。
- 不要让详情底部按钮随内容滚走。
- 不要用 `object-cover` 裁切详情图。
- 不要在移动文件夹后自动切换栏目。
- 不要保留“插件已准备好”卡片。
- 不要让搜索框覆盖详情栏。
