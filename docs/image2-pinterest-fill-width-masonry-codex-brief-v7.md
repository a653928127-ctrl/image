# Image2 Pinterest 填充式瀑布流修正 Codex 开发任务书 v7

> 用途：这份文档可以直接发给 Codex，用于修正 Image2 灵感采集页的瀑布流宽度适配逻辑。  
> 项目路径：`<PROJECT_ROOT>`  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要修正 Image2 灵感采集页的瀑布流布局。当前问题是客户端窗口左右拉伸时，瀑布流两侧会出现明显空白，图片没有像 Pinterest 那样自然填满可用区域。

不要重新初始化项目。基于当前项目继续修改。

重点文件：

```text
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationZoomControl.tsx
src/components/inspiration/inspiration-utils.ts
src/features/inspiration/types.ts
```

## 1. 最新正确理解

这次不要按“动态算列数、列宽和边距后居中”的思路做。

正确口径是：

- 瀑布流要优先填满当前容器宽度。
- 图片宽度应该根据当前容器宽度连续自适应。
- 图片宽度有最小值和最大值。
- 当容器宽度变化时，先尝试在当前列数下调整图片宽度来填满容器。
- 如果算出的图片宽度仍在 `minPinWidth` 和 `maxPinWidth` 范围内，就保持当前列数，只改变图片宽度。
- 只有当图片宽度小于最小值或大于最大值时，才减少或增加列数。
- 最终效果应接近 Pinterest：窗口宽一点，图片轻微变宽；窗口窄一点，图片轻微变窄；到边界才换列数。

核心不是：

```text
固定 tileWidth + 固定列数 + 固定 trackWidth + mx-auto
```

核心应该是：

```text
当前列数下计算可填满容器的 pinWidth；
pinWidth 在 min/max 内则直接使用；
超过边界再调整列数；
永远让整组瀑布流尽量占满容器宽度。
```

## 2. 目标体验

用户左右拉伸客户端窗口时：

- 瀑布流左右两侧不出现大块空白。
- 图片会在允许范围内平滑放大或缩小。
- 图片宽度不会无限变大，也不会过度压小。
- 列数只有在图片宽度触达边界时才变化。
- slider 控制的是“期望密度/基础尺寸”，但最终图片宽度仍要为了填满容器做微调。
- 调整窗口时布局稳定，不跳动、不抖动。

## 3. 推荐算法：填充优先

### 3.1 参数

```ts
const PIN_GAP = 16;
const MIN_PIN_WIDTH = 170;
const MAX_PIN_WIDTH = 320;
const DEFAULT_PIN_WIDTH = 236;
```

说明：

- `MIN_PIN_WIDTH`：图片允许缩到的最小宽度。
- `MAX_PIN_WIDTH`：图片允许放到的最大宽度。
- `DEFAULT_PIN_WIDTH`：slider 默认值，也是初始期望图片宽度。
- `PIN_GAP`：列间距。

### 3.2 计算思路

先根据 slider 的期望宽度估算初始列数：

```ts
const preferredColumnCount = Math.max(
  1,
  Math.round((containerWidth + gap) / (preferredPinWidth + gap))
);
```

然后用当前列数反推“填满容器时每列图片应该多宽”：

```ts
const filledPinWidth =
  (containerWidth - gap * (columnCount - 1)) / columnCount;
```

判断：

- 如果 `filledPinWidth` 在 `MIN_PIN_WIDTH` 到 `MAX_PIN_WIDTH` 之间，使用它。
- 如果 `filledPinWidth > MAX_PIN_WIDTH`，说明图片太大，需要增加列数。
- 如果 `filledPinWidth < MIN_PIN_WIDTH`，说明图片太小，需要减少列数。

### 3.3 推荐函数

