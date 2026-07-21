# Image2 灵感采集标签管理开发文档 v32

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中完成灵感采集标签筛选弹窗的标签管理功能：去掉右上角“收起/展开”文案和折叠逻辑，改为“新增标签”和“删除标签”两个 icon，并把标签新增、删除、计数、筛选和持久化一次接稳。

## 一、用户反馈

截图中箭头指向的是灵感采集顶部工具栏里的标签筛选弹窗。当前弹窗右上角是 `收起` 文案，点击后会折叠标签列表。用户希望：

1. 去掉 `收起/展开` 文案。
2. 去掉标签弹窗的折叠功能。
3. 该位置改成两个 icon：
   - 新增标签 icon。
   - 删除标签 icon。
4. 新增“标签管理”能力，而不是只换 UI。

## 二、本阶段目标

1. 标签筛选弹窗右上角不再出现 `收起`、`展开` 文案。
2. 标签列表在弹窗打开时始终展示，不再支持折叠隐藏。
3. 右上角新增两个图标按钮：
   - `Plus`：新增标签。
   - `Trash2`：删除标签。
4. 新增标签后，即使该标签暂时没有绑定任何素材，也要显示在标签列表中，计数为 `0`，刷新后仍存在。
5. 删除标签时，要从标签目录和所有素材的 `asset.tags` 中同步移除，并从当前筛选条件 `selectedTagIds` 中移除。
6. 当前已有素材详情中的手动加标签能力不能被破坏；从素材详情新增的标签也应进入标签目录。
7. 标签数量排序、标签名称排序、筛选、多选标签逻辑继续正常。
8. 交互保持产品化：图标按钮有 hover、active、disabled、aria-label、title，不用大段说明文案占空间。

## 三、当前代码定位

相关文件：

```text
src/app/App.tsx
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationDetailPanel.tsx
src/components/inspiration/InspirationTagEditor.tsx
src/components/inspiration/inspiration-utils.ts
src/features/inspiration/types.ts
src/lib/inspiration/inspiration-storage.ts
```

当前已观察到的实现：

- `InspirationTagFilter.tsx` 中存在：
  - `collapsed: boolean`
  - `onToggleCollapsed`
  - 右上角文本按钮 `{collapsed ? "展开" : "收起"}`
  - `collapsed ? null : <div>标签列表</div>`
- `InspirationToolbar.tsx` 继续向 `InspirationTagFilter` 传递：
  - `tagPanelCollapsed`
  - `onTagPanelCollapsedChange`
- `InspirationLibraryPage.tsx` 中存在：
  - `const [tagPanelCollapsed, setTagPanelCollapsed] = useState(false);`
  - `const availableTags = useMemo(() => getAvailableTags(assets), [assets]);`
- `getAvailableTags(assets)` 只从素材已有 `asset.tags` 派生标签，因此“新增一个还没有绑定素材的标签”目前没有地方存储，刷新或重新计算后会消失。

## 四、核心设计：增加可持久化标签目录

这次不要只在 UI 层硬塞一个临时数组。必须新增一个“标签目录”数据源，让标签管理成为真实功能。

### 4.1 新增类型

文件：

```text
src/features/inspiration/types.ts
```

新增：

```ts
export type InspirationManagedTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
};
```

说明：

- `InspirationTag` 继续作为素材上的标签结构使用。
- `InspirationManagedTag` 是全局标签目录，用来记录用户创建的空标签、从素材反推出来的标签，以及后续可扩展的 AI 自动标签。
- `deletedAt` 用于软删除，避免旧数据迁移或后续恢复能力没有空间。

### 4.2 新增本地存储

文件：

```text
src/lib/inspiration/inspiration-storage.ts
```

新增 storage key：

```ts
const INSPIRATION_TAGS_STORAGE_KEY = "image2.inspiration.tags.v1";
```

新增 envelope：

```ts
type StoredInspirationTagsEnvelope = {
  schemaVersion: typeof STORAGE_SCHEMA_VERSION;
  tags: InspirationManagedTag[];
};
```

新增方法：

```ts
export function loadStoredInspirationTags(
  fallbackTags: InspirationManagedTag[]
) {
  // 与 loadStoredInspirationAssets 风格一致：
  // 1. 不可用 localStorage 则返回 fallbackTags
  // 2. schemaVersion 不匹配则返回 fallbackTags
  // 3. 只保留结构合法的 tag
}

export function saveStoredInspirationTags(tags: InspirationManagedTag[]) {
  // 与 saveStoredInspirationAssets 风格一致
}
```

