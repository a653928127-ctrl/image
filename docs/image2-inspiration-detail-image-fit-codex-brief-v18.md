# Image2 灵感采集详情图按原图比例展示修复文档 v18

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只修复「灵感采集」右侧图片详情栏顶部预览图的展示逻辑：预览图必须按原图比例完整展示，不允许裁切，也不允许用色块填充上下或左右空白。

## 一、当前问题

灵感采集页面中，点击瀑布流图片后，右侧详情栏顶部会展示该图片预览。目前有两个明显问题：

1. 长图在详情栏里会被截掉一部分。
   - 图一中，瀑布流里被选中的长图是竖向道路图。
   - 右侧详情栏顶部预览区域只展示了部分内容，底部被截断。

2. 短图在详情栏里上下会出现色块填充。
   - 图二中，选中的是较矮的横图。
   - 右侧详情栏顶部预览区域上下出现了粉色/渐变色块。
   - 这不是用户想要的效果。

正确效果应该是：

- 图片在详情栏中按自身宽高比完整展示。
- 图片有多高，详情图区域就按比例显示到多高。
- 不裁切图片。
- 不用色块补齐空白。
- 不强行塞进固定高度框。

## 二、现有代码根因

当前重点文件：

```text
src/components/inspiration/InspirationDetailPanel.tsx
```

当前预览图大致实现：

```tsx
<div
  className="flex max-h-[300px] min-h-[220px] items-center justify-center overflow-hidden rounded-xl bg-zinc-200"
  style={{
    background: `linear-gradient(135deg, ${asset.dominantColors[0]}, ${asset.dominantColors[1] ?? "#e5e7eb"})`
  }}
>
  <img
    src={asset.imageUrl}
    alt={asset.title}
    className="h-full w-full object-contain"
  />
</div>
```

问题来自：

- `min-h-[220px]`：短图被强制放进至少 220px 高的容器，导致上下露出背景色块。
- `max-h-[300px]`：长图最多只能显示 300px 高，导致不能按原图真实比例展示。
- `overflow-hidden`：如果实际图片展示高度超过容器，内容会被截掉。
- 渐变背景：当图片没有填满容器时，会露出色块。
- `h-full w-full object-contain`：图片被迫适配固定容器，而不是由图片比例决定容器高度。

## 三、本阶段目标

修复后需要做到：

1. 详情栏顶部图片按原图宽高比展示。
2. 图片完整可见，不裁切。
3. 长图可以比 300px 更高，不被强行截断。
4. 短图不会出现上下色块。
5. 预览图区域背景不再使用 dominant color 渐变填充。
6. 图片宽度适配右侧详情栏宽度。
7. 图片高度根据 `asset.width / asset.height` 自动计算。
8. 图片区域保持圆角，不影响下方来源链接卡片。

## 四、推荐实现方案

### 4.1 用 aspect-ratio 控制图片容器

右侧详情栏宽度固定约 320px，内部 padding 为 16px。图片容器可用 `aspectRatio` 按原图比例撑开。

推荐：

```tsx
const imageAspectRatio =
  asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1;
```

预览区域：

```tsx
<div className="shrink-0 px-4 pt-5">
  <div
    className="overflow-hidden rounded-xl bg-white"
    style={{ aspectRatio: imageAspectRatio }}
  >
    {imageFailed ? (
      <div className="flex h-full w-full items-center justify-center bg-zinc-100">
        <Image className="h-8 w-8 text-zinc-500" aria-hidden="true" />
      </div>
    ) : (
      <img
        src={asset.imageUrl}
        alt={asset.title}
        className="block h-full w-full object-contain"
        onError={() => setFailedImageAssetId(asset.id)}
      />
    )}
  </div>
</div>
```

说明：

- 容器宽度由详情栏宽度决定。
- 容器高度由 `aspectRatio` 决定。
- `object-contain` 不再遇到多余固定高度，因此不会露出色块。
- 不使用 dominant color 背景。

### 4.2 更直接的 img 自然比例方案

也可以不用容器 aspect ratio，直接让图片自然决定高度：

```tsx
<div className="shrink-0 px-4 pt-5">
  {imageFailed ? (
    <div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-zinc-100">
      <Image className="h-8 w-8 text-zinc-500" aria-hidden="true" />
    </div>
  ) : (
    <img
      src={asset.imageUrl}
      alt={asset.title}
      className="block w-full rounded-xl object-contain"
      onError={() => setFailedImageAssetId(asset.id)}
    />
  )}
</div>
```

此方案最简单：

- `img width: 100%`
- 高度由浏览器按图片自身比例计算。
- 不裁切。
- 不填色块。

但如果图片还没加载时没有稳定尺寸，可能会有轻微布局跳动。因为项目数据已有 `asset.width` 和 `asset.height`，更推荐 4.1 的 `aspect-ratio` 方案。

## 五、高度限制策略

### 5.1 不要恢复固定 max-height

本次修复重点就是不要再写：

```tsx
max-h-[300px]
min-h-[220px]
h-[固定值]
```

这些会重新引入裁切或色块填充。

### 5.2 如果超长图过高怎么办

如果遇到特别长的图，例如高度是宽度的 4-8 倍，右侧详情栏可以自然变长，并让整个详情内容区域滚动。

要求：

- 图片仍完整展示。
- 右侧详情栏已有滚动区域时，页面可以滚动看到下方来源、提示词、标签、文件夹和按钮。
- 不要为了让按钮露出来裁切图片。

