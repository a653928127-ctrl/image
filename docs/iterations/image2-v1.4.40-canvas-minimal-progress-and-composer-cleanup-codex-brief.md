# Image2 v1.4.40 画布生成进度极简化与对话输入区清理开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复两个用户强感知问题：画布里的生成进度不要做复杂卡片，只需要像一张正在加载的图片；发送对话后，对话输入框内不能继续展示已发送图片、成功原因或失败原因。

## 一、用户问题

### 1.1 画布进度样式过度设计

当前画布旁边的进度展示变成了一个带文字、时间、边框、投影的卡片。用户要的不是新样式卡片，而是类似右侧对话列表里方框框选的灰色动态加载图。

正确理解：

```text
画布上的进度展示 = 一张正在加载的图片占位。
```

它只需要告诉用户“这里正在生成/编辑一张图”，不要额外加复杂 UI。

### 1.2 发送后对话框仍显示已发送图片

截图二中，用户已经发送了对话，但输入区仍然显示箭头所指的图片缩略图。

这是错误的。

正确行为：

```text
发送前：输入区可以显示当前选中图片 / 参考图 / 附件。
发送后：这些内容进入上方聊天记录，输入区立即清空。
```

输入区不能继续显示刚刚发送过的图片。

### 1.3 输入区展示失败原因 / 成功原因

截图二中，失败原因显示在对话输入区附近。用户明确要求：

```text
对话框只是输入新需求的地方，不是结果返回区域。
结果返回、失败原因、成功原因都应该展示在上方聊天窗口 / 对话列表里。
```

因此：

- 生成成功原因不能显示在输入框里。
- 生成失败原因不能显示在输入框里。
- 已发送任务的错误信息只能出现在对应的聊天记录 / 任务卡片中。

## 二、当前代码定位

主要文件：

```text
src/components/canvas/CanvasGenerationPreviewOverlay.tsx
src/components/canvas/CanvasGenerationPreviewShimmer.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/AttachmentStrip.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/app/App.tsx
src/features/generation/types.ts
```

当前相关实现：

- `CanvasGenerationPreviewOverlay` 会在画布中渲染进度预览。
- `GenerationComposer` 有本地 `prompt` 和 `attachments` state。
- `CanvasGenerationSidebar` 会通过 `headerSlot` 注入选中图片 chip / 多选 chip。
- `submitAndClearSelection()` 会在提交前清空选择，但如果 `onSubmitGeneration()` 返回 `false` 会恢复选择。
- `handleRunCanvasAiAction()` 和 `runGeneration()` 中多处使用 `setGenerationMessage(errorMessage)` 或 `setGenerationMessage("生成完成...")`。
- `generationMessage` 会作为 `statusMessage` 传给 `GenerationComposer`，显示在输入区内部。

## 三、核心原则

### 3.1 输入区只负责草稿

`GenerationComposer` 只允许展示：

- 当前未发送的 prompt。
- 当前未发送的附件。
- 当前未发送的选中上下文提示。
- 前置校验提示，例如“请先选择模型”“请先输入内容”。

它不允许展示：

- 已发送图片。
- 已发送 prompt 的引用图。
- 已完成任务的成功原因。
- 已失败任务的错误原因。
- 模型返回内容。

### 3.2 聊天列表负责已发送内容和结果

`CanvasGenerationConversationList` 负责展示：

- 用户已发送的 prompt。
- 发送时携带的选中图片 / 多图 / 标注上下文。
- 运行中状态。
- 成功结果。
- 失败原因。
- 取消状态。

### 3.3 画布进度只是一张加载中的图

画布内生成进度不要设计成信息卡，不要像 toast，不要像状态面板。

它应该像：

```text
一张灰色 shimmer 图片占位
```

## 四、画布进度展示极简化

### 4.1 样式要求

文件：

```text
src/components/canvas/CanvasGenerationPreviewOverlay.tsx
src/components/canvas/CanvasGenerationPreviewShimmer.tsx
```

画布进度只保留：

- 灰色动态 shimmer。
- 图片圆角。
- 轻微边框可选。
- 失败时可显示极简失败态。

必须移除：

- 大投影。
- 蓝色 ring。
- 独立标题。
- 已用时间 / 预计时间。
- 右上角时间。
- 底部状态 pill。
- 复杂卡片边框。
- 与右侧卡片相同的信息布局。

推荐样式：

```tsx
<div className="pointer-events-none absolute overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
  <CanvasGenerationPreviewShimmer className="h-full w-full" />
</div>
```

如果需要状态文字，只允许使用非常轻的底部小字：

```text
生成中
```

但优先不显示文字，保持“加载图片”的感觉。

### 4.2 尺寸和位置

画布进度占位应该等同于“即将生成出来的图片”：

- 文生图：放在将要插入的位置。
- 图生图 / 选中图片编辑：放在源图旁边或结果将插入的位置。
- 去背景 / 放大 / 扩展 / 橡皮擦：放在源图旁边。
- 融图：放在目标图旁边。

