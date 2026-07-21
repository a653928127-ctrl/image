# Image2 v1.4.39 无边画布图片旁 AI 任务动态图进度开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要解决的是画布内 AI 任务的可见进度问题：当图片进行生成、编辑、去背景、无损放大、图片扩展、橡皮擦、融图时，除了右侧对话列表显示进度，画布中目标图片旁边也必须出现一个动态图进度预览，让用户直接在画布上看到正在处理的位置和进展。

## 一、用户问题

当前用户触发图片生成或编辑后，右侧对话列表里会显示“生成中”，但画布上的反馈不够直接。用户在无边画布工作时，视线主要在画布里，如果画布上没有明显动态反馈，会产生这些问题：

1. 不知道当前是哪张图正在处理。
2. 不知道处理结果会出现在画布哪里。
3. 多个任务同时运行时，无法区分哪个任务对应哪个图片。
4. 只看右侧列表不符合无边画布的直觉操作。

正确行为：

```text
AI 任务一开始，目标图片旁边立即出现一个动态图预览卡。
任务进行中，卡片显示 shimmer / 模糊预览 / 状态文字 / 已用时间。
任务成功，卡片过渡成最终图或淡出，最终结果写入画布。
任务失败，卡片显示失败状态，原图不被覆盖。
任务取消，卡片立即消失或显示已取消后淡出。
```

## 二、当前代码定位

主要文件：

```text
src/app/App.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasGenerationPreviewOverlay.tsx
src/components/canvas/CanvasGenerationPreviewShimmer.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
```

当前已有基础：

- `CanvasGenerationPreview` 类型。
- `canvasGenerationPreviews` state。
- `CanvasGenerationPreviewOverlay` 画布占位预览。
- `CanvasGenerationPreviewShimmer` 灰色流式动态图。
- `createCanvasGenerationPreview()` 会为部分生成任务创建画布占位。

当前不足：

1. 预览更像“结果占位图”，不是统一的“任务进度卡”。
2. 预览只覆盖部分生成路径，图片编辑 / AI action / 融图不一定都有。
3. 预览在 world layer 中，可能随画布 zoom 变大变小。
4. 预览卡缺少任务类型、源图锚点、已用时间、预计时间、停止状态。
5. 失败和取消时画布上的状态反馈不够明确。

## 三、核心目标

新增统一的画布内 AI 任务进度 overlay：

```text
CanvasInlineAiTaskProgressOverlay
```

它需要覆盖这些任务：

- 文生图 / 图生图。
- 选中图片编辑。
- 标注编辑。
- 融图。
- 去除背景。
- 无损放大。
- 图片扩展。
- AI 橡皮擦。

所有任务必须在画布上展示：

- 正在处理的目标图片旁边。
- 固定屏幕尺寸，不随图片大小和画布 zoom 缩放。
- 与右侧对话列表使用同一个 record/task 状态。
- 支持 running / success / failed / cancelled。

## 四、数据结构修改

文件：

```text
src/features/generation/types.ts
```

建议扩展 `CanvasGenerationPreview` 为更通用的画布任务进度类型，或新增 `CanvasInlineAiTaskProgress`。

推荐新增：

```ts
export type CanvasInlineAiTaskProgress = {
  recordId: string;
  clientTaskId?: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  action: AiGenerationRecordAction;
  status: "running" | "success" | "failed" | "cancelled";
  phase: AiGenerationProgressPhase;
  anchorNodeId?: string;
  resultNodeId?: string;
  placement: "right" | "left" | "bottom" | "top" | "center";
  worldRect: { x: number; y: number; width: number; height: number };
  previewSize: { width: number; height: number };
  previewKind: AiGenerationPreviewKind;
  previewUrl?: string;
  prompt: string;
  title: string;
  description?: string;
  createdAt: string;
  estimatedDurationMs: number;
  errorMessage?: string;
};
```

说明：

- `anchorNodeId` 是进度卡锚定的图片，例如正在去背景的图片、融图目标背景图、无损放大的源图。
- `worldRect` 是进度卡在画布世界坐标里的参考位置，用于跟随 pan / zoom 计算 screen position。
- `previewSize` 是屏幕固定尺寸，不随 zoom 变化。
- `action` 用于显示“去除背景 / 无损放大 / AI 橡皮擦 / 融图 / 生成中”。

如果为了兼容已有代码继续使用 `CanvasGenerationPreview`，也必须增加：

```ts
action?: AiGenerationRecordAction;
anchorNodeId?: string;
clientTaskId?: string;
title?: string;
description?: string;
errorMessage?: string;
placement?: "right" | "left" | "bottom" | "top" | "center";
screenFixed?: boolean;
```

## 五、创建进度卡的时机

### 5.1 普通生成 / 图生图

在 `runGeneration()` 创建 `runningRecord` 后，立即创建画布进度卡。

现有：

```ts
const canvasPreview = createCanvasGenerationPreview(...)
```

需要升级为：

