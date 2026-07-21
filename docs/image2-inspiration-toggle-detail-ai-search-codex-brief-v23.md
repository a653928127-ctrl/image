# Image2 灵感采集详情切换与 AI 语义搜索开发文档 v23

## 目标

一次性修复灵感采集中的两个关键体验问题：

1. 图片点击后展示右侧详情；再次点击同一张图片时，应关闭详情面板。
2. 灵感采集搜索必须升级为更便捷的 AI 搜索。用户搜索“人物”时，应检索出图片中有人物的素材，而不是只根据标题、标签、提示词做普通文本匹配。

这次重点是让搜索真正理解图片内容，至少要具备“视觉内容召回”的能力。标签可以作为辅助，但不能作为唯一依据。

## 必须参考

本项目是 React + Tauri + shadcn/ui + Tailwind CSS。修改 React 代码时必须参考：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

重点遵守：

- 用户点击、搜索提交这类交互逻辑放在事件处理函数中。
- 能从 state 推导的结果使用 `useMemo`，不要用 effect 再同步一份重复状态。
- 搜索输入使用 `useDeferredValue` 或 debounce，避免输入时卡顿。
- 搜索请求要避免竞态，旧请求返回时不能覆盖新查询结果。
- 不要在组件内定义子组件。
- 对重复查找使用 `Map`、`Set`。

## 当前相关文件

重点检查和修改：

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/inspiration-utils.ts
src/features/inspiration/types.ts
src/lib/tauri/commands.ts
src/app/mock-data.ts
src/app/App.tsx
```

当前普通文本搜索逻辑在：

```text
src/components/inspiration/inspiration-utils.ts
getVisibleInspirationAssets(...)
```

当前代码会把搜索词匹配到这些字段：

```ts
[
  asset.title,
  asset.sourceSite,
  asset.sourceTitle,
  asset.aiPromptTitle,
  asset.aiPrompt,
  ...asset.aiPromptKeywords,
  ...asset.tags.map((tag) => tag.label)
]
```

这只能算文本搜索，不是 AI 搜索。比如图片里有人，但标题、标签、prompt 没写“人物”，搜“人物”就搜不到。

## 一、再次点击同一图片关闭详情

### 当前问题

当前 `InspirationLibraryPage` 中 `InspirationMasonryGrid` 使用：

```tsx
onSelectAsset={setSelectedAssetId}
```

所以点击任意图片都会把 `selectedAssetId` 设置为这张图。再次点击同一张图时，还是设置同一个 id，不会关闭详情。

### 正确行为

交互规则：

- 未选中任何图片时，点击图片，打开详情。
- 已选中图片 A 时，再次点击图片 A，关闭详情。
- 已选中图片 A 时，点击图片 B，切换详情到图片 B。
- 按 Escape 仍然关闭详情。
- 点击空白区域如果已有逻辑关闭详情，则保留。

### 修改方案

在 `src/components/inspiration/InspirationLibraryPage.tsx` 中新增：

```ts
function handleSelectAsset(assetId: string) {
  setSelectedAssetId((currentAssetId) =>
    currentAssetId === assetId ? null : assetId
  );
}
```

然后替换：

```tsx
onSelectAsset={setSelectedAssetId}
```

为：

```tsx
onSelectAsset={handleSelectAsset}
```

不要在 `InspirationMasonryItem` 里处理“是否同一张图”，这个状态属于列表页。

### 选中样式

关闭详情时：

- 右侧详情面板消失。
- 瀑布流中的黑色选中描边消失。
- `gridSelectedAssetId` 应自动变为 `null`。

当前代码里：

```ts
const gridSelectedAssetId =
  selectedAsset && visibleAssets.some((asset) => asset.id === selectedAsset.id)
    ? selectedAsset.id
    : null;
```

这段可以保留。

## 二、AI 搜索产品目标

搜索框 placeholder 仍可显示：

```text
AI搜索、以图搜图
```

但实际能力要升级：

用户输入：

```text
人物
```

应召回：

- 图片中有真实人物的照片。
- 图片中有插画人物、卡通人物、人物轮廓。
- 图片中有人脸、身体、手、人物群像。
- 即使标题、标签、AI 提示词里没有“人物”，也应该能搜出来。

用户输入：

```text
黄色海报
```

应召回：

- 主色为黄色的海报。
- 包含版式、标题、宣传图的素材。

用户输入：

```text
网页设计
```

应召回：

- UI 页面截图。
- Landing page、网页排版、网站 hero、卡片布局等设计参考。

这说明搜索应结合：

- 图片视觉描述。
- 物体/场景类别。
- OCR 文本。
- AI 标签。
- embedding 相似度。
- 传统标题/prompt/标签文本。

## 三、数据模型扩展

在 `src/features/inspiration/types.ts` 中给 `InspirationAsset` 增加 AI 搜索相关字段。

建议新增：

```ts
export type InspirationVisualObject = {
  label: string;
  confidence: number;
};

