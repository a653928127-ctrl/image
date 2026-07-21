# Image2 v1.4.16 无边画布生成流式预览与右侧对话状态开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次目标是在无边画布生成图片时，让用户右侧对话窗口看到模型、状态、已用时间、预计时间，并在画布中快速出现动态模糊预览，最终平滑过渡成清晰结果。用户是非技术用户，产品表现必须清楚、稳定、可信。

## 一、用户需求

用户希望在无边画布里生成图片时，不再只是等待一个最终结果，而是像参考图一样：

1. 右侧对话区域显示当前正在使用的模型，例如 `GPT Image 2`。
2. 显示生成状态，例如 `生成中`、`已完成`、`失败`。
3. 显示当前已用时间，例如 `00:02`。
4. 显示真实预估时间，例如 `/ 2分钟`。
5. 生成过程中展示灰色动态流式预览，让用户感觉系统正在工作。
6. 在无边画布中快速出现一个模糊预览区域，随后过渡到更清晰的最终图片。
7. 成功后最终生成图自动加入当前画布。
8. 失败时右侧对话卡片显示明确错误，画布里的临时预览消失或变成失败态。

## 二、重要技术澄清

当前项目的图片生成后端是一次性请求：

```text
src/lib/tauri/commands.ts -> createGenerationTask()
src-tauri/src/lib.rs -> generate_image()
src-tauri/src/lib.rs -> generate_openai_image()
```

当前 `generate_openai_image()` 调用 OpenAI Images 兼容 `/images/generations`，等待上游返回 `data[0].b64_json` 后才保存图片资产。也就是说，现有接口没有真正的中间图流。

因此本次必须分两层实现：

### 第一层：必须实现的流式体验

即使上游只返回最终图，也要做到：

- 提交后立即在右侧对话列表创建 `生成中` 卡片。
- 提交后立即在画布目标位置显示临时预览块。
- 每秒更新已用时间。
- 根据模型历史耗时或默认值显示预计时间。
- 使用灰色动态 shimmer / blur 预览表示正在生成。
- 最终图片返回后，把临时预览平滑替换为真实图片。

### 第二层：真实中间图流，作为兼容扩展

如果未来某个 provider 支持真实 partial image / progressive preview：

- 后端通过 Tauri event 发出真实中间图 URL。
- 前端把真实中间图渲染到同一个预览块里。
- 每次收到新中间图，预览从模糊过渡到更清晰。

禁止把纯 UI loading 动效说成“模型已经画出来的中间结果”。没有真实中间图时，只能表达“生成中”，不能误导用户。

## 三、当前代码定位

前端：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasViewport.tsx
src/components/generation/GenerationComposer.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
src/lib/generation-records/generation-record-storage.ts
```

后端：

```text
src-tauri/src/lib.rs
```

当前状态：

- `App.tsx` 已有 `aiGenerationRecords`，生成开始时会创建 `running` record。
- `AiGenerationRecord` 已有 `status`、`createdAt`、`completedAt`、`providerId`、`modelId`。
- `CanvasGenerationSidebar` 目前只有提示块和 `GenerationComposer`，没有真正的右侧生成对话列表。
- `CanvasViewport` 目前只渲染真实 `CanvasDocument.nodes`，没有临时生成预览 overlay。
- 成功后 `appendAssetsToCanvasDocument()` 会把最终图片加入画布，但没有复用临时预览的位置。

## 四、产品结构

### 4.1 右侧对话列表

右侧面板结构建议变为：

```text
生成对话标题
对话 / 生成记录列表
  - 用户提示词消息
  - AI 生成状态卡片
底部输入框
```

每个正在生成的 AI 卡片需要显示：

```text
GPT Image 2
生成中
[灰色动态预览块]
已用 00:02 / 预计 2分钟
```

成功后显示：

```text
GPT Image 2
已完成 · 耗时 01:47
[最终生成图缩略图]
```

失败后显示：

```text
GPT Image 2
失败 · 耗时 00:38
[失败占位]
上游模型服务处理超时，请稍后重试或切换模型。
```

### 4.2 画布临时预览

用户提交生成后，画布中应立即出现一个临时预览块：

- 位置：和最终图片将要插入的位置一致。
- 大小：根据请求 size，例如 `1024x1024` 对应画布默认显示尺寸，可沿用 `createCanvasNodes()` 的尺寸策略。
- 样式：灰色动态 shimmer、柔和模糊、边框轻微高亮。
- 文案：尽量少，不要大段说明；可在角落显示 `生成中` 或小 loading。
- 不写入 canvas document，不参与历史记录，不 autosave。
- 不可拖拽、不可缩放、不可右键操作。
- 成功后用最终真实图片节点替换。
- 失败后移除，或短暂停留失败态后消失。

## 五、数据结构设计

### 5.1 扩展 `AiGenerationRecord`

文件：

```text
src/features/generation/types.ts
```

建议增加字段：

```ts
export type AiGenerationProgressPhase =
  | "queued"
  | "uploading"
  | "requesting"
  | "generating"
  | "receiving"
  | "saving"
  | "completed"
  | "failed";