```ts
const canvasProgress = createCanvasInlineAiTaskProgress(...)
```

锚点规则：

- 有 `canvasFusionPlan.targetImageNodeId`：锚定目标背景图。
- 有 `selectedImage.nodeId`：锚定选中图片。
- 有 `canvasSelectionContext.primaryImageNodeId`：锚定主图片。
- 没有锚点：放在当前可见画布中心。

### 5.2 图片 AI action

这些 action 也必须创建进度卡：

```text
remove_background
upscale
expand
erase
```

触发点通常在：

```text
CanvasWorkspacePage.tsx
App.tsx handleRunCanvasAiAction / runCanvasImageAction
```

要求：

- 用户点击去背景，源图旁边出现“去除背景处理中”动态图。
- 用户点击无损放大，源图旁边出现“无损放大处理中”动态图。
- 用户点击橡皮擦立即生成，源图旁边出现“AI 橡皮擦处理中”动态图。
- 用户点击图片扩展确认后，源图旁边出现“图片扩展处理中”动态图。

### 5.3 融图

融图任务锚点：

- 优先锚定 `canvasFusionPlan.targetImageNodeId`。
- 进度卡标题显示：

```text
AI 融图生成中
```

描述显示：

```text
素材 1 张 · 目标背景 1 张
```

如果有 rough composite 或目标背景缩略图，可以作为 `previewUrl` 做模糊预览。

## 六、画布展示样式

### 6.1 固定屏幕尺寸

进度卡必须固定屏幕尺寸，不随 zoom 缩放。

推荐尺寸：

```text
普通方图任务：180 × 180
横图任务：220 × 150
竖图任务：150 × 220
紧凑任务：160 × 120
```

卡片样式：

```text
border-radius: 12px
border: 1px solid #e4e4e7
background: white / shimmer
shadow: 0 18px 48px rgba(15, 23, 42, 0.16)
ring: running 使用 blue-300/70，failed 使用 red-300
```

底部状态 pill：

```text
Loader icon + 生成中 / 处理中 / 接收结果 / 保存中
```

右上角可显示：

```text
00:08 / 预计 2 分钟
```

### 6.2 位置规则

进度卡默认放在锚定图片右侧 32px。

放置优先级：

1. 右侧。
2. 右侧空间不足，放左侧。
3. 左右都不足，放下方。
4. 下方不足，放上方。
5. 仍不足，放当前视口内最近可见位置。

要求：

- 不遮挡源图主体。
- 不被右侧对话栏盖住。
- 不跑出画布 viewport。
- 多个任务锚定同一图片时，纵向错开 12px，不能完全重叠。

### 6.3 状态文案

根据 action 显示：

```text
text_to_image: 生成中
image_to_image: 图片生成中
annotated_image_edit: 标注编辑中
image_fusion: AI 融图生成中
remove_background: 去除背景处理中
upscale: 无损放大处理中
expand: 图片扩展处理中
erase: AI 橡皮擦处理中
```

phase 文案：

```text
queued: 排队中
uploading: 上传素材
requesting: 调用模型
generating: 生成中
receiving: 接收结果
saving: 保存到画布
completed: 已完成
failed: 失败
```

## 七、实现方案

### 7.1 新增组件

新增：

```text
src/components/canvas/CanvasInlineAiTaskProgressOverlay.tsx
src/components/canvas/CanvasInlineAiTaskProgressCard.tsx
src/components/canvas/canvas-floating-placement.ts
```

`CanvasInlineAiTaskProgressOverlay`：

- 接收 active progress list、viewport、canvas bounds。
- 把 `worldRect` 转换成 screen rect。
- 计算卡片 placement。
- 渲染固定屏幕尺寸卡片。

`CanvasInlineAiTaskProgressCard`：

- 渲染 shimmer / previewUrl / failed / cancelled。
- 显示 action title、phase、elapsed、estimate。

`canvas-floating-placement.ts`：

- 复用 v1.4.38 的 screen overlay 定位思路。
- 处理防遮挡和多任务错位。

### 7.2 与现有 `CanvasGenerationPreviewOverlay` 的关系

建议不要继续扩展旧组件职责，避免混乱。

方案：

1. 保留 `CanvasGenerationPreviewOverlay` 兼容旧的结果占位。
2. 新增 `CanvasInlineAiTaskProgressOverlay` 负责所有任务的画布进度。
3. 完成迁移后，可以把旧 preview overlay 合并或废弃。

如果选择直接改造旧组件，必须改名或明确职责：

```text
CanvasGenerationPreviewOverlay -> CanvasInlineAiTaskProgressOverlay
```

### 7.3 screen 坐标换算

不能把进度卡放进 world layer 中直接跟着 scale。

使用：

```ts
function worldRectToScreenRect(rect, viewport) {
  return {
    left: viewport.panX + rect.x * viewport.zoom,
    top: viewport.panY + rect.y * viewport.zoom,
    width: rect.width * viewport.zoom,
    height: rect.height * viewport.zoom
  };
}
```

