# Image2 Pinterest 式瀑布流修正 Codex 开发任务书 v6

> 用途：这份文档可以直接发给 Codex，用于修正 Image2 灵感采集页的瀑布流自适应布局、窄宽度搜索框、真实采集图片与详情提示词一致性。  
> 项目路径：`<PROJECT_ROOT>`  
> 参考图：用户最新发送的 Image2 灵感采集截图，以及 Pinterest 瀑布流参考图 2/3/4。  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前 Image2 桌面客户端中继续修正“灵感采集”模块。当前项目已经存在 React + Tauri 代码，不要重新初始化项目。

开发前必须读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

当前重点修改文件：

```text
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/inspiration-utils.ts
src/app/mock-data.ts
src/features/inspiration/types.ts
```

## 1. v6 最新修正口径

以下要求覆盖旧文档中冲突的描述：

1. 瀑布流在客户端左右拉伸时，两边不应该出现很大空缺。应像 Pinterest 一样，根据页面可用宽度适当调整图片列宽和列数，让图片尽量填满内容区域。
2. 图片大小不是完全固定不变，也不是几个硬卡点跳变。它应该以用户手动 slider 的期望值为中心，在窗口宽度变化时适度缩小或放大，用来弥补左右空隙。
3. 顶部搜索框在客户端变窄后，必须收缩为 icon-only，不继续保持大输入框，也不能盖住右侧图片详情。
4. 灵感采集图片需要更像真实网页采集图。优先从 Pinterest 采集或下载一批真实设计图作为本地 mock 数据。
5. 每张图片详情里的 AI 提示词必须和该图片内容对应。不要出现图片是金融海报、人像、包装图，但提示词仍是蓝色 C4D 或字体海报的错配。

## 2. Pinterest 式瀑布流自适应

### 2.1 当前问题

当前瀑布流可能采用了固定 `tileWidth` + 固定 `trackWidth` + `mx-auto` 居中：

```tsx
style={{ width: trackWidth, gap: PINTEREST_PIN_GAP }}
```

这种实现会在容器宽度和轨道宽度不匹配时，让左右出现明显空白。用户希望像 Pinterest 一样，页面宽度变化时，图片可以适度调整宽度，补齐空缺。

### 2.2 目标体验

- 容器变宽时，图片可以适度变宽，或增加列数。
- 容器变窄时，图片可以适度变窄，或减少列数。
- 左右两边不留大空白。
- 图片宽度变化要平滑，不要几个固定阶梯卡点。
- slider 仍然控制“期望图片大小”，但最终实际列宽由容器宽度自适应微调。
- 视觉参考 Pinterest：列宽接近，但会根据页面宽度重排，不出现大面积边缘空白。

### 2.3 推荐算法

用 `preferredTileWidth` 表示 slider 给出的期望宽度，再根据容器宽度计算实际列数和实际列宽。

```ts
const PIN_GAP = 16;
const MIN_TILE_WIDTH = 160;
const MAX_TILE_WIDTH = 360;
const DEFAULT_TILE_WIDTH = 236;
const WIDTH_FLEX_RATIO = 0.16;
```

计算逻辑：

```ts
type MasonryMetrics = {
  columnCount: number;
  columnWidth: number;
};

function getMasonryMetrics(
  containerWidth: number,
  preferredTileWidth: number,
  gap: number
): MasonryMetrics {
  if (containerWidth <= 0) {
    return { columnCount: 1, columnWidth: preferredTileWidth };
  }

  const minWidth = Math.max(
    MIN_TILE_WIDTH,
    Math.floor(preferredTileWidth * (1 - WIDTH_FLEX_RATIO))
  );
  const maxWidth = Math.min(
    MAX_TILE_WIDTH,
    Math.ceil(preferredTileWidth * (1 + WIDTH_FLEX_RATIO))
  );

  const maxColumns = Math.max(
    1,
    Math.floor((containerWidth + gap) / (minWidth + gap))
  );

  let best = { columnCount: 1, columnWidth: Math.min(containerWidth, maxWidth) };
  let bestScore = Number.POSITIVE_INFINITY;

  for (let count = 1; count <= maxColumns; count += 1) {
    const width = (containerWidth - gap * (count - 1)) / count;
    if (width < minWidth || width > maxWidth) {
      continue;
    }

    const score = Math.abs(width - preferredTileWidth);
    if (score < bestScore) {
      best = { columnCount: count, columnWidth: width };
      bestScore = score;
    }
  }

  return best;
}
```

