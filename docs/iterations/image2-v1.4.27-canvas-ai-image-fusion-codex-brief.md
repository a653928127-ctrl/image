# Image2 v1.4.27 无边画布 AI 融图功能开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次新增“融图”能力：用户在无边画布中框选或多选多张图片，并配合画笔、箭头、文字提示词表达意图后，AI 要能理解多图之间的角色、位置和融合关系，调用真实模型生成准确的融合结果。

## 一、用户需求

用户会在无边画布里这样操作：

```text
框选一张背景图
框选一张主体图，例如狗、人、商品、家具
用画笔圈出主体图中要使用的对象
用箭头指向背景图中的目标位置
输入：把这个狗放进箭头指的图中间
```

正确结果：

```text
AI 把狗自然融合进背景图中箭头指向的位置。
最终图里不能出现用户的画笔、箭头、框选线、UI 标记。
主体大小、透视、光线、阴影和背景环境要尽量自然。
```

这不是普通拼贴，也不是把一张图简单盖到另一张图上。融图必须是真实 AI 多图编辑 / 多参考图生成能力，目标是让用户感觉“图片真的融合成了一张图”。

## 二、核心目标

1. 支持用户多选或框选多张图片。
2. 支持同时识别多条画笔标注、箭头、文字说明。
3. AI 要理解每张图的角色：
   - 哪张是目标背景图。
   - 哪张是要放进去的主体图。
   - 哪张是风格参考图。
   - 哪个画笔圈选的是主体。
   - 哪个箭头指向目标位置。
   - 哪段文字是全局命令，哪段文字是局部说明。
4. 生成前建立结构化“融图计划”，降低模型误解概率。
5. 当计划不明确时，生成前让用户确认，而不是直接消耗模型。
6. 真实调用支持多图参考 / 图片编辑 / mask edit 的模型。
7. 生成后写入画布和右侧对话列表，并保留可撤销历史。

## 三、当前代码定位

前端：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasBrushNode.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasTextNode.tsx
src/features/generation/types.ts
src/features/generation/canvas-instruction-context.ts
src/app/App.tsx
src/lib/tauri/commands.ts
```

后端：

```text
src-tauri/src/lib.rs
```

当前基础：

- 已有 `CanvasSelectionContext`，可以收集多选图片、文字、箭头、画笔。
- 已有 `CanvasAnnotationIntent`，但还没有融图 intent。
- 已有 `canvas_annotated_edit` 模式，但它主要面向单图标注编辑，不足以稳定表达多图融合。
- 需要新增独立的 `multi_image_fusion` 模式和结构化 `CanvasFusionPlan`。

## 四、产品入口和触发规则

### 4.1 入口

融图主要从右侧对话框触发，不建议只做一个工具栏按钮。

原因：

- 融图依赖多张图片、多条箭头、画笔和文字命令。
- 用户通常会用自然语言说明“把 A 放进 B”“把左边的人融合到右边背景”。
- 单个 icon 无法表达复杂融合意图。

右侧输入区在框选多图后显示上下文提示：

```text
基于框选内容：2 张图片、3 个画笔标注、1 个箭头
```

当用户输入包含以下关键词时，自动进入融图模式：

```text
融图、融合、合成、放进、放到、放在、加入、合到、移到、把 A 放进 B、把左边的放到右边
```

### 4.2 快捷 action

如果当前多选内容中至少有 2 张图片，可以在上下文 chip 或输入框工具栏中提供一个“融图”快捷按钮。

要求：

- 使用 lucide icon，推荐 `Layers2`、`Combine` 或 `Blend`，不要手写 SVG。
- 点击后只把输入模式切到“融图”，不要直接生成。
- 仍然需要用户输入命令，或在弹窗中确认 AI 推断的融图计划。

### 4.3 禁止误触发

以下情况不能直接进入融图生成：

- 只选中 1 张图片。
- 没有图片，只选中画笔/箭头/文字。
- 当前模型不支持多参考图或图片编辑。
- 用户命令只是“去背景”“无损放大”“擦掉这里”，这些应走已有单图能力。

## 五、数据结构修改

### 5.1 指令模式

文件：

```text
src/features/generation/types.ts
```

修改：

```ts
export type CanvasInstructionMode =
  | "auto"
  | "text_to_image"
  | "selected_image_edit"
  | "canvas_annotated_edit"
  | "multi_image_fusion";