卡片自身：

```tsx
style={{
  left: computedLeft,
  top: computedTop,
  width: progress.previewSize.width,
  height: progress.previewSize.height
}}
```

不要对卡片使用：

```text
scale(viewport.zoom)
scale(1 / viewport.zoom)
```

### 7.4 任务状态同步

右侧对话列表和画布进度卡必须来自同一份任务状态。

当 `AiGenerationRecord.progress` 更新时：

- 更新右侧对话列表。
- 同步更新 canvas inline progress。

当任务成功：

- progress `status = success`。
- 如果有最终图 URL，卡片显示 final preview 500ms。
- 最终结果写入画布。
- 卡片 800ms 后淡出移除。

当任务失败：

- progress `status = failed`。
- 卡片显示失败状态和简短原因。
- 3-5 秒后淡出，或保留到用户点击空白处。

当任务取消：

- progress `status = cancelled`。
- 立即停止 shimmer。
- 800ms 后移除。

## 八、和右侧对话列表的关系

右侧对话列表仍然保留完整记录，包括 prompt、参考图、生成结果、错误信息。

画布进度卡只显示高频必要信息：

```text
动作名称
动态图 / 模糊预览
阶段
已用时间 / 预计时间
失败提示
```

两者状态必须一致：

- 右侧显示生成中，画布也显示生成中。
- 右侧任务停止，画布进度卡也停止。
- 右侧失败，画布进度卡也失败。
- 右侧完成，画布卡片过渡到最终结果。

## 九、边界情况

必须处理：

- 用户生成过程中拖动画布：进度卡跟随锚定图片移动。
- 用户缩放画布：进度卡位置跟随，但尺寸不变。
- 用户删除锚定图片：进度卡改放当前视口中心，并显示“源图已删除”。
- 用户切换画布文档：只显示当前文档的 progress。
- 多个任务同时运行：都显示，且错位排列。
- 任务完成写入新图片：进度卡可短暂移动到新图片位置后淡出。
- 右侧面板宽度变化：进度卡重新计算，不被面板遮挡。

## 十、禁止行为

- 禁止只在右侧对话列表显示进度，画布里没有反馈。
- 禁止进度卡随着画布 zoom 变大变小。
- 禁止图片编辑 / 去背景 / 放大 / 扩展 / 橡皮擦不显示画布进度。
- 禁止融图只在右侧显示，画布上看不到目标图片旁的生成反馈。
- 禁止任务失败后仍留下无限转圈。
- 禁止任务取消后继续显示“生成中”。
- 禁止多个任务卡完全重叠。
- 禁止预览卡遮挡底部工具栏或右侧对话栏。

## 十一、验收清单

### 11.1 图片编辑任务

- [ ] 点击去除背景后，源图旁边立即出现动态图进度卡。
- [ ] 点击无损放大后，源图旁边立即出现动态图进度卡。
- [ ] 点击图片扩展确认后，源图旁边立即出现动态图进度卡。
- [ ] 点击橡皮擦立即生成后，源图旁边立即出现动态图进度卡。
- [ ] 完成后卡片显示最终预览并淡出。
- [ ] 失败后卡片显示失败状态，原图不被覆盖。

### 11.2 融图任务

- [ ] 确认融图后，目标背景图旁边出现“AI 融图生成中”动态图卡。
- [ ] 卡片显示素材数量和目标图信息。
- [ ] 右侧对话列表和画布卡片状态一致。
- [ ] 取消任务后画布卡片停止并消失。

### 11.3 普通生成任务

- [ ] 文生图在当前视口可见区域出现进度卡。
- [ ] 图生图锚定参考图片旁边出现进度卡。
- [ ] 生成成功后结果图片落到进度卡附近。

### 11.4 画布交互

- [ ] 25%、50%、100%、200%、400% zoom 下，进度卡尺寸不变。
- [ ] 拖动画布时，进度卡跟随锚定图片位置移动。
- [ ] 多个任务同时运行时，卡片不重叠。
- [ ] 进度卡不遮挡右侧对话栏和底部工具栏。

## 十二、建议验证命令

先查看 `package.json`，使用项目已有脚本。通常需要运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉和真实任务验收需要启动应用：

```bash
npm run tauri:dev
```

真实验收必须填入可用模型 key 后进行，至少覆盖：

1. 去除背景。
2. 无损放大。
3. 图片扩展。
4. AI 橡皮擦。
5. 融图。
6. 普通文生图。

## 十三、交付说明要求

Codex 完成后必须说明：

- 新增或改造了哪个画布进度 overlay 组件。
- 哪些 AI 任务会创建画布内进度卡。
- 进度卡如何锚定源图 / 目标图。
- 进度卡如何保持固定屏幕尺寸。
- 右侧对话列表和画布进度如何共享同一任务状态。
- 成功、失败、取消时分别如何清理进度卡。
- 实际运行了哪些验证命令。
