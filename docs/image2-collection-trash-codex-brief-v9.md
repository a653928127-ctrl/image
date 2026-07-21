# Image2 采集回收站页面开发文档 v9

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只开发“采集回收站”页面：基础瀑布流展示 + 图片右键恢复。不要把灵感采集页的搜索、筛选、详情侧栏、标签编辑等复杂功能带进来。

## 一、本阶段目标

左侧侧边栏「最近删除」下面的「采集回收站」点击后进入一个独立页面。

页面只需要：

- 展示已删除的采集图片。
- 使用基础瀑布流布局。
- 图片右键后展示菜单。
- 右键菜单里只展示一个操作：`恢复`。
- 点击恢复后，把图片从采集回收站移回原来的采集文件夹。

本阶段不要实现：

- 搜索框。
- 颜色搜索。
- 标签排序。
- 时间排序。
- 图片详情右侧栏。
- 批量选择。
- 永久删除。
- 清空回收站。
- 二次确认弹窗。

## 二、入口与路由

### 2.1 侧边栏入口

入口位置参考原型图：

- 左侧侧边栏中有一级栏目：`最近删除`
- `最近删除` 展开后有：
  - `项目回收站`
  - `采集回收站`

点击 `采集回收站` 后，主内容区域切换到采集回收站页面。

如果项目当前 `最近删除` 默认是收起状态，不需要改变默认规则；只要用户展开后可以点击 `采集回收站` 即可。

### 2.2 路由建议

在 `src/app/routes.ts` 中新增 route：

```ts
export type AppRoute =
  | "new-project"
  | "all-projects"
  | "prompt-library"
  | "inspiration"
  | "settings"
  | "canvas"
  | "collection-trash";
```

如果项目当前没有 `canvas` 路由，以现有实际类型为准，只新增：

```ts
"collection-trash"
```

侧边栏点击 `采集回收站` 时：

```ts
setActiveRoute("collection-trash");
```

当前 route 为 `collection-trash` 时，侧边栏中 `采集回收站` 显示选中态。

## 三、页面布局

建议新增组件：

- `src/components/trash/CollectionTrashPage.tsx`
- `src/components/trash/CollectionTrashMasonry.tsx`
- `src/components/trash/CollectionTrashImageCard.tsx`

页面结构：

```tsx
<CollectionTrashPage>
  <PageHeader title="采集回收站" />
  <CollectionTrashMasonry />
</CollectionTrashPage>
```

视觉要求：

- 左侧继续使用现有 App sidebar。
- 主内容区为白底或当前应用默认背景。
- 顶部只保留页面标题 `采集回收站`，可以在右侧展示数量，例如 `共 981 张`，但不要加入筛选工具。
- 瀑布流从标题下方开始。
- 图片卡片保持圆角，视觉和灵感采集页图片卡片一致。
- 不需要展示图片标题、标签、来源链接。
- 不需要右侧详情面板。

## 四、瀑布流要求

采集回收站只需要基础瀑布流，可以复用现有灵感采集瀑布流组件的轻量版本。

要求：

- 展示图片本身。
- 保持图片原始比例。
- 图片之间有稳定间距。
- 页面滚动时不卡顿。
- 窗口宽度变化时能基本适配，不需要本阶段继续深挖 Pinterest 级别的宽度填充算法。

如果现有项目已有 masonry 组件，优先复用，并通过 props 关闭以下能力：

- 关闭选中详情。
- 关闭工具栏。
- 关闭搜索。
- 关闭标签筛选。
- 关闭图片拖拽进生成项目。

如果没有可复用组件，可先实现一个简单 CSS columns 版本：

```tsx
<div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
  {items.map((item) => (
    <div key={item.id} className="mb-4 break-inside-avoid">
      <CollectionTrashImageCard item={item} />
    </div>
  ))}
</div>
```

图片元素：

```tsx
<img
  src={item.url}
  alt={item.alt || ""}
  className="block w-full rounded-lg object-cover"
  loading="lazy"
/>
```

## 五、数据结构

优先复用现有灵感采集图片数据类型。如果需要扩展，建议字段如下：

```ts
export type InspirationAssetStatus = "active" | "trashed";

export type InspirationAsset = {
  id: string;
  url: string;
  width: number;
  height: number;
  folderId: string | null;
  previousFolderId?: string | null;
  status: InspirationAssetStatus;
  deletedAt?: string;
  createdAt: string;
  sourceUrl?: string;
  tags?: string[];
  aiPrompt?: string;
};
```

采集回收站只展示：

```ts
asset.status === "trashed"
```

排序建议：

- 默认按 `deletedAt` 倒序。
- 最近删除的图片排在最前。

恢复时：

