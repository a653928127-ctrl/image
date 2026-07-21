# Image2 AI 生成记录台方案 C 开发文档 v34 修正版

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本文修正上一版 v34 的错误方向：AI 生成记录台必须是一个全局独立新页面，不是某个项目文件夹内的右侧栏，也不是某个画布的局部记录。

## 一、修正后的方案 C 定义

本阶段采用“方案 C：全局 AI 生成记录台”。

必须按以下方式落地：

1. 新增一个独立页面：`AI 生成记录台`。
2. 左侧侧边栏新增一级栏目，位置放在 `所有项目` 和 `提示词模板库` 中间。
3. 该页面展示所有项目文件夹里的 AI 生成记录。
4. 记录不局限于当前打开项目，不局限于当前画布，也不放进某个项目右侧栏。
5. 每条记录必须能追溯：
   - 来源项目。
   - 来源画布。
   - 提示词。
   - 参考图。
   - 成图。
   - 模型和参数。
   - 生成状态。
   - 创建时间和完成时间。
6. 当前项目画布右侧栏继续保留 `生成对话`，负责即时生成，不承担全局记录台页面职责。

核心目标：

- 把 Image2 所有 AI 生成行为沉淀成一个全局控制台。
- 用户可以跨项目回看“过去用什么提示词、参考了什么图、生成了什么结果”。
- AI 从随机试错变成可搜索、可筛选、可复用、可追溯的资产生产流程。

## 二、本次一定不要做错的点

上一版文档里出现过“项目级记录台”“右侧栏记录台”“当前项目内记录”的描述，这些都不是本次需求。

本次禁止：

1. 不要把 `AI 生成记录台` 做在 `CanvasGenerationSidebar` 里。
2. 不要只展示当前项目记录。
3. 不要只在打开项目后才能看记录。
4. 不要把记录写进 `CanvasDocument`，避免 undo/redo 影响生成审计记录。
5. 不要把记录放进某一个灵感采集文件夹。
6. 不要让入口藏在二级菜单里，必须是左侧侧边栏一级栏目。

## 三、当前代码定位

先定位这些文件：

```text
src/app/routes.ts
src/app/App.tsx
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/generation/GenerationComposer.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/features/generation/types.ts
src/features/projects/types.ts
src/lib/project/project-storage.ts
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

当前已观察到的实现：

- `src/app/routes.ts` 当前有：

```ts
export type AppRoute =
  | "new-project"
  | "all-projects"
  | "prompt-library"
  | "inspiration"
  | "settings"
  | "canvas"
  | "project-trash"
  | "collection-trash";
```

- `src/components/app-shell/Sidebar.tsx` 中，主导航顺序目前是：
  - 新建项目
  - 所有项目
  - 提示词模板库
- `src/app/App.tsx` 中，`runGeneration(providerId, request)` 是 AI 生成主入口。
- `App.tsx` 中目前有 `const [, setGenerationLog] = useState<GenerationLogEntry[]>([]);`，但这个状态不可见、不可持久化、也不是全局页面。
- 画布内生成时，`CanvasGenerationSidebar` 会把选中图片作为上下文传入生成请求：

```ts
referenceNodeId: selectedNode?.id ?? null,
referenceAssetId: selectedNode?.assetId ?? null,
attachmentIds: selectedNode
  ? [...new Set([selectedNode.assetId, ...request.attachmentIds])]
  : request.attachmentIds
```

这些上下文需要写入全局生成记录。

## 四、路由和侧边栏改造

### 4.1 新增路由

文件：

```text
src/app/routes.ts
```

新增 route：

```ts
export type AppRoute =
  | "new-project"
  | "all-projects"
  | "ai-generation-records"
  | "prompt-library"
  | "inspiration"
  | "settings"
  | "canvas"
  | "project-trash"
  | "collection-trash";
```

命名说明：

- route 使用英文稳定 key：`ai-generation-records`。
- 页面中文显示：`AI 生成记录台`。

### 4.2 侧边栏新增一级入口

文件：

```text
src/components/app-shell/Sidebar.tsx
```

在 `所有项目` 后、`提示词模板库` 前新增：

```tsx
<SidebarNavItem
  icon={History}
  label="AI 生成记录台"
  active={activeSidebarKey === "ai-generation-records"}
  collapsed={sidebarCollapsed}
  onClick={() => onRouteChange("ai-generation-records")}
