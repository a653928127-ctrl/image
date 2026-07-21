# Image2 v1.4.26 无边画布 AI 图片扩展 / Outpainting 开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次新增“图片扩展”功能：用户选中无边画布里的图片后，可以向上、下、左、右任意拖拽扩展画面，并在确认消耗模型后调用真实 AI 图片编辑能力补全扩展区域。

## 一、用户需求

用户在无边画布中选中图片后，图片上方的 AI 快捷工具栏需要新增一个“图片扩展”功能。

正确行为：

1. 选中图片后，图片上方 AI 工具栏展示图片扩展 icon。
2. 点击图片扩展 icon 后，不要立刻调用模型，而是进入扩展编辑模式。
3. 用户可以自由向上、下、左、右拖拽扩展边界，也可以通过数值输入精确调整。
4. 扩展区域用半透明预览显示，用户能看清原图范围和新增区域。
5. 点击“确认扩展”前必须弹出二次确认，因为这个操作会消耗模型额度。
6. 用户确认后，才调用真实 AI 模型进行 outpainting / image edit。
7. 生成完成后，图片在画布中变成扩展后的新图片，原图内容位置不能乱。
8. 如果当前模型没有 key、key 无效、模型不支持图片编辑，图片扩展按钮需要置灰或给出明确提示。

这不是 UI 假功能，也不是把图片拉伸、模糊、复制边缘。必须真实调用支持图片编辑 / outpainting 的模型进行扩展填充。

## 二、当前代码定位

前端：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/features/generation/types.ts
src/features/generation/canvas-ai-actions.ts
src/app/App.tsx
src/lib/tauri/commands.ts
```

后端：

```text
src-tauri/src/lib.rs
```

当前相关现状：

- `CanvasImageAiActionBar` 只有去除背景、无损放大、橡皮擦三个 AI 快捷按钮。
- `CanvasAiActionKind` 当前为 `"remove_background" | "upscale" | "erase"`。
- `CanvasAiActionCapability` 当前包含 `removeBackground`、`upscale`、`erase`。
- `RunCanvasImageActionRequest.action` 当前只支持 `"remove_background" | "upscale" | "erase"`。
- 需要新增 `"expand"` 动作，并把它接入当前选中模型、key 校验、任务状态、右侧对话列表和画布节点更新流程。

## 三、产品交互

### 3.1 工具栏新增 icon

文件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
```

选中图片后的 AI 快捷工具栏建议顺序：

```text
去除背景 icon
无损放大 icon
图片扩展 icon
橡皮擦 icon
```

要求：

- 使用 lucide icon，推荐 `Expand`、`Scan` 或 `Maximize2`，不要手写 SVG。
- 按钮只展示 icon，hover / title / aria-label 显示“图片扩展”。
- 按钮尺寸、圆角、边框、hover 样式与现有 AI 工具栏一致。
- 当前模型缺少 key 或不支持图片扩展时，按钮置灰。
- 置灰按钮点击时不要静默无反应，需要提示原因，例如：

```text
当前模型未开启图片扩展能力，请选择支持图片编辑的模型并填写 key。
```

### 3.2 点击后进入扩展编辑模式

点击图片扩展 icon 后：

```text
选中图片进入 image-expand-edit 模式
图片原始范围保持蓝色选中边框
图片外侧出现可拖拽扩展边界
显示扩展工具浮窗
普通拖拽图片和 resize 暂时禁用
```

不要点击 icon 就直接消耗模型。

新增交互状态建议：

```ts
type CanvasInteraction =
  | ...
  | {
      type: "image-expand-edit";
      imageNodeId: string;
      originalBounds: { x: number; y: number; width: number; height: number };
      marginsWorld: { top: number; right: number; bottom: number; left: number };
    };
```

### 3.3 扩展方式

用户需要可以“随意向上下左右 AI 扩展填充”，所以不能只给固定方向按钮。

必须支持：

- 拖拽上边界向上扩展。
- 拖拽右边界向右扩展。
- 拖拽下边界向下扩展。
- 拖拽左边界向左扩展。
- 拖拽四个角，同时扩展两个方向。
- 工具浮窗里支持输入或 stepper 调整 `上 / 右 / 下 / 左` 扩展像素。
- 扩展值最小为 0，不允许负数，不要把这个功能变成裁剪功能。

扩展预览：

- 原图范围保持清晰可见。
- 新增区域显示半透明蓝色或棋盘格预览。
- 新增区域需要在图片外侧，而不是盖住原图。
- 显示新尺寸，例如：

```text
原始 1024 × 1024
扩展后 1536 × 1280
左 +256 / 右 +256 / 下 +256
```

