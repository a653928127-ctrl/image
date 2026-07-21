# Image2 v1.4.21 无边画布标注前置显示、框选多选与 AI 标注意图理解开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要解决三个核心问题：画笔标注必须显示在图片前面；按住鼠标左键可以框选画布内容；当用户框选图片 + 画笔圈选/箭头/文字并发送给 AI 时，AI 要理解这些标注代表的修改意图并执行。

## 一、用户需求

用户在无边画布里会用图片、画笔、箭头、文案表达意图，例如：

```text
用画笔圈住图片上的一个元素
框选图片和这个画笔圈
告诉 AI：去掉画圈的地方
```

正确结果：

```text
AI 理解用户要删除图片中被画笔圈住的区域，并调用图片编辑能力完成擦除/补全。
```

当前需要补齐：

1. 画笔画在图片上方时必须可见，不能被图片盖住。
2. 选择工具下按住鼠标左键拖拽，要能框选无边画布中的多个内容。
3. 框选后的图片、画笔、箭头、文字要作为一组上下文发送给 AI。
4. AI 要识别“圈住哪里就处理哪里”“箭头指向哪里就处理哪里”“文字说明影响哪里”。

## 二、当前代码定位

前端：

```text
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasBrushNode.tsx
src/components/canvas/CanvasShapeNode.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasTextNode.tsx
src/components/canvas/canvas-node-utils.ts
src/components/canvas/CanvasGenerationSidebar.tsx
src/features/generation/types.ts
src/features/generation/canvas-instruction-context.ts
src/app/App.tsx
```

后端：

```text
src-tauri/src/lib.rs
```

当前现状：

- `CanvasDocument` 只有 `selectedNodeId?: string | null`，是单选模型。
- `CanvasViewport` 中节点按 `document.nodes.map()` 顺序渲染。
- 图片节点选中时 `zIndex` 很高，画笔/箭头可能被图片或选中 overlay 盖住。
- 已有 `collectCanvasAnnotationContext()` 雏形，可收集 text、arrow、brush，但没有框选多选和完整 AI 意图执行闭环。

## 三、目标

### 3.1 标注层永远在图片前面

画笔、箭头、文字这类标注是用户给 AI 的指令载体。用户画在图片上时必须看得见。

要求：

- 画笔节点显示在图片上方。
- 箭头节点显示在图片上方。
- 文本说明显示在图片上方。
- 图片选中框和 resize handle 仍然在最上方。
- 画笔绘制中的 draft path 也必须显示在图片前面。

### 3.2 框选多选

选择工具下：

- 按住鼠标左键拖拽空白画布，显示矩形框选框。
- 松开鼠标后，框内或相交的节点被选中。
- 多选状态下，右侧对话应提示“当前对话会以框选内容作为上下文”。
- 多选内容可包含图片、画笔、箭头、文字、形状。

### 3.3 AI 理解标注意图

用户框选后发送：

```text
去掉画圈的地方
把箭头指向的地方去掉
把文字标注的地方改成红色
```

AI 必须：

1. 找到框选中的目标图片。
2. 找到与该图片关联的画笔圈选、箭头、文字。
3. 判断用户意图，例如删除、替换、改色、加元素、去背景。
4. 生成 mask 或标注上下文。
5. 调用真实图片编辑能力。
6. 把结果写回画布。

## 四、数据结构修改

### 4.1 多选字段

文件：

```text
src/features/generation/types.ts
```

将 `CanvasDocument` 扩展：

```ts
export type CanvasDocument = {
  ...
  selectedNodeId?: string | null; // 兼容旧逻辑，表示主选中节点
  selectedNodeIds?: string[]; // 新增，多选集合
};
```

规则：

- 单选图片时：`selectedNodeId = imageId`，`selectedNodeIds = [imageId]`
- 框选多个节点时：`selectedNodeId = 主目标图片 id 或第一个节点 id`，`selectedNodeIds = [...]`
- 没有选中：两者都为空。

### 4.2 框选状态

`CanvasViewport.tsx` 新增 interaction：

```ts
type CanvasInteraction =
  | ...
  | {
      type: "marquee-select";
      pointerId: number;
      captureElement: HTMLElement | null;
      startWorldX: number;
      startWorldY: number;
      currentWorldX: number;
      currentWorldY: number;
    };
```

新增渲染：

```text
CanvasMarqueeSelectionRect
```

显示半透明蓝色虚线/实线框。

### 4.3 AI 上下文

`GenerationRequest` 需要支持多选上下文：

```ts
export type CanvasSelectionContext = {
  primaryImageNodeId?: string;
  selectedNodeIds: string[];
  imageNodes: CanvasSelectedImageInput[];
  textNotes: CanvasAnnotationContext["textNotes"];
  arrows: CanvasAnnotationContext["arrows"];
  brushMarks: CanvasAnnotationContext["brushMarks"];
  screenshotPathOrUrl?: string;
};
```