/>
```

图标建议：

- 首选 `History`。
- 如果视觉上和最近删除冲突，可用 `Bot`、`Sparkles` 或 `WandSparkles`。
- 使用 lucide-react 已有图标，不要手写 SVG。

最终主导航顺序必须是：

1. 新建项目
2. 所有项目
3. AI 生成记录台
4. 提示词模板库

### 4.3 App 中渲染独立页面

文件：

```text
src/app/App.tsx
```

新增页面渲染：

```tsx
{activeRoute === "ai-generation-records" ? (
  <AiGenerationRecordConsolePage
    records={aiGenerationRecords}
    projects={projects}
    assets={assets}
    providers={providers}
    onOpenProject={handleOpenProjectFromGenerationRecord}
    onReusePrompt={handleReuseGenerationRecordPrompt}
    onUseResultAsReference={handleUseGenerationResultAsReference}
    onDeleteRecord={handleDeleteGenerationRecord}
  />
) : null}
```

注意：

- 这是和 `AllProjectsPage`、`PromptLibraryPage` 同级的页面。
- 不要把它挂到 `CanvasWorkspacePage` 下面。
- 页面打开时不需要当前项目存在。

## 五、数据模型设计

### 5.1 新增全局生成记录类型

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type AiGenerationRecordStatus =
  | "running"
  | "success"
  | "failed"
  | "cancelled";

export type AiGenerationRecordSource =
  | "new-project"
  | "canvas"
  | "inspiration-detail"
  | "unknown";

export type AiGenerationReferenceSnapshot = {
  id: string;
  kind:
    | "canvas-node"
    | "canvas-asset"
    | "composer-attachment"
    | "inspiration-asset";
  assetId?: string;
  nodeId?: string;
  name?: string;
  imageUrl: string;
  width?: number;
  height?: number;
};

export type AiGenerationResultSnapshot = {
  assetId: string;
  nodeId?: string;
  imageUrl: string;
  width?: number;
  height?: number;
};

export type AiGenerationRecord = {
  id: string;
  source: AiGenerationRecordSource;
  projectId: string | null;
  projectNameSnapshot: string | null;
  canvasDocumentId?: string | null;
  providerId: string;
  modelId?: string;
  prompt: string;
  negativePrompt?: string;
  thinkingEnabled: boolean;
  size?: GenerationRequest["size"];
  quality?: GenerationRequest["quality"];
  status: AiGenerationRecordStatus;
  references: AiGenerationReferenceSnapshot[];
  results: AiGenerationResultSnapshot[];
  resultAssetIds: string[];
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
  updatedAt: string;
  aiGenerated: true;
};
```

关键说明：

- `projectId` 可以是 `null`，因为新建项目首轮生成失败时，还没有项目容器。
- `projectNameSnapshot` 必须保存，即使项目后续被删除，记录台也能展示来源。
- `references` 和 `results` 存快照，保证记录列表能独立展示缩略图。
- `nodeId` 只在画布生成结果已放入画布时填写。
- 记录属于全局应用数据，不属于 `GeneratedProject`，也不属于 `CanvasDocument`。

### 5.2 不再推荐 GeneratedProject.generationRecords

不要把本功能主数据设计成：

```ts
GeneratedProject["generationRecords"]
```

原因：

1. 用户明确要求这是独立新页面。
2. 页面需要横跨所有项目文件夹查看。
3. 新建项目失败也需要形成失败记录，但失败时可能没有项目。
4. 项目删除、恢复、重命名时，记录仍需要作为全局审计数据存在。
5. 全局搜索和筛选不应该反复扫描并改写每个项目对象。

如果代码里已经按旧文档加过 `project.generationRecords`：

- 保留兼容读取。
- 启动时把项目内旧记录迁移/合并进全局 `AiGenerationRecord[]`。
- 不再继续向 `project.generationRecords` 写新记录。

## 六、全局持久化

### 6.1 新增 storage 文件

新增文件：

```text
src/lib/generation-records/generation-record-storage.ts
```

建议：

