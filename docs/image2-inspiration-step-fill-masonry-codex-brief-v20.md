# Image2 灵感采集瀑布流自适应列宽修复开发文档 v20

## 目标

修复灵感采集瀑布流在客户端横向拉伸时的布局逻辑。

这次要实现的不是普通的 `auto-fit/minmax`，也不是单纯根据容器宽度“动态算列数、列宽、边距”。用户真正想要的是 Pinterest 式的“分段填充”逻辑：

1. 客户端默认大小时，瀑布流每行展示 4 张图片。
2. 当客户端横向拉宽，但宽度还不足以容纳 5 张默认大小图片时，仍然保持 4 列，4 张图片一起变宽，用来填满容器横向空间。
3. 当容器宽度已经足够容纳 5 张默认大小图片时，列数切换成 5 列，每张图片宽度缩回默认大小附近。
4. 继续拉宽时，5 列图片一起变宽。
5. 当容器宽度足够容纳 6 张默认大小图片时，列数切换成 6 列，每张图片再次缩回默认大小附近。
6. 后续 7 列、8 列同理。

换句话说：列数只在达到“下一列默认尺寸阈值”时增加；在两个阈值之间，图片宽度负责弹性填满瀑布流窗口。

## 必须参考

本项目是 React + Tauri + shadcn/ui + Tailwind CSS。修改 React 组件时必须参考：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

重点遵守：

- 不要在组件内部定义子组件。
- 能从 state/props 推导的布局数据用 `useMemo` 推导，不要重复同步到多个 state。
- `ResizeObserver`、`requestAnimationFrame` 等监听必须清理。
- 高频 resize 中避免连续 setState，使用 RAF 合并。
- 不要引入新的瀑布流依赖，当前场景用本地布局算法即可。

## 当前问题定位

重点检查这些文件：

```text
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/inspiration-utils.ts
```

当前 `InspirationMasonryGrid.tsx` 中有类似逻辑：

```ts
const previousColumnCount =
  layoutSnapshot.tileWidth === tileWidth
    ? layoutSnapshot.columnCount
    : undefined;

getFillMasonryMetrics(
  layoutSnapshot.containerWidth,
  tileWidth,
  previousColumnCount
);
```

以及：

```ts
while (pinWidth > MAX_TILE_WIDTH && columnCount < maxPossibleColumns) {
  columnCount += 1;
  pinWidth = getFilledPinWidth(containerWidth, columnCount, gap);
}
```

这个实现会导致列数“粘住”太久。比如默认图片宽度是 236、间距是 16，容器宽度达到可以容纳 5 张默认图片时，算法仍可能保持 4 列，直到图片宽度超过 `MAX_TILE_WIDTH` 才切到 5 列。这不符合用户预期。

这次需要移除这种基于 `MAX_TILE_WIDTH` 和 `previousColumnCount` 的切列方式，改成基于“下一列默认尺寸阈值”的确定性算法。

## 正确布局算法

核心变量：

```ts
const MASONRY_GAP = 16;
const DEFAULT_PIN_WIDTH = DEFAULT_TILE_WIDTH; // 当前默认中位图片宽度，例如 236
```

如果用户没有手动拖动缩放滑块，`DEFAULT_PIN_WIDTH` 就是默认图片宽度。当前项目中可继续使用 `DEFAULT_TILE_WIDTH` 作为基准值。

如果用户手动拖动了缩放滑块，则以当前 `tileWidth` 作为新的基准图片宽度，仍然沿用同一套阈值逻辑。

列数计算公式：

```ts
columnCount = Math.max(
  1,
  Math.floor((containerWidth + gap) / (basePinWidth + gap))
);
```

图片实际宽度计算公式：

```ts
pinWidth = (containerWidth - gap * (columnCount - 1)) / columnCount;
```

这个公式的效果是：

- 容器刚好能放下 4 张默认图时，显示 4 列。
- 容器变宽但还放不下 5 张默认图时，仍显示 4 列，图片宽度自动变大。
- 容器刚好能放下 5 张默认图时，`floor` 结果变成 5，图片宽度回到默认宽度附近。

