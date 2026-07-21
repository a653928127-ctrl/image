# Image2 v1.4.6 无边画布 AI 去背景与无损放大开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代在无边画布中新增两个真实可用的 AI 图片工具：去除背景、无损放大。它们必须使用已配置且可用的模型 key；没有 key、模型禁用或模型不支持时，入口显示置灰状态，不能做成只改 UI 的假功能。

## 一、版本信息

- 建议版本号：`v1.4.6`
- 日期：`2026-06-04`
- 模块：无边画布 / 图片节点 / AI 图片工具 / Tauri 模型调用
- 优先级：P0
- 新增功能：
  - 去除背景
  - 无损放大
- 产品原则：这是桌面产品里的核心工作流能力，不是营销展示。用户填了真实 key 后必须能真实产出结果。

## 二、用户需求归纳

用户希望在无边画布中增加几个 AI 功能：

1. 去除背景。
2. 无损放大。
3. 这些 AI 功能都需要使用模型 key 才能用。
4. 没有 key 时功能按钮显示置灰状态。
5. 功能必须是真实填了 key 后能调用模型并产出结果，不能只是花架子。

用户截图表达的 UI 意图：

```text
选中画布图片后，在图片附近提供两个 AI 快捷入口：
- 去除背景
- 无损放大
```

## 三、当前代码定位

前端相关文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/components/canvas/SelectedImageContextChip.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
src/components/generation/generation-labels.ts
```

后端相关文件：

```text
src-tauri/src/lib.rs
```

现状：

1. 画布图片节点是 `CanvasImageNode`，通过 `assetId` 关联 `GeneratedImageAsset`。
2. 右侧生成对话可以使用选中图片作为参考，但没有直接的图片处理快捷操作。
3. `ModelProvider` 已有 `keyStatus`、`enabled`、`capabilities` 字段。
4. Tauri 后端已有 `generate_image` 命令，但它当前只处理文本生图，调用 OpenAI Images `/images/generations`。
5. 后端 key 存储和 provider 状态已经存在，React 层不应该接触明文 key。

## 四、必须遵守的实现原则

### 4.1 不能做假功能

禁止以下实现：

1. 点击后只显示“开发中”。
2. 点击后只把 prompt 塞进右侧生成框。
3. 点击后只调用普通文生图，生成一张相似图冒充去背景或放大。
4. 前端本地模拟透明背景。
5. 前端直接保存或读取明文 key。
6. 没有 key 时仍允许点击后再报错。

正确实现必须是：

```text
用户选中画布图片
  -> 点击 AI 工具
  -> 前端校验 provider、key、capability、选中图片
  -> Tauri command 接收明确的图片动作请求
  -> Tauri 后端读取已保存 key
  -> 调用真实模型接口
  -> 结果图片落盘
  -> 返回 GeneratedImageAsset
  -> 前端写入画布和项目历史
```

### 4.2 key 和权限边界

1. React 前端只读取 provider 的 `keyStatus`、`maskedKey`、`capabilities`。
2. React 前端不得读取、传递、拼接或缓存明文 key。
3. 所有模型调用都必须通过 Tauri command。
4. Tauri command 内部从 `ProviderKeyState` 中取 key。
5. 如果 key 缺失，后端返回 `MISSING_PROVIDER_KEY`，前端显示可理解状态。
6. 如果 key 无效、额度不足、模型不可用、请求频率过高，要复用现有错误映射。

### 4.3 功能可用性

AI 图片工具入口必须根据以下条件显示状态：

| 条件 | UI 状态 | 行为 |
| --- | --- | --- |
| 未选中图片节点 | 不显示工具，或显示为不可用 | 不允许触发 |
| provider 未启用 | 置灰 | 提示“模型已禁用” |
| provider 无 key | 置灰 | 提示“配置模型 key 后可用”，点击可打开 key 弹窗 |
| provider key 验证中 | 置灰 | 提示“正在验证 key” |
| provider key 无效 | 置灰 | 提示“Key 无效，请重新配置” |
| provider 不支持该动作 | 置灰 | 提示“当前模型不支持该功能” |
| 正在处理图片 | 当前动作 loading，其他 AI 动作置灰 | 防止重复提交 |
| key 有效且支持动作 | 可点击 | 真实调用 Tauri command |

## 五、能力模型扩展

文件：

```text
src/features/generation/types.ts
```

当前 `ModelCapability`：

```ts
export type ModelCapability = {
  textToImage: boolean;
  imageToImage: boolean;
  multiReference: boolean;
  multiOutput: boolean;
  maskEdit: boolean;
  supportedSizes: GenerationRequest["size"][];
  supportedQualities: NonNullable<GenerationRequest["quality"]>[];
};
```

建议扩展：

```ts
export type CanvasAiActionKind =
  | "remove_background"
  | "upscale";

