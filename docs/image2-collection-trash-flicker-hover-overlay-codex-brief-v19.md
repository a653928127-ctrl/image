# Image2 采集回收站闪烁问题与图片 Hover 浅蒙层修复文档 v19

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只处理采集回收站页面：修复瀑布流图片时不时一闪一闪的问题，并给图片增加鼠标 hover 浅蒙层反馈。

## 一、当前问题

用户反馈：

1. 采集回收站页面时不时会出现一闪一闪的 bug。
2. 鼠标滑动到回收站图片上时，希望有一个很浅的蒙层，让用户感知当前 hover 到了哪张图。

当前相关文件：

- `src/components/trash/CollectionTrashPage.tsx`
- `src/components/trash/CollectionTrashMasonry.tsx`
- `src/components/trash/CollectionTrashImageCard.tsx`
- `src/components/ui/context-menu.tsx`
- `src/app/App.tsx`

## 二、现有代码观察

当前回收站瀑布流：

```tsx
<div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
  {assets.map((asset) => (
    <div key={asset.id} className="mb-4 break-inside-avoid">
      <CollectionTrashImageCard asset={asset} onRestore={onRestore} />
    </div>
  ))}
</div>
```

当前图片卡片：

```tsx
<div className="relative content-visibility-auto">
  <ContextMenu>
    <ContextMenuTrigger asChild>
      <button className="block w-full cursor-default overflow-hidden rounded-[18px] bg-zinc-100 text-left transition hover:brightness-[0.98] ...">
        <img
          src={asset.thumbnailUrl ?? asset.imageUrl}
          alt={asset.title}
          className="block w-full object-cover"
          loading="lazy"
          draggable={false}
        />
      </button>
    </ContextMenuTrigger>
    ...
  </ContextMenu>
</div>
```

## 三、闪烁高概率根因

### 3.1 图片没有预留高度

当前图片是：

```tsx
className="block w-full object-cover"
```

但没有：

- `width`
- `height`
- `aspect-ratio`
- 固定占位容器

在 CSS columns 布局里，图片加载前高度未知，加载后高度突然变化，会导致 column 重新排版。滚动时 lazy image 不断进入/离开视口，也可能造成重排，看起来就是闪烁。

### 3.2 CSS columns 对动态高度敏感

CSS columns 布局本身会根据元素高度自动分栏。只要某张图片高度从 0 变成真实高度，或者 content-visibility 恢复渲染，浏览器可能重新计算整列布局。

这种重排在图片多、滚动快、图片 lazy load 时尤其明显。

### 3.3 `content-visibility-auto` 可能导致闪烁

当前外层有：

```tsx
className="relative content-visibility-auto"
```

如果没有稳定的 `contain-intrinsic-size`，浏览器可能在元素进入视口前使用估计尺寸，进入视口后切换到真实尺寸，造成布局跳动或闪烁。

本页面图片数量不多，暂时不应该使用 `content-visibility-auto`，除非给出可靠 intrinsic size。

### 3.4 hover brightness 可能造成视觉闪动

当前 hover 用：

```tsx
hover:brightness-[0.98]
```

这不会导致布局变化，但在图片加载/重排时会叠加成“闪一下”的视觉感。建议改成稳定 overlay，不直接改变图片 filter。

## 四、本阶段修复目标

修复后需要做到：

1. 回收站瀑布流图片加载时不再明显跳动或闪烁。
2. 滚动页面时图片不会反复一闪一闪。
3. 鼠标 hover 到图片时显示很浅的蒙层。
4. hover 蒙层不改变布局，不影响右键菜单。
5. 图片右键恢复功能保持可用。
6. 图片展示比例与回收站原图比例一致。

## 五、推荐修复方案

### 5.1 给每张图片增加稳定 aspect-ratio 容器

使用 `asset.width` 和 `asset.height` 计算比例，先撑开空间，再加载图片。