说明：

- `preferredTileWidth` 来自 slider。
- `columnWidth` 是实际渲染宽度。
- `columnWidth` 可以在 `preferredTileWidth ± 16%` 范围内调整。
- 如果容器宽度不适合当前列数，就改变列数。
- 这样既保留用户手动缩放，又能像 Pinterest 一样减少左右空缺。

### 2.4 布局实现

建议保留手动分列算法，但列宽使用 `metrics.columnWidth`，轨道宽度使用容器宽度，不要再用固定 track 居中导致留白。

推荐结构：

```tsx
const metrics = getMasonryMetrics(containerWidth, preferredTileWidth, PIN_GAP);
const masonryColumns = distributeAssetsToColumns(
  assets,
  metrics.columnCount,
  metrics.columnWidth
);

return (
  <div ref={containerRef} className="w-full overflow-hidden pb-8">
    <div className="flex w-full items-start" style={{ gap: PIN_GAP }}>
      {masonryColumns.map((column) => (
        <div
          className="flex min-w-0 flex-1 flex-col"
          style={{
            width: metrics.columnWidth,
            maxWidth: metrics.columnWidth,
            gap: PIN_GAP
          }}
        >
          ...
        </div>
      ))}
    </div>
  </div>
);
```

也可以使用 CSS grid：

```tsx
style={{
  gridTemplateColumns: `repeat(${metrics.columnCount}, ${metrics.columnWidth}px)`,
  justifyContent: "space-between",
  gap: PIN_GAP
}}
```

关键要求：

- 不要让内容轨道固定宽度后 `mx-auto` 居中产生大空白。
- 不要使用 `repeat(4, 1fr)` 导致图片被任意拉伸。
- 不要用固定 4 列覆盖所有窗口尺寸。
- 默认视觉可以是 4 列，但窗口变化时列数和列宽要动态适配。

### 2.5 ResizeObserver 要求

可以继续用 `ResizeObserver` 读取容器宽度，但要避免频繁 setState：

```ts
setContainerWidth((currentWidth) => {
  const nextWidth = Math.floor(width);
  return Math.abs(currentWidth - nextWidth) < 2 ? currentWidth : nextWidth;
});
```

要求：

- observer 必须 cleanup。
- resize 只影响 layout metrics，不重新计算筛选结果。
- assets 过滤和排序不应该因为 resize 重新执行昂贵逻辑。

### 2.6 验收

- 客户端向左/向右拉伸时，瀑布流两侧不出现大面积空白。
- 宽度变化时图片会适度变大/变小以填补空缺。
- 布局像 Pinterest：列数和列宽随容器自然变化。
- slider 仍能手动控制整体图片大小。
- 拖动 slider 和调整窗口都没有明显卡顿。

## 3. 窄宽度搜索框收缩为 icon

### 3.1 当前问题

顶部搜索框在客户端缩小时仍保持较大输入框，导致它突出工具栏区域，甚至盖住右侧详情栏图片。

### 3.2 目标

当工具栏可用宽度不足时：

- 搜索框收缩为 icon-only。
- 不再显示 placeholder。
- 不再占用大宽度。
- 不覆盖右侧详情栏。
- 宽度恢复后，再显示完整搜索框。

### 3.3 实现建议

不要只依赖 `lg:` / `xl:` 断点，因为详情栏打开后实际可用宽度会变小。建议基于工具栏容器宽度或 CSS container query。

简单方案：