```ts
type FillMasonryMetrics = {
  columnCount: number;
  pinWidth: number;
};

export function getFillMasonryMetrics(
  containerWidth: number,
  preferredPinWidth: number,
  previousColumnCount?: number
): FillMasonryMetrics {
  if (containerWidth <= 0) {
    return { columnCount: 1, pinWidth: preferredPinWidth };
  }

  const gap = PIN_GAP;
  const maxPossibleColumns = Math.max(
    1,
    Math.floor((containerWidth + gap) / (MIN_PIN_WIDTH + gap))
  );

  const preferredColumns = Math.max(
    1,
    Math.min(
      maxPossibleColumns,
      Math.round((containerWidth + gap) / (preferredPinWidth + gap))
    )
  );

  const startColumns =
    previousColumnCount &&
    previousColumnCount >= 1 &&
    previousColumnCount <= maxPossibleColumns
      ? previousColumnCount
      : preferredColumns;

  let columnCount = startColumns;
  let pinWidth = getFilledPinWidth(containerWidth, columnCount, gap);

  while (pinWidth > MAX_PIN_WIDTH && columnCount < maxPossibleColumns) {
    columnCount += 1;
    pinWidth = getFilledPinWidth(containerWidth, columnCount, gap);
  }

  while (pinWidth < MIN_PIN_WIDTH && columnCount > 1) {
    columnCount -= 1;
    pinWidth = getFilledPinWidth(containerWidth, columnCount, gap);
  }

  return {
    columnCount,
    pinWidth: Math.max(MIN_PIN_WIDTH, Math.min(MAX_PIN_WIDTH, pinWidth))
  };
}

function getFilledPinWidth(
  containerWidth: number,
  columnCount: number,
  gap: number
) {
  return (containerWidth - gap * (columnCount - 1)) / columnCount;
}
```

重点：

- `pinWidth` 是为了填满容器反推出来的。
- `previousColumnCount` 用来减少窗口轻微变化时列数来回跳。
- 只有超出 min/max 才调整列数。

## 4. 布局实现要求

不要再使用固定轨道宽度居中：

```tsx
// 不推荐
<div className="mx-auto" style={{ width: trackWidth }}>
```

推荐：

```tsx
const metrics = getFillMasonryMetrics(
  containerWidth,
  preferredPinWidth,
  previousColumnCountRef.current
);

previousColumnCountRef.current = metrics.columnCount;
```

渲染：

```tsx
<div ref={containerRef} className="w-full overflow-hidden">
  <div className="flex w-full items-start" style={{ gap: PIN_GAP }}>
    {columns.map((column) => (
      <div
        key={column.id}
        className="flex min-w-0 flex-col"
        style={{
          width: metrics.pinWidth,
          flexBasis: metrics.pinWidth,
          gap: PIN_GAP
        }}
      >
        ...
      </div>
    ))}
  </div>
</div>
```

如果需要确保最后一列不因为 flex 被拉伸，使用：

```tsx
style={{
  gridTemplateColumns: `repeat(${metrics.columnCount}, ${metrics.pinWidth}px)`,
  gap: PIN_GAP,
  justifyContent: "space-between"
}}
```

注意：

- `justifyContent: "space-between"` 可以把剩余极小误差分配到列间距。
- 但不要让左右留大空白。
- 不要用 `repeat(4, 1fr)`，否则图片会被无上限拉伸。

## 5. Slider 的角色

slider 不再直接表示固定列数。

slider 表示用户希望的图片密度：

- 往左：希望图片更小、列数更多。
- 往右：希望图片更大、列数更少。

但最终图片宽度仍由容器宽度反推，以填满瀑布流窗口。

推荐：

```ts
const [preferredPinWidth, setPreferredPinWidth] =
  useState(DEFAULT_PIN_WIDTH);
```

slider：

```tsx
<input
  type="range"
  min={MIN_PIN_WIDTH}
  max={MAX_PIN_WIDTH}
  step={1}
  value={preferredPinWidth}
  onChange={(event) =>
    setPreferredPinWidth(Number(event.currentTarget.value))
  }
/>
```

## 6. ResizeObserver 要求

可以继续使用 `ResizeObserver`，但避免频繁 setState。

```ts
setContainerWidth((current) => {
  const next = Math.floor(width);
  return Math.abs(current - next) < 2 ? current : next;
});
```

要求：