export type AiGenerationPreviewKind =
  | "skeleton"
  | "reference-blur"
  | "provider-preview"
  | "final";

export type AiGenerationProgressSnapshot = {
  phase: AiGenerationProgressPhase;
  percent?: number;
  estimatedDurationMs?: number;
  previewKind: AiGenerationPreviewKind;
  previewUrl?: string;
  lastEventAt: string;
};
```

`AiGenerationRecord` 增加：

```ts
startedAt?: string;
estimatedDurationMs?: number;
progress?: AiGenerationProgressSnapshot;
```

说明：

- `elapsed` 不要存进 localStorage，每秒从 `Date.now() - Date.parse(record.startedAt ?? record.createdAt)` 推导。
- `estimatedDurationMs` 可以存，因为它是提交时估算的稳定值。
- `progress.percent` 没有真实进度时可以不传，UI 用阶段和时间展示。

### 5.2 新增临时画布预览状态

不要把临时预览写进 `CanvasDocument.nodes`，避免污染历史和 autosave。

在 `App.tsx` 或 canvas 专用 hook 中维护：

```ts
export type CanvasGenerationPreview = {
  recordId: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  status: "running" | "success" | "failed";
  phase: AiGenerationProgressPhase;
  x: number;
  y: number;
  width: number;
  height: number;
  previewKind: AiGenerationPreviewKind;
  previewUrl?: string;
  createdAt: string;
  estimatedDurationMs: number;
  prompt: string;
};
```

保存位置：

```ts
const [canvasGenerationPreviews, setCanvasGenerationPreviews] = useState<
  CanvasGenerationPreview[]
>([]);
```

传递链路：

```text
App.tsx
  -> CanvasWorkspacePage
  -> CanvasViewport
  -> CanvasGenerationPreviewOverlay