```tsx
<div className="relative h-11 w-11 shrink-0 @[980px]:w-[260px] @[1180px]:w-[340px]">
  ...
</div>
```

如果项目暂时不用 container query，则使用父容器状态：

```ts
const compactSearch = toolbarWidth < 760 || detailPanelOpen;
```

渲染：

```tsx
if (compactSearch) {
  return (
    <button
      type="button"
      className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100"
      aria-label="打开 AI 搜索"
      title="AI 搜索、以图搜图"
    >
      <Search className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
```

完整模式：

```tsx
<div className="relative h-11 w-[280px] xl:w-[340px]">
  <Search ... />
  <Input placeholder="AI搜索、以图搜图" ... />
  <ImagePlus ... />
</div>
```

### 3.4 交互要求

icon-only 状态下：

- 点击 search icon 可以打开搜索 popover、dialog 或临时展开输入框。
- 至少要保留 `aria-label` 和 `title`。
- 以图搜图入口可以放在同一个 popover 中，或者保留右侧 `ImagePlus` icon。

### 3.5 验收

- 客户端缩小时，搜索框变成 icon，不盖住详情图片。
- 宽屏时搜索框恢复完整输入框。
- 详情栏打开时，搜索框不会挤压或覆盖详情栏。
- icon-only 状态仍能触发搜索入口。

## 4. 使用真实 Pinterest / 设计图素材

### 4.1 当前问题

灵感采集图片看起来不像真实网页采集内容，且详情提示词和图片内容不对应。

### 4.2 目标

先准备一批真实设计图素材，优先来源 Pinterest，同时保留真实来源链接。

要求：

- 不要只用统一生成的蓝色占位图。
- 不要用与内容不匹配的假提示词。
- 每张图片要像真实网页采集图：品牌、海报、UI、插画、包装、摄影、3D、版式等都可以。
- 图片详情中的 AI 提示词必须对应当前图片。

### 4.3 图片获取建议

可以采用以下任一方式：

1. 从 Pinterest 公开页面手动采集一批设计图，下载到本地项目目录。
2. 使用浏览器插件采集流程保存图片，并记录 Pinterest pin URL。
3. 如果 Pinterest 图片直链不稳定，使用本地下载后的图片作为 `imageUrl`，但 `sourceUrl` 必须保留真实 Pinterest pin 或搜索结果来源页面。
4. 如果短期无法直接下载 Pinterest 图片，可使用真实可访问的设计图图片 URL 作为 `imageUrl`，同时不要伪造 `sourceUrl`。

推荐本地目录：

```text
public/mock-inspiration/
  brand-poster-01.jpg
  ui-card-01.jpg
  packaging-01.jpg
  typography-01.jpg
  illustration-01.jpg
```

数据中使用：

```ts
imageUrl: "/mock-inspiration/brand-poster-01.jpg"
thumbnailUrl: "/mock-inspiration/brand-poster-01.jpg"
sourceUrl: "https://www.pinterest.com/pin/真实pin地址/"
sourceSite: "pinterest.com"
```

注意：

- 不允许使用 `mock-001`、`example.com`、`#`、空链接。
- 不要删除来源信息。
- 后续导出或商用前需要提示用户确认素材授权。

### 4.4 提示词一致性

每条 `InspirationAsset` 需要根据图片内容填写：

```ts
title
tags
dominantColors
aiPromptTitle
aiPrompt
aiPromptKeywords
sourceTitle
sourceSite
sourceUrl
```

示例：金融科技海报

```ts
{
  title: "黑绿金融科技牛市海报",
  tags: [
    { id: "tag-fintech", label: "金融科技", source: "ai" },
    { id: "tag-dark", label: "暗色视觉", source: "ai" },
    { id: "tag-3d", label: "3D角色", source: "ai" }
  ],
  dominantColors: ["#050807", "#65a30d", "#d1d5db"],
  aiPromptTitle: "黑绿金融科技牛市海报",
  aiPrompt:
    "黑绿色金融科技海报，玻璃质感公牛角色，暗色背景，绿色收益数字和交易信息面板，适合加密货币、交易平台和金融活动宣传视觉参考。",
  aiPromptKeywords: ["金融科技", "暗色海报", "玻璃公牛", "绿色数据", "交易平台"]
}
```

