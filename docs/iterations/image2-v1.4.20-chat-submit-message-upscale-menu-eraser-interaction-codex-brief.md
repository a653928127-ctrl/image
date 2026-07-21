# Image2 v1.4.20 对话发送归档、无损放大弹窗层级与 AI 橡皮擦交互完善开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次修复三个用户可见问题：发送后输入内容仍停留在对话框；无损放大选项弹窗被图片尺寸标签遮挡；点击橡皮擦后需要进入真正的“画笔圈选 + 留下涂抹痕迹 + 立即生成擦除结果”的交互模式。

## 一、用户需求

### 1.1 发送后内容进入对话列表

用户在右侧对话框输入指令并点击发送后：

- 输入框内容应该立即清空。
- 用户刚发送的内容应该出现在上方对话列表中。
- 不应该还停留在输入框内。
- 即使 AI 还在生成中，用户消息也应该已经进入对话历史。

当前截图中，用户发送后下方输入区仍显示同一段内容，导致用户感觉“没有发送出去”。

### 1.2 无损放大弹窗不能被尺寸标签挡住

点击无损放大后弹出 2K-8K 选项时，图片底部的 `1024 × 1024` 尺寸标签现在盖住弹窗选项。

正确行为：

- 放大选项弹窗应该在最上层。
- 图片尺寸标签不应该挡住弹窗。
- 打开弹窗时可以隐藏尺寸标签，或让弹窗 z-index 高于尺寸标签。

### 1.3 AI 橡皮擦必须是真正可画可生成

点击图片上方橡皮擦 icon 后：

- 鼠标应该变成类似橡皮擦的圆形画笔 cursor。
- 图片旁边出现橡皮擦工具浮窗。
- 浮窗里有画笔大小 slider。
- 用户画到哪里，哪里就出现可见的涂抹痕迹。
- 画完后按钮变为可点击的「立即生成」。
- 点击「立即生成」后，AI 根据用户涂抹区域擦除对应内容。
- 没有涂抹时「立即生成」置灰。

这不是普通画笔，也不是 UI 假效果。最终必须生成新图片结果。

## 二、当前代码定位

前端：

```text
src/components/generation/GenerationComposer.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasUpscaleResolutionMenu.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/components/canvas/CanvasAiEraserOverlay.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/app/App.tsx
```

后端：

```text
src-tauri/src/lib.rs
```

当前已知现状：

- `GenerationComposer.handleSubmit()` 等待 `onSubmitGeneration()` 返回 true 后才清空输入框。
- 如果生成请求处于 running 或后续状态更新没及时返回 true，输入框会继续显示旧内容。
- `CanvasUpscaleResolutionMenu` 的 `z-40` 可能低于选中图片尺寸 badge 或选中 overlay。
- `CanvasAiEraserOverlay` 已有 brush size、strokes、mask payload、previewUrl、onApply 的基础逻辑，但 UI 和体验还不符合用户参考图。

## 三、发送后对话归档修复

### 3.1 正确交互

点击发送后立即发生：

```text
输入框内容 -> 创建用户消息卡片 -> 输入框清空 -> AI 卡片进入生成中
```

不要等模型返回成功后才清空输入框。

### 3.2 新增用户消息记录

当前 `AiGenerationRecord` 主要表达 AI 生成记录。右侧对话列表需要能展示用户消息。

建议新增轻量类型：

```ts
export type CanvasConversationMessage =
  | {
      id: string;
      type: "user";
      canvasDocumentId: string;
      prompt: string;
      selectedImageAssetId?: string;
      selectedImageUrl?: string;
      createdAt: string;
    }
  | {
      id: string;
      type: "generation";
      recordId: string;
    };
```

如果不想新增完整存储，也可以在 `AiGenerationRecord` running record 中增加：

```ts
userPromptCommitted: true
```

并让对话列表先渲染用户 prompt，再渲染 AI 生成状态卡片。

### 3.3 `GenerationComposer` 修改

当前：

```ts
const submitted = await onSubmitGeneration(...);
if (submitted) {
  setPrompt("");
}
```

建议调整：

```ts
const submittedPrompt = normalizedPrompt;
setPrompt("");
const submitted = await onSubmitGeneration(...);
if (!submitted) {
  // 只有同步校验失败时才恢复输入，例如没有 key、没有选中图片、空 prompt。
  setPrompt(submittedPrompt);
}
```