以 `basePinWidth = 236`、`gap = 16` 举例：

```text
4 列起始阈值 = 4 * 236 + 3 * 16 = 992
5 列起始阈值 = 5 * 236 + 4 * 16 = 1244
6 列起始阈值 = 6 * 236 + 5 * 16 = 1496
```

示例表现：

```text
容器宽度 1038：4 列，每张宽度约 247.5
容器宽度 1243：4 列，每张宽度约 298.75
容器宽度 1244：5 列，每张宽度 236
容器宽度 1495：5 列，每张宽度约 286.2
容器宽度 1496：6 列，每张宽度 236
```

这就是用户描述的效果。

## 建议实现

### 1. 新增独立布局 helper

建议新增：

```text
src/components/inspiration/masonry-layout.ts
```

内容参考：

```ts
export type StepFillMasonryMetrics = {
  columnCount: number;
  pinWidth: number;
};

export function getStepFillMasonryMetrics(
  containerWidth: number,
  basePinWidth: number,
  gap: number
): StepFillMasonryMetrics {
  if (containerWidth <= 0 || basePinWidth <= 0) {
    return {
      columnCount: 1,
      pinWidth: Math.max(1, basePinWidth)
    };
  }

  const columnCount = Math.max(
    1,
    Math.floor((containerWidth + gap) / (basePinWidth + gap))
  );

  const pinWidth =
    (containerWidth - gap * (columnCount - 1)) / columnCount;

  return {
    columnCount,
    pinWidth
  };
}
```

注意：

- 不要使用 `Math.round`，必须用 `Math.floor`。
- 不要把 `MAX_TILE_WIDTH` 作为切列条件。
- 不要传入 `previousColumnCount` 做列数粘滞。
- 不要 clamp `pinWidth` 后让两侧留空。瀑布流内容必须横向填满容器。

### 2. 改造 `InspirationMasonryGrid`

推荐结构：

```tsx
const MASONRY_GAP = 16;

export function InspirationMasonryGrid(props: InspirationMasonryGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    function commitWidth(width: number) {
      const nextWidth = Math.floor(width);
      setContainerWidth((currentWidth) => {
        if (Math.abs(currentWidth - nextWidth) < 1) {
          return currentWidth;
        }
        return nextWidth;
      });
    }

    function scheduleWidth(width: number) {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }

      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        commitWidth(width);
      });
    }

    const observer = new ResizeObserver((entries) => {
      scheduleWidth(entries[0]?.contentRect.width ?? 0);
    });

    observer.observe(container);
    commitWidth(container.getBoundingClientRect().width);

    return () => {
      observer.disconnect();
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const metrics = useMemo(
    () =>
      getStepFillMasonryMetrics(
        containerWidth,
        props.tileWidth,
        MASONRY_GAP
      ),
    [containerWidth, props.tileWidth]
  );

  const masonryColumns = useMemo(
    () =>
      distributeAssetsToColumns(
        props.assets,
        metrics.columnCount,
        metrics.pinWidth
      ),
    [props.assets, metrics.columnCount, metrics.pinWidth]
  );

  // render...
}
```

如果项目 lint 不允许 `useLayoutEffect` 或存在 SSR 兼容封装，可以使用项目已有的 isomorphic layout effect；但这是 Tauri 客户端应用，`useLayoutEffect` 可以减少初次测量时的 1 列闪动。

### 3. 渲染结构必须横向填满

`InspirationMasonryGrid` 的外层容器必须占满当前可用宽度：

```tsx
<div ref={containerRef} className="w-full overflow-hidden pb-8">
  <div
    className="flex w-full items-start"
    style={{ gap: MASONRY_GAP }}
  >
    {masonryColumns.map((column, columnIndex) => (
      <div
        key={columnIndex}
        className="flex min-w-0 shrink-0 flex-col"
        style={{
          width: metrics.pinWidth,
          flexBasis: metrics.pinWidth,
          maxWidth: metrics.pinWidth,
          gap: MASONRY_GAP
        }}
      >
        {/* items */}
      </div>
    ))}
  </div>
</div>
```

禁止：