```

## 六、时间预估逻辑

### 6.1 预估必须有依据

不要写死所有模型都是 2 分钟。推荐：

1. 优先使用同 provider + model + action 最近成功记录的中位耗时。
2. 如果没有历史记录，使用 provider 默认估算。
3. 如果生成带参考图，默认估算略长。
4. 如果超过预计时间，继续显示已用时间，不要卡死在 100%。

推荐默认值：

```ts
const DEFAULT_GENERATION_ESTIMATES = {
  textToImage: 120_000,
  imageToImage: 150_000,
  canvasEdit: 90_000
};
```

历史估算规则：

```ts
function estimateGenerationDurationMs({
  records,
  providerId,
  modelId,
  action,
  hasReferences
}): number
```

取最近 10 条成功记录：

```text
completedAt - startedAt/createdAt
```

过滤异常：

```text
小于 5 秒、超过 10 分钟的记录不参与估算
```

### 6.2 已用时间

右侧生成卡片每秒刷新一次：

```text
00:02 / 预计 2分钟
```

超过预估后显示：

```text
已用 02:18，仍在生成
```

性能要求：

- 不要每个卡片各自开 `setInterval`。
- 在 `CanvasGenerationSidebar` 或上层 hook 中维护一个 `nowTick`，每秒更新一次。
- 组件卸载时必须清理 interval。

## 七、后端事件设计

### 7.1 扩展请求参数

`GenerationRequest` 增加：

```ts
clientTaskId?: string;
recordId?: string;
```

Rust `GenerateImageRequest` 同步增加：

```rust
client_task_id: Option<String>,
record_id: Option<String>,
```

前端提交前生成：

```ts
const recordId = createId("ai-record");
const clientTaskId = createId("generation-task");
```

这样后端事件可以准确回到对应 record。

### 7.2 Tauri progress event

后端 `generate_image()` 可以继续返回最终结果，但需要在关键阶段 emit 事件。

事件名建议：

```text
image2://generation-progress
```

事件 payload：

```rust
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerationProgressEvent {
    client_task_id: Option<String>,
    record_id: Option<String>,
    provider_id: String,
    model_id: String,
    status: String,
    phase: String,
    percent: Option<f32>,
    preview_url: Option<String>,
    preview_kind: Option<String>,
    message: Option<String>,
    emitted_at: String,
}
```

阶段建议：

```text
queued -> requesting -> generating -> receiving -> saving -> completed
```

失败：

```text
failed
```

### 7.3 当前一次性接口的事件

当前 `/images/generations` 没有中间图时，也要 emit 阶段事件：

- 请求前：`requesting`
- 请求发出后：`generating`
- 收到 response：`receiving`
- 保存图片：`saving`
- 成功：`completed`
- 失败：`failed`

这些事件用于右侧卡片更新状态，不代表中间图。

### 7.4 真实中间图扩展

如果某 provider 返回真实 partial image：

- 保存 partial image 到临时目录。
- emit：

```text
phase: generating
previewKind: provider-preview
previewUrl: partial image url
```

前端收到后更新画布预览块和右侧预览图。

## 八、前端实现要求

### 8.1 `App.tsx`

需要负责：

1. 创建 recordId 和 clientTaskId。
2. 创建 running `AiGenerationRecord`。
3. 创建对应 `CanvasGenerationPreview`。
4. 调用 `createGenerationTask()` 时传入 `recordId/clientTaskId`。
5. 监听 Tauri progress event。
6. 根据 event 更新 record.progress 和 preview 状态。
7. 成功后把最终图插入临时预览位置。
8. 失败后更新 record，移除或标记 preview 失败。

注意 React 性能：

- progress event handler 使用函数式 state 更新。
- 高频事件需要节流到 100-200ms。
- 不要在 render 期间做大量数组扫描；可以按 `recordId` 建 `Map`。

### 8.2 成功后插入位置

当前 `appendAssetsToCanvasDocument()` 会重新计算插入点。需要让最终图片使用临时预览的位置。

建议扩展：

```ts
function appendAssetsToCanvasDocument(
  document: CanvasDocument,
  assets: GeneratedImageAsset[],
  referenceNodeId: string | null = null,
  insertionPoint?: { x: number; y: number }
): CanvasDocument
```

如果存在 preview：

```ts
appendAssetsToCanvasDocument(document, assets, referenceNodeId, {
  x: preview.x,
  y: preview.y
})
```

这样用户看到的是“模糊预览变清晰”，不是预览在一个地方、结果突然出现在另一个地方。

### 8.3 `CanvasGenerationSidebar`

新增 props：

```ts
records: AiGenerationRecord[];
now: number;
```

过滤当前画布记录：

```ts
records.filter(
  (record) =>
    record.source === "canvas" &&
    record.canvasDocumentId === canvasDocumentId
)
```

新增组件建议：

```text
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasGenerationMessageCard.tsx
src/components/canvas/CanvasGenerationPreviewShimmer.tsx
```

列表要求：

- 最新生成显示在底部，靠近输入框。
- 新提交后自动滚动到底部。
- 用户手动向上滚动查看历史时，不要强行打断。
- running 卡片显示模型、状态、已用时间、预计时间、动态预览。
- success 卡片显示最终缩略图、耗时。
- failed 卡片显示错误和复用提示词入口。

### 8.4 `CanvasViewport`

新增 props：

```ts
generationPreviews?: CanvasGenerationPreview[];
```

在 world transform 内渲染临时预览：

```tsx
<CanvasGenerationPreviewNode
  key={preview.recordId}
  preview={preview}
  zoom={viewport.zoom}
/>
```

要求：

- 预览节点和真实 canvas nodes 一样跟随 pan/zoom。
- 不参与 selection。
- `pointer-events-none`。
- z-index 可以高于普通节点，但低于正在选中的操作控件。
- 失败态最多停留 2 秒后移除。

### 8.5 模糊预览规则

根据不同来源显示：

| 场景 | 预览 |
| --- | --- |
| 文生图，无参考图 | 灰色 shimmer skeleton |
| 有选中图片作为参考 | 参考图模糊版 + shimmer overlay |
| 有 composer 附件 | 第一张附件模糊版 + shimmer overlay |
| provider 返回真实 partial | partial image 模糊显示，并随新 partial 变清晰 |
| 最终成功 | 最终图片 350-600ms crossfade 进入清晰态 |

CSS 要求：

- 不使用花哨装饰光斑。
- 使用中性灰、低对比 shimmer。
- 支持 `prefers-reduced-motion`，减少动画。
- 文字不能覆盖重要图片区域。

## 九、右侧卡片 UI 细节

运行中卡片内容：

```text
用户提示词