```ts
import type { AiGenerationRecord } from "@/features/generation/types";

const AI_GENERATION_RECORDS_STORAGE_KEY =
  "image2.aiGenerationRecords.v1";

export function loadStoredAiGenerationRecords(
  fallback: AiGenerationRecord[] = []
): AiGenerationRecord[] {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const rawValue = window.localStorage.getItem(
      AI_GENERATION_RECORDS_STORAGE_KEY
    );

    if (!rawValue) {
      return fallback;
    }

    const parsed = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsed)) {
      return fallback;
    }

    return parsed.filter(isAiGenerationRecordLike);
  } catch (error) {
    console.warn(
      "[generation-record-storage] failed to load records",
      error
    );
    return fallback;
  }
}

export function saveStoredAiGenerationRecords(records: AiGenerationRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      AI_GENERATION_RECORDS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch (error) {
    console.warn(
      "[generation-record-storage] failed to save records",
      error
    );
  }
}

function isAiGenerationRecordLike(
  value: unknown
): value is AiGenerationRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<AiGenerationRecord>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.prompt === "string" &&
    typeof candidate.providerId === "string" &&
    typeof candidate.status === "string" &&
    Array.isArray(candidate.references) &&
    Array.isArray(candidate.results) &&
    Array.isArray(candidate.resultAssetIds)
  );
}
```

### 6.2 App 中加载和保存

文件：

```text
src/app/App.tsx
```

新增：

```ts
const [aiGenerationRecords, setAiGenerationRecords] = useState<
  AiGenerationRecord[]
>(() => loadStoredAiGenerationRecords());
```

保存：

```ts
useEffect(() => {
  saveStoredAiGenerationRecords(aiGenerationRecords);
}, [aiGenerationRecords]);
```

性能要求：

- 记录列表可能增长，渲染时用 `useMemo` 派生过滤后的列表。
- 高频查找项目名、资产缩略图时先构造 `Map`。
- 搜索输入使用 `useDeferredValue` 或 `startTransition`，避免输入卡顿。

### 6.3 记录数量限制

第一版建议最多保留最近 1000 条记录。

写入时：

```ts
setAiGenerationRecords((records) =>
  [nextRecord, ...records.filter((record) => record.id !== nextRecord.id)]
    .slice(0, 1000)
);
```

后续再做归档、导出或云同步。

## 七、生成流程接入

### 7.1 替换不可见的 generationLog

文件：

```text
src/app/App.tsx
```

当前有：

```ts
const [, setGenerationLog] = useState<GenerationLogEntry[]>([]);
```

处理建议：

- 如果 `GenerationLogEntry` 没有其他 UI 使用，可以删除。
- 用 `AiGenerationRecord` 替代它。
- 不要再维护一份不可见、不可持久化的日志状态。

### 7.2 生成开始时创建 running 记录

在 `runGeneration(providerId, request)` 中，调用 `createGenerationTask` 前先创建记录。

伪代码：

```ts
const now = new Date().toISOString();
const recordId = `ai-record-${now.replace(/\D/g, "")}`;
const source = getGenerationRecordSource(activeRoute, request);
const runningRecord = createRunningAiGenerationRecord({
  id: recordId,
  source,
  providerId,
  modelId: selectedProvider?.defaultModel ?? providerId,
  request,
  projects: latestProjectsRef.current,
  canvasDocument: latestCanvasDocumentRef.current,
  assets: latestAssetsRef.current,
  now
});

upsertAiGenerationRecord(runningRecord);
```

`source` 规则：

- `activeRoute === "canvas"`：`canvas`
- `activeRoute === "new-project"`：`new-project`
- 从灵感采集详情触发：`inspiration-detail`
- 其他：`unknown`

### 7.3 生成失败时更新 failed 记录

失败时不要只 toast，也要更新全局记录：

```ts
updateAiGenerationRecord(recordId, {
  status: "failed",
  errorCode: result.error.code,
  errorMessage: getGenerationErrorMessage(result.error.code),
  completedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});
```

新建项目首轮生成失败时：

- `projectId` 保持 `null`。
- `projectNameSnapshot` 可以用 `getProjectNameFromPrompt(request.prompt)`。
- 记录仍在 `AI 生成记录台` 可见。

### 7.4 生成成功时更新 success 记录

成功后：

1. 获取 `generatedAssets`。
2. 如果是画布生成：
   - 追加到当前画布。
   - 保存结果资产和节点关联。
   - 记录 `projectId`、`canvasDocumentId`、`projectNameSnapshot`。
3. 如果是新建项目生成：
   - 创建项目和画布。
   - 记录新 `projectId`、`canvasDocumentId`、`projectNameSnapshot`。
4. 更新全局记录：