```tsx
className="mx-auto max-w-..."
className="justify-center"
style={{ maxWidth: ... }}
```

这类写法会造成左右空白，不符合这次需求。

### 4. 图片卡片保持比例，不参与切列计算

`InspirationMasonryItem` 只负责按照传入的列宽自然撑开，不要自己写固定宽度。

继续使用图片真实比例：

```tsx
const aspectRatio =
  asset.width > 0 && asset.height > 0
    ? asset.width / asset.height
    : 1;

<button
  type="button"
  className="block w-full overflow-hidden rounded-[18px]"
  style={{ aspectRatio }}
>
  <img
    src={asset.thumbnailUrl ?? asset.imageUrl}
    alt={asset.title}
    className="absolute inset-0 h-full w-full object-cover"
    loading="lazy"
    decoding="async"
  />
</button>
```

注意：

- 卡片宽度来自父列，不要在 item 内部写 `w-[236px]`、`max-w-[...]`。
- 高度由 `aspectRatio` 自动推导。
- 不要用图片加载后的真实高度再触发布局重算，否则 resize 时容易抖动。

### 5. 分配到列的算法保持 shortest-column

当前 `distributeAssetsToColumns` 的思路可以保留：

```ts
function distributeAssetsToColumns(
  assets: InspirationAsset[],
  columnCount: number,
  pinWidth: number
) {
  const columns = Array.from({ length: columnCount }, () => []);
  const columnHeights = Array.from({ length: columnCount }, () => 0);

  for (const asset of assets) {
    const shortestColumnIndex = findShortestColumn(columnHeights);
    const aspectHeight =
      asset.width > 0 ? pinWidth * (asset.height / asset.width) : pinWidth;

    columns[shortestColumnIndex].push(asset);
    columnHeights[shortestColumnIndex] += aspectHeight + MASONRY_GAP;
  }

  return columns;
}
```

要求：

- 分配算法必须使用当前 `pinWidth` 计算高度。
- `asset.id` 继续作为 key。
- 不要按 index 给图片卡片做 key。

## 默认 4 列校准

默认客户端宽度下必须展示 4 列。

如果接入公式后默认窗口不是 4 列，不要改公式，应该校准默认基准宽度 `DEFAULT_TILE_WIDTH`。

校准方式：

1. 启动客户端默认窗口。
2. 测量灵感采集瀑布流容器实际宽度 `defaultContainerWidth`。
3. 用下面公式反推默认图片宽度：

```ts
const DEFAULT_VISIBLE_COLUMNS = 4;
const DEFAULT_TILE_WIDTH = Math.floor(
  (defaultContainerWidth - MASONRY_GAP * (DEFAULT_VISIBLE_COLUMNS - 1)) /
    DEFAULT_VISIBLE_COLUMNS
);
```

例如默认容器宽度约 1038、gap 16：

```text
(1038 - 16 * 3) / 4 = 247.5
```

此时默认图片宽度可以设置在 236 到 248 之间，视觉上都会保持 4 列。若希望默认刚好贴近截图，就使用实际测量值。

## 手动缩放滑块的行为

当前页面顶部有图片缩放滑块。它应该控制 `basePinWidth`，而不是直接控制最终宽度。

也就是说：

```ts
basePinWidth = tileWidth;
metrics = getStepFillMasonryMetrics(containerWidth, basePinWidth, gap);
```

用户拖动滑块后：

- 缩小滑块：`basePinWidth` 变小，阈值变小，同样容器下会显示更多列。
- 放大滑块：`basePinWidth` 变大，阈值变大，同样容器下会显示更少列。
- 在任意滑块值下，仍然保持“先填满，够下一列时切列并缩回基准宽度”的逻辑。

## 回归测试建议

建议给 `getStepFillMasonryMetrics` 写单元测试，避免第四次改坏。

测试示例：