export type CanvasAiActionCapability = {
  removeBackground: boolean;
  upscale: boolean;
  maxInputBytes?: number;
  supportedInputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  supportedOutputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  upscaleScales?: Array<2 | 4>;
};

export type ModelCapability = {
  textToImage: boolean;
  imageToImage: boolean;
  multiReference: boolean;
  multiOutput: boolean;
  maskEdit: boolean;
  canvasAiActions?: CanvasAiActionCapability;
  supportedSizes: GenerationRequest["size"][];
  supportedQualities: NonNullable<GenerationRequest["quality"]>[];
};
```

后端 `src-tauri/src/lib.rs` 中的 `ModelCapability` 结构也要同步增加字段。

### 5.1 内置 OpenAI provider 能力

根据 OpenAI 官方文档，GPT Image 系列支持 image edit，并支持 transparent background；Image API edits 支持 `gpt-image-1.5`、`gpt-image-1`、`gpt-image-1-mini`，输入图片格式可为 `png`、`webp`、`jpg` 且小于 50MB。透明背景要求输出格式支持透明，优先用 `png` 或 `webp`。

内置 `openai-gpt-image2` 当前默认模型是 `gpt-image-2`，但当前官方文档列出的 GPT Image API 模型为 `gpt-image-1.5`、`gpt-image-1`、`gpt-image-1-mini`。开发时必须先确认项目的 `gpt-image-2` 是真实可用模型还是内部别名：

1. 如果 `gpt-image-2` 是不可用占位，必须把真实图片动作默认模型改为官方可用的 `gpt-image-1.5` 或配置项中的有效模型。
2. 如果 `gpt-image-2` 是服务端代理可用模型，必须让后端通过一次真实 action 请求验证。
3. 不允许在模型不可用时仍显示“已启用”。

建议内置能力：

```rs
canvas_ai_actions: Some(CanvasAiActionCapability {
    remove_background: true,
    upscale: true,
    max_input_bytes: Some(50 * 1024 * 1024),
    supported_input_formats: vec!["png", "webp", "jpg", "jpeg"],
    supported_output_formats: vec!["png", "webp"],
    upscale_scales: vec![2, 4],
})
```

注意：OpenAI 当前文档没有提供一个名为“无损放大”的专用 upscale endpoint。无损放大必须作为“图片编辑动作”实现，并用高保真输入、明确 prompt 和更高输出尺寸尽量保留内容。若某 provider 有真正超分辨率 endpoint，才可标记为 provider-native upscale。

## 六、前端 UI 设计

### 6.1 入口位置

在无边画布选中图片节点时，在选中框上方或附近显示一个轻量的 AI 图片工具条。

建议新增组件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
```

职责：

1. 只负责显示按钮、loading、disabled 和 tooltip 文案。
2. 不直接读写 canvas document。
3. 不直接调用 Tauri。
4. 通过 props 接收可用状态和 action handler。

建议按钮：

```text
[去除背景] [无损放大]
```

图标建议：

1. 去除背景：优先用 lucide 中接近的图标，例如 `Scissors`、`Eraser` 或 `WandSparkles`。
2. 无损放大：优先用 `Expand`、`Maximize2` 或 `ZoomIn`。

按钮视觉：

1. 有 key 且可用：白底、细边框、hover 背景、图标 + 文案。
2. 无 key 或不可用：低透明度、灰色文字、灰色图标、不可提交。
3. loading：显示 `Loader2`，按钮文案改为“处理中”或“放大中”。
4. 不要使用营销式大卡片，不要把工具条做成浮夸 hero。

### 6.2 无 key 置灰但可引导配置

用户明确要求“没有 key 的时候显示置灰状态”。因此：

1. 按钮必须可见但置灰。
2. 不能完全隐藏。
3. 可以点击置灰按钮打开 key 配置弹窗，也可以禁用点击并在旁边提供模型 key 入口。建议点击置灰按钮直接打开 key 弹窗，这样效率更高。
4. tooltip/title 文案：

```text
配置模型 key 后可使用去除背景
配置模型 key 后可使用无损放大
```

### 6.3 推荐放置方式

`CanvasImageNode` 当前已渲染选中 ring、resize handles 和尺寸 badge。新增工具条应与 resize handle 不重叠。