```ts
updateAiGenerationRecord(recordId, {
  status: "success",
  projectId,
  projectNameSnapshot,
  canvasDocumentId,
  results: generatedAssets.map(toAiGenerationResultSnapshot),
  resultAssetIds: generatedAssets.map((asset) => asset.id),
  completedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});
```

### 7.5 参考图快照

记录开始时就要收集参考图：

来源包括：

1. `request.referenceAssetId`
2. `request.referenceNodeId`
3. `request.attachmentIds`
4. 从灵感采集详情触发时的当前图片

实现建议：

- 使用 `Map<string, InspirationAsset | GeneratedImageAsset>` 查找资产。
- 画布节点参考图优先从 `canvasDocument.assets` 找。
- 如果同一张图同时作为 `referenceAssetId` 和 attachment，去重。
- 每个快照至少有：
  - `id`
  - `kind`
  - `assetId`
  - `imageUrl`
  - `width`
  - `height`

## 八、全局页面 UI

### 8.1 新增页面文件

新增目录和文件：

```text
src/components/generation-records/AiGenerationRecordConsolePage.tsx
src/components/generation-records/AiGenerationRecordFilters.tsx
src/components/generation-records/AiGenerationRecordList.tsx
src/components/generation-records/AiGenerationRecordCard.tsx
src/components/generation-records/AiGenerationRecordDetailPanel.tsx
src/components/generation-records/GenerationThumbnailStrip.tsx
```

组件职责：

- `AiGenerationRecordConsolePage`：页面布局、搜索、筛选、选中记录。
- `AiGenerationRecordFilters`：项目、状态、模型、时间筛选。
- `AiGenerationRecordList`：记录列表或瀑布流。
- `AiGenerationRecordCard`：单条记录摘要。
- `AiGenerationRecordDetailPanel`：右侧详情，不是项目画布右侧栏。
- `GenerationThumbnailStrip`：参考图/成图缩略图条。

### 8.2 页面整体布局

页面视觉应该是产品工作台，不是营销页。

建议布局：

```text
┌────────────────────────────────────────────────────────────┐
│ AI 生成记录台                         搜索/筛选/排序       │
│ 追踪所有项目中的提示词、参考图和成图                       │
├────────────────────────────────────────────────────────────┤
│ 筛选条：全部项目 / 状态 / 模型 / 时间 / 仅失败 / 有参考图  │
├──────────────────────────────────────────┬─────────────────┤
│ 记录列表                                  │ 选中记录详情     │
│ - 成图缩略图                              │ - 大图预览       │
│ - 提示词                                  │ - 提示词全文     │
│ - 来源项目                                │ - 参考图         │
│ - 状态/模型/时间                          │ - 操作按钮       │
└──────────────────────────────────────────┴─────────────────┘
```

页面要求：

- 左侧列表宽度自适应。
- 右侧详情面板固定宽度约 `360px-420px`。
- 页面自身可滚动，侧边栏不被挤压。
- 没有选中记录时，右侧显示空状态。
- 不要 card 内套 card。
- 重复记录项可以用卡片。
- 筛选条使用 shadcn/ui 的 `Button`、`Input`、`Select`/`DropdownMenu` 等现有组件。

### 8.3 记录卡片展示字段

每条记录至少展示：

1. 成图缩略图：
   - 成功：显示第一张结果图。
   - running：显示生成中占位。
   - failed：显示失败状态。
2. 提示词前两行。
3. 来源项目名：
   - 有项目：显示 `projectNameSnapshot`。
   - 项目已删除：显示 `项目已删除 · 原项目名`。
   - 无项目：显示 `未生成项目`。
4. 模型/供应商。
5. 状态：
   - 生成中
   - 已完成
   - 失败
   - 已取消
6. 时间：
   - 优先 `completedAt`
   - 否则 `createdAt`
7. 参考图数量。

### 8.4 详情面板展示字段

详情面板至少包括：

1. 成图预览区。
2. 提示词全文。
3. 参考图列表。
4. 模型和参数。
5. 来源项目。
6. 创建时间、完成时间。
7. 错误信息。
8. 操作按钮：
   - 打开项目
   - 定位到画布结果
   - 复用提示词
   - 复制提示词
   - 将成图加入灵感采集
   - 删除记录

按钮状态：