```

### 5.2 标注意图

修改：

```ts
export type CanvasAnnotationIntent =
  | "erase_marked_area"
  | "edit_marked_area"
  | "add_object_to_marked_area"
  | "change_style"
  | "remove_background"
  | "upscale"
  | "image_fusion"
  | "unknown";
```

### 5.3 生成记录 action

修改：

```ts
export type AiGenerationRecordAction =
  | "text_to_image"
  | "image_to_image"
  | "annotated_image_edit"
  | "remove_background"
  | "upscale"
  | "erase"
  | "image_fusion";
```

### 5.4 模型能力

`CanvasAiActionCapability` 增加：

```ts
export type CanvasAiActionCapability = {
  removeBackground: boolean;
  upscale: boolean;
  erase: boolean;
  expand?: boolean;
  fusion?: boolean;
  maxFusionImages?: number;
  maxInputBytes?: number;
  maxMaskBytes?: number;
  supportedInputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  supportedMaskFormats?: Array<"png">;
  supportedOutputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  upscaleScales?: Array<2 | 4>;
};
```

规则：

- `fusion === true` 必须要求模型真实支持多图参考或后端有可靠分步融合 pipeline。
- 如果模型只支持单图编辑，不能把融图按钮显示为可用。
- 自定义模型需要让用户显式勾选“支持多图融合 / 多参考图编辑”，并在测试连接中验证。

### 5.5 融图计划类型

新增：

```ts
export type CanvasFusionIntent =
  | "insert_subject_into_scene"
  | "merge_subjects_into_scene"
  | "replace_region_with_source"
  | "style_fusion"
  | "product_scene_composite"
  | "unknown";

export type CanvasFusionImageRole =
  | "target_scene"
  | "source_subject"
  | "style_reference"
  | "mask_reference"
  | "unknown";

export type CanvasFusionImageInput = CanvasSelectedImageInput & {
  role: CanvasFusionImageRole;
  label: string; // A, B, C...
  confidence: number;
  linkedAnnotationNodeIds: string[];
  subjectMask?: CanvasAiMaskPayload;
};

export type CanvasFusionPlacement = {
  sourceImageNodeId?: string;
  targetImageNodeId: string;
  arrowNodeId?: string;
  brushNodeIds: string[];
  textNodeIds: string[];
  targetWorldBounds?: { x: number; y: number; width: number; height: number };
  targetImageRelativeBounds?: { x: number; y: number; width: number; height: number };
  targetImageRelativePoint?: { x: number; y: number };
  instruction: string;
  confidence: number;
};

