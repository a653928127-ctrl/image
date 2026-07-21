# Image2 v1.4.18 无边画布选中图片指令理解与画布标注上下文开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要解决一个核心产品问题：用户在无边画布中选中图片后输入 AI 指令，AI 必须围绕这张选中的图片进行编辑，而不是无视选中状态重新生成一张无关图片。后续还要支持用户用箭头、文字、画笔在画布上描述修改意图，AI 能读懂这些标注并完成对应修改。

## 一、用户问题

用户在无边画布中选中一张狗狗图片，然后在右侧对话框输入：

```text
帮我把这个狗狗背景去掉
```

正确预期：

```text
AI 应该拿当前选中的这张狗狗图片作为输入，去掉这张图的背景。
```

错误现象：

```text
AI 可能只根据文字重新生成了一张狗图，完全没有使用用户选中的图片。
```

这会严重影响无边画布体验。因为用户在画布里的常见工作流就是：

1. 选中某张图片。
2. 输入“把背景去掉”“把这个换成白底”“把左边这个删掉”“让它更清晰”“把衣服改成红色”等指令。
3. 期待 AI 修改当前选中的图片，而不是生成一张全新的、不相关的图。

## 二、当前代码定位和疑似根因

前端相关文件：

```text
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/SelectedImageContextChip.tsx
src/app/App.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
```

后端相关文件：

```text
src-tauri/src/lib.rs
```

当前前端 `CanvasGenerationSidebar.tsx` 已经在提交时带了选中图片信息：

```ts
referenceNodeId: selectedNode?.id ?? null,
referenceAssetId: selectedNode?.assetId ?? null,
attachmentIds: selectedNode
  ? [...new Set([selectedNode.assetId, ...request.attachmentIds])]
  : request.attachmentIds
```

但后端 `GenerateImageRequest` 只是接收这些字段：

```rust
attachment_ids: Vec<String>,
reference_asset_id: Option<String>,
reference_node_id: Option<String>,
```

在 `generate_image()` 里目前只是放进 `_request_context`：

```rust
let _request_context = (
    &request.attachment_ids,
    &request.reference_asset_id,
    &request.reference_node_id,
);
```

真正调用 `generate_openai_image()` 时，当前只把文字 prompt 发给 `/images/generations`：

```rust
let body = serde_json::json!({
    "model": model_id,
    "prompt": request.prompt.trim(),
    "n": 1,
    "size": size
});
```

这意味着：用户选中的图片没有真实进入模型请求。这个问题必须修。

## 三、产品目标

### 3.1 选中图片就是当前 AI 上下文

当画布中有选中图片时，右侧对话框里输入的自然语言默认都是针对当前选中图片：

```text
把背景去掉
换成白底
把狗狗变清晰
把左边的杂物删掉
把衣服改成蓝色
让这张图变成小红书封面风格
```

都应该理解为：

```text
基于当前选中的图片做编辑。
```

除非用户明确说：

```text
另外生成一张
重新生成一个
不要用这张图
```

才走纯文生图。

### 3.2 不要只显示“当前对话会以选中图片作为参考上下文”

现在 UI 已经显示：

```text
当前对话会以选中图片作为参考上下文。
```

但这必须是真实行为，不能只是提示文案。后端必须实际读取选中图片并发送给模型。

### 3.3 结果位置

选中图片编辑后的结果默认追加到当前画布，放在原图右侧或附近，保留原图，方便用户比较。

如果用户明确说：

```text
替换当前图
直接覆盖
用新图替换旧图
```

才替换当前图片节点的 asset。

## 四、实现分阶段

### 第一阶段：选中图片 + 文本指令

目标：

```text
用户选中图片，在右侧输入指令，AI 真正使用选中图片生成编辑结果。
```

必须完成：

- 前端请求中带上选中图片的可读路径或 URL，而不是只带 assetId。
- 后端根据 `referenceAssetId/referenceNodeId/sourceImagePathOrUrl` 读取图片。
- 如果有选中图片，默认走图片编辑接口，而不是文生图接口。
- 结果生成后追加到选中图片右侧。
- 生成记录中明确记录 sourceNodeId/sourceAssetId。

### 第二阶段：选中图片 + 箭头/文字/画笔标注

目标：