- `projectId === null`：禁用 `打开项目`。
- 项目在回收站：按钮文案变成 `项目在回收站`，点击可跳到项目回收站或禁用。
- 项目已永久删除：禁用定位，仍允许复制/复用提示词。
- 没有结果图：禁用 `定位到画布结果` 和 `将成图加入灵感采集`。

## 九、页面行为

### 9.1 搜索

搜索范围：

- 提示词。
- 项目名快照。
- 模型名。
- 供应商名。
- 错误信息。

实现要求：

- 搜索输入不要每键都做昂贵全量扫描。
- 使用 `useDeferredValue(searchQuery)`。
- 构造小写索引字符串时用 `useMemo`。

### 9.2 筛选

第一版至少支持：

- 项目：全部项目 / 单个项目 / 无项目记录。
- 状态：全部 / 生成中 / 已完成 / 失败。
- 来源：全部 / 新建项目 / 画布 / 灵感采集详情。
- 是否有参考图。
- 时间：全部 / 今天 / 7 天内 / 30 天内。

### 9.3 排序

默认排序：

- `updatedAt` 倒序。

可选排序：

- 最新生成。
- 最早生成。
- 失败优先。

### 9.4 打开项目

点击 `打开项目`：

1. 根据 `record.projectId` 找项目。
2. 如果项目存在且未删除，调用现有 `handleOpenProject(projectId, source)`。
3. `source` 可以新增：

```ts
type ProjectOpenSource =
  | { route: "new-project"; homeScreen: HomeScreen }
  | { route: "all-projects" }
  | { route: "ai-generation-records" }
  | { route: "project-trash" }
  | { route: "inspiration"; activeFolderId: string };
```

4. 从项目内返回时，应回到 `AI 生成记录台` 页面。

### 9.5 定位到画布结果

如果记录有 `results[].nodeId`：

1. 打开对应项目画布。
2. 设置待定位节点 id。
3. `CanvasWorkspacePage` 或 `CanvasViewport` 在文档加载后：
   - 选中该节点。
   - 将 viewport pan/zoom 调整到能看到该节点。

如果当前还没有 `nodeId`：

- 可以先只打开项目，不做定位。
- 详情里显示 `暂无画布定位信息`。

### 9.6 复用提示词

推荐第一版行为：

- 点击 `复用提示词` 后跳到 `新建项目` 页面。
- 将该提示词填入生成输入框。
- 如果该记录有参考图，作为输入附件预填。

需要新增状态：

```ts
type GenerationDraft = {
  prompt: string;
  attachmentIds: string[];
};
```

在 `App.tsx` 中：

```ts
const [generationDraft, setGenerationDraft] =
  useState<GenerationDraft | null>(null);
```

传给 `NewProjectPage` 和 `GenerationComposer`。

`GenerationComposer` 注意：

- 不要用 effect 每次强行覆盖用户正在输入的内容。
- 只在 `draft.id` 或 `composerResetKey` 变化时初始化。
- 用户开始编辑后，不要被外部状态反复覆盖。

### 9.7 删除记录

删除的是记录，不删除项目和图片资产。

交互：

- 点击删除记录时弹确认。
- 确认后从 `aiGenerationRecords` 移除。
- 如果当前右侧详情正在展示该记录，则选中下一条或清空。

文案建议：

```text
删除这条 AI 生成记录？
只会删除记录台里的追溯信息，不会删除项目、画布或图片资产。
```

## 十、与项目删除/恢复的关系

项目软删除：

- 记录仍然展示。
- 来源项目显示 `项目在回收站 · {projectNameSnapshot}`。
- `打开项目` 可引导到项目回收站，或禁用并提示先恢复项目。

项目恢复：

- 记录自动恢复可打开状态。

项目永久删除：

- 记录仍可保留，作为历史审计。
- 来源项目显示 `项目已删除 · {projectNameSnapshot}`。
- 禁用打开/定位。
- 保留提示词、参考图快照、成图快照。如果图片文件也不存在，缩略图显示占位。

## 十一、旧数据迁移

如果已有旧版本实现了项目级记录：

```ts
project.generationRecords
```

需要在加载项目后执行一次迁移：

1. 遍历所有项目。
2. 读取 `project.generationRecords ?? []`。
3. 转成 `AiGenerationRecord`。
4. 用 `id` 去重合并到全局 records。
5. 新写入只写全局 storage。

迁移函数建议：

