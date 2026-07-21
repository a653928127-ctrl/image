# Image2 v1.4.2 视频素材、通知、首页对齐与 Figma 级画布工具开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代集中修复多个重点产品体验问题：视频采集封面、灵感采集菜单位置、视频小窗自由拖拽缩放、通知弹窗、首页项目对齐、画布底部工具联动、Figma 级形状工具、画布顶部冗余标识和历史面板冗余按钮。

## 一、版本信息

- 版本号：`v1.4.2`
- 模块：灵感采集 / 视频播放 / 首页 / 无边画布 / 通知
- 优先级：P0
- 当前日期：2026-05-31

## 二、本迭代需求清单

1. 采集的视频没有展示封面，需要改成展示视频封面。
2. 灵感采集的功能小弹窗移动到用户截图画框位置，不再压在视频卡片上方。
3. 视频小窗播放不能只能固定在四个角，要支持任意拖拽移动，并支持拉伸放大/缩小。
4. 首页右上角消息通知点击后需要弹窗；无通知时展示占位图/空状态。
5. 首页最近项目文件夹上下对齐。
6. 首页/生成输入区选中对应工具后，下方也要展示对应工具内容。
7. 无边画布形状工具中，`Line`、`Arrow`、`Ellipse`、`Polygon`、`Star` 必须做到接近 Figma 的使用效果，目前除 `Rectangle` 外都不正常。
8. 无边画布顶部 `AI 生成标识已开启` 文案去掉。
9. 无边画布历史弹窗右上角分享/分支图标去掉。

## 三、当前代码定位

相关文件：

```text
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationDetailImagePreview.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/app-shell/InspirationMoreMenu.tsx
src/components/app-shell/Sidebar.tsx
src/components/generation/NewProjectPage.tsx
src/components/generation/GenerationComposer.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasHistoryPanel.tsx
src/features/inspiration/types.ts
src/features/generation/types.ts
src/app/App.tsx
src-tauri/src/lib.rs
```

当前观察到：

- `InspirationAsset` 已有 `mediaType?: "image" | "video"`、`thumbnailUrl`、`thumbnailPath`。
- `InspirationMasonryItem` 对视频直接渲染 `<video src={asset.imageUrl}>`，没有优先使用封面图，导致某些视频只显示灰色占位。
- Tauri 本地导入视频时当前把 `thumbnail_url` 设置成视频文件自身路径，不是真正封面。
- 首页通知按钮在 `NewProjectPage`，但只有按钮，没有弹窗状态。
- `RecentProjectsSection` 当前四列 grid，创建卡 + 3 个项目，项目卡标题区域高度不固定，容易视觉不齐。
- `CanvasWorkspacePage` 顶部有 `AI 生成标识已开启` badge，需要删除。
- `CanvasHistoryPanel` 标题区右侧有 `GitBranch` 图标，用户要求去掉。
- `CanvasShapeNode` 目前用统一 width/height 渲染 line/arrow/ellipse/polygon/star，但缺少 Figma 式绘制、Shift 约束、最小尺寸、拖拽方向和选择框行为。

## 四、视频封面展示

### 4.1 前端展示规则

文件：

```text
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationDetailImagePreview.tsx
src/components/inspiration/InspirationDetailPanel.tsx
```

视频素材卡片展示优先级：

1. `asset.thumbnailUrl`
2. `asset.thumbnailPath` 转换后的 URL
3. 视频首帧自动生成 object URL
4. 渐变占位 + Play icon

不要默认直接把 `<video>` 铺在瀑布流里自动加载。瀑布流里视频应默认展示封面图，降低性能压力。

建议新增组件：

```text
src/components/inspiration/InspirationMediaPreview.tsx
```

职责：

- `mediaType === "image"`：展示 img。
- `mediaType === "video"`：展示 poster/thumbnail + Play icon。
- 缩略图加载失败时 fallback 到视频首帧。
- 视频首帧生成只在卡片进入详情或需要时触发，不要一次性给整个瀑布流生成首帧。