```text
用户在画布上用箭头、文字、画笔标注修改点，AI 能结合这些画布标注理解指令。
```

示例：

- 用户画箭头指向背景，说“把这里去掉”。
- 用户用画笔圈住某个物体，说“删掉这个”。
- 用户在图片旁写文字“改成红色”，AI 知道文字关联的是当前选中图片。
- 用户用箭头从文字指向图片，AI 理解这条文字是给这张图的修改说明。

必须完成：

- 识别当前选中图片附近和指向它的画布标注。
- 生成一张“带标注的画布上下文截图”或结构化标注数据。
- 把原图 + 标注上下文 + 用户文本指令一起发给模型。
- 结果仍然围绕选中图片生成，不跑偏。

## 五、数据结构修改

### 5.1 扩展 `GenerationRequest`

文件：

```text
src/features/generation/types.ts
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

建议新增：

```ts
export type CanvasInstructionMode =
  | "auto"
  | "text_to_image"
  | "selected_image_edit"
  | "canvas_annotated_edit";

export type CanvasSelectedImageInput = {
  nodeId: string;
  assetId: string;
  sourcePathOrUrl: string;
  width: number;
  height: number;
  canvasX: number;
  canvasY: number;
  canvasWidth: number;
  canvasHeight: number;
};

export type CanvasAnnotationContext = {
  imageNodeId: string;
  screenshotPathOrUrl?: string;
  textNotes: Array<{
    nodeId: string;
    text: string;
    x: number;
    y: number;
  }>;
  arrows: Array<{
    nodeId: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
    targetNodeId?: string;
  }>;
  brushMarks: Array<{
    nodeId: string;
    bounds: { x: number; y: number; width: number; height: number };
    color?: string;
  }>;
};
```

`GenerationRequest` 增加：

```ts
instructionMode?: CanvasInstructionMode;
selectedImage?: CanvasSelectedImageInput;
canvasAnnotationContext?: CanvasAnnotationContext;
replaceSelectedImage?: boolean;
```

Rust `GenerateImageRequest` 需要同步字段。

### 5.2 不要只传 ID

只传：

```ts
referenceAssetId
referenceNodeId
```

是不够的。Tauri 后端需要能读到图片文件，所以必须传：

```ts
sourcePathOrUrl
```

前端可以从当前 asset 取：

```ts
getSourceImagePathOrUrl(selectedAsset)
```

如果当前 asset 是 blob URL 或前端临时 URL，必须先落盘或转换成后端可读取路径。

## 六、指令理解规则

### 6.1 默认模式

当 `instructionMode === "auto"`：

```text
如果当前有 selectedImage，并且用户没有明确说“重新生成一张/不要用这张图”，则进入 selected_image_edit。
如果当前有 selectedImage，同时存在关联标注，则进入 canvas_annotated_edit。
否则进入 text_to_image。
```

### 6.2 简单关键词分类

第一版不需要做复杂 NLP，但需要覆盖高频中文指令：

#### 去背景类

命中词：

```text
去背景、去除背景、抠图、透明背景、背景去掉、不要背景、移除背景
```

动作：

```text
使用选中图片，调用图片编辑接口，要求输出透明背景 PNG。
```

#### 无损放大 / 清晰化

命中词：

```text
无损放大、放大、变清晰、高清、提高清晰度、修复画质、超分
```

动作：

```text
使用选中图片，调用图片编辑或 upscale 能力。
```

#### 删除 / 擦除局部

命中词：

```text
删掉、去掉这里、移除这个、擦掉、不要这个、把左边的东西去掉
```

动作：

```text
如果有画笔圈选或箭头指向，进入 canvas_annotated_edit。
如果没有标注，先尝试基于文本编辑；必要时提示用户圈选要删除的位置。
```

#### 改颜色 / 换元素 / 风格化

命中词：

```text
改成、换成、变成、添加、加上、改颜色、换背景、变风格、小红书封面风格
```

动作：

```text
使用选中图片作为输入，根据文本编辑。
```

### 6.3 明确纯文生图

如果用户说：

```text
重新生成一张狗
另外生成一个小红书封面
不要参考这张
```

则走 `text_to_image`。

## 七、后端调用要求

### 7.1 选中图片编辑不能走 `/images/generations`

如果请求中有 `selectedImage`，并且模式是：

```text
selected_image_edit
canvas_annotated_edit
```

就不能只调用 `/images/generations`。

必须调用图片编辑接口，例如 OpenAI Images 兼容：

```text
/images/edits
```

请求必须包含：

- 原图 image。
- 用户文本 prompt。
- 如有标注截图，也作为额外参考图或融合进 prompt。
- 如有 mask，传 mask。

### 7.2 prompt 需要保留“编辑当前图”的约束

不要把用户原话直接裸传。需要组装成编辑 prompt：

```text
请基于输入图片进行编辑，保持主体身份、构图和未要求修改的区域一致。
用户指令：{userPrompt}
如果用户指令只提到“这个/这里/它”，默认指当前输入图片或标注指向区域。
不要生成无关新图片。
```

去背景时：

```text
请移除输入图片背景，只保留当前图片中的主体，输出透明背景 PNG。保持主体外观、姿态、比例、纹理和颜色。
```

### 7.3 结果尺寸

默认保持选中图片比例。

如果模型必须使用固定尺寸：

- 选择最接近原图比例的 size。
- 保存结果后读取真实尺寸。
- `GeneratedImageAsset.width/height` 必须是真实尺寸。

## 八、前端提交链路

### 8.1 `CanvasGenerationSidebar.tsx`

提交时需要传完整 selected image：

```ts
selectedImage: selectedNode && selectedAsset
  ? {
      nodeId: selectedNode.id,
      assetId: selectedAsset.id,
      sourcePathOrUrl: getSourceImagePathOrUrl(selectedAsset),
      width: selectedAsset.width,
      height: selectedAsset.height,
      canvasX: selectedNode.x,
      canvasY: selectedNode.y,
      canvasWidth: selectedNode.width,
      canvasHeight: selectedNode.height
    }
  : undefined