更好的做法是让 `onSubmitGeneration()` 区分：

```ts
type SubmitGenerationResult =
  | { accepted: true }
  | { accepted: false; reason: string; restorePrompt?: boolean };
```

只要请求已进入 running record，就算最终失败，也不恢复输入框内容，因为用户消息已经在对话列表中。

### 3.4 验收

- [ ] 点击发送后输入框立即清空。
- [ ] 用户输入内容立即出现在对话列表。
- [ ] AI 生成中卡片紧接着出现。
- [ ] 生成失败后用户原始指令仍在列表中，不回填到输入框。
- [ ] 只有前置校验失败时才保留或恢复输入框内容。

## 四、无损放大弹窗层级修复

### 4.1 问题

截图中 `1024 × 1024` 尺寸标签遮住了 5K 选项，说明弹窗层级或选中 overlay 层级错误。

### 4.2 修改要求

打开无损放大菜单时：

- `CanvasUpscaleResolutionMenu` 必须高于尺寸 badge。
- 尺寸 badge 可以临时隐藏。
- 菜单不能被 resize handles、selection ring、toolbar、badge 覆盖。

推荐策略：

1. 在 `CanvasImageAiActionBar` 中维护 `upscaleMenuOpen`。
2. 当 `upscaleMenuOpen === true` 时，向 `CanvasImageNode` 传递：

```ts
hideSelectionSizeBadge: true
```

3. `CanvasSelectionSizeBadge` 在菜单打开时不渲染。
4. 同时把菜单 z-index 提升到比 badge 更高：

```tsx
className="... z-[100]"
```

### 4.3 菜单定位

弹窗应该贴近无损放大 icon，而不是跑到图片底部。

要求：

- 菜单打开时，左上/右上边缘不能被图片裁切。
- 如果图片上方空间不足，菜单自动向下或向侧边展开。
- 弹窗宽度固定，文字不换行。
- 选项行高度稳定。

### 4.4 验收

- [ ] 打开无损放大菜单时，`1024 × 1024` 尺寸标签不遮挡选项。
- [ ] 2K-8K 每一项都完整可点。
- [ ] 鼠标 hover 不会被尺寸标签抢走。
- [ ] 点击外部关闭菜单后，尺寸标签恢复。

## 五、AI 橡皮擦交互完善

### 5.1 进入橡皮擦模式

点击橡皮擦 icon 后：

```text
选中图片进入 AI 橡皮擦编辑模式
普通拖拽/缩放暂时禁用
显示橡皮擦工具浮窗
图片上显示可绘制 overlay
鼠标变成圆形橡皮擦 cursor
```

不要点击后直接调用模型。

### 5.2 橡皮擦工具浮窗

浮窗样式参考截图 3/4：

```text
橡皮工具                    撤销
slider 调整画笔大小
[取消] [立即生成]
```

要求：

- 标题：`橡皮工具`
- 右上角：撤销上一笔 icon
- slider：调整画笔大小
- 左按钮：`取消`
- 右按钮：`立即生成`
- 没有涂抹时，`立即生成` 置灰
- 有涂抹后，`立即生成` 黑底可点击
- 生成中按钮显示 loading，文案 `处理中`

建议替换当前文案：

```text
应用 -> 立即生成
清除涂抹 -> 撤销/清空
```

### 5.3 橡皮擦 cursor

鼠标在图片上移动时显示圆形工具：

- 圆圈大小等于 brush size。
- 圆圈边框清楚，例如 `rgba(239, 68, 68, 0.9)`。
- 圆圈内部轻微透明。
- 鼠标离开图片时隐藏。
- 生成中 cursor 显示 wait，不允许继续画。

### 5.4 涂抹痕迹

用户画过的区域必须清晰可见，类似截图 4 的半透明蓝紫色痕迹。

要求：

- 涂抹区域使用半透明颜色，例如 `rgba(79, 70, 229, 0.42)`。
- 每笔 stroke 圆角、边缘平滑。
- 多笔涂抹叠加显示。
- 涂抹不应该改变原图，只是 mask overlay。
- 撤销上一笔能移除最后一条 stroke。
- 清空能移除全部 stroke。

### 5.5 mask 生成

点击「立即生成」后：