export type InspirationVisualSearchMetadata = {
  caption: string;
  objects: InspirationVisualObject[];
  sceneLabels: string[];
  ocrText: string;
  semanticKeywords: string[];
  embedding?: number[];
  indexedAt?: string;
  indexVersion: number;
};
```

然后扩展：

```ts
export type InspirationAsset = {
  // existing...
  visualSearch?: InspirationVisualSearchMetadata;
  embeddingStatus: "none" | "pending" | "ready" | "failed";
};
```

字段含义：

- `caption`：AI 对图片的自然语言描述，例如“黄色背景的 Mailchimp 插画海报，人物搬运信封”。
- `objects`：视觉对象，例如 `person`、`face`、`shoe`、`building`、`phone`。
- `sceneLabels`：场景类别，例如 `poster`、`ui design`、`brand illustration`。
- `ocrText`：图片里的文字。
- `semanticKeywords`：中英文关键词，例如 `人物`、`插画人物`、`黄色海报`、`品牌插画`。
- `embedding`：可选向量，用于真正语义搜索。
- `indexVersion`：用于未来重建索引。

## 四、采集入库时生成 AI 索引

浏览器采集、本地上传、剪贴板粘贴、生成图片入库时，都要进入 AI 索引流程。

### 推荐流程

1. 图片先保存到灵感库，`embeddingStatus: "pending"`。
2. 后台异步生成视觉索引。
3. 成功后更新：

```ts
embeddingStatus: "ready",
visualSearch: {
  caption,
  objects,
  sceneLabels,
  ocrText,
  semanticKeywords,
  embedding,
  indexedAt,
  indexVersion: 1
}
```

4. 失败则：

```ts
embeddingStatus: "failed"
```

并保留普通文本搜索可用。

### Tauri command 建议

在 `src/lib/tauri/commands.ts` 中扩展：

```ts
export type SearchInspirationByTextRequest = {
  query: string;
  folderId?: string;
  selectedColor?: string;
  selectedTagIds?: string[];
  capturedAfter?: string;
  capturedBefore?: string;
  limit?: number;
};

export type InspirationSearchResult = {
  assetId: string;
  score: number;
  reason: "embedding" | "vision_label" | "ocr" | "metadata" | "tag";
};

export function searchInspirationByText(request: SearchInspirationByTextRequest) {
  return invokeCommand<InspirationSearchResult[]>("search_inspiration_by_text", {
    request
  });
}
```

新增索引命令：

```ts
export type IndexInspirationAssetRequest = {
  assetId: string;
};

export function indexInspirationAsset(request: IndexInspirationAssetRequest) {
  return invokeCommand<InspirationAsset>("index_inspiration_asset", {
    request
  });
}
```

如果当前后端还没接真实模型，前端先用 mock 视觉字段和本地语义规则模拟，但接口形状要按正式能力设计。

## 五、搜索实现方案

### 不要继续只用 `getVisibleInspirationAssets`

`getVisibleInspirationAssets` 可以保留基础过滤能力，但搜索 query 不应只在这里做普通 `includes`。

建议拆成两层：

```ts
const filteredAssets = useMemo(
  () => getFilteredInspirationAssets(assets, activeFilters),
  [assets, activeFilters]
);

const visibleAssets = useMemo(
  () =>
    applyInspirationSearchResults({
      assets: filteredAssets,
      query: deferredQuery,
      searchResults,
      searchStatus
    }),
  [filteredAssets, deferredQuery, searchResults, searchStatus]
);
```

其中：

- `getFilteredInspirationAssets` 只处理文件夹、颜色、标签、时间。
- AI 搜索结果负责排序和召回。

### 前端状态

在 `InspirationLibraryPage` 中新增：

```ts
type AiSearchStatus = "idle" | "searching" | "ready" | "fallback" | "error";