建议：

```text
图片选中框上方 12px
水平居中
z-index 高于选中框
随 zoom 反向缩放，保持屏幕尺寸稳定
```

实现上参考 `CanvasSelectionSizeBadge` 的 `scale = 1 / Math.max(zoom, 0.4)`。

## 七、前端数据流

### 7.1 新增状态

文件：

```text
src/app/App.tsx
```

新增状态：

```ts
type CanvasAiActionState =
  | { status: "idle" }
  | {
      status: "running";
      action: CanvasAiActionKind;
      nodeId: string;
      startedAt: string;
    };
```

建议状态：

```ts
const [canvasAiActionState, setCanvasAiActionState] =
  useState<CanvasAiActionState>({ status: "idle" });
```

### 7.2 选中图片的可用性计算

`CanvasWorkspacePage` 已经计算：

```ts
const selectedNode = document.nodes.find(...);
const selectedImageNode = ...
const selectedAsset = ...
```

在这里继续派生：

```ts
const canvasAiAvailability = getCanvasAiAvailability({
  provider: selectedProvider,
  selectedNode: selectedImageNode,
  selectedAsset,
  actionState: canvasAiActionState
});
```

不要用 effect 同步 derived state。按 `vercel-react-best-practices`，这类可从 props/state 推导的值应在 render 期间推导。

### 7.3 新增 handler

`CanvasWorkspacePage` 增加 props：

```ts
onRunCanvasAiAction: (request: {
  action: CanvasAiActionKind;
  nodeId: string;
  assetId: string;
  scale?: 2 | 4;
}) => Promise<void>;
onConfigureProviderKey: (providerId: string) => void;
canvasAiActionState: CanvasAiActionState;
```

`CanvasImageNode` 增加 props：

```ts
aiActionBar?: {
  removeBackground: CanvasAiActionButtonState;
  upscale: CanvasAiActionButtonState;
  onRemoveBackground: () => void;
  onUpscale: () => void;
  onConfigureKey: () => void;
};
```

也可以把工具条放在 `CanvasViewport` 中根据 selected node 单独渲染，避免 `CanvasImageNode` props 过宽。优先选代码改动更小、层级更清晰的方案。

## 八、Tauri command 设计

### 8.1 新增前端 command wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增类型：

```ts
export type RunCanvasImageActionRequest = {
  projectId: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  action: "remove_background" | "upscale";
  sourceAssetId: string;
  sourceImagePathOrUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  scale?: 2 | 4;
};

export type RunCanvasImageActionResponse = {
  asset: GeneratedImageAsset;
};

export function runCanvasImageAction(request: RunCanvasImageActionRequest) {
  return invokeCommand<RunCanvasImageActionResponse>("run_canvas_image_action", {
    request
  });
}
```

### 8.2 新增后端 request/response

文件：

```text
src-tauri/src/lib.rs
```

新增：

```rs
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RunCanvasImageActionRequest {
    project_id: String,
    canvas_document_id: String,
    provider_id: String,
    model_id: String,
    action: String,
    source_asset_id: String,
    source_image_path_or_url: String,
    source_width: u32,
    source_height: u32,
    scale: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RunCanvasImageActionResponse {
    asset: GeneratedImageAsset,
}
```

新增 command：

```rs
#[tauri::command]
async fn run_canvas_image_action(
    request: RunCanvasImageActionRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<RunCanvasImageActionResponse>, String> {
    // 1. 校验 action
    // 2. 校验输入图片路径/URL
    // 3. 解析 provider 和 key
    // 4. 校验 capability
    // 5. 调用真实 provider
    // 6. 写入生成资产文件
    // 7. 记录 key usage event
    // 8. 返回 GeneratedImageAsset
}
```

必须注册到 `tauri::generate_handler!`。

### 8.3 后端输入校验

后端必须校验：

1. `project_id` 非空。
2. `canvas_document_id` 非空。
3. `source_asset_id` 非空。
4. `source_image_path_or_url` 可读取，且不能任意读取敏感路径。
5. action 必须是：

```text
remove_background
upscale
```

6. `scale` 只允许 `2` 或 `4`。
7. 图片格式必须是 provider 支持格式。
8. 输入图片大小不能超过 provider 限制。

错误码建议：

```text
MISSING_PROVIDER_KEY
PROVIDER_DISABLED
CANVAS_IMAGE_ACTION_NOT_SUPPORTED
CANVAS_IMAGE_SOURCE_MISSING
CANVAS_IMAGE_INPUT_TOO_LARGE
CANVAS_IMAGE_FORMAT_UNSUPPORTED
CANVAS_IMAGE_ACTION_FAILED
CANVAS_IMAGE_RESULT_INVALID
ASSET_WRITE_FAILED
```