1. 基于原图真实像素尺寸生成 PNG mask。
2. mask 尺寸必须等于 `asset.width × asset.height`。
3. 用户涂抹区域在 mask 中应为透明区域，未涂抹区域为不透明区域。
4. 把 mask 传给后端 `run_canvas_image_action`，action 为 `erase`。
5. 后端调用真实图片编辑接口，清除 mask 区域并自然补全。

注意：

- 不能只在前端把涂抹区域盖白。
- 不能只删除 overlay。
- 不能把 mask 尺寸做成画布显示尺寸。

### 5.6 结果策略

点击「立即生成」成功后：

- 默认替换当前图片节点 assetId，或按既有产品策略追加结果。
- 必须写入 undo/redo 历史。
- 退出橡皮擦模式。
- 清除 overlay stroke。

失败时：

- 保留原图。
- 可以保留涂抹区域，方便用户重试。
- 显示明确错误。

### 5.7 与基础交互互斥

橡皮擦模式开启时：

- 禁用图片拖拽。
- 禁用图片 resize。
- 禁用右键菜单。
- 禁用顶部其他 AI action。

退出橡皮擦模式后：

- 恢复拖拽。
- 恢复 resize。
- 恢复右键菜单。

## 六、后端要求

后端已有 `erase` action 和 mask 校验方向，但必须确认：

- `RunCanvasImageActionRequest.mask` 必填。
- mask mimeType 必须是 `image/png`。
- mask width/height 必须等于 source image width/height。
- mask 中必须有透明像素，否则返回 `CANVAS_AI_MASK_EMPTY`。
- 调用真实 `/images/edits` 或 provider 图片编辑接口。
- 成功后保存真实生成结果。
- 失败不替换原图。

错误提示：

```text
请先涂抹要清除的区域。
当前模型不支持 AI 橡皮擦。
涂抹区域和图片尺寸不匹配，请重新涂抹。
AI 橡皮擦处理失败，请稍后重试。
```

## 七、验收清单

### 7.1 对话发送

- [ ] 输入内容点击发送后，输入框立即清空。
- [ ] 用户消息立即出现在对话列表。
- [ ] AI 生成中卡片显示在用户消息下面。
- [ ] 生成失败后，用户消息仍保留在列表。
- [ ] 前置校验失败时，输入框内容不丢失。

### 7.2 无损放大菜单

- [ ] 打开 2K-8K 菜单时，尺寸标签不遮挡选项。
- [ ] 菜单完整显示每个选项。
- [ ] 点击外部关闭后尺寸标签恢复。
- [ ] 选择任意档位后菜单关闭并开始处理。

### 7.3 橡皮擦工具

- [ ] 点击橡皮擦 icon 后出现橡皮擦工具浮窗。
- [ ] 图片上出现圆形橡皮擦 cursor。
- [ ] 调整 slider 后 cursor 大小变化。
- [ ] 鼠标涂抹后图片上出现半透明涂抹痕迹。
- [ ] 没有涂抹时「立即生成」置灰。
- [ ] 有涂抹后「立即生成」可点击。
- [ ] 撤销能撤销上一笔。
- [ ] 取消能退出橡皮擦模式。
- [ ] 点击立即生成后真实调用 AI 擦除。
- [ ] 成功后结果写回画布并退出橡皮擦模式。
- [ ] 失败后原图不变。

### 7.4 回归

- [ ] 橡皮擦退出后图片可拖拽。
- [ ] 橡皮擦退出后图片可缩放。
- [ ] 右键菜单仍正常。
- [ ] 去除背景和无损放大仍正常。

## 八、建议验证命令

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实 AI 橡皮擦，还需要：

```bash
npm run tauri:dev
```

真实验收：

1. 在右侧输入一条生成指令并发送，确认输入框立即清空。
2. 打开无损放大菜单，确认尺寸标签不遮挡。
3. 选中图片点击橡皮擦。
4. 调整画笔大小并涂抹。
5. 点击立即生成，确认 AI 擦除结果真实写回画布。

## 九、交付说明要求

Codex 完成后必须说明：

- 发送后消息如何进入对话列表。
- 输入框何时清空，前置校验失败时如何保留。
- 放大菜单如何避免被尺寸标签遮挡。
- 橡皮擦 cursor、涂抹痕迹、画笔大小如何实现。
- mask 如何生成并传给后端。
- AI 擦除成功后是替换原图还是追加结果。
- 实际运行了哪些验证命令。