```ts
function migrateProjectGenerationRecords(
  projects: GeneratedProject[],
  records: AiGenerationRecord[]
): AiGenerationRecord[] {
  const recordMap = new Map(records.map((record) => [record.id, record]));

  for (const project of projects) {
    const legacyRecords = getLegacyProjectGenerationRecords(project);
    for (const legacyRecord of legacyRecords) {
      recordMap.set(legacyRecord.id, {
        ...legacyRecord,
        projectId: legacyRecord.projectId ?? project.id,
        projectNameSnapshot:
          legacyRecord.projectNameSnapshot ?? project.name
      });
    }
  }

  return [...recordMap.values()].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}
```

如果当前代码还没实现旧 `generationRecords`，可以跳过迁移，但不要写错新的结构。

## 十二、Tauri 边界

本阶段主要在 React 层记录生成请求和结果。

注意：

- 不要在 React 层直接访问文件系统。
- 本地文件路径转预览 URL 继续使用当前已有的 Tauri/`convertFileSrc` 逻辑。
- 后端 `createGenerationTask` / `generate_openai_image` 返回什么，前端只保存收窄后的字段。
- 后端错误要转成用户可读 `errorMessage`，不要直接展示 Rust 或 provider 原始错误。

## 十三、验收清单

### 13.1 入口验收

1. 左侧侧边栏出现 `AI 生成记录台`。
2. 入口位于 `所有项目` 和 `提示词模板库` 中间。
3. 点击后进入独立页面。
4. 页面不依赖当前是否打开项目。

### 13.2 全局记录验收

1. 在 `新建项目` 页面生成一张图。
2. 打开 `AI 生成记录台`，能看到这条记录。
3. 进入某个项目画布，再生成一张图。
4. 回到 `AI 生成记录台`，能看到该项目画布生成记录。
5. 两条记录都出现在同一个页面里，并显示各自来源项目。

### 13.3 持久化验收

1. 生成成功后关闭应用。
2. 重新打开应用。
3. 进入 `AI 生成记录台`。
4. 历史记录仍存在。

### 13.4 失败记录验收

1. 制造一次 provider 失败或未授权失败。
2. `AI 生成记录台` 中出现失败记录。
3. 失败记录能看到提示词和错误信息。
4. 失败记录没有项目时，不影响页面渲染。

### 13.5 项目关系验收

1. 删除一个有生成记录的项目到项目回收站。
2. 记录台仍能看到该项目的历史记录。
3. 来源项目状态显示为回收站状态。
4. 恢复项目后，记录台中的打开项目功能恢复可用。

### 13.6 复用验收

1. 在记录详情点击 `复用提示词`。
2. 跳转到 `新建项目`。
3. 生成输入框出现历史提示词。
4. 如果有参考图，参考图进入附件区。

## 十四、建议验证命令

先检查 `package.json`，使用项目已有脚本。可优先运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉和 Tauri 验证：

```bash
npm run dev
npm run tauri:dev
```

如果脚本不存在，不要编造命令，明确记录缺失。

## 十五、实现顺序建议

1. 修改 `src/app/routes.ts`，新增 `ai-generation-records`。
2. 修改 `Sidebar.tsx`，在 `所有项目` 和 `提示词模板库` 中间新增入口。
3. 新增 `AiGenerationRecord` 相关类型。
4. 新增 `generation-record-storage.ts`。
5. 在 `App.tsx` 加载、保存、更新全局 records。
6. 在 `runGeneration` 开始/成功/失败三个阶段写入记录。
7. 新增 `AiGenerationRecordConsolePage` 和子组件。
8. 接入打开项目、复用提示词、删除记录。
9. 做旧项目/旧记录兼容。
10. 跑类型检查、构建和 Tauri 手动验证。

## 十六、给 Codex 的最终交付说明模板

完成后可这样回复：

```text
已完成全局 AI 生成记录台：

- 左侧侧边栏新增 AI 生成记录台，位置在所有项目和提示词模板库之间。
- 记录台是独立页面，展示所有项目的 AI 生成记录。
- 新建项目生成、画布内生成、失败生成都会进入全局记录。
- 记录包含提示词、参考图、成图、模型、状态和来源项目。
- 支持打开来源项目、复用提示词、删除记录。
- 记录持久化保存，重启应用后仍可查看。

已验证：
- typecheck/lint/build
- tauri:dev 手动验证生成、失败、重启持久化和项目删除/恢复状态
```