新增校验：

```ts
function isStoredInspirationManagedTag(
  value: unknown
): value is InspirationManagedTag {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<InspirationManagedTag>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.label === "string" &&
    (candidate.source === "ai" || candidate.source === "user") &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}
```

## 五、从现有素材初始化标签目录

为了兼容已有数据，首次进入时要从 `assets` 里的标签反推目录。

文件：

```text
src/components/inspiration/inspiration-utils.ts
```

新增：

```ts
export function deriveManagedTagsFromAssets(
  assets: InspirationAsset[]
): InspirationManagedTag[] {
  const tagById = new Map<string, InspirationManagedTag>();
  const now = new Date().toISOString();

  for (const asset of assets) {
    for (const tag of asset.tags) {
      if (tagById.has(tag.id)) {
        continue;
      }

      tagById.set(tag.id, {
        id: tag.id,
        label: tag.label,
        source: tag.source,
        createdAt: asset.capturedAt || now,
        updatedAt: asset.updatedAt || now
      });
    }
  }

  return Array.from(tagById.values());
}
```

在 `App.tsx` 初始化：

```ts
const initialAssets = loadStoredInspirationAssets(inspirationAssets);

const [assets, setAssets] = useState<InspirationAsset[]>(initialAssets);
const [managedTags, setManagedTags] = useState<InspirationManagedTag[]>(() =>
  loadStoredInspirationTags(deriveManagedTagsFromAssets(initialAssets))
);
```

注意：

- 如果不想在组件外创建 `initialAssets` 变量，可以保留 lazy initializer，但要避免重复读取 localStorage。
- 按 `client-localstorage-schema` 和项目现有风格，localStorage 读取应集中在初始化，不要在 render 中反复读取。

保存：

```ts
useEffect(() => {
  saveStoredInspirationTags(managedTags);
}, [managedTags]);
```

## 六、改造 availableTags 派生逻辑

当前 `getAvailableTags(assets)` 只统计素材上的标签。需要改成合并标签目录和素材计数。

文件：

```text
src/components/inspiration/inspiration-utils.ts
```

建议新增公共类型：

```ts
export type AvailableInspirationTag = {
  id: string;
  label: string;
  count: number;
  source: "ai" | "user";
};
```

改造：

```ts
export function getAvailableTags(
  assets: InspirationAsset[],
  managedTags: InspirationManagedTag[]
): AvailableInspirationTag[] {
  const tagMap = new Map<string, AvailableInspirationTag>();

  for (const tag of managedTags) {
    if (tag.deletedAt) {
      continue;
    }

    tagMap.set(tag.id, {
      id: tag.id,
      label: tag.label,
      source: tag.source,
      count: 0
    });
  }

  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }

    for (const tag of asset.tags) {
      const existing = tagMap.get(tag.id);
      if (existing) {
        existing.count += 1;
        continue;
      }

      tagMap.set(tag.id, {
        id: tag.id,
        label: tag.label,
        source: tag.source,
        count: 1
      });
    }
  }

  return Array.from(tagMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "zh-Hans-CN")
  );
}
```

在 `InspirationLibraryPage.tsx` 中：

```ts
const availableTags = useMemo(
  () => getAvailableTags(assets, managedTags),
  [assets, managedTags]
);
```

## 七、App 层数据流

文件：

```text
src/app/App.tsx
```

### 7.1 新增 state 和 props

新增：

```ts
const [managedTags, setManagedTags] = useState<InspirationManagedTag[]>(...);
```

传给 `InspirationLibraryPage`：

```tsx
<InspirationLibraryPage
  assets={assets}
  folders={folders}
  managedTags={managedTags}
  activeFolderId={activeFolderId}
  onAssetsChange={setAssets}
  onManagedTagsChange={setManagedTags}
  ...
/>
```

### 7.2 导入浏览器采集素材时同步标签目录

`importPendingBrowserCaptures` 里新增素材后，应把新素材带来的标签合并进 `managedTags`。

建议写一个工具函数：

```ts
export function mergeManagedTagsFromAssets(
  currentTags: InspirationManagedTag[],
  assets: InspirationAsset[]
): InspirationManagedTag[] {
  // 使用 Map，已有 id 不重复添加
}
```

导入后：

```ts
setManagedTags((currentTags) =>
  mergeManagedTagsFromAssets(currentTags, uniqueAssets)
);
```

这样浏览器采集或未来本地导入带入的标签不会漏到目录外。