export type CanvasFusionPlan = {
  intent: CanvasFusionIntent;
  confidence: number;
  prompt: string;
  normalizedPrompt: string;
  targetImageNodeId?: string;
  sourceImageNodeIds: string[];
  images: CanvasFusionImageInput[];
  placements: CanvasFusionPlacement[];
  textDirectives: CanvasSelectionContext["textNotes"];
  arrows: CanvasSelectionContext["arrows"];
  brushMarks: CanvasSelectionContext["brushMarks"];
  annotatedScreenshotPathOrUrl?: string;
  roughCompositePathOrUrl?: string;
  requiresUserConfirmation: boolean;
  warnings: string[];
};
```

`GenerationRequest` 增加：

```ts
export type GenerationRequest = {
  ...
  instructionMode?: CanvasInstructionMode;
  canvasSelectionContext?: CanvasSelectionContext;
  canvasFusionPlan?: CanvasFusionPlan;
};
```

## 六、融图理解和计划生成

新增文件建议：

```text
src/features/generation/canvas-fusion-plan.ts
```

导出：

```ts
export async function buildCanvasFusionPlan({
  prompt,
  selectionContext,
  nodes,
  assets,
  getSourcePathOrUrl
}: {
  prompt: string;
  selectionContext: CanvasSelectionContext;
  nodes: CanvasNode[];
  assets: GeneratedImageAsset[];
  getSourcePathOrUrl: (asset: GeneratedImageAsset) => string;
}): Promise<CanvasFusionPlan | null>
```

### 6.1 角色识别

给每张选中图片分配角色和置信度。

目标背景图 `target_scene` 优先规则：

1. 箭头终点落在哪张图上，那张图优先是目标背景。
2. 画笔圈选区域落在哪张大图上，且 prompt 说“放在这里 / 放到圈里”，那张图是目标背景。
3. 文本中出现“背景图、目标图、右边这张、箭头指的图、图中间”并能映射到某张图。
4. 选中图片中面积最大、看起来像场景或背景的图，作为兜底目标。

素材主体图 `source_subject` 优先规则：

1. 箭头起点附近的图片优先是素材图。
2. 被画笔圈住的较小图片优先是素材图。
3. 有透明背景或主体占比明显的图片优先是素材图。
4. 文本中出现“这个狗、左边的人、商品、家具、头像”等，映射到对应图片。

风格参考图 `style_reference` 规则：

```text
像这张的风格、参考这个色调、按这张图的质感、保持这个画风
```

不确定时：

- 不要静默乱猜。
- 设置 `requiresUserConfirmation = true`。
- 在确认弹窗中让用户确认目标图和素材图。

### 6.2 箭头关系识别

箭头是融图里最重要的空间指令。

规则：

- 箭头起点附近或相交的图片通常是素材图。
- 箭头终点落入的图片通常是目标图。
- 箭头终点坐标映射成目标图相对坐标：

```ts
relativeX = (arrowEndX - targetImage.canvasX) / targetImage.canvasWidth
relativeY = (arrowEndY - targetImage.canvasY) / targetImage.canvasHeight
```

- 如果箭头终点不在图片里，但离某张图很近，按最近目标图处理，并保留 warning。
- 多个箭头时，每个箭头生成一条 `CanvasFusionPlacement`。

### 6.3 画笔关系识别

画笔可能表达两类意思：

1. 圈住素材图主体：表示“用这个对象”。
2. 圈住目标图区域：表示“放到这里 / 替换这里 / 融合这里”。

规则：

- 画笔 bounds 与素材图相交，且素材图不是目标背景：生成 source subject mask。
- 画笔 bounds 与目标图相交，且 prompt 包含“放这里、替换这里、合到这里”：生成 target placement mask。
- 如果画笔是闭合圈，需要尽量填充圈内区域，而不是只用线条本身。
- 如果无法判断画笔用途，把它作为 annotated screenshot 的视觉提示，同时在 plan warnings 中提示低置信度。

### 6.4 文字说明识别

文字节点和右侧 prompt 都需要进入计划。

文字节点映射规则：

- 距离某张图片最近，作为该图说明。
- 距离某条箭头最近，作为该箭头关系说明。
- 在框选整体附近，但不贴近某个节点，作为全局说明。

典型解析：

```text
把这个狗放进箭头指的图中间
```

应解析为：

```text
intent: insert_subject_into_scene
source_subject: 狗图
target_scene: 箭头终点所在背景图
placement: 箭头终点或图中间
quality: 自然融合，保持光线透视一致
```

## 七、生成前确认机制

融图是高消耗、低容错功能。为了降低出错率，必须在以下情况弹出确认：

- 选中图片超过 1 张。
- 推断目标图或素材图置信度低于 0.75。
- 有多个可能目标图。
- 有多个箭头或多个主体，容易理解错误。
- 当前模型预计会消耗额度。

确认弹窗内容：

```text
确认 AI 融图计划

目标背景：B 草地背景
素材主体：A 狗
目标位置：箭头指向的背景图中间偏左
用户指令：把这个狗放进箭头指的图中间
模型：GPT Image 2
预计消耗：1 次多图编辑调用