- `status` 改回 `"active"`。
- `folderId` 恢复为 `previousFolderId`。
- 如果 `previousFolderId` 不存在，则恢复到 `总采集`。
- 清空或保留 `deletedAt` 均可；推荐清空 `deletedAt`，避免再次误判为回收站图片。

## 六、右键恢复交互

### 6.1 右键菜单

使用 shadcn/ui 的 `ContextMenu`，不要自己手写全局 `contextmenu` 监听，除非项目没有 shadcn context menu 组件。

建议组件结构：

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>
    <button className="block w-full cursor-default overflow-hidden rounded-lg text-left">
      <img src={item.url} alt={item.alt || ""} />
    </button>
  </ContextMenuTrigger>

  <ContextMenuContent>
    <ContextMenuItem onSelect={() => onRestore(item.id)}>
      <RotateCcw className="mr-2 size-4" />
      恢复
    </ContextMenuItem>
  </ContextMenuContent>
</ContextMenu>
```

如果项目中还没有 `ContextMenu` 组件：

- 使用 shadcn/ui 添加或按项目已有组件方式创建。
- 图标优先使用 `lucide-react` 的 `RotateCcw`。

### 6.2 恢复逻辑

右键菜单里只展示 `恢复`。

点击 `恢复` 后：

1. 调用恢复方法。
2. 图片从当前瀑布流中移除。
3. 左侧 `采集回收站` 数量减 1。
4. 原文件夹数量加 1。
5. 展示轻量 toast：`已恢复到 {文件夹名}`。
6. 不跳转页面，用户仍停留在采集回收站。

如果恢复失败：

- 图片不要从列表移除。
- 展示错误 toast：`恢复失败，请稍后重试`。

## 七、状态与数据更新建议

如果当前项目数据在 `App.tsx` 中集中维护，可以新增：

```ts
function handleRestoreCollectedAsset(assetId: string) {
  setAssets((currentAssets) =>
    currentAssets.map((asset) => {
      if (asset.id !== assetId) {
        return asset;
      }

      return {
        ...asset,
        status: "active",
        folderId: asset.previousFolderId ?? DEFAULT_COLLECTION_FOLDER_ID,
        previousFolderId: null,
        deletedAt: undefined,
      };
    }),
  );
}
```

如果项目已经有 Tauri command wrapper，则恢复应该通过 wrapper：

```ts
export type RestoreCollectedAssetRequest = {
  assetId: string;
};

export type RestoreCollectedAssetResponse = {
  ok: boolean;
  restoredFolderId: string;
};

export async function restoreCollectedAsset(
  request: RestoreCollectedAssetRequest,
): Promise<RestoreCollectedAssetResponse>;
```

React 组件里不要直接散落 Tauri `invoke`，统一从 service/wrapper 调用。

## 八、性能要求

按 `vercel-react-best-practices` 执行：

- 回收站列表由 render 阶段根据 assets 派生，不要用 effect 同步一份重复列表。
- 过滤回收站图片时，如果数据量很大，可以在父层用 `useMemo`，依赖保持为明确的原始状态。
- 恢复图片使用函数式 `setState`，避免旧闭包覆盖新状态。
- 右键菜单不要为每张图创建复杂内联逻辑；恢复 handler 可以传 `asset.id`。
- 图片使用 `loading="lazy"`。
- 长列表可加 `content-visibility: auto` 或复用现有虚拟化/懒渲染策略，但本阶段不强制新增依赖。
- 不要为了这个页面新增大型 masonry 依赖；优先复用现有组件或 CSS columns。

## 九、空状态

如果采集回收站没有图片，展示简单空状态即可：

标题：`采集回收站为空`

说明：`删除的采集图片会暂存在这里。`

不要展示复杂引导按钮。

## 十、验收标准

完成后逐项检查：

1. 点击左侧 `最近删除 > 采集回收站` 可以进入页面。
2. 页面标题显示 `采集回收站`。
3. 页面只展示基础瀑布流，没有搜索、筛选、详情侧栏。
4. 瀑布流只展示 `status === "trashed"` 的采集图片。
5. 右键任意图片会出现菜单。
6. 菜单里只有 `恢复` 一个业务操作。
7. 点击 `恢复` 后，该图片从采集回收站消失。
8. 图片恢复到原来的文件夹；如果没有原文件夹，则恢复到 `总采集`。
9. 恢复后仍停留在采集回收站页面。
10. 恢复失败时图片不消失，并展示错误提示。
11. 左侧 `采集回收站` 数量能随恢复减少。
12. 窗口宽度变化时，瀑布流没有明显溢出或遮挡。

## 十一、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉验证：

- 启动本地开发服务。
- 进入 `采集回收站`。
- 确认基础瀑布流展示正常。
- 右键图片并点击恢复。
- 确认图片从回收站移除，且不会跳转到其他页面。