`GenerationRequest` 增加：

```ts
canvasSelectionContext?: CanvasSelectionContext;
```

## 五、标注层级实现

### 5.1 渲染分层

不要只依赖 `document.nodes.map()` 的原始顺序。建议在 `CanvasViewport` 中拆成层：

```text
Layer 1: 图片节点 image
Layer 2: 普通形状 rectangle/ellipse/polygon/star
Layer 3: 文本、箭头、线条、画笔标注
Layer 4: 选中框、resize handles、AI toolbar
Layer 5: draft shape / draft brush / marquee selection / eraser overlay
```

实现方式：

```ts
const imageNodes = nodes.filter(isCanvasImageNode)
const baseShapeNodes = nodes.filter(...)
const annotationNodes = nodes.filter(isText || isBrush || arrow/line)
```

或者继续 map，但根据类型计算稳定 z-index：

```ts
function getCanvasNodeZIndex(node, index, selected) {
  if (isCanvasImageNode(node)) return index + 1;
  if (isAnnotationNode(node)) return 20_000 + index;
  if (selected) return 30_000 + index;
}
```

要求：

- 图片不要因为 selected 就盖住画笔。
- 图片的 resize handle 可以高于画笔，但图片本身不能高于画笔。
- draft brush path z-index 最高，用户绘制时必须立即看到。

### 5.2 验收

- [ ] 在图片上画圈，蓝色/红色笔迹能完整显示在图片前面。
- [ ] 画笔穿过图片边缘时，图片内外都可见。
- [ ] 选中图片后，已有画笔标注仍然可见。
- [ ] 箭头画在图片上时不被图片盖住。

## 六、框选功能

### 6.1 触发规则

选择工具下：

```text
activeTool === "select"
左键按住空白画布拖拽
拖拽距离超过 4px
进入 marquee-select
```

注意：

- 点击图片/节点本身仍然是选中或拖拽节点。
- 按住空白区域拖动才是框选。
- 按住 Space 或当前 panning 时不触发框选。

### 6.2 命中规则

松开鼠标后：

- 图片/文字/形状：节点 bounds 与框选矩形相交即选中。
- 画笔：brush bounds 与框选矩形相交即选中。
- 箭头/线条：线段或 bounds 与框选矩形相交即选中。

建议：

```ts
function getNodesInMarquee(nodes, marqueeBounds): CanvasNode[]
```

### 6.3 主目标图片

如果框选中包含图片：

- `selectedNodeId` 设为最靠近框选中心或最先被选中的图片。
- `selectedNodeIds` 包含全部框选节点。

如果框选中没有图片：

- `selectedNodeId` 设为第一个节点。
- 右侧 AI 提示不要说“以选中图片作为上下文”，而是“已框选标注内容，请再选择图片或框选图片一起发送”。

### 6.4 UI 表现

框选后：

- 被选中的节点显示轻微蓝色边框或高亮。
- 多选时显示一个整体 selection bounds。
- 右侧上下文 chip 显示：

```text
已框选 1 张图片、1 个画笔标注、1 个箭头、1 段文字
```

## 七、AI 标注意图识别

### 7.1 上下文收集

当用户发送对话时：

```ts
const selectedNodeIds = document.selectedNodeIds ?? [document.selectedNodeId].filter(Boolean)
const context = collectCanvasSelectionContext(document, selectedNodeIds)
```

需要收集：

- 主图片。
- 所有框选中的画笔。
- 所有框选中的箭头。
- 所有框选中的文字。
- 与主图片相交或附近的未框选标注。

### 7.2 意图分类

新增：

```ts
export type CanvasAnnotationIntent =
  | "erase_marked_area"
  | "edit_marked_area"
  | "add_object_to_marked_area"
  | "change_style"
  | "remove_background"
  | "upscale"
  | "unknown";
```

规则：

#### 删除/擦除

用户说：

```text
去掉、删掉、擦掉、移除、不要、清除
```

且有画笔圈选或箭头指向图片区域：

```text
intent = erase_marked_area
```

动作：

- 用画笔/圈选区域生成 mask。
- 调用 `erase` 图片编辑。

#### 添加/替换

用户说：

```text
加上、放上、添加、换成、改成
```

且有箭头/文字/框选区域：

```text
intent = edit_marked_area 或 add_object_to_marked_area
```

动作：

- 原图 + 标注截图 + 文本 prompt 发送给图片编辑模型。

#### 去背景

用户说：

```text
去背景、抠图、透明背景
```

动作：

- 直接对主图片执行 remove_background。

### 7.3 mask 生成