在 `CollectionTrashImageCard.tsx` 中：

```tsx
const aspectRatio =
  asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1;
```

卡片结构改成：

```tsx
<button
  type="button"
  className="group relative block w-full cursor-default overflow-hidden rounded-[18px] bg-zinc-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
  title={asset.title}
  aria-label="打开采集图片操作菜单"
>
  <div
    className="relative w-full overflow-hidden rounded-[18px]"
    style={{ aspectRatio }}
  >
    <img
      src={asset.thumbnailUrl ?? asset.imageUrl}
      alt={asset.title}
      className="absolute inset-0 h-full w-full object-cover"
      loading="lazy"
      decoding="async"
      draggable={false}
    />
    <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-150 group-hover:bg-black/[0.06]" />
  </div>
</button>
```

重点：

- 外层先用 `aspectRatio` 撑开稳定高度。
- 图片绝对定位填充容器。
- hover 用 overlay，不用 filter。
- overlay `pointer-events-none`，不影响右键。

### 5.2 移除 `content-visibility-auto`

把：

```tsx
<div className="relative content-visibility-auto">
```

改成：

```tsx
<div className="relative">
```

理由：

- 当前数量不大，性能收益不明显。
- 它可能造成视口进出时闪烁。
- 如果未来图片非常多，再考虑用虚拟列表或稳定 intrinsic size。

### 5.3 保留 CSS columns 但稳定高度

可以继续使用 CSS columns：

```tsx
<div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
```

但每个 item 必须有稳定高度，避免图片加载后撑开。

item 外层建议：

```tsx
<div key={asset.id} className="mb-4 break-inside-avoid">
  ...
</div>
```

不需要在 hover 时加 border 或改变 margin/padding，否则会触发布局变化。

## 六、Hover 浅蒙层要求

### 6.1 视觉要求

鼠标滑到图片上：

- 出现非常浅的黑色蒙层。
- 透明度建议 `0.04` 到 `0.08`。
- 不要太重，不要像选中态。
- 不出现文字或按钮。
- 不影响右键恢复菜单。

推荐：

```tsx
<div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-150 group-hover:bg-black/[0.06]" />
```

### 6.2 不要使用这些方式

不要：

- `hover:scale-*`，会影响 layout 或视觉跳动。
- `hover:border-*`，如果没有预留 border，会改变尺寸。
- `hover:brightness-*`，在当前闪烁问题里容易混淆视觉反馈。
- hover 时显示复杂按钮。

## 七、右键恢复不能被破坏

当前已使用 shadcn/ui ContextMenu：

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>
    ...
  </ContextMenuTrigger>
  <ContextMenuContent>
    <ContextMenuItem onSelect={() => onRestore(asset.id)}>
      恢复
    </ContextMenuItem>
  </ContextMenuContent>