### 4.2 Tauri 侧生成视频封面

文件：

```text
src-tauri/src/lib.rs
```

本地导入和浏览器采集视频时，不要把视频路径当 thumbnail。

建议策略：

- P0：前端用 `<video preload="metadata">` 抽取第一帧生成 runtime poster，不落盘。
- P1：Tauri 使用系统能力或 ffmpeg/平台 API 生成封面图落盘。

P0 可先不引入 ffmpeg，避免包体和构建复杂度上升。

前端首帧工具：

```text
src/components/inspiration/video-thumbnail.ts
```

接口：

```ts
export async function createVideoPosterFromUrl(
  videoUrl: string,
  seekTimeSeconds = 0.1
): Promise<string | null>;
```

注意：

- 要设置超时，例如 3000ms。
- 失败时返回 `null`。
- 生成的 object URL 要在组件卸载时 `URL.revokeObjectURL`。

## 五、灵感采集功能小弹窗位置

用户截图中希望小弹窗移动到画框位置：靠左侧内容区、在灵感采集文件夹列表右侧附近，不要覆盖顶部视频卡片。

相关文件：

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/InspirationMoreMenu.tsx
```

要求：

1. 小弹窗仍由 `灵感采集` 行右侧 `...` 触发。
2. 弹窗定位以按钮所在行作为 anchor。
3. 弹窗出现在侧边栏右边缘附近，向右展开，尽量不覆盖瀑布流第一列顶部素材。
4. 如果窗口宽度不足，再自动向左或向下避让。
5. 点击弹窗外任意位置关闭。
6. Esc 关闭。

建议：

- 使用 `getBoundingClientRect()` 计算按钮位置。
- 弹窗 `left = sidebarRect.right + 12` 或 `buttonRect.right + 12`。
- `top = buttonRect.top - 8`，并 clamp 到视口。
- 避免写死截图坐标。

## 六、视频小窗播放：任意拖拽与缩放

### 6.1 当前问题

详情里点击视频小窗播放时，小窗只能贴四角显示，用户无法放到想看的位置，也不能拉伸大小，使用不舒服。

### 6.2 新增组件

新增：

```text
src/components/inspiration/FloatingVideoPlayer.tsx
src/components/inspiration/useFloatingVideoWindow.ts
```

### 6.3 小窗行为

必须支持：

1. 任意拖拽移动。
2. 四边/四角拉伸缩放，至少右下角 resize handle。
3. 播放/暂停。
4. 进度条。
5. 音量。
6. 静音。
7. 关闭。
8. 回到默认大小。
9. 位置和尺寸限制在应用窗口内。
10. 拖拽时不能选中文本，不能触发页面滚动。

建议默认尺寸：

```ts
const DEFAULT_FLOATING_VIDEO_RECT = {
  width: 420,
  height: 260,
  x: window.innerWidth - 460,
  y: 96
};
```

最小/最大：

```ts
const MIN_WIDTH = 260;
const MIN_HEIGHT = 160;
const MAX_WIDTH_RATIO = 0.75;
const MAX_HEIGHT_RATIO = 0.75;
```

### 6.4 拖拽实现

使用 pointer events：

- `onPointerDown` 开始拖拽。
- `setPointerCapture` 捕获指针。
- `pointermove` 更新 rect。
- `pointerup` 结束。
- 位置用 ref 保存高频临时值，避免每帧全页面重渲染。
- 最终 state 用 `requestAnimationFrame` 或节流同步。

不要用四角固定定位模式。

### 6.5 缩放实现

至少实现右下角 resize：

- 拖拽右下角 handle。
- 根据指针位移更新 width/height。
- 保持视频原始比例可选：
  - 默认自由缩放。
  - 按住 Shift 保持比例。
- resize 时 clamp 到窗口边界。

## 七、通知弹窗

### 7.1 当前位置

文件：

```text
src/components/generation/NewProjectPage.tsx
```

当前已有 Bell 按钮，但没有点击弹窗。

### 7.2 新增组件

```text
src/components/notifications/NotificationPopover.tsx
src/features/notifications/types.ts
```

类型：

```ts
export type Image2Notification = {
  id: string;
  title: string;
  description: string;
  type: "system" | "generation" | "capture" | "billing" | "update";
  read: boolean;
  createdAt: string;
  actionLabel?: string;
  actionRoute?: string;
};
```

### 7.3 弹窗行为

1. 点击 Bell 打开弹窗。
2. 再点 Bell 关闭。
3. 点击外部关闭。
4. Esc 关闭。
5. 有通知时展示列表。
6. 没有通知时展示空状态占位图。
7. 空状态文案：

```text
暂无通知
生成完成、采集导入和额度提醒会显示在这里。
```

占位图可用 lucide `BellOff` 或简洁插画式空状态，不要做复杂营销图。

### 7.4 未读状态

- `unreadNotificationCount > 0` 时保留红点。
- 打开弹窗不一定自动全部已读，第一版可以保留未读。
- 后续可加“全部已读”。

## 八、首页项目文件夹上下对齐

### 8.1 当前问题

截图中最近项目卡片的上边缘/封面/标题区域视觉不齐。

相关文件：

```text
src/components/projects/RecentProjectsSection.tsx
src/components/projects/ProjectPreviewCard.tsx
```

### 8.2 调整要求

1. 创建项目卡、普通项目卡的封面高度完全一致。
2. 标题区高度固定，避免不同标题/更新时间导致错位。
3. grid 所有卡片 top 对齐。
4. 项目封面缺图占位也必须保持同样尺寸。
5. `MoreHorizontal` 操作按钮不能挤高标题行。

建议：

```tsx
<article className="grid min-w-0 grid-rows-[auto_56px]">
```

标题区：

```tsx
<div className="mt-4 flex h-14 min-w-0 items-start gap-2">
```

创建卡也要有相同 `h-14` 的标题区。

## 九、选中工具后下方展示对应工具

用户截图指向首页生成输入框下方的快捷区域。当前下方只展示 `ModelQuickSelect`。需求是选择某个工具功能后，下方也展示对应工具内容。

相关文件：

```text
src/components/generation/GenerationComposer.tsx
src/components/generation/NewProjectPage.tsx
src/components/generation/ModelQuickSelect.tsx
```

### 9.1 建议定义工具模式

新增：

```ts
export type ComposerToolMode =
  | "model"
  | "reference"
  | "style"
  | "settings";