占位的宽高可以使用当前结果预估尺寸，但视觉上就是图片占位，不是任务卡。

### 4.3 与右侧对话列表分工

右侧对话列表继续展示：

- 已用时间。
- 预计时间。
- 模型名。
- 状态文案。
- 错误原因。

画布进度不重复这些信息。

## 五、发送后输入区彻底清空

### 5.1 `GenerationComposer` 发送行为

文件：

```text
src/components/generation/GenerationComposer.tsx
```

当前 `handleSubmit()` 已经先执行：

```ts
setPrompt("");
setAttachments([]);
```

但如果 `onSubmitGeneration()` 返回 `false`，会恢复：

```ts
setPrompt(normalizedPrompt);
setAttachments(submittedAttachments);
```

需要区分两种失败：

#### 前置校验失败

例如：

- 没有输入 prompt。
- 没有选择模型。
- 没有 key，需要弹 key 配置。
- 用户没有选中必须的图片。

这种可以返回 `accepted: false`，允许保留草稿。

#### 任务已接受，后续生成失败

例如：

- 上游 502。
- 模型协议不适配。
- 网络超时。
- 模型返回错误。

这种必须视为：

```text
已发送成功，但任务失败。
```

输入区不能恢复 prompt 和附件。

推荐把提交返回类型从 boolean 改成：

```ts
type SubmitGenerationResult =
  | { accepted: true }
  | { accepted: false; restoreDraft: true; reason?: string }
  | { accepted: false; restoreDraft: false; reason?: string };
```

如果暂时不改类型，必须约定：

```text
只要已经创建聊天记录 / generation record / task record，就返回 true。
```

后续失败也返回 `true`，错误写入对应 record。

### 5.2 清空 headerSlot 的选中图片

输入区里的图片缩略图不只来自 `AttachmentStrip`，还可能来自：

```text
SelectedImageContextChip
SelectedImagesContextChip
CanvasSelectionContextChip
```

这些由 `CanvasGenerationSidebar` 的 `headerSlot` 渲染。

要求：

- 点击发送后立即清空当前 selection context。
- 已发送的 selection snapshot 进入对话列表记录。
- 即使后续生成失败，也不要把 selection 恢复到输入区。

当前 `submitAndClearSelection()` 逻辑需要调整：

```ts
const submitted = await onSubmitGeneration(request);
if (!submitted && shouldClearSelection) {
  onRestoreSelection(...)
}
```

必须改为：

```text
只有前置校验失败才恢复选择。
任务已创建后失败，不恢复选择。
```

如果继续使用 boolean：

- `runGeneration()` 创建 record 后，无论最终成功/失败，都返回 `true`。
- `handleRunCanvasAiAction()` 创建 record 后，无论最终成功/失败，都返回 `true`。
- 只有没创建 record 的前置错误返回 `false`。

## 六、输入区禁止显示结果 / 错误

### 6.1 禁止用 `generationMessage` 展示任务结果

文件：

```text
src/app/App.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/generation/GenerationComposer.tsx
```

当前多处代码会：

```ts
setGenerationMessage(errorMessage);
setGenerationMessage("生成完成，已放入画布。");
setGenerationMessage("处理完成，但目标图片已不存在，结果未写入画布。");
```

这些不应该显示在输入区。

要求：

- `generationMessage` 只用于发送前的轻提示。
- 任务创建后的成功 / 失败 / 取消信息，写入 `AiGenerationRecord`。
- `GenerationComposer.statusMessage` 不展示 record 的结果信息。

建议拆分状态：

```ts
const [composerValidationMessage, setComposerValidationMessage] = useState("");
```

只在这些场景设置：

- 请先选择模型。
- 请先填写 key。
- 请先选中图片。
- 当前模型不支持该功能。

不要在这些场景设置：

- 上游 502。
- 生成失败。
- 生成完成。
- 处理完成。
- 已放入画布。

### 6.2 错误进入聊天任务卡

失败时只更新对应 record：

```ts
updateAiGenerationRecord(recordId, {
  status: "failed",
  errorCode,
  errorMessage,
  ...
});
```

`CanvasGenerationConversationList` 展示错误。

输入区不展示。

### 6.3 成功进入聊天任务卡

成功时只更新：

```ts
status: "success"
results
resultSummary
```

`CanvasGenerationConversationList` 展示结果和摘要。

输入区不展示“生成完成”。

## 七、Canvas AI Action 返回值修复

文件：

```text
src/app/App.tsx
```

`handleRunCanvasAiAction()` 当前在生成失败时可能返回 `false`：

```ts
if (!result.ok) {
  ...
  return false;
}
```

这会导致上层误以为“没有发送成功”，从而恢复 selection 或输入上下文。

必须改为：

```ts
if (!result.ok) {
  updateAiGenerationRecord(...failed...);
  markCanvasGenerationPreviewFailed(...);
  return true; // 任务已经被接受，只是执行失败
}
```