### 3.4 扩展工具浮窗

进入扩展模式后，在图片旁边显示一个小浮窗。

浮窗内容：

```text
图片扩展
上  [ - ] 0 px    [ + ]
右  [ - ] 256 px  [ + ]
下  [ - ] 256 px  [ + ]
左  [ - ] 0 px    [ + ]

取消       确认扩展
```

要求：

- 浮窗不要挡住主要拖拽区域。
- 浮窗层级高于尺寸标签、选中框和图片扩展预览。
- 点击取消退出扩展模式，不修改图片，不调用模型。
- 没有任何扩展值时，“确认扩展”置灰。

### 3.5 消耗模型前二次确认

点击“确认扩展”后，必须先弹出确认弹窗。

确认弹窗文案建议：

```text
确认使用 AI 图片扩展？

本次会调用当前选中的模型并消耗模型额度。

模型：GPT Image 2
扩展后尺寸：1536 × 1280
扩展方向：右 +256px，下 +256px
预计消耗：1 次图片编辑调用

取消        确认并开始扩展
```

要求：

- 在用户点击“确认并开始扩展”之前，不允许发送任何模型请求。
- 如果能读取供应商用量或本地估算，显示预计消耗。
- 如果无法准确估算，显示：

```text
预计消耗：以模型服务商实际计费为准
```

- 用户确认后，关闭弹窗，创建生成任务，右侧对话列表显示生成中状态。

## 四、数据结构修改

### 4.1 AI 动作类型

文件：

```text
src/features/generation/types.ts
```

修改：

```ts
export type CanvasAiActionKind =
  | "remove_background"
  | "upscale"
  | "erase"
  | "expand";
```

### 4.2 扩展请求参数

新增：

```ts
export type CanvasImageExpandRequest = {
  topPx: number;
  rightPx: number;
  bottomPx: number;
  leftPx: number;
  targetWidth: number;
  targetHeight: number;
  originalOffsetX: number;
  originalOffsetY: number;
  prompt?: string;
};
```

说明：

- `topPx/rightPx/bottomPx/leftPx` 是基于原始图片像素的扩展量。
- `targetWidth/targetHeight` 是扩展后的输出图片像素尺寸。
- `originalOffsetX/originalOffsetY` 是原图粘贴到扩展画布中的位置。
- `prompt` 可选，默认使用自然扩展提示词；如果右侧对话框有用户补充要求，可以带入。

修改：

```ts
export type CanvasAiActionRunOptions = {
  upscale?: CanvasUpscaleRequest;
  expand?: CanvasImageExpandRequest;
};
```

### 4.3 模型能力

修改：

```ts
export type CanvasAiActionCapability = {
  removeBackground: boolean;
  upscale: boolean;
  erase: boolean;
  expand: boolean;
  maxInputBytes?: number;
  maxMaskBytes?: number;
  maxExpandWidth?: number;
  maxExpandHeight?: number;
  supportedInputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  supportedMaskFormats?: Array<"png">;
  supportedOutputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  upscaleScales?: Array<2 | 4>;
};
```

规则：

- 支持 `imageToImage` 且支持 `maskEdit` 的模型，才可以开启 `expand`。
- 自定义模型如果选择 OpenAI Images 兼容协议，并且勾选支持图片编辑，可以开启 `expand`。
- 没有 key 时 `expand` 按钮置灰。
- key 有效但模型不支持图片编辑时，提示“不支持图片扩展”。

### 4.4 Tauri command 请求

文件：

```text
src/lib/tauri/commands.ts
```

修改：

```ts
export type RunCanvasImageActionRequest = {
  ...
  action: "remove_background" | "upscale" | "erase" | "expand";
  expand?: CanvasImageExpandRequest;
};
```

Rust 侧同步扩展对应 request 类型。

## 五、坐标和尺寸换算

图片在画布上有显示尺寸，模型处理需要原图像素尺寸。必须做清晰换算。

设：

```text
sourceWidth = 原图像素宽度
sourceHeight = 原图像素高度
node.width = 画布上图片显示宽度
node.height = 画布上图片显示高度
```

换算：

```ts
const pxPerWorldX = sourceWidth / node.width;
const pxPerWorldY = sourceHeight / node.height;

const leftPx = Math.round(leftWorld * pxPerWorldX);
const rightPx = Math.round(rightWorld * pxPerWorldX);
const topPx = Math.round(topWorld * pxPerWorldY);
const bottomPx = Math.round(bottomWorld * pxPerWorldY);

const targetWidth = sourceWidth + leftPx + rightPx;
const targetHeight = sourceHeight + topPx + bottomPx;
```

生成完成后更新画布节点：