如果 intent 是 `erase_marked_area`：

从画笔标注生成图片像素级 mask：

```text
画笔 stroke 覆盖到主图片的区域 -> mask 透明
未覆盖区域 -> mask 不透明
```

要求：

- mask 尺寸等于主图片 asset 原始尺寸。
- 画笔坐标从 canvas world 坐标映射到图片像素坐标。
- 画笔在图片外的部分忽略。
- 如果画笔只是圈住区域，应该填充圈内区域，而不是只擦除线条本身。

圈选填充策略：

1. 如果 brush path 近似闭合，填充闭合区域。
2. 如果不闭合，先按 stroke 宽度生成 mask。
3. 第一版可以先擦除 stroke 覆盖区域，但文档要求后续补闭合区域填充。

### 7.4 标注截图

对复杂指令生成一张上下文截图：

```text
主图片 + 框选中的画笔/箭头/文字
```

发送给模型作为参考，prompt 中说明：

```text
蓝色/红色画笔圈选区域是用户要处理的位置。
箭头指向用户要处理的位置。
文字节点是用户对对应区域的说明。
```

## 八、对话发送行为

右侧对话发送时：

- 如果有多选且包含图片，发送 `canvasSelectionContext`。
- 如果单选图片，发送 `selectedImage`。
- 如果只有标注没有图片，提示用户把图片一起框选。

用户消息卡片应该显示：

```text
基于框选内容
1 张图片 · 1 个画笔标注 · 1 个箭头
```

而不是只显示选中图片。

## 九、后端要求

后端 `GenerateImageRequest` 增加：

```rust
canvas_selection_context: Option<CanvasSelectionContext>,
```

后端必须：

- 接收主图片路径。
- 接收标注截图路径或结构化标注。
- 对 `erase_marked_area` 接收或生成 mask。
- 调用真实图片编辑接口。
- 不把标注线条画进最终图，除非用户明确要求保留。

提示词要求：

```text
基于输入图片进行编辑。
用户画笔/箭头/文字只是编辑指示，不应出现在最终图片中。
请按用户文字指令处理标注指向的区域。
未标注区域尽量保持不变。
```

## 十、禁止行为

- 禁止画笔被图片盖住。
- 禁止只框选 UI，但不把框选内容传给 AI。
- 禁止只把文字 prompt 发给 AI，忽略画笔/箭头/文字标注。
- 禁止把用户标注直接保留到最终生成图里。
- 禁止框选只有画笔时直接生成，必须要求同时选中图片。
- 禁止用整张无限画布截图，必须裁剪到相关区域。

## 十一、验收清单

### 11.1 标注可见

- [ ] 在图片上画笔画圈，画笔显示在图片前面。
- [ ] 选中图片时，画笔仍然在图片前面可见。
- [ ] 箭头指向图片时，箭头在图片前面可见。
- [ ] 草稿画笔绘制过程中实时显示在图片前面。

### 11.2 框选

- [ ] 选择工具下按住空白画布拖拽出现框选矩形。
- [ ] 框选图片和画笔后，两者都进入选中状态。
- [ ] 框选图片、画笔、箭头、文字后，右侧显示框选上下文摘要。
- [ ] 只框选标注不框选图片时，发送 AI 前提示需要框选图片。

### 11.3 AI 理解

- [ ] 图片上画圈，框选图片和画圈，输入“去掉画圈的地方”，AI 擦除圈选区域。
- [ ] 用箭头指向图片某处，框选图片和箭头，输入“把这里去掉”，AI 处理箭头指向区域。
- [ ] 图片旁加文字“改成红色”并用箭头指向，框选后发送，AI 按文字修改对应区域。
- [ ] 最终图不保留画笔/箭头/文字标注。
- [ ] 未标注区域尽量保持不变。

### 11.4 回归

- [ ] 单选图片拖拽缩放正常。
- [ ] 画笔工具仍可正常画。
- [ ] 文字和箭头工具仍可正常添加。
- [ ] 右键菜单不受影响。
- [ ] 普通文生图不受影响。

## 十二、建议验证命令

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实 AI 编辑，还需要：

```bash
npm run tauri:dev
```

真实验收：

1. 插入一张图片。
2. 用画笔在图片上圈一个区域。
3. 框选图片和画笔。
4. 输入“去掉画圈的地方”。
5. 确认 AI 输出删除了圈选区域，且没有保留画笔线。

## 十三、交付说明要求

Codex 完成后必须说明：

- 画笔/箭头/文字如何保证显示在图片前面。
- 框选多选如何存储 selectedNodeIds。
- 框选内容如何展示在右侧对话上下文。
- AI 如何识别画笔圈选、箭头指向、文字说明。
- mask 或标注截图如何生成。
- 实际运行了哪些验证命令。