取消任务也一样：

- 如果用户已经点击发送并创建了 record，取消属于任务结果状态。
- 返回 `true`，不要恢复输入区图片。

只有这些情况返回 `false`：

- 没有 currentDocument。
- 没有 sourceNode / sourceAsset。
- 没有 provider。
- provider disabled。
- key 缺失且需要打开 key 弹窗。
- action 参数缺失，例如 erase 没有 mask。
- 模型不支持，且还没有创建 record。

## 八、对话列表展示要求

### 8.1 用户消息卡必须保留发送内容

发送后，上方聊天记录应该展示：

- 用户 prompt。
- 当时的参考图片缩略图。
- 当时的选中图片 / 多选上下文。
- 当时的画笔 / 箭头 / 标注摘要。

这样输入区清空后，用户仍然知道自己发送了什么。

### 8.2 失败卡显示错误

失败卡显示：

```text
当前图片编辑请求未被上游接受，请检查该模型/代理的图片编辑协议适配。
```

不要把完整重复的 502 长错误堆到输入区。

可以在任务卡里做折叠：

```text
简短错误
查看技术详情
```

## 九、验收清单

### 9.1 画布进度样式

- [ ] 生成中画布只显示灰色动态图片占位。
- [ ] 没有大投影。
- [ ] 没有蓝色 ring。
- [ ] 没有时间标题。
- [ ] 没有复杂状态卡片。
- [ ] 看起来像一张正在加载的图，而不是新 UI 卡片。

### 9.2 发送后输入区清理

- [ ] 输入 prompt + 选中图片后点击发送，输入区 prompt 立即清空。
- [ ] 输入区图片缩略图立即消失。
- [ ] 输入区不再展示刚发送的选中图片 chip。
- [ ] 上方聊天列表展示刚发送的 prompt 和图片上下文。
- [ ] 生成失败后，输入区图片不会恢复。
- [ ] 生成失败后，输入区 prompt 不会恢复。

### 9.3 错误展示位置

- [ ] 上游 502 错误只显示在对应任务卡里。
- [ ] 输入框内不显示失败原因。
- [ ] 输入框内不显示成功原因。
- [ ] 输入框内不显示“生成完成，已放入画布”。
- [ ] 输入框内不显示“处理完成，但目标图片已不存在”。

### 9.4 返回值语义

- [ ] 任务已创建后失败，submit 返回 accepted / true。
- [ ] 任务已创建后取消，submit 返回 accepted / true。
- [ ] 只有前置校验失败才恢复草稿和选择。

### 9.5 回归

- [ ] 前置校验失败时，用户输入不丢失。
- [ ] key 缺失弹窗场景仍能保留待提交请求。
- [ ] 重新发送 / 复用提示词功能仍可把内容放回输入区。
- [ ] 右侧对话列表仍能展示成功结果和失败原因。
- [ ] 画布上的加载占位完成后正常替换或淡出。

## 十、建议修改点

### 10.1 `GenerationComposer`

建议：

- 支持结构化 submit result。
- 或在 boolean 保持不变时，严格约定 true = 已接受任务。
- `statusMessage` 仅保留前置校验提示。

### 10.2 `CanvasGenerationSidebar`

建议：

- `submitAndClearSelection()` 根据结构化结果判断是否恢复 selection。
- 已接受任务后绝不恢复 selection。
- `headerSlot` 只展示未发送上下文。

### 10.3 `App.tsx`

建议：

- 任务创建后失败不要 `setGenerationMessage(errorMessage)`。
- 任务成功不要 `setGenerationMessage("生成完成...")`。
- `handleRunCanvasAiAction()` 任务已创建后失败返回 true。
- `runGeneration()` 的失败结果只更新 record。

### 10.4 `CanvasGenerationPreviewOverlay`

建议：

- 移除复杂 card 样式。
- 只渲染灰色 shimmer 图片。
- 失败态保持极简。

## 十一、建议验证命令

先查看 `package.json`，使用项目已有脚本。通常需要运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉和真实任务验收需要：

```bash
npm run tauri:dev
```

真实验收场景：

1. 选中图片，输入“把狗狗放到画笔画的箭头所指的图中间”。
2. 点击发送。
3. 确认输入区图片立即消失。
4. 确认上方聊天列表显示发送内容。
5. 模拟或触发上游 502。
6. 确认错误只显示在任务卡里，不显示在输入区。
7. 确认画布里只有灰色动态图占位，不是复杂卡片。

## 十二、交付说明要求

Codex 完成后必须说明：

- 画布进度样式如何简化。
- 输入区和聊天列表的职责边界如何调整。
- 哪些 `setGenerationMessage` 被移除或改为前置校验。
- 任务失败后为什么不再恢复输入区图片。
- `handleRunCanvasAiAction` / `runGeneration` 的返回值语义如何修正。
- 实际运行了哪些验证命令。