```ts
newNode.x = oldNode.x - leftWorld;
newNode.y = oldNode.y - topWorld;
newNode.width = oldNode.width + leftWorld + rightWorld;
newNode.height = oldNode.height + topWorld + bottomWorld;
```

这样可以保证：

- 向右、向下扩展时，图片左上角不动。
- 向左、向上扩展时，新图片节点向左/向上变大，但原图内容在画布中的视觉位置不变。
- 用户不会感觉原图被模型“挪走”。

## 六、真实 AI 扩展实现

后端必须实现真实 outpainting / image edit，不允许前端假填充。

### 6.1 后端处理流程

Rust / Tauri command 接到 `"expand"` 后：

1. 校验 providerId、modelId、key 状态和模型能力。
2. 读取 source image。
3. 按 `targetWidth/targetHeight` 创建透明 RGBA 扩展画布。
4. 将原图粘贴到：

```text
x = leftPx
y = topPx
```

5. 创建 mask：

```text
原图区域：不编辑
新增扩展区域：允许模型生成
```

6. 调用支持图片编辑的真实模型。
7. 拿到模型返回图后，把原图重新覆盖合成到原图区域，确保原图像素不被改变。
8. 保存新 asset。
9. 返回新图片 asset、真实宽高和任务状态。

### 6.2 OpenAI Images 兼容协议建议

如果模型使用 OpenAI Images 兼容格式，优先走 image edit/outpainting 能力。

请求语义：

```text
image: 扩展后的透明底图，原图贴在指定 offset
mask: 仅新增区域允许编辑
prompt: 自然延展图片场景，保持原图内容不变，只补全透明扩展区域
size: targetWidth x targetHeight 或供应商支持的最接近尺寸
```

默认提示词建议：

```text
Extend the image naturally into the transparent areas.
Keep the original image content unchanged.
Only generate plausible continuation for the expanded canvas.
Do not add text, watermark, border, or UI elements.
```

如果用户在右侧对话中写了补充要求，例如：

```text
把草地往右扩展，保持同样的光线
```

则把用户要求附加到 prompt 中。

### 6.3 尺寸限制

不同模型支持的输出尺寸不同，不能盲目提交超限请求。

要求：

- 根据模型能力读取 `maxExpandWidth/maxExpandHeight`。
- 如果目标尺寸超限，确认按钮置灰并提示：

```text
当前模型最多支持扩展到 4096 × 4096，请缩小扩展范围。
```

- 如果供应商只支持固定尺寸，需要在后端做适配：
  - 能真实生成并裁切/缩放到目标尺寸时才允许。
  - 不能保证真实结果时直接提示不支持，不要假装成功。

## 七、右侧对话列表和生成状态

开始扩展后，右侧对话列表需要新增一条任务卡片。

卡片信息：

```text
AI 图片扩展
基于选中图片
模型：GPT Image 2
扩展后：1536 × 1280
状态：生成中 / 已完成 / 已失败 / 已取消
已用时间：00:08
预计时间：约 2 分钟
```

生成中：

- 使用之前流式预览文档里的灰色动态占位或模糊预览。
- 发送按钮切换为停止按钮。
- 点击停止调用取消任务，不应继续写回画布。

完成后：

- 卡片显示最终图缩略图。
- 画布选中扩展后的新图片。
- 右侧状态显示“生成完成，已放入画布”或“已更新选中图片”。

失败后：

- 保留原图和扩展编辑参数。
- 显示可读错误，例如：

```text
图片扩展失败：当前模型网络超时，请稍后重试。
```

不要只展示 `error code: 524`。

## 八、前端状态和性能要求

遵循 React 规范：

- 不要在父组件函数体内部定义子组件。
- 拖拽过程中的高频临时值优先用 `ref` 保存，必要时用 requestAnimationFrame 节流更新 UI。
- 不要在拖拽每一帧触发昂贵的完整文档重算。
- 扩展 preview bounds 可以在 render 中由 `originalBounds + marginsWorld` 推导，不要额外用 effect 同步。
- Tauri 请求只在用户确认后从事件处理函数触发，不要放进 effect 自动触发。
- 监听 pointer、keydown、resize 等全局事件时必须清理。

建议新增组件：

```text
src/components/canvas/CanvasImageExpandOverlay.tsx
src/components/canvas/CanvasImageExpandPanel.tsx
src/components/canvas/CanvasImageExpandConfirmDialog.tsx
```

## 九、边界情况

必须处理：