底部按钮如果当前是固定底部，可以继续固定；中间详情区域滚动即可。

如果产品后续想给超长图做「点击放大查看」，那是后续功能，不在本阶段用裁切替代。

## 六、样式要求

图片预览区域：

- 宽度：填满详情栏内容宽度。
- 高度：由原图比例决定。
- 圆角：保持 `rounded-xl`。
- 背景：默认白色或透明，不要 dominant color 渐变。
- 图片：完整显示，不裁切。

不允许：

- `object-cover`
- 固定高度后 `object-contain`
- dominant color gradient 填充空白
- `overflow-hidden` 搭配固定 max height 截断图片

允许：

- `overflow-hidden` 只用于圆角裁边，但不能造成图片内容裁切。也就是说容器比例必须与图片比例一致。

## 七、数据兜底

`InspirationAsset` 已有：

```ts
width: number;
height: number;
```

使用时要做兜底：

```ts
function getImageAspectRatio(asset: InspirationAsset) {
  if (asset.width > 0 && asset.height > 0) {
    return asset.width / asset.height;
  }

  const metadataWidth = asset.capturedMetadata?.image.naturalWidth;
  const metadataHeight = asset.capturedMetadata?.image.naturalHeight;
  if (metadataWidth && metadataHeight && metadataWidth > 0 && metadataHeight > 0) {
    return metadataWidth / metadataHeight;
  }

  return 1;
}
```

注意：

- 不要用 `dominantColors` 来决定容器背景。
- 不要因为图片尺寸缺失就给一个 220px 固定高度。
- 尺寸缺失时可以用 `aspectRatio: 1` 做临时占位，图片加载后仍以 `img` 自身完整显示。

## 八、组件改造建议

建议把预览图提成小组件，避免详情面板越来越长：

```text
src/components/inspiration/InspirationDetailImagePreview.tsx
```

Props：

```ts
type InspirationDetailImagePreviewProps = {
  asset: InspirationAsset;
  failed: boolean;
  onError: () => void;
};
```

职责：

- 计算 aspect ratio。
- 渲染图片预览。
- 处理加载失败占位。

`InspirationDetailPanel.tsx` 中只保留：

```tsx
<InspirationDetailImagePreview
  asset={asset}
  failed={imageFailed}
  onError={() => setFailedImageAssetId(asset.id)}
/>
```

也可以直接在原文件里改，但如果逻辑变长，推荐拆组件。

## 九、滚动区域处理

当前结构类似：

```tsx
<aside className="flex h-full w-[320px] shrink-0 flex-col ...">
  <div className="shrink-0 px-4 pt-5">图片</div>
  <div className="min-h-0 flex-1 overflow-y-auto ...">详情内容</div>
  <div className="shrink-0 ...">按钮</div>
</aside>
```

如果图片很高，可能导致中间详情区域高度被压得太小。

本阶段建议保持：

- 图片顶部区域仍是 `shrink-0`。
- 详情内容区域继续滚动。
- 底部按钮固定底部。

如果特别长图导致详情内容几乎不可见，可将图片和详情内容放入同一个滚动区域，底部按钮仍固定：

```tsx
<aside className="flex h-full w-[320px] shrink-0 flex-col ...">
  <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-5">
    <InspirationDetailImagePreview />
    <SourceCard />
    <PromptCard />
    ...
  </div>
  <ActionFooter />
</aside>
```

推荐这个结构，因为长图完整展示时，用户可以在一个滚动区域里从图片滚到详情，不会把下方内容挤没。

## 十、验收标准

必须全部通过：

1. 点击长图后，右侧详情栏顶部完整显示长图。
2. 长图底部不被截断。
3. 点击短横图后，右侧详情栏顶部不出现上下色块。
4. 短横图按自身比例展示，图片区域高度自然变小。
5. 详情预览图不使用 dominant color 渐变背景。
6. 图片没有 `object-cover` 裁切。
7. 图片圆角仍然正常。
8. 来源链接卡片紧跟图片下方，不被图片遮挡。
9. 提示词、标签、文件夹、加入生成、下载按钮仍能正常使用。
10. 图片加载失败时显示简洁占位，不影响详情面板布局。
11. 不同宽高比图片切换选择时，详情栏图片高度能同步变化。
12. 右侧面板滚动正常，不出现内容被永久挤出无法访问。

## 十一、建议验证场景

准备或使用现有素材：

- 竖向长图：道路、海报、长截图。
- 横向短图：人物横图、产品 banner。
- 接近正方形图。
- 图片尺寸缺失的兜底数据。
- 图片加载失败的 URL。

逐项验证：

1. 在灵感采集瀑布流中点击竖向长图。
2. 看详情栏是否完整显示。
3. 点击横向短图。
4. 看详情栏是否没有上下色块。
5. 连续切换不同图片，确认布局不闪烁、不残留上一张图高度。

## 十二、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉验证：

- 启动本地开发服务。
- 进入灵感采集。
- 点击图一那类竖向长图。
- 点击图二那类横向短图。
- 截图对比确认没有裁切和色块填充。

## 十三、实现注意事项

- 不要把瀑布流卡片展示逻辑也一起改，本阶段只改右侧详情栏。
- 不要为了“看起来统一”固定详情图高度。
- 不要用渐变背景填充短图空白。
- 不要把图片改成 `object-cover`。
- 不要让按钮区被长图永久挤出不可见。
- 如果拆新组件，保持 props 简单，不要新增不必要状态。