## 八、InspirationLibraryPage 改造

文件：

```text
src/components/inspiration/InspirationLibraryPage.tsx
```

### 8.1 Props

新增：

```ts
managedTags: InspirationManagedTag[];
onManagedTagsChange: Dispatch<SetStateAction<InspirationManagedTag[]>>;
```

删除：

```ts
const [tagPanelCollapsed, setTagPanelCollapsed] = useState(false);
```

删除传入 toolbar 的：

```tsx
tagPanelCollapsed={tagPanelCollapsed}
onTagPanelCollapsedChange={setTagPanelCollapsed}
```

### 8.2 新增标签 handler

```ts
function handleCreateManagedTag(label: string) {
  const normalizedLabel = normalizeTagLabel(label);
  if (!normalizedLabel) {
    return { ok: false, message: "请输入标签名称。" };
  }

  const duplicate = managedTags.some(
    (tag) =>
      !tag.deletedAt &&
      tag.label.trim().toLowerCase() === normalizedLabel.toLowerCase()
  );

  if (duplicate) {
    return { ok: false, message: "标签已存在。" };
  }

  const now = new Date().toISOString();
  const tagId = createUserTagId(normalizedLabel, now);

  onManagedTagsChange((currentTags) => [
    ...currentTags,
    {
      id: tagId,
      label: normalizedLabel,
      source: "user",
      createdAt: now,
      updatedAt: now
    }
  ]);

  setActionMessage("标签已新增。");
  return { ok: true };
}
```

`normalizeTagLabel` 和 `createUserTagId` 不要放在组件函数内部，放在文件底部或 `inspiration-utils.ts`，避免每次 render 重新定义。

建议规则：

- 去掉首尾空格。
- 连续空白压成一个空格。
- 最长 20 个字符。
- 不允许空字符串。

### 8.3 删除标签 handler

```ts
function handleDeleteManagedTag(tagId: string) {
  const now = new Date().toISOString();
  const targetTag = availableTags.find((tag) => tag.id === tagId);
  if (!targetTag) {
    return;
  }

  onManagedTagsChange((currentTags) =>
    currentTags.map((tag) =>
      tag.id === tagId
        ? { ...tag, deletedAt: now, updatedAt: now }
        : tag
    )
  );

  onAssetsChange((currentAssets) =>
    currentAssets.map((asset) => {
      if (!asset.tags.some((tag) => tag.id === tagId)) {
        return asset;
      }

      return {
        ...asset,
        tags: asset.tags.filter((tag) => tag.id !== tagId),
        updatedAt: now
      };
    })
  );

  setFilters((current) => ({
    ...current,
    selectedTagIds: current.selectedTagIds.filter((id) => id !== tagId)
  }));

  setActionMessage(`已删除标签「${targetTag.label}」。`);
}
```

说明：

- 删除是全局删除，不是只从当前筛选里取消。
- 需要同时移除素材上的标签，否则 `getAvailableTags` 会再次从素材中把它统计回来。
- 如果用户正在用该标签筛选，删除后必须从 `selectedTagIds` 移除，避免页面进入空筛选状态。

### 8.4 素材详情加标签时同步目录

当前 `handleAddTag(assetId, label)` 只改当前素材。需要同步 `managedTags`：

```ts
function handleAddTag(assetId: string, label: string) {
  const normalizedLabel = normalizeTagLabel(label);
  if (!normalizedLabel) {
    return;
  }

  const now = new Date().toISOString();
  const existingTag = managedTags.find(
    (tag) =>
      !tag.deletedAt &&
      tag.label.trim().toLowerCase() === normalizedLabel.toLowerCase()
  );
  const tagId = existingTag?.id ?? createUserTagId(normalizedLabel, now);

  if (!existingTag) {
    onManagedTagsChange((currentTags) => [
      ...currentTags,
      {
        id: tagId,
        label: normalizedLabel,
        source: "user",
        createdAt: now,
        updatedAt: now
      }
    ]);
  }

  onAssetsChange((currentAssets) =>
    currentAssets.map((asset) => {
      if (asset.id !== assetId) {
        return asset;
      }

      if (asset.tags.some((tag) => tag.id === tagId)) {
        return asset;
      }

      return {
        ...asset,
        tags: [
          ...asset.tags,
          { id: tagId, label: normalizedLabel, source: "user" }
        ],
        updatedAt: now
      };
    })
  );
}
```

## 九、InspirationToolbar 改造

文件：

```text
src/components/inspiration/InspirationToolbar.tsx
```