并在 `getGenerationErrorMessage()` 中补中文提示。

## 九、真实模型调用方案

### 9.1 去除背景

目标：输入选中图片，输出透明背景 PNG/WebP。

OpenAI Image API 方案：

```text
POST /v1/images/edits
multipart/form-data
model: gpt-image-1.5 或真实可用 GPT Image 模型
image: 选中图片文件
prompt: 去除背景，只保留主体，保持主体边缘、纹理、比例和颜色，不添加新物体。
background: transparent
output_format: png
quality: high
size: auto 或根据输入比例选择 1024x1024 / 1024x1536 / 1536x1024
input_fidelity: high
```

注意：

1. 输出必须是支持透明的格式，优先 `png`。
2. 结果必须真实带 alpha 通道，不能只是白底。
3. 如果 provider 返回非透明图片，前端不能标记为成功。后端可检测 PNG alpha；检测失败时返回 `CANVAS_IMAGE_RESULT_INVALID`。
4. 结果资产 `prompt` 可写成：

```text
去除背景：{sourceAssetId}
```

### 9.2 无损放大

目标：输入选中图片，输出更高像素尺寸的增强图片，尽量保持原内容、边缘、颜色和细节，不改变构图。

重要说明：

1. 当前 OpenAI 官方文档没有提供专用 “upscale” endpoint。
2. 如果使用 OpenAI，必须作为 image edit 动作实现，不能承诺数学意义上的真正无损。
3. 产品命名可以叫“无损放大”，但开发文档和内部实现要明确这是 AI 高保真放大。
4. 如果后续接入专用超分辨率 provider，可把 `canvasAiActions.upscale` 标记为 provider-native。

OpenAI Image API 方案：

```text
POST /v1/images/edits
multipart/form-data
model: gpt-image-1.5 或真实可用 GPT Image 模型
image: 选中图片文件
prompt: 将输入图片以 2x/4x 尺寸无损放大，保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。
output_format: png
quality: high
size: 根据输入比例选择可用最大尺寸
input_fidelity: high
```

输出尺寸策略：

```text
原图横图 -> 1536x1024
原图竖图 -> 1024x1536
原图近似正方形 -> 1024x1024
```

如果需要真正 `2x/4x` 像素尺寸且 OpenAI 输出尺寸不满足，应：

1. 后端先调用 AI edit 生成高质量版本。
2. 再用本地图像处理库进行高质量 resize 到目标尺寸。
3. 不能只把 canvas node 放大当作无损放大。

## 十、结果写回画布

### 10.1 推荐默认行为

去除背景和无损放大的结果都建议“替换当前选中图片”，同时保留历史记录。

替换规则：

1. 保留原 node 的 `id`、`x`、`y`。
2. 更新 node 的 `assetId` 为新结果 asset id。
3. 去除背景：保持当前 node 显示宽高不变，避免画布跳动。
4. 无损放大：默认保持当前 node 显示宽高不变，但 `CanvasSelectionSizeBadge` 显示新原图尺寸，让用户知道原图变大了。
5. 可在后续版本提供“追加为新图”的选项，本次先默认替换。

历史记录标签：

```text
AI 去除背景
AI 无损放大
```

### 10.2 资产写入

新结果必须加入当前 canvas document 的 `assets`。

示意：

```ts
onDocumentChange(
  (currentDocument) => ({
    ...currentDocument,
    assets: upsertGeneratedAsset(currentDocument.assets, result.asset),
    nodes: currentDocument.nodes.map((node) =>
      node.id === request.nodeId && node.type === "image"
        ? { ...node, assetId: result.asset.id }
        : node
    ),
    selectedNodeId: request.nodeId,
    updatedAt: new Date().toISOString()
  }),
  {
    history: "record",
    historyLabel:
      request.action === "remove_background"
        ? "AI 去除背景"
        : "AI 无损放大"
  }
);
```

项目保存也要同步当前 canvas snapshot，沿用现有 autosave 机制。

### 10.3 生成记录

建议复用 `AiGenerationRecord`，但新增 action 信息更清晰。

可选类型扩展：

```ts
export type AiGenerationRecordAction =
  | "text_to_image"
  | "image_to_image"
  | "remove_background"
  | "upscale";
```

在 `AiGenerationRecord` 中新增：