const [aiSearchStatus, setAiSearchStatus] = useState<AiSearchStatus>("idle");
const [aiSearchResults, setAiSearchResults] = useState<InspirationSearchResult[]>([]);
const searchRequestIdRef = useRef(0);
```

搜索触发：

```ts
useEffect(() => {
  const query = deferredQuery.trim();
  if (!query) {
    setAiSearchStatus("idle");
    setAiSearchResults([]);
    return;
  }

  const requestId = searchRequestIdRef.current + 1;
  searchRequestIdRef.current = requestId;
  setAiSearchStatus("searching");

  const timeoutId = window.setTimeout(() => {
    void searchInspirationByText({
      query,
      folderId: activeFolderId,
      selectedColor: activeFilters.selectedColor,
      selectedTagIds: activeFilters.selectedTagIds,
      capturedAfter: activeFilters.capturedAfter,
      capturedBefore: activeFilters.capturedBefore,
      limit: 200
    }).then((result) => {
      if (searchRequestIdRef.current !== requestId) {
        return;
      }

      if (result.ok) {
        setAiSearchResults(result.data);
        setAiSearchStatus("ready");
        return;
      }

      setAiSearchResults([]);
      setAiSearchStatus("fallback");
    });
  }, 220);

  return () => window.clearTimeout(timeoutId);
}, [
  deferredQuery,
  activeFolderId,
  activeFilters.selectedColor,
  activeFilters.selectedTagIds,
  activeFilters.capturedAfter,
  activeFilters.capturedBefore
]);
```

注意：

- 用 request id 避免旧请求覆盖新请求。
- debounce 约 200ms 到 300ms。
- 失败时进入 fallback，不要让搜索完全不可用。

### 本地 fallback 也要比普通标签更聪明

如果后端 AI 搜索不可用，前端 fallback 不能只匹配标签。至少要匹配：

```ts
asset.visualSearch?.caption
asset.visualSearch?.objects[].label
asset.visualSearch?.sceneLabels
asset.visualSearch?.ocrText
asset.visualSearch?.semanticKeywords
asset.aiPrompt
asset.aiPromptKeywords
asset.tags
asset.title
```

还要增加常见中文同义词映射。

新增：

```text
src/components/inspiration/inspiration-ai-search.ts
```

示例：

```ts
const querySynonyms: Record<string, string[]> = {
  人物: ["人物", "人像", "人", "人脸", "脸", "身体", "手", "person", "people", "human", "face", "portrait", "character"],
  海报: ["海报", "poster", "campaign", "宣传图", "版式"],
  网页: ["网页", "网站", "website", "landing page", "web design", "页面"],
  UI: ["ui", "界面", "app", "dashboard", "mobile screen", "web app"],
  字体: ["字体", "排版", "typography", "lettering", "type"],
  包装: ["包装", "package", "packaging", "label"],
  建筑: ["建筑", "building", "architecture"],
  鞋: ["鞋", "shoe", "sneaker"]
};