示例：手绘插画

```ts
{
  title: "正向互动手绘品牌插画",
  tags: [
    { id: "tag-illustration", label: "插画", source: "ai" },
    { id: "tag-handdrawn", label: "手绘", source: "ai" },
    { id: "tag-brand", label: "品牌视觉", source: "ai" }
  ],
  dominantColors: ["#f1f2e9", "#111827", "#93c5fd"],
  aiPromptTitle: "正向互动手绘品牌插画",
  aiPrompt:
    "浅色背景上的手绘人物互动插画，线条松弛，蓝色点缀，适合品牌手册、社交传播和轻量产品说明场景。",
  aiPromptKeywords: ["手绘插画", "品牌视觉", "人物互动", "浅色背景"]
}
```

### 4.5 验收

- 瀑布流图片看起来像真实网页采集，而不是统一模板占位。
- 至少 20 张图片来自真实设计图或本地真实素材。
- 每张图片的详情提示词和图片内容一致。
- 搜索关键词可以命中对应图片。
- 来源链接真实可打开。

## 5. 开发阶段任务

### Phase A：瀑布流自适应算法

任务：

- 修改 `InspirationMasonryGrid.tsx`。
- 将固定轨道居中改为 Pinterest 式自适应。
- 新增 `getMasonryMetrics` 工具函数。
- 根据容器宽度、preferredTileWidth、gap 计算 columnCount 和 columnWidth。
- 分列算法使用实际 columnWidth。

验收：

- 横向拉伸时左右不留大空白。
- 图片可适度缩放填充空间。
- slider 仍能控制整体尺寸。

### Phase B：搜索框响应式收缩

任务：

- 修改 `InspirationToolbar.tsx` 和 `InspirationSearchBox.tsx`。
- 根据可用宽度或详情栏打开状态，将搜索框切换为 icon-only。
- icon-only 点击后可打开搜索入口。

验收：

- 窄宽度下搜索框只剩 icon。
- 不遮挡右侧详情图片。
- 宽屏恢复完整搜索框。

### Phase C：真实素材数据

任务：

- 准备真实设计图素材。
- 优先采集 Pinterest 图片并保存到本地 `public/mock-inspiration/`。
- 更新 `src/app/mock-data.ts`。
- 每张图片配置真实 sourceUrl。
- 每张图片配置匹配的 title、tags、dominantColors、aiPrompt。

验收：

- 图片真实。
- 来源真实。
- 提示词匹配图片。

## 6. 验收清单

完成后逐项检查：

- 客户端左右拉伸时，瀑布流两边没有明显大空缺。
- 图片会根据可用宽度适度缩小或放大。
- 布局观感接近 Pinterest 参考图。
- 手动 slider 仍能控制图片整体大小。
- 客户端缩窄后，搜索框收缩为 icon。
- 搜索框不盖住右侧详情图片。
- 灵感采集图片看起来是真实网页采集图。
- 图片详情提示词与当前图片内容一致。
- 图片来源链接真实可跳转。

## 7. 性能清单

完成后检查：

- ResizeObserver 有 cleanup。
- resize 时只更新 layout metrics，不重跑昂贵筛选。
- slider 拖动不卡顿。
- masonry 分列算法只对可见/筛选后的 assets 执行。
- 不在组件内部定义子组件。
- 不用 effect 同步可推导状态。

## 8. 验证命令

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

## 9. 不做事项

本阶段不要做：

- 不要继续用固定轨道居中导致左右大空白。
- 不要让搜索框在窄宽度覆盖详情栏。
- 不要用统一模板图冒充真实网页采集。
- 不要让 AI 提示词和图片内容错配。
- 不要伪造来源链接。