```

同时设置：

```ts
instructionMode: "auto"
```

如果当前有选中图片，UI placeholder 可以继续显示：

```text
要求后续变更
```

但后端必须真的按选中图处理。

### 8.2 `App.tsx`

`runGeneration()` 中：

1. 创建 running record 时写入 `sourceNodeId/sourceAssetId`。
2. 根据 `instructionMode` 和 selected image 判断本次是 image edit 还是 text-to-image。
3. 成功后如果是 selected image edit，默认把结果插入原图右侧。
4. 如果 `replaceSelectedImage` 为 true，则替换原图 assetId。

生成记录里必须能看到：

```text
来源：画布
参考图：当前选中图片
动作：image_to_image / remove_background / upscale / erase
```

### 8.3 右侧对话卡片

右侧卡片要明确显示这次使用了选中图片：

```text
基于选中图片生成
```

或在参考图区域显示选中图缩略图。

如果本次没有正确带入 selected image，不能显示这句话。

## 九、画布标注上下文设计

### 9.1 关联范围

当用户选中一张图片时，需要收集以下节点：

- 与图片边界相交或距离较近的文字节点。
- 箭头终点落在图片边界内，或靠近图片边界的箭头。
- 画笔涂抹区域覆盖图片或靠近图片的笔迹。
- 选中图片周围一定范围内的说明文字。

建议范围：

```text
图片外扩 160px
```

箭头优先级高于距离：

```text
箭头终点命中图片 -> 认为该箭头指向选中图。
```

### 9.2 标注截图

为了让 AI 准确读懂“这里”“这个区域”，建议生成一个临时上下文截图：

```text
选中图片 + 周围箭头 + 文字 + 画笔标注
```

要求：

- 截图只用于模型输入，不写入用户画布。
- 截图可保存到临时目录。
- 需要裁剪到图片外扩范围，避免把整个无限画布传给模型。
- 截图中保留标注颜色和箭头方向。

### 9.3 结构化标注 prompt

除了截图，也要把标注转成文本：

```text
画布标注：
- 文本节点 note-1 位于图片右上方，内容：“这里改成红色”
- 箭头 arrow-1 从文本 note-1 指向图片上方区域
- 画笔 brush-1 圈住图片左下角区域
```

这样即使模型视觉理解不稳定，也能读懂指令。

## 十、结果策略

### 10.1 默认追加版本

自然语言编辑默认生成新版本，放在原图右侧：

```text
原图 | 编辑结果
```

优点：

- 用户可以对比。
- 不会误覆盖原图。
- 失败不影响原图。

### 10.2 明确替换

如果用户说：

```text
替换当前图
覆盖原图
直接改这张
```

则结果替换当前图片节点 assetId，并记录历史：

```text
AI 替换选中图片
```

### 10.3 保持选中状态

生成成功后：

- 如果追加新版本，选中新生成的图片。
- 如果替换原图，保持原图节点选中。

## 十一、错误处理

### 11.1 没有选中图片

如果用户输入：

```text
把这个背景去掉
```

但没有选中图片，应提示：

```text
请先选中要编辑的图片。
```

不要直接文生图。

### 11.2 选中图片不可读

如果 asset 路径不可读：

```text
选中图片文件不可读取，请重新插入图片后再试。
```

### 11.3 模型不支持图片编辑

```text
当前模型不支持编辑选中图片，请切换支持图片编辑的模型。
```

### 11.4 标注不明确

如果用户说“去掉这里”，但没有箭头、圈选、选中区域：

```text
请用画笔圈出要去掉的位置，或把指令说得更具体。
```

## 十二、禁止行为

- 禁止选中图片时仍只走纯文生图。
- 禁止只传 `referenceAssetId`，后端却不读取图片。
- 禁止 UI 显示“以选中图片作为参考”，但模型请求没有图片。
- 禁止生成和选中图无关的新狗、新人、新场景来冒充编辑。
- 禁止用户说“这里”时忽略箭头、文字、画笔标注。
- 禁止把整张无限画布直接传给模型，必须裁剪上下文。
- 禁止自动覆盖原图，除非用户明确要求。

## 十三、验收清单

### 13.1 选中图片自然语言编辑

- [ ] 选中狗狗图片，输入“帮我把这个狗狗背景去掉”，结果是同一张狗狗去背景，不是新狗。
- [ ] 选中图片，输入“换成白底”，结果基于当前图片换背景。
- [ ] 选中图片，输入“变清晰一点”，结果基于当前图片增强清晰度。
- [ ] 选中图片，输入“变成小红书封面风格”，结果保留当前主体并风格化。
- [ ] 生成记录显示参考图是选中图片。
- [ ] 后端日志或调试信息能确认请求实际带了 source image。

### 13.2 结果位置和历史

- [ ] 默认结果追加到原图右侧。
- [ ] 原图不被覆盖。
- [ ] 新结果自动选中。
- [ ] undo/redo 正常。
- [ ] 用户明确说“替换当前图”时，才替换原图。

### 13.3 标注理解

- [ ] 用箭头指向图片背景并输入“去掉这里”，AI 能理解箭头指向区域。
- [ ] 用画笔圈住杂物并输入“删掉这个”，AI 能围绕圈选区域编辑。
- [ ] 在图片旁写“改成红色”并用箭头指向图片区域，AI 能结合文字和箭头。
- [ ] 没有明确标注时，系统能提示用户补充圈选或描述。

### 13.4 回归

- [ ] 没有选中图片时，普通文生图仍然可用。
- [ ] 图片上方快捷 AI 按钮仍然可用。
- [ ] 右侧模型选择仍然决定本次使用的模型。
- [ ] 生成中的流式预览仍然正常。
- [ ] 图片拖拽、缩放、右键菜单不受影响。

## 十四、建议验证命令

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实模型调用，还需要：

```bash
npm run tauri:dev
```

真实验收必须使用真实 key 完成：

1. 插入一张狗狗图片。
2. 选中该图片。
3. 输入“帮我把这个狗狗背景去掉”。
4. 确认结果保留同一只狗，背景被去掉。
5. 画箭头或用画笔标注，再输入局部修改指令。
6. 确认 AI 能读懂标注。

## 十五、交付说明要求

Codex 修复完成后，回复中必须说明：

- 右侧对话提交时如何传递选中图片。
- 后端如何读取选中图片并调用图片编辑接口。
- 如何判断文本指令是编辑选中图还是纯文生图。
- 结果默认追加还是替换，以及判断规则。
- 箭头、文字、画笔标注如何收集并发送给 AI。
- 实际运行了哪些验证命令和真实模型验收。