```

Composer 底部图标点击时更新 active tool：

- 图片/参考图 icon -> `reference`
- 图层/素材 icon -> `style`
- 模型选择 icon -> `model`
- 其他设置 icon -> `settings`

### 9.2 下方工具面板

新增：

```text
src/components/generation/ComposerToolPanel.tsx
```

不同模式展示：

- `model`：展示模型快捷按钮，即现有 `ModelQuickSelect`。
- `reference`：展示已添加参考图、添加图片入口、清空参考图。
- `style`：展示风格/比例/质量等参数入口。
- `settings`：展示尺寸、质量、生成数量等设置。

第一版至少要保证：

1. 用户点击对应工具，下方内容发生变化。
2. 当前工具有明确选中态。
3. 未实现的工具不能空白，展示“即将开放”或基础设置。

## 十、无边画布 Figma 级形状工具

这是本迭代最重要部分之一。

相关文件：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/features/generation/types.ts
src/components/canvas/canvas-node-utils.ts
```

### 10.1 目标体验

`Rectangle`、`Line`、`Arrow`、`Ellipse`、`Polygon`、`Star` 都要接近 Figma 的基本绘制体验：

1. 选择工具后，在画布按下鼠标并拖拽创建。
2. 拖拽时有实时预览。
3. 松开鼠标后创建节点。
4. 拖拽方向支持任意方向。
5. 小于最小尺寸时不创建误触节点。
6. Shift 约束比例或角度。
7. Alt/Option 从中心绘制。
8. 创建后自动选中。
9. 工具快捷键生效：
   - R Rectangle
   - L Line
   - Shift + L Arrow
   - O Ellipse
   - Polygon 可用 P 或菜单
   - Star 可用 S 或菜单，但避免和 select 冲突时可只菜单