GPT Image 2
生成中
[preview skeleton]
00:02 / 预计 2分钟
```

视觉要求：

- 卡片宽度适配当前右侧栏，不横向溢出。
- 模型名和状态在预览上方。
- 计时在预览下方或底部状态栏。
- running 使用小 spinner 或脉冲点。
- 灰色预览块使用固定比例，避免列表高度跳动。
- 不要使用大段解释文字。

失败卡片：

```text
失败 · 已用 00:48
上游模型服务处理超时，请稍后重试或切换模型。
[复用提示词]
```

成功卡片：

```text
已完成 · 耗时 01:38
[缩略图]
```

## 十、状态流

### 10.1 正常生成

```text
用户提交
  -> 创建 running record
  -> 创建 canvas preview
  -> 右侧卡片显示 queued/requesting
  -> 后端发起模型请求
  -> 右侧卡片每秒更新已用时间
  -> 如果有 partial preview，更新 previewUrl
  -> 最终图片返回
  -> 保存 asset
  -> 移除 preview
  -> 用 preview 位置插入真实图片节点
  -> record 更新 success/completedAt/results
```

### 10.2 失败

```text
用户提交
  -> running record
  -> canvas preview
  -> 后端失败
  -> record 更新 failed/errorCode/errorMessage/completedAt
  -> 右侧卡片显示失败原因
  -> canvas preview 变失败态并移除
```

### 10.3 用户切换画布

如果生成期间用户切换项目或画布：

- 右侧当前画布不显示不属于它的 running card。
- 后端完成后不要写入错误画布。
- record 仍然更新为 success。
- 如果用户回到原画布，可以看到结果记录。

## 十一、禁止行为

- 禁止用“假中间图”冒充模型真实流式输出。
- 禁止只在按钮上转圈，不展示右侧生成状态卡片。
- 禁止右侧只显示“正在调用模型生成图片，请稍候”一行文字。
- 禁止每个生成卡片各开一个 interval。
- 禁止把临时预览写入 canvas document 历史。
- 禁止最终结果出现在和预览不同的位置。
- 禁止预估时间永远写死。
- 禁止失败后 preview 永久留在画布上。

## 十二、验收清单

### 12.1 右侧对话状态

- [ ] 在无边画布输入提示词并提交后，右侧立即出现生成中卡片。
- [ ] 卡片显示模型名和 model id。
- [ ] 卡片显示 `生成中` 状态。
- [ ] 卡片显示已用时间，并每秒更新。
- [ ] 卡片显示预计时间。
- [ ] 成功后卡片变为 `已完成`。
- [ ] 成功后卡片显示最终缩略图和总耗时。
- [ ] 失败后卡片变为 `失败`，显示错误原因。

### 12.2 画布预览

- [ ] 提交后画布中立即出现临时预览块。
- [ ] 文生图无参考图时显示灰色动态 shimmer。
- [ ] 有参考图时显示参考图模糊预览。
- [ ] 生成完成后最终图片出现在预览所在位置。
- [ ] 最终图片从预览平滑过渡到清晰图。
- [ ] 临时预览不参与选中、拖拽、缩放、右键菜单。
- [ ] 失败后临时预览消失或短暂显示失败态后消失。

### 12.3 真实进度事件

- [ ] 后端在请求前 emit `requesting`。
- [ ] 后端请求中 emit `generating`。
- [ ] 后端收到结果后 emit `receiving`。
- [ ] 后端保存图片时 emit `saving`。
- [ ] 成功 emit `completed`。
- [ ] 失败 emit `failed`。
- [ ] 前端能按 `recordId/clientTaskId` 正确更新对应卡片。

### 12.4 回归

- [ ] 最终图片仍能加入画布。
- [ ] undo/redo 行为正常，只记录最终插入，不记录临时预览。
- [ ] autosave 不保存临时预览。
- [ ] 普通生成记录页面仍能显示记录。
- [ ] 画布图片拖拽、缩放、右键菜单不受影响。
- [ ] 输入框在生成期间禁用提交或防重复提交。

## 十三、建议验证命令

静态检查：

```bash
npm run typecheck
npm run lint
npm run build
```

桌面端验证：

```bash
npm run tauri:dev
```

手动验证：

1. 在无边画布输入文生图提示词。
2. 观察右侧是否立即出现生成中卡片。
3. 观察画布是否立即出现灰色动态预览。
4. 等待生成成功，确认最终图片替换预览位置。
5. 用选中图片作为参考再生成一次，确认参考图模糊预览可用。
6. 用一个会失败或超时的上游请求验证失败卡片。

## 十四、交付说明要求

Codex 完成后必须说明：

- 新增了哪些前端组件。
- `AiGenerationRecord` 增加了哪些字段。
- Tauri 后端 emit 了哪些 progress event。
- 如果当前 provider 不支持真实中间图，前端如何用 skeleton/blur 表达生成中。
- 最终图片如何复用临时预览位置。
- 预估时间如何计算。
- 实际跑过哪些检查和手动验收。