删除 props：

```ts
tagPanelCollapsed: boolean;
onTagPanelCollapsedChange: (collapsed: boolean) => void;
```

新增 props：

```ts
onCreateTag: (label: string) => { ok: boolean; message?: string };
onDeleteTag: (tagId: string) => void;
```

传入 `InspirationTagFilter`：

```tsx
<InspirationTagFilter
  rootRef={tagRootRef}
  tags={availableTags}
  selectedTagIds={filters.selectedTagIds}
  sortMode={filters.sortMode}
  open={openPanel === "tag"}
  onToggleOpen={() =>
    onOpenPanelChange(openPanel === "tag" ? null : "tag")
  }
  onCreateTag={onCreateTag}
  onDeleteTag={onDeleteTag}
  onToggleTag={onToggleTag}
  onSortModeChange={onSortModeChange}
/>
```

保持 `useOutsideInteraction` 逻辑不变：点击弹窗外仍关闭当前 panel。

## 十、InspirationTagFilter UI 和交互

文件：

```text
src/components/inspiration/InspirationTagFilter.tsx
```

### 10.1 import

从 lucide 引入：

```ts
import { Check, Plus, Tags, Trash2, X } from "lucide-react";
```

如果项目已有同类 icon 习惯，可保持 lucide 直接 import，避免宽泛 barrel 之外的额外依赖。

### 10.2 Props

删除：

```ts
collapsed: boolean;
onToggleCollapsed: () => void;
```

新增：

```ts
onCreateTag: (label: string) => { ok: boolean; message?: string };
onDeleteTag: (tagId: string) => void;
```

### 10.3 本地 UI state

在组件里新增：

```ts
type TagFilterMode = "browse" | "create" | "delete";

const [mode, setMode] = useState<TagFilterMode>("browse");
const [draftLabel, setDraftLabel] = useState("");
const [errorMessage, setErrorMessage] = useState("");
```

注意：

- 不要在 `InspirationTagFilter` 内部再定义子组件。
- `selectedSet` 可以保留 render 期派生，不需要 effect。
- 表单提交逻辑放事件处理函数里，不要用 effect 监听 `draftLabel`。

### 10.4 弹窗头部

把原来的 `收起/展开` 按钮替换为图标组：

```tsx
<div className="mb-3 flex items-center justify-between">
  <span className="text-sm font-medium text-zinc-950">标签筛选</span>
  <div className="flex items-center gap-1">
    <button
      type="button"
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950",
        mode === "create" ? "bg-zinc-950 text-white hover:bg-zinc-950 hover:text-white" : undefined
      )}
      onClick={() => {
        setMode((current) => (current === "create" ? "browse" : "create"));
        setErrorMessage("");
      }}
      aria-label="新增标签"
      title="新增标签"
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
    </button>
    <button
      type="button"
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950",
        mode === "delete" ? "bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700" : undefined
      )}
      onClick={() => {
        setMode((current) => (current === "delete" ? "browse" : "delete"));
        setErrorMessage("");
      }}
      aria-label="删除标签"
      title="删除标签"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
</div>
```

### 10.5 新增标签表单

点击 `Plus` 后，在排序按钮下方或上方出现紧凑输入框：

```tsx
{mode === "create" ? (
  <form
    className="mb-3 flex items-center gap-2"
    onSubmit={(event) => {
      event.preventDefault();
      const result = onCreateTag(draftLabel);
      if (!result.ok) {
        setErrorMessage(result.message ?? "新增失败。");
        return;
      }

      setDraftLabel("");
      setErrorMessage("");
      setMode("browse");
    }}
  >
    <input
      value={draftLabel}
      onChange={(event) => {
        setDraftLabel(event.target.value);
        setErrorMessage("");
      }}
      className="h-9 min-w-0 flex-1 rounded-full border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-950"
      placeholder="标签名称"
      maxLength={20}
      autoFocus
    />
    <button type="submit" className="...">
      <Check className="h-4 w-4" aria-hidden="true" />
    </button>
    <button
      type="button"
      className="..."
      onClick={() => {
        setDraftLabel("");
        setErrorMessage("");
        setMode("browse");
      }}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  </form>
) : null}
```

错误文案保持短：

```tsx
{errorMessage ? (
  <p className="mb-2 text-xs text-red-500">{errorMessage}</p>
) : null}
```

### 10.6 删除标签模式

删除模式下，标签 chip 的点击行为变为删除，而不是筛选：