</ContextMenu>
```

修复时必须保持：

- 右键图片仍弹出菜单。
- 菜单仍只有 `恢复`。
- hover overlay 不拦截鼠标事件。
- `ContextMenuTrigger asChild` 仍包住可交互元素。

## 八、图片加载失败处理

建议补充失败状态，避免坏图反复加载造成闪烁：

```tsx
const [imageFailed, setImageFailed] = useState(false);
```

失败时展示稳定占位：

```tsx
{imageFailed ? (
  <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 text-zinc-400">
    <Image className="h-6 w-6" aria-hidden="true" />
  </div>
) : (
  <img
    src={asset.thumbnailUrl ?? asset.imageUrl}
    alt={asset.title}
    className="absolute inset-0 h-full w-full object-cover"
    loading="lazy"
    decoding="async"
    draggable={false}
    onError={() => setImageFailed(true)}
  />
)}
```

注意：

- 失败占位仍在同一个 aspect-ratio 容器里。
- 不改变卡片高度。

## 九、排序和数据稳定性检查

闪烁也可能来自数据每次 render 重新排序或 key 不稳定。需要检查 `App.tsx` 中 `trashedCollectionAssets`：

当前应类似：

```ts
const trashedCollectionAssets = useMemo(
  () =>
    inspirationAssets
      .filter((asset) => asset.status === "trashed")
      .sort((a, b) => ...),
  [inspirationAssets]
);
```

要求：

- `key` 必须使用稳定的 `asset.id`。
- 不要在 render 中给 asset 生成新 id。
- 排序必须稳定。
- 使用不可变排序，不要原地 sort 原数组。

推荐：

```ts
const trashedCollectionAssets = useMemo(
  () =>
    inspirationAssets
      .filter((asset) => asset.status === "trashed")
      .toSorted((a, b) =>
        (b.deletedAt ?? b.updatedAt).localeCompare(a.deletedAt ?? a.updatedAt)
      ),
  [inspirationAssets]
);
```

如果环境不支持 `toSorted`：

```ts
const trashedCollectionAssets = useMemo(
  () =>
    [...inspirationAssets]
      .filter((asset) => asset.status === "trashed")
      .sort((a, b) =>
        (b.deletedAt ?? b.updatedAt).localeCompare(a.deletedAt ?? a.updatedAt)
      ),
  [inspirationAssets]
);
```

不要：

```ts
inspirationAssets.sort(...)
```

## 十、可能需要的组件改造

### 10.1 `CollectionTrashImageCard.tsx`

必须改：

- 加 aspect-ratio 容器。
- 移除 `content-visibility-auto`。
- 移除 `hover:brightness-[0.98]`。
- 添加 hover 浅蒙层。
- 可选添加图片失败占位。
- 保持右键恢复菜单。

### 10.2 `CollectionTrashMasonry.tsx`

可保留 CSS columns，但确认：

- item key 为 `asset.id`。
- 不要在 map 时改变 asset 数据。
- 不要给 item hover 加会影响布局的 class。

### 10.3 `CollectionTrashPage.tsx`

检查：

- 页面滚动容器保持稳定。
- 顶部计数不要因 hover 变化。
- 不要在 hover 时触发 state update。

## 十一、验收标准

必须全部通过：

1. 进入采集回收站后，图片不会持续一闪一闪。
2. 滚动采集回收站时，图片不会反复闪烁。
3. 图片加载完成前，卡片已经有稳定占位高度。
4. 图片加载完成后，瀑布流不发生大幅跳动。
5. 鼠标 hover 到图片时，出现很浅的蒙层。
6. 鼠标移出图片时，蒙层消失。
7. hover 蒙层不改变卡片尺寸。
8. hover 蒙层不影响右键菜单。
9. 右键图片仍展示 `恢复`。
10. 点击 `恢复` 后图片从回收站移除。
11. 图片加载失败时展示稳定占位，不反复闪烁。
12. 多次进入/退出采集回收站，布局稳定。

## 十二、建议验证场景

使用当前回收站 12 张图验证：

1. 进入采集回收站后停留 10 秒，观察是否闪烁。
2. 上下滚动页面，观察是否闪烁。
3. 鼠标快速滑过多张图片，看浅蒙层是否流畅。
4. 右键任意图片，确认恢复菜单出现。
5. 恢复一张图片，确认列表更新后不闪烁。
6. 切换到其他页面再回来，确认回收站布局稳定。

## 十三、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉验证：

- 启动本地开发服务。
- 打开采集回收站。
- 录屏或观察 10 秒。
- hover 多张图片。
- 右键恢复一张图片。

## 十四、实现注意事项

- 不要用 hover filter 修感知，改用 overlay。
- 不要 hover 时改变 border/margin/padding。
- 不要保留没有 intrinsic size 的 `content-visibility-auto`。
- 不要删除右键恢复功能。
- 不要把回收站改成灵感采集详情页，本阶段只做基础瀑布流稳定和 hover 反馈。
- 不要新增大型 masonry 依赖。