- observer 必须 cleanup。
- resize 只更新 layout width。
- 不要因为 resize 重新筛选、搜索、排序图片。
- 分列可以基于当前 visible assets 和 metrics 重新执行。

## 7. 分列算法

用实际 `pinWidth` 计算每张图高度。

```ts
function distributeAssetsToColumns(
  assets: InspirationAsset[],
  columnCount: number,
  pinWidth: number
) {
  const columns = Array.from({ length: columnCount }, () => []);
  const heights = Array.from({ length: columnCount }, () => 0);

  for (const asset of assets) {
    const shortestIndex = getShortestColumnIndex(heights);
    const ratio = asset.width > 0 ? asset.height / asset.width : 1;

    columns[shortestIndex].push(asset);
    heights[shortestIndex] += pinWidth * ratio + PIN_GAP;
  }

  return columns;
}
```

要求：

- 图片原始 `width` / `height` 必须准确。
- 高度随 `pinWidth` 等比变化。
- 不要把所有图片强制成一样高度。

## 8. 窄宽度搜索框

保留之前要求：

- 客户端变窄时，顶部搜索框收缩为 icon-only。
- 不盖住详情栏。
- 宽度恢复后，再显示完整输入框。

建议：

```ts
const compactSearch = toolbarWidth < 820 || detailPanelOpen;
```

icon-only：

```tsx
<button
  type="button"
  className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100"
  aria-label="打开 AI 搜索"
  title="AI搜索、以图搜图"
>
  <Search className="h-5 w-5" aria-hidden="true" />
</button>
```

## 9. 真实素材和提示词一致

继续保留要求：

- 使用真实网页采集图，优先 Pinterest 或真实设计图素材。
- 不要使用统一蓝色模板图冒充采集图。
- 每张图的 `title`、`tags`、`aiPromptTitle`、`aiPrompt`、`aiPromptKeywords` 必须和图片内容一致。
- `sourceUrl` 必须真实可打开。

建议本地素材目录：

```text
public/mock-inspiration/
```

数据示例：

```ts
{
  imageUrl: "/mock-inspiration/fintech-poster-01.jpg",
  sourceUrl: "https://www.pinterest.com/pin/真实pin地址/",
  title: "黑绿金融科技牛市海报",
  aiPromptTitle: "黑绿金融科技牛市海报",
  aiPrompt:
    "黑绿色金融科技海报，玻璃质感公牛角色，暗色背景，绿色收益数字和交易信息面板，适合加密货币、交易平台和金融活动宣传视觉参考。"
}
```

## 10. 开发阶段任务

### Phase A：改瀑布流算法

任务：

- 新增 `getFillMasonryMetrics`。
- 移除固定 `trackWidth` 居中逻辑。
- 用 `containerWidth` + `preferredPinWidth` 反推 `pinWidth`。
- 只在 `pinWidth` 超过 min/max 时调整列数。
- 用 `pinWidth` 重新分列和渲染。

验收：

- 左右拉伸客户端，瀑布流不留大空白。
- 图片会适度缩放填满区域。
- 到最小/最大宽度边界才改变列数。

### Phase B：搜索框防遮挡

任务：

- 根据工具栏可用宽度或详情栏打开状态切换 compact search。
- compact 状态只显示 icon。

验收：

- 窄宽度下不遮挡详情图。

### Phase C：真实图片和提示词

任务：

- 准备真实设计图素材。
- 更新 mock 数据。
- 校对每张图片提示词。

验收：

- 图片像真实采集图。
- 提示词和图片一致。

## 11. 验收清单

完成后逐项检查：

- 瀑布流左右没有大空白。
- 图片宽度会随容器变化在 min/max 内自适应。
- 列数只在图片宽度触达边界时变化。
- slider 控制图片密度，不是固定列数。
- 搜索框窄屏变 icon。
- 搜索框不盖住详情栏。
- 图片真实，提示词匹配。

## 12. 不做事项

本阶段不要做：

- 不要固定轨道宽度再居中。
- 不要简单按固定列数 `repeat(4, 1fr)` 拉伸。
- 不要让两侧出现大空白。
- 不要让搜索框盖住详情栏。
- 不要用假图或错配提示词。