- 没有选中图片：不展示图片扩展 icon。
- 选中非图片节点：不展示图片扩展 icon。
- 图片 asset 丢失：按钮置灰并提示“图片资源不可用”。
- 模型没有 key：按钮置灰，点击打开 key 配置或提示填写 key。
- 模型不支持图片编辑：按钮置灰，提示选择支持图片编辑的模型。
- 扩展尺寸超过模型上限：确认按钮置灰。
- 用户取消确认：不调用模型，不创建任务。
- 任务失败：不替换原图。
- 用户停止生成：取消任务，不写回旧任务结果。
- 生成完成后如果用户已经删除原图：不要强行写回不存在的节点，改为提示任务已完成但目标图片不存在。

## 十、禁止行为

- 禁止点击扩展 icon 后立即消耗模型，必须先进入编辑模式并二次确认。
- 禁止用 CSS 拉伸、模糊背景、复制边缘冒充 AI 扩展。
- 禁止扩展后让原图内容位置漂移。
- 禁止模型返回图后不校验尺寸就写入画布。
- 禁止模型失败时覆盖原图。
- 禁止没有 key 时仍然让按钮看起来可用。
- 禁止把扩展功能写成固定 2K/4K 预设，用户必须可以自由调上下左右扩展量。
- 禁止只做前端按钮，不接入真实 Tauri command 和模型调用。

## 十一、验收清单

### 11.1 工具栏

- [ ] 选中图片后，AI 工具栏新增图片扩展 icon。
- [ ] icon 样式与现有去除背景、无损放大、橡皮擦一致。
- [ ] 没有 key 或模型不支持时，按钮置灰并有明确提示。
- [ ] 点击可用按钮后进入扩展编辑模式，不直接生成。

### 11.2 扩展编辑

- [ ] 可以向上拖拽扩展。
- [ ] 可以向右拖拽扩展。
- [ ] 可以向下拖拽扩展。
- [ ] 可以向左拖拽扩展。
- [ ] 可以拖拽角点同时扩展两个方向。
- [ ] 可以用数值输入调整四个方向扩展量。
- [ ] 扩展预览区域清晰可见，不遮挡原图。
- [ ] 没有扩展量时，“确认扩展”置灰。

### 11.3 消耗确认

- [ ] 点击确认扩展后弹出二次确认。
- [ ] 弹窗展示当前模型、扩展后尺寸、扩展方向和预计消耗。
- [ ] 点击取消不会调用模型。
- [ ] 点击确认并开始扩展后才创建任务并调用模型。

### 11.4 真实生成

- [ ] 后端创建扩展画布和 mask。
- [ ] 后端调用真实图片编辑 / outpainting 模型。
- [ ] 生成后返回真实图片 asset。
- [ ] 扩展区域由 AI 填充，不是拉伸或复制边缘。
- [ ] 原图区域尽量保持不变，必要时后端把原图重新合成覆盖回原始区域。

### 11.5 画布写回

- [ ] 只向右/下扩展时，图片左上角位置不变。
- [ ] 向左/上扩展时，新节点位置对应左移/上移，原图内容视觉位置不变。
- [ ] 图片尺寸标签显示扩展后的真实尺寸。
- [ ] 生成失败或取消时，原图不变。
- [ ] undo/redo 可以撤销和恢复扩展结果。

### 11.6 回归

- [ ] 去除背景仍可用。
- [ ] 无损放大仍可用。
- [ ] 橡皮擦仍可用。
- [ ] 图片拖拽、缩放仍可用。
- [ ] 复制粘贴、框选、画笔标注不受影响。
- [ ] 右侧对话发送和停止生成逻辑不受影响。

## 十二、建议验证命令

先查看 `package.json`，使用项目已有脚本。通常需要运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实 AI 调用，还需要在可行时运行：

```bash
npm run tauri:dev
```

真实验收流程：

1. 打开无边画布。
2. 插入一张 1024 × 1024 图片。
3. 选中图片，点击图片扩展 icon。
4. 向右拖拽扩展 256px，向下拖拽扩展 256px。
5. 点击确认扩展。
6. 在二次确认弹窗中确认模型和消耗。
7. 等待生成完成。
8. 检查画布上的图片变为 1280 × 1280，原图内容位置不变，新增区域由 AI 自然补全。

## 十三、交付说明要求

Codex 完成后必须说明：

- 新增图片扩展 icon 的位置和启用/置灰规则。
- 扩展编辑模式如何拖拽上下左右和角点。
- 模型消耗确认弹窗如何阻止误调用。
- 前端如何把画布扩展量换算成原图像素扩展量。
- 后端如何创建扩展画布、mask 并调用真实 AI 图片编辑。
- 生成后如何更新画布节点位置和尺寸，保证原图视觉位置不变。
- 实际运行了哪些验证命令，哪些需要人工填 key 后验收。