```tsx
function handleTagClick(tagId: string) {
  if (mode === "delete") {
    onDeleteTag(tagId);
    return;
  }

  onToggleTag(tagId);
}
```

标签 chip 样式：

```tsx
className={cn(
  "inline-flex items-center rounded-full border px-3 py-1.5 text-sm transition-colors",
  mode === "delete"
    ? "border-red-100 bg-red-50 text-red-600 hover:border-red-200 hover:bg-red-100"
    : selectedSet.has(tag.id)
      ? "border-zinc-950 bg-zinc-950 text-white"
      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100"
)}
```

删除模式下可以在 chip 内显示一个小 `X` 或 `Trash2`：

```tsx
{mode === "delete" ? (
  <X className="ml-1 h-3 w-3" aria-hidden="true" />
) : (
  <span className="ml-1 text-xs opacity-60">{tag.count}</span>
)}
```

是否需要二次确认：

- P0 推荐加 `window.confirm` 或项目已有确认弹窗，避免误删。
- 如果使用 `window.confirm`，确认逻辑放在 `handleDeleteManagedTag` 中：

```ts
if (!window.confirm(`确定删除标签「${targetTag.label}」吗？`)) {
  return;
}
```

后续可替换为 shadcn Dialog。本版本重点是功能稳，不要为了弹窗样式引入复杂状态。

### 10.7 键盘交互

- `Enter`：在新增输入框中提交。
- `Escape`：
  - 如果 `mode !== "browse"`，先退出 create/delete 模式。
  - 如果已经是 browse，由上层现有逻辑关闭 panel。

实现时注意不要和 `InspirationLibraryPage` 的全局 Escape 冲突。更简单的做法：

- 输入框 `onKeyDown` 中只处理 `Escape` 退出 create 模式，并 `event.stopPropagation()`。
- 删除模式下可不额外监听 Escape，用户可再点一次删除 icon 退出。

## 十一、标签排序与筛选规则

当前 UI 有两个切换按钮：

- `标签数量`
- `标签名称`

继续沿用 `filters.sortMode`：

- `tag_count_desc`：标签列表按 `count` 降序，`count` 相同按中文名称升序。
- `tag_name_asc`：标签列表按中文名称升序。

注意这里有两个“排序”含义：

1. 瀑布流素材排序当前也复用了 `sortMode`。
2. 标签弹窗内部标签排序也可以复用这个字段。

为了降低改动，本版本可以继续复用 `sortMode`。但 `InspirationTagFilter` 内部展示 tags 前要按当前 mode 排序：

```ts
const displayedTags = useMemo(() => {
  if (sortMode === "tag_count_desc") {
    return [...tags].sort(
      (a, b) =>
        b.count - a.count || a.label.localeCompare(b.label, "zh-Hans-CN")
    );
  }

  return [...tags].sort((a, b) =>
    a.label.localeCompare(b.label, "zh-Hans-CN")
  );
}, [sortMode, tags]);
```

如果标签数量不大，也可以直接 render 期排序；但考虑后续素材多、标签多，`useMemo` 在这里是合理的，因为它避免每次输入框变更都重新排序整个标签列表。

## 十二、边界情况

必须处理：

1. 标签名为空：不新增，提示 `请输入标签名称。`
2. 标签名重复：不新增，提示 `标签已存在。`
3. 标签名过长：限制 20 字符。
4. 删除 0 素材标签：只从标签目录移除。
5. 删除 N 素材标签：同时从所有素材中移除该标签。
6. 删除当前正在筛选的标签：自动取消该标签筛选。
7. 删除后没有任何标签：弹窗内显示空状态，不要报错。
8. 被删除的标签不应在刷新后重新出现，除非用户后来又在素材详情中重新添加同名标签。
9. 采集新素材时如果带来新标签，应自动进入标签目录。
10. 回收站素材上的标签不参与计数。

## 十三、样式要求

保持当前产品风格：

- 弹窗仍然是白底、细边框、圆角、轻投影。
- 图标按钮尺寸建议 `h-8 w-8`，不要用大按钮挤占弹窗。
- `新增标签` 和 `删除标签` 使用 icon，不显示文字按钮。
- icon 必须有 `aria-label` 和 `title`。
- 删除模式使用克制红色状态，例如 `text-red-600 bg-red-50`。
- 新增模式使用黑色 active 状态，与当前 `标签数量` active pill 保持一致。
- 不要新增装饰性渐变、图形背景、说明卡片。

## 十四、React 实现要求

按项目规范和 `vercel-react-best-practices`：