10. 画布移动/缩放下仍准确。

### 10.2 Line

Figma 逻辑：

- Line 是从起点到终点的一条线，不应被当成水平矩形里的中线。
- 节点应保存 start/end 或 angle，而不是只依赖 width/height。
- Shift 约束为 0/45/90/135 度。

建议模型：

```ts
export type CanvasLineLikeNode = CanvasNodeBase & {
  type: "shape";
  shape: "line" | "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
};
```

如果不想新增字段，也要在 shape node 上新增：

```ts
points?: { x: number; y: number }[];
```

### 10.3 Arrow

要求：

- 箭头从起点指向终点。
- 箭头头部跟随角度旋转。
- 线段长度太短时不创建。
- Shift 同 Line 角度约束。
- 箭头头大小跟随 strokeWidth，但要有最小值。

SVG 建议：

- 用 `<line>` + `<marker>`。
- 或按 angle 计算箭头三角点。

优先 `<marker>`，更稳定。

### 10.4 Ellipse

要求：

- 普通拖拽创建椭圆。
- Shift 创建正圆。
- Alt 从中心向外创建。
- 任意方向拖拽都正常。
- 最小尺寸小于 4px 时不创建。

### 10.5 Polygon

要求：

- 第一版可固定六边形，接近 Figma 默认 Polygon。
- Shift 约束为正多边形。
- Alt 从中心绘制。
- 后续可加边数设置，本版可不做。
- stroke/fill 正常，选中框正常。

### 10.6 Star

要求：

- 默认五角星。
- Shift 约束等宽高。
- Alt 从中心绘制。
- 内外半径比例稳定，默认 inner ratio 0.45。
- 小尺寸下仍不变形。

### 10.7 选择框和 resize

当前 shape 没有像图片一样完整 resize handle。至少要保证：

- 选中 shape 有蓝色边框。
- resize 后 shape 不错位。
- Line/Arrow resize 时更新终点，不只是缩放 SVG 容器。
- Shape 节点移动正常。

### 10.8 渲染修正

`CanvasShapeNode.tsx` 当前 line/arrow 使用：

```ts
const y = height / 2;
const endX = Math.max(0, width - ...)
```

这会导致：

- 线只能水平。
- 反向拖拽/斜向拖拽不符合 Figma。
- arrow 方向不准确。

必须改成基于实际起点/终点渲染。

### 10.9 历史记录

每次创建 shape 必须写入历史：

- 添加矩形
- 添加线条
- 添加箭头
- 添加椭圆
- 添加多边形
- 添加星形

撤销/重做后节点完整恢复。

## 十一、去掉画布顶部 AI 标识

文件：

```text
src/components/canvas/CanvasWorkspacePage.tsx
```

删除：

```tsx
<div className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-500">
  AI 生成标识已开启
</div>
```

保留 autosave 状态。

## 十二、去掉历史弹窗右上角分享/分支按钮

文件：

```text
src/components/canvas/CanvasHistoryPanel.tsx
```

删除或隐藏标题区右侧 `GitBranch` 图标。

当前代码：

```tsx
<GitBranch className="h-4 w-4 text-zinc-400" aria-hidden="true" />
```

直接移除，并清理 unused import。

## 十三、验收清单

### 13.1 视频封面

1. 本地导入视频后，瀑布流卡片显示封面，不是灰色空块。
2. 浏览器采集视频后，瀑布流卡片显示封面。
3. 视频详情顶部显示封面或视频预览。
4. 封面加载失败时仍有 Play 占位。