export function getExpandedSearchTerms(query: string) {
  const normalized = query.trim().toLowerCase();
  return new Set([normalized, ...(querySynonyms[normalized] ?? [])]);
}
```

本地评分：

```ts
export function scoreAssetForAiQuery(asset: InspirationAsset, query: string) {
  const terms = getExpandedSearchTerms(query);
  const fields = [
    asset.visualSearch?.caption,
    asset.visualSearch?.ocrText,
    ...(asset.visualSearch?.sceneLabels ?? []),
    ...(asset.visualSearch?.semanticKeywords ?? []),
    ...(asset.visualSearch?.objects.map((object) => object.label) ?? []),
    asset.aiPrompt,
    ...asset.aiPromptKeywords,
    ...asset.tags.map((tag) => tag.label),
    asset.title
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  let score = 0;
  for (const term of terms) {
    if (fields.includes(term.toLowerCase())) {
      score += 1;
    }
  }

  return score;
}
```

排序时：

- AI 搜索结果得分高的排前。
- fallback 本地得分高的排前。
- 分数相同按 `capturedAt` 新到旧。

### 重要要求

搜索“人物”必须主要依赖 `visualSearch.objects`、`visualSearch.caption`、`semanticKeywords`，不是依赖用户手动标签。

## 六、mock 数据也要补齐视觉索引

当前 `src/app/mock-data.ts` 中有大量 `inspirationAssets`。需要给至少 20 条 mock 数据补充 `visualSearch`，用于本地开发验证。

示例：

```ts
{
  title: "Mailchimp yellow website launch poster",
  visualSearch: {
    caption: "黄色背景的 Mailchimp 品牌插画海报，一个插画人物抱着信封盒子，包含英文标题文字。",
    objects: [
      { label: "person", confidence: 0.92 },
      { label: "character", confidence: 0.88 },
      { label: "poster", confidence: 0.9 },
      { label: "text", confidence: 0.95 }
    ],
    sceneLabels: ["brand illustration", "poster", "yellow poster"],
    ocrText: "10 steps to successfully launching your website",
    semanticKeywords: ["人物", "插画人物", "黄色海报", "品牌插画", "网站启动", "英文排版"],
    indexVersion: 1,
    indexedAt: new Date().toISOString()
  },
  embeddingStatus: "ready"
}
```

再给包含真人、头像、手、建筑、鞋、UI 页面、网页设计、包装设计等图片分别补充对应视觉索引。

这样在没有后端真实 AI 搜索时，也能验证：

- 搜“人物”能出现人物图。
- 搜“鞋”能出现鞋图。
- 搜“网页设计”能出现网页/UI 图。
- 搜“黄色海报”能出现黄色海报。

## 七、搜索 UI 状态

`InspirationSearchBox` 可以保留现有样式，但需要补充状态反馈。

建议在 `InspirationToolbar` 或列表区域展示轻量状态：

- 搜索中：`正在用 AI 检索素材...`
- fallback：`AI 搜索暂不可用，已使用本地视觉索引。`
- 无结果：`没有找到相关素材，可尝试人物、海报、UI、包装等关键词。`

不要做大弹窗，不要打断用户。

搜索框行为：

- 输入后自动搜索。
- 回车只确认/收起输入焦点，不要换行。
- 清空输入后恢复当前文件夹默认列表。
- 切换文件夹后，对当前 query 重新搜索当前文件夹范围。

## 八、以图搜图保持独立

当前 `searchMode: "image"` 用于以图搜图，不要和文本 AI 搜索混成一个状态。

建议类型扩展：

```ts
export type InspirationSearchMode = "ai_text" | "image";
```

如果为了兼容暂时保留 `"text"`：

```ts
export type InspirationSearchMode = "text" | "ai_text" | "image";
```

但用户输入普通文字时，应走 AI text search，而不是传统 text includes。

## 九、Tauri 后端 AI 搜索要求

如果后端可以实现真实 AI 搜索，推荐流程：

1. 采集图片入库后，后台调用视觉模型生成 caption、objects、ocr、semanticKeywords。
2. 用多模态 embedding 模型生成图片 embedding。
3. 用户输入 query 后，生成文本 embedding。
4. 在本地向量索引中做 cosine similarity。
5. 结合 metadata/filter 做 rerank。

返回：

```ts
[
  { assetId: "asset-1", score: 0.92, reason: "embedding" },
  { assetId: "asset-2", score: 0.86, reason: "vision_label" }
]
```

安全与合规：

- 用户图片送去 AI 分析前要遵守用户协议和隐私设置。
- 如果用户关闭 AI 分析，仍可使用本地文本 fallback。
- 记录必要日志：搜索 query、结果数量、失败错误码，不要记录敏感图片内容到明文日志。

## 十、验收标准

### 点击详情

必须验证：

1. 点击图片 A，右侧详情打开。
2. 再次点击图片 A，右侧详情关闭。
3. 点击图片 A 后再点击图片 B，右侧详情切换为图片 B。
4. 详情关闭后，图片选中描边消失。
5. 按 Escape 仍然关闭详情。

### AI 搜索

必须验证：

1. 搜索“人物”，能展示包含真人、插画人物、人物轮廓或人脸的图片。
2. 搜索“人物”时，即使这些图片标签里没有“人物”，只要视觉索引说明有人，也能搜出来。
3. 搜索“鞋”，能展示鞋类素材。
4. 搜索“网页设计”，能展示网页/UI/页面类素材。
5. 搜索“黄色海报”，能展示黄色主视觉或海报素材。
6. 清空搜索后恢复当前文件夹的默认列表。
7. 切换到具体文件夹后，搜索只在该文件夹范围内检索；总采集搜索全库。
8. AI 搜索请求失败时，使用本地视觉索引 fallback，不出现空白或崩溃。
9. 快速连续输入多个 query 时，旧请求结果不会覆盖最新搜索结果。
10. 搜索状态和空结果状态有轻量提示。

## 建议实施顺序

1. 在 `InspirationLibraryPage` 中实现 `handleSelectAsset`，再次点击同图关闭详情。
2. 扩展 `InspirationAsset` 类型，加入 `visualSearch`。
3. 新建 `inspiration-ai-search.ts`，实现 query 同义词、本地视觉索引评分和结果排序。
4. 拆分 `getVisibleInspirationAssets`：基础过滤和搜索排序分开。
5. 扩展 `searchInspirationByText` request/response 类型。
6. 在 `InspirationLibraryPage` 中接入 AI 搜索状态、debounce、request id 防竞态和 fallback。
7. 给 mock 数据补充视觉索引，至少覆盖人物、鞋、海报、网页/UI、包装、建筑等类别。
8. 增加轻量搜索状态 UI。
9. 按验收标准手动验证。

## 关键提醒

本次搜索功能不能再停留在：

```ts
fields.includes(query)
```

这种普通文本匹配。

正确方向是：

```text
query -> AI 语义理解 -> 图片视觉索引/embedding -> 结果排序
```

即使第一阶段还没有真实后端模型，也必须先把 `visualSearch` 数据结构、搜索接口和本地 fallback 建好。这样用户搜“人物”时，结果才会来自图片内容本身，而不是碰运气看标签里有没有“人物”两个字。