1. 不要在父组件函数体里定义子组件。
2. 标签列表、选中集合、可展示标签可以在 render/useMemo 中派生，不要用 effect 同步派生 state。
3. 状态更新依赖旧值时使用函数式更新。
4. 本地存储读取只在初始化做，不要 render 期间读 localStorage。
5. 删除/新增这种由用户点击触发的逻辑放事件处理函数，不要放 effect。
6. 标签查重、标签合并用 `Map` 或 `Set`，不要对大数组反复嵌套扫描。
7. 不新增依赖；继续使用已有 `lucide-react`、Tailwind 和项目 `cn` helper。

## 十五、建议实现顺序

1. 在 `types.ts` 新增 `InspirationManagedTag` 类型。
2. 在 `inspiration-storage.ts` 新增标签目录 load/save。
3. 在 `inspiration-utils.ts` 新增：
   - `AvailableInspirationTag`
   - `deriveManagedTagsFromAssets`
   - `mergeManagedTagsFromAssets`
   - `normalizeTagLabel`
   - `createUserTagId`
   - 改造 `getAvailableTags(assets, managedTags)`
4. 在 `App.tsx` 新增 `managedTags` state、持久化 effect、导入素材时同步标签目录。
5. 在 `InspirationLibraryPage.tsx` 删除 `tagPanelCollapsed`，接入 `managedTags`、新增/删除标签 handler。
6. 在 `InspirationToolbar.tsx` 删除折叠 props，新增 `onCreateTag`、`onDeleteTag`。
7. 在 `InspirationTagFilter.tsx` 删除折叠 UI，新增 icon 管理区、新增表单、删除模式。
8. 回归素材详情 `InspirationTagEditor` 加标签/删标签流程，确保目录和素材同步。
9. 运行类型检查和 lint。
10. 本地打开灵感采集页面，手动验证新增、删除、筛选、刷新后保留。

## 十六、验收清单

### 16.1 UI 验收

- 打开灵感采集页。
- 点击顶部标签 icon，弹出标签筛选弹窗。
- 弹窗标题右侧不再显示 `收起` 或 `展开`。
- 标题右侧显示新增标签 icon 和删除标签 icon。
- 标签列表始终可见。
- 点击弹窗外任意区域，弹窗关闭。

### 16.2 新增标签验收

- 点击新增标签 icon，出现紧凑输入框。
- 输入 `材质参考` 并提交。
- 标签列表中出现 `材质参考 0`。
- 刷新应用后，该标签仍存在。
- 再次新增 `材质参考`，提示已存在，不产生重复标签。

### 16.3 删除标签验收

- 点击删除标签 icon，进入删除模式。
- 点击某个标签后，确认删除。
- 被删除标签从弹窗中消失。
- 如果有素材绑定该标签，素材详情中也不再出现该标签。
- 如果该标签之前处于筛选选中状态，删除后筛选条件自动移除，不出现空白死状态。
- 刷新应用后，该标签不会回来。

### 16.4 素材详情联动验收

- 选中某个素材，在详情面板添加新标签。
- 新标签出现在素材详情中。
- 关闭详情，打开标签筛选弹窗，新标签出现在标签列表中，数量为 `1`。
- 从详情面板移除该标签，只影响当前素材；如果该标签仍存在标签目录，数量变为 `0`，不自动删除目录。

### 16.5 采集/导入兼容验收

- 浏览器插件或本地导入新增素材后，如果素材带有 tags，新标签进入标签目录。
- 回收站素材不参与标签计数。
- 删除素材后，相关标签计数下降。

## 十七、建议运行命令

先确认项目包管理器。当前 `package.json` 有以下脚本：

```bash
npm run typecheck
npm run lint
npm run build
```

建议最小验证：

```bash
npm run typecheck
npm run lint
```

如果改动影响构建或 Tauri 边界，再运行：

```bash
npm run build
```

视觉验证建议：

```bash
npm run dev
```

然后打开灵感采集页，逐项走验收清单。

## 十八、完成后的交付说明模板

完成后给用户的说明建议包含：

```text
已完成灵感采集标签管理：

- 去掉了标签弹窗右上角的“收起/展开”文案和折叠逻辑。
- 改为新增标签、删除标签两个 icon 操作。
- 新增标签会写入标签目录，0 素材标签也能保留。
- 删除标签会同步从所有素材和当前筛选条件中移除。
- 素材详情手动添加标签也会同步进入标签目录。

验证：已运行 npm run typecheck / npm run lint。
```