```ts
action?: AiGenerationRecordAction;
sourceNodeId?: string;
sourceAssetId?: string;
```

记录要求：

1. 点击 AI 工具后立即创建 running record。
2. 成功后补充 result asset。
3. 失败后记录 error code/message。
4. 历史面板或生成记录页能看出这是“去除背景”或“无损放大”，不是普通生图。

## 十一、loading 与并发

1. 同一时间只允许一个 canvas AI action 运行。
2. 运行中禁用图片拖拽、resize 不是强制要求，但至少禁用 AI 按钮。
3. 运行中按钮显示 spinner。
4. 如果用户切换选中节点，当前任务仍可完成，但回写前必须检查源 node 是否仍存在：
   - node 仍存在：替换该 node。
   - node 已删除：只把结果 asset 加入 document assets，不创建孤儿 node，显示提示。
5. 如果用户切换项目或离开画布，任务完成后不要写错项目。必须用 request 中的 `projectId/canvasDocumentId` 和当前 document 做匹配。

## 十二、错误提示

新增文案：

```text
配置模型 key 后可使用 AI 图片工具。
当前模型不支持去除背景。
当前模型不支持无损放大。
请选择一张图片后再使用。
去除背景失败，请检查 key、额度或稍后重试。
无损放大失败，请检查 key、额度或稍后重试。
输入图片过大，当前模型无法处理。
输入图片格式暂不支持。
处理完成，已更新画布图片。
```

`getGenerationErrorMessage()` 需要覆盖新增错误码。

## 十三、验证要求

先检查 `package.json` 已有脚本，当前项目使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及后端 command 后，还需要可行时运行：

```bash
npm run tauri:dev
```

如果只验证插件不相关，本任务不需要 `npm run build:extension`。

## 十四、手动验收流程

### 14.1 无 key 状态

1. 清空或不配置 provider key。
2. 进入无边画布。
3. 选中一张图片。
4. 确认“去除背景”“无损放大”按钮可见但置灰。
5. 点击置灰按钮应打开 key 配置弹窗，或至少给出明确配置入口。
6. 未选中图片时，不应误触发任何 AI action。

### 14.2 有 key 去除背景

1. 配置真实可用模型 key，并验证通过。
2. 进入无边画布。
3. 选中带背景的图片。
4. 点击“去除背景”。
5. 按钮显示 loading。
6. 等待真实模型返回。
7. 当前图片被替换为透明背景结果。
8. 画布历史新增“AI 去除背景”。
9. autosave 状态最终回到“已保存”。
10. 结果图片文件真实存在于本地生成资产目录。
11. 如果是 PNG，检查 alpha 通道存在。

### 14.3 有 key 无损放大

1. 配置真实可用模型 key，并验证通过。
2. 进入无边画布。
3. 选中一张较小尺寸图片。
4. 点击“无损放大”。
5. 按钮显示 loading。
6. 等待真实模型返回。
7. 当前图片被替换为高质量结果。
8. 图片节点显示尺寸不应突然变大导致画布布局混乱。
9. 尺寸 badge 中的原图尺寸应变为新结果尺寸。
10. 画布历史新增“AI 无损放大”。
11. 结果文件真实存在于本地生成资产目录。

### 14.4 错误回归

必须验证：

1. key 无效。
2. key 额度不足。
3. 模型不支持 action。
4. 输入图片文件丢失。
5. 输入图片过大。
6. 用户在处理过程中切换选中图片。
7. 用户在处理过程中删除源图片。

## 十五、完成标准

本任务完成必须同时满足：

1. 无 key 时两个 AI 功能按钮显示置灰状态。
2. 有真实 key 时去除背景能真实调用模型并返回可用结果。
3. 有真实 key 时无损放大能真实调用模型并返回更高质量/更高像素结果。
4. React 前端不接触明文 key。
5. Tauri 后端完成 provider capability、key、输入文件和 action 校验。
6. 结果资产写入本地，且画布节点真实更新。
7. 历史记录、autosave、生成记录都能体现本次 AI action。
8. 错误状态有可理解中文提示。
9. `npm run typecheck` 通过。
10. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
11. `npm run build` 通过。

## 十六、官方接口参考

开发时以官方文档为准，尤其是模型名称、输入限制、透明背景参数和 image edit endpoint。

参考：

```text
https://platform.openai.com/docs/guides/image-generation
https://platform.openai.com/docs/api-reference/images/createEdit
https://platform.openai.com/docs/api-reference/images/generate
https://platform.openai.com/docs/models/gpt-image-1.5
```