取消        确认并开始融图
```

要求：

- 弹窗展示缩略图，不只展示文字。
- 目标图和素材图需要有 A/B/C 标签。
- 用户点击确认前，不允许调用模型。
- 用户取消后，不创建任务。
- 如果计划不完整，确认按钮置灰，并提示缺少目标图或素材图。

## 八、真实 AI 融图实现

### 8.1 首选模型路径

如果当前模型支持多图参考和图片编辑：

```text
target image: 目标背景图
source images: 1-N 张素材图
mask: 目标放置/替换区域，可选
annotated screenshot: 包含箭头、画笔、文字的裁剪参考图
structured prompt: 根据 CanvasFusionPlan 生成
```

prompt 模板：

```text
Use the target scene image as the base image.
Integrate the source subject images into the target scene according to the user's annotations.
The annotations are instructions only and must not appear in the final image.
Preserve the target scene as much as possible outside the edited area.
Match lighting, perspective, shadows, scale, focus, and color temperature.
Do not create a collage, sticker, border, watermark, UI mark, arrow, brush stroke, or text overlay.
```

中文用户指令需要保留原文，并附在 prompt 中：

```text
User instruction: 把这个狗放进箭头指的图中间
```

### 8.2 分步兜底 pipeline

如果模型不支持直接多图融合，但后端有可靠组合能力，可以使用分步 pipeline。

允许的分步流程：

1. 对素材图执行去背景或主体 mask 提取。
2. 根据箭头和画笔位置，在目标图上生成 rough composite。
3. 将 rough composite + target mask + 原始素材图作为参考，调用图片编辑模型做自然融合。
4. 输出最终图。

禁止：

- 只把素材图贴到背景图上就返回。
- 只做前端 canvas 合成，不调用 AI 融合。
- 粗糙贴图结果冒充最终融图。

### 8.3 rough composite

为了降低模型误解概率，后端或前端可以生成一张粗略合成参考图：

```text
背景图作为底图
素材主体按箭头目标位置、目标 mask、文字说明放到大致位置
保留自然比例估算
不要把画笔和箭头画进 rough composite
```

rough composite 只作为模型参考，不是最终结果。

比例估算：

- 如果用户画了目标区域，用目标区域大小决定主体大小。
- 如果只有箭头点，主体默认占目标图宽度 20%-35%，根据素材主体原始比例缩放。
- 如果用户文字指定“大一点、小一点、放远处、放前景”，调整比例。

## 九、结果校验和降错策略

为了“把功能做到最强、出错率降到最低”，必须加入生成前和生成后的防错。

### 9.1 生成前防错

- 至少 2 张图片才允许融图。
- 必须有 1 张目标图和至少 1 张素材图。
- 如果没有箭头、画笔或文字说明，提示用户补充“想把哪张放到哪张哪里”。
- 目标图和素材图推断不清时，弹出确认。
- 模型不支持多图时，不允许假装可用。
- 超过模型最大参考图数量时，提示用户减少选中图片。

### 9.2 生成后基础校验

后端拿到结果后必须检查：

- 返回图片存在且能解码。
- 宽高符合预期。
- 不是空白图、纯色图、错误占位图。
- 不是直接返回其中一张输入图。
- 不包含明显 UI 标记、箭头、画笔线、A/B/C 标签。

如果校验失败：

- 不写回画布。
- 右侧任务显示失败原因。
- 不要覆盖用户原图。

### 9.3 低置信度结果处理

如果可用视觉检查能力，可增加一次结果自检：

```text
检查最终图是否把 source subject 融入 target scene，是否遵守用户指令，是否残留标注。
```

注意：

- 任何会额外消耗模型额度的自动重试，都必须提前在确认弹窗中说明。
- 禁止后台偷偷多次调用模型消耗用户额度。

推荐确认弹窗增加可选项：

```text
[ ] 如果结果明显失败，允许自动重试 1 次，可能额外消耗 1 次模型额度
```

默认不勾选。

## 十、右侧对话列表

用户发送后，对话列表要展示融图任务。

用户消息卡片：

```text
把这个狗放进箭头指的图中间
基于框选内容：2 张图片、3 个画笔标注、1 个箭头
```

生成任务卡片：

```text
AI 融图
目标：B 草地背景
素材：A 狗
模型：GPT Image 2
状态：生成中
已用：00:08 / 预计：约 2 分钟
```

生成中：

- 显示灰色流式动态图或模糊预览。
- 发送按钮切换为停止按钮。
- 点击停止调用取消任务，不再写回画布。

完成后：

- 显示最终图缩略图。
- 默认把结果作为新图片放到目标图右侧或用户当前视野中心。
- 如果用户明确说“替换原图 / 覆盖背景图”，才替换目标图。
- 显示“生成完成，已放入画布”。

失败后：

- 显示可读错误，不只显示 `error code: 524`。
- 保留用户消息和融图计划，方便用户重试。

## 十一、画布写回规则

默认行为：

- 融图结果作为新图片节点放入画布。
- 位置优先放在目标背景图右侧，留出 32px 间距。
- 新图默认选中。
- 不删除原始素材图、背景图、箭头、画笔和文字。

如果用户明确要求：

```text
替换这张背景图
覆盖原图
直接改成融图结果
```

则替换目标图 asset，但仍需支持 undo/redo。

禁止行为：

- 禁止生成后删掉用户原始图片。
- 禁止自动删除标注。
- 禁止不经用户指令直接覆盖目标图。

## 十二、错误提示

需要把后端或供应商错误转成人能理解的提示。

示例：

```text
当前模型不支持多图融合，请选择支持多参考图编辑的模型。
```

```text
没有找到要融合进去的素材图，请至少框选两张图片。
```

```text
没有识别到目标位置，请用箭头指向背景图中的放置位置，或在提示词里说明。
```

```text
融图失败：模型网络超时，请稍后重试。
```

```text
融图失败：返回结果无效，未覆盖原图。
```

## 十三、性能和 React 实现要求

遵循项目 React 规范：

- 不要在父组件函数体内部定义子组件。
- 多图和标注查找使用 `Map` / `Set`，不要在热路径反复扫描数组。
- `CanvasFusionPlan` 能从 `selectionContext` 推导时，不要用 effect 再同步一份 state。
- 生成计划这类非紧急计算可以用 `startTransition` 或 deferred value，避免影响输入。
- 读取图片尺寸、生成截图、生成 mask 等独立异步任务应使用 `Promise.all` 并发。
- Tauri 调用只在用户点击确认后触发。
- 全局 pointer / keydown / resize 监听必须清理。

## 十四、禁止行为

- 禁止只做“融图”按钮，不接入真实模型。
- 禁止只把多张图作为普通附件发给文生图，忽略画布标注。
- 禁止忽略用户的箭头、画笔、文字。
- 禁止把画笔、箭头、文字标注画进最终图。
- 禁止在目标图和素材图不明确时直接消耗模型。
- 禁止模型不支持多图时仍显示为可用。
- 禁止生成失败后覆盖原图。
- 禁止用简单贴图冒充 AI 融图结果。

## 十五、验收清单

### 15.1 基础融图

- [ ] 框选 2 张图片后，右侧显示“基于框选内容：2 张图片...”。
- [ ] 输入“把这个狗放进箭头指的图中间”后，进入 `multi_image_fusion` 模式。
- [ ] 生成前能识别目标背景图和素材主体图。
- [ ] 生成前能识别箭头终点作为目标位置。
- [ ] 生成结果是自然融合，不是简单贴图。

### 15.2 标注理解

- [ ] 画笔圈住素材图主体时，AI 使用圈住主体。
- [ ] 画笔圈住目标图区域时，AI 把素材放入圈住区域。
- [ ] 箭头从素材图指向背景图时，AI 理解素材和目标位置关系。
- [ ] 文字节点靠近图片时，被纳入该图片说明。
- [ ] 多个箭头、多张素材图时，生成计划能列出每个素材对应的位置。

### 15.3 防错

- [ ] 只选中 1 张图片时，不允许融图。
- [ ] 没有目标图或素材图时，弹出明确提示。
- [ ] 目标图/素材图不确定时，先弹出确认计划。
- [ ] 当前模型不支持多图融合时，按钮或模式置灰。
- [ ] 用户取消确认后，不创建任务、不消耗模型。

### 15.4 生成状态

- [ ] 右侧对话列表显示用户消息和融图任务卡片。
- [ ] 生成中显示模型、状态、已用时间和预计时间。
- [ ] 生成中发送按钮变停止按钮。
- [ ] 点击停止后任务取消，不写回画布。
- [ ] 失败后展示可读错误，并保留原图。

### 15.5 画布写回

- [ ] 默认把融图结果作为新图片放到目标图旁边。
- [ ] 用户明确说替换时，才替换目标图。
- [ ] 生成后新图片默认选中。
- [ ] undo/redo 可以撤销和恢复融图结果。
- [ ] 原始图片、标注、箭头、文字不会被自动删除。

### 15.6 回归

- [ ] 去除背景仍可用。
- [ ] 无损放大仍可用。
- [ ] 橡皮擦仍可用。
- [ ] 图片扩展仍可用。
- [ ] 单图标注编辑仍可用。
- [ ] 画布拖拽、缩放、框选、多选、复制粘贴不受影响。

## 十六、建议验证命令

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
2. 放入一张草地背景图。
3. 放入一张狗图。
4. 用画笔圈住狗。
5. 用箭头从狗指向草地背景中间。
6. 框选两张图片、画笔和箭头。
7. 输入“把这个狗放进箭头指的图中间”。
8. 确认融图计划。
9. 等待生成完成。
10. 检查结果：狗自然出现在草地中间，光影透视协调，没有箭头和画笔痕迹。

## 十七、交付说明要求

Codex 完成后必须说明：

- 如何识别目标背景图和素材主体图。
- 如何把箭头终点映射为目标图位置。
- 如何把画笔圈选转成主体 mask 或目标 placement mask。
- 如何生成 `CanvasFusionPlan` 并在低置信度时要求用户确认。
- 如何调用真实多图编辑模型或可靠分步 pipeline。
- 如何防止画笔、箭头、文字出现在最终图里。
- 如何把结果写回画布并支持 undo/redo。
- 实际运行了哪些验证命令，哪些需要用户填 key 后人工验收。