### 13.2 灵感采集小弹窗

1. 点击灵感采集行 `...`。
2. 弹窗出现在用户截图画框附近，即侧边栏右侧，不覆盖第一列顶部卡片。
3. 点击外部关闭。
4. Esc 关闭。

### 13.3 视频小窗

1. 点击视频详情中的小窗播放。
2. 小窗可以拖拽到任意位置。
3. 小窗可以拉伸放大和缩小。
4. 小窗不会拖出应用窗口。
5. 播放/暂停/进度/音量正常。

### 13.4 通知

1. 点击首页右上角通知按钮打开弹窗。
2. 无通知时显示空状态占位图和文案。
3. 有通知时显示列表。
4. 点击外部关闭。

### 13.5 首页项目对齐

1. 最近项目区所有卡片封面顶部对齐。
2. 标题和更新时间区域上下对齐。
3. 创建项目卡和普通项目卡高度一致。

### 13.6 生成工具下方面板

1. 点击不同工具 icon，下方展示对应面板。
2. 模型模式仍展示模型快捷按钮。
3. 未完成工具有明确占位，不空白。

### 13.7 画布形状工具

1. Rectangle 正常。
2. Line 可以任意角度绘制。
3. Arrow 方向正确，箭头指向拖拽终点。
4. Ellipse 可拖拽创建，Shift 为正圆。
5. Polygon 创建规则稳定。
6. Star 创建规则稳定。
7. Shift 角度/比例约束有效。
8. Alt 从中心绘制有效。
9. 撤销/重做有效。
10. 移动/缩放后仍显示正确。

### 13.8 画布顶部和历史弹窗

1. 顶部不再显示 `AI 生成标识已开启`。
2. 历史弹窗右上角不再显示分享/分支图标。

## 十四、建议验证命令

当前项目已有：

```bash
npm run typecheck
npm run lint
npm run build
npm run tauri:dev
```

完成后至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

需要手动验证：

```bash
npm run tauri:dev
```

重点手动测：

- 视频导入和采集封面。
- 视频小窗拖拽/缩放。
- 首页通知弹窗。
- 首页项目对齐。
- 画布所有 shape 工具。

## 十五、实现顺序建议

1. 新增 `InspirationMediaPreview`，统一图片/视频封面展示。
2. 实现视频首帧 poster fallback。
3. 调整灵感采集 `...` 弹窗定位。
4. 新增通知类型和 `NotificationPopover`。
5. 修复最近项目卡片对齐。
6. 实现 Composer 下方工具面板联动。
7. 重构 shape 数据和渲染，优先完成 Line/Arrow。
8. 完成 Ellipse/Polygon/Star 的 Figma 式绘制。
9. 增加 Shift/Alt 绘制约束。
10. 实现或修复 shape 选择、移动、resize、历史记录。
11. 删除画布顶部 AI 标识。
12. 删除历史弹窗右上角图标。
13. 跑验证命令并手动验收。

## 十六、给 Codex 的最终交付说明模板

完成后可以这样回复：

```text
已完成 v1.4.2：

- 视频素材在瀑布流和详情中显示封面，封面失败时有稳定 fallback。
- 灵感采集功能弹窗移动到侧边栏右侧目标位置，并支持外部点击关闭。
- 视频小窗支持任意拖拽移动和缩放。
- 首页通知按钮新增弹窗，无通知时展示空状态。
- 最近项目卡片封面和标题区域已统一对齐。
- 生成输入区下方会随当前工具展示对应面板。
- 无边画布 Line、Arrow、Ellipse、Polygon、Star 已按 Figma 基础交互修复。
- 移除了画布顶部 AI 标识文案和历史弹窗右上角图标。

已验证：
- npm run typecheck
- npm run lint
- npm run build
- npm run tauri:dev 手动验证视频、通知、首页对齐和画布形状工具
```