```ts
describe("getStepFillMasonryMetrics", () => {
  const gap = 16;
  const base = 236;

  it("keeps 4 columns and expands pins before the 5-column threshold", () => {
    expect(getStepFillMasonryMetrics(1038, base, gap)).toEqual({
      columnCount: 4,
      pinWidth: 247.5
    });

    const beforeFive = getStepFillMasonryMetrics(1243, base, gap);
    expect(beforeFive.columnCount).toBe(4);
    expect(beforeFive.pinWidth).toBeCloseTo(298.75);
  });

  it("switches to 5 columns exactly when 5 default pins fit", () => {
    expect(getStepFillMasonryMetrics(1244, base, gap)).toEqual({
      columnCount: 5,
      pinWidth: 236
    });
  });

  it("switches to 6 columns exactly when 6 default pins fit", () => {
    expect(getStepFillMasonryMetrics(1496, base, gap)).toEqual({
      columnCount: 6,
      pinWidth: 236
    });
  });
});
```

如果测试环境浮点比较严格，使用 `toBeCloseTo`。

## 验收标准

必须逐项验证：

1. 默认客户端宽度下，灵感采集瀑布流展示 4 列。
2. 慢慢横向拉宽客户端，4 列图片会一起变宽，并且左右两边没有明显空白。
3. 宽度达到 5 张默认图片可容纳阈值时，瀑布流切换到 5 列，图片宽度回到默认大小附近。
4. 继续拉宽客户端，5 列图片一起变宽。
5. 宽度达到 6 张默认图片可容纳阈值时，瀑布流切换到 6 列，图片宽度回到默认大小附近。
6. 缩小客户端时，逻辑反向成立：6 列变宽区间回退到 5 列，再回退到 4 列。
7. 打开右侧图片详情栏后，瀑布流容器变窄，列数和图片宽度应立即按同一公式重算。
8. 顶部搜索框在窄屏变成 icon 时，不应遮挡或影响瀑布流宽度计算。
9. 图片比例保持正确，不能被横向或纵向拉变形。
10. resize 过程中没有闪烁、抖动、列数来回跳。

## 禁止方案

不要使用以下方案：

```css
grid-template-columns: repeat(auto-fit, minmax(236px, 1fr));
```

原因：这个方案接近但不可控，容易在默认窗口不是 4 列，或者在阈值边界处表现和用户预期不一致。

不要继续使用：

```ts
Math.round((containerWidth + gap) / (preferredTileWidth + gap))
```

原因：`round` 会提前切列，导致还没真正容纳下一列默认图时就变成更多列。

不要继续使用：

```ts
previousColumnCount
MAX_TILE_WIDTH
while (pinWidth > MAX_TILE_WIDTH) columnCount += 1
```

原因：这会让列数切换依赖最大宽度，而不是依赖“下一列默认图片是否能放下”，正是当前多次没改好的核心原因。

## 实施步骤

1. 新增 `src/components/inspiration/masonry-layout.ts`，实现 `getStepFillMasonryMetrics`。
2. 在 `InspirationMasonryGrid.tsx` 中删除 `MasonryLayoutSnapshot`、`previousColumnCount` 和旧的 `getFillMasonryMetrics`。
3. 使用 `ResizeObserver + requestAnimationFrame` 只维护 `containerWidth`。
4. 使用 `useMemo` 从 `containerWidth + tileWidth` 推导 `metrics`。
5. 使用 `metrics.columnCount + metrics.pinWidth` 分配瀑布流列。
6. 确认渲染容器没有 `max-width`、`justify-center` 或会导致左右留白的样式。
7. 校准 `DEFAULT_TILE_WIDTH`，保证默认客户端宽度下是 4 列。
8. 增加 helper 单元测试。
9. 启动应用，手动拖拽客户端宽度验证 4 -> 5 -> 6 列的切换过程。
10. 在打开和关闭右侧详情栏时重复验证布局。

## 最终效果描述

修复后，用户看到的行为应该是：

```text
默认窗口：4 列
拉宽一点：仍然 4 列，图片变宽，填满窗口
再拉宽到能放 5 张默认图：切换成 5 列，图片缩回默认大小
继续拉宽：仍然 5 列，图片变宽
再拉宽到能放 6 张默认图：切换成 6 列，图片缩回默认大小
```

这才是本次瀑布流修改的唯一正确方向。
