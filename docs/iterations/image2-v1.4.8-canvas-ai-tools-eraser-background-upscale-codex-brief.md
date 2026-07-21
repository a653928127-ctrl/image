# Image2 v1.4.8 无边画布 AI 图片工具开发文档：去背景、无损放大、AI 橡皮擦

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代在无边画布中新增三个真实可用的 AI 图片工具：去除背景、无损放大、AI 橡皮擦。所有功能都必须使用已配置且可用的模型 key；没有 key、模型禁用或模型不支持时入口置灰。严禁只做 UI、假 loading 或 prompt 占位。

## 一、版本信息

- 建议版本号：`v1.4.8`
- 日期：`2026-06-04`
- 模块：无边画布 / 图片节点 / AI 图片工具 / 局部编辑 mask / Tauri 模型调用
- 优先级：P0
- 新增功能：
  - 去除背景
  - 无损放大
  - AI 橡皮擦
- 产品原则：这是桌面产品的核心编辑能力。用户填了真实 key 后，必须真实调用模型并把结果写回画布。

## 二、用户需求归纳

用户要求：

1. 在无边画布图片工具里增加去除背景。
2. 在无边画布图片工具里增加无损放大。
3. 新增橡皮擦功能。
4. 橡皮擦涂在图片的哪个地方，就把那个地方的元素用 AI 清除掉。
5. 这些 AI 功能都需要模型 key 才能使用。
6. 没有 key 时显示置灰状态。
7. 功能必须真实可用，不允许花架子。

AI 橡皮擦的产品语义：

```text
选中图片
  -> 点击橡皮擦
  -> 在图片上涂抹要清除的区域
  -> 点击应用
  -> AI 根据涂抹 mask 清除该区域内容
  -> 用合理背景补全被清除区域
  -> 新结果替换当前画布图片
```

## 三、当前代码定位

前端相关文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
src/components/generation/generation-labels.ts
```

建议新增前端文件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasAiEraserOverlay.tsx
src/components/canvas/canvas-ai-action-utils.ts
```

后端相关文件：

```text
src-tauri/src/lib.rs
```

现状：

1. 画布图片节点是 `CanvasImageNode`，通过 `assetId` 关联 `GeneratedImageAsset`。
2. `CanvasViewport` 已有画笔绘制交互，但这是独立画笔节点，不是图片局部编辑 mask。
3. Tauri 后端已有 `generate_image`，但当前只处理普通文生图。
4. 后端已有 provider key 存储和 `ProviderKeyState`。
5. React 层不应接触明文 key。

## 四、必须遵守的实现原则

### 4.1 不能做假功能

禁止：

1. 只加按钮，点击显示“开发中”。
2. 只把“去背景/放大/擦除”写进右侧 prompt。
3. 只调用文生图生成一张相似图来冒充编辑。
4. 前端本地用白色或透明盖住区域冒充 AI 橡皮擦。
5. 前端读取、缓存或传递明文 key。
6. 没有 key 时允许点击后才报错。

正确链路：

```text
用户选中画布图片
  -> 点击 AI 工具
  -> 前端校验 provider/key/capability/选中图片
  -> Tauri command 接收明确 action
  -> Tauri 后端读取已保存 key
  -> 后端调用真实 image edit/provider API
  -> 结果图片落盘
  -> 返回 GeneratedImageAsset
  -> 前端替换当前图片节点 assetId
  -> 记录历史、autosave、生成记录
```

### 4.2 key 和权限边界

1. React 只读取 `provider.keyStatus`、`provider.enabled`、`provider.capabilities`、`provider.maskedKey`。
2. 明文 key 只允许在 Tauri 后端读取。
3. 所有 AI 图片处理必须通过 Tauri command。
4. 后端必须再次校验 key、provider、action、输入文件、mask。
5. key 缺失返回 `MISSING_PROVIDER_KEY`。
6. key 无效、额度不足、模型不可用、请求频率过高要返回明确错误码。

## 五、功能可用性和置灰状态

AI 图片工具入口必须根据条件显示：

| 条件 | UI 状态 | 行为 |
| --- | --- | --- |
| 未选中图片 | 不显示或置灰 | 不触发 |
| provider 未启用 | 置灰 | 提示“模型已禁用” |
| provider 无 key | 置灰 | 提示“配置模型 key 后可用”，点击可打开 key 弹窗 |
| key 验证中 | 置灰 | 提示“正在验证 key” |
| key 无效 | 置灰 | 提示“Key 无效，请重新配置” |
| provider 不支持该 action | 置灰 | 提示“当前模型不支持该功能” |
| 当前正在处理 | 当前 action loading，其他 action 置灰 | 防止重复提交 |
| 橡皮擦未涂抹 mask | 应用按钮置灰 | 提示“请先涂抹要清除的区域” |
| key 有效且支持 action | 可点击 | 真实调用模型 |

置灰按钮可以点击打开 key 配置弹窗，但不能直接发起 AI 请求。

## 六、能力模型扩展

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type CanvasAiActionKind =
  | "remove_background"
  | "upscale"
  | "erase";

export type CanvasAiActionCapability = {
  removeBackground: boolean;
  upscale: boolean;
  erase: boolean;
  maxInputBytes?: number;
  maxMaskBytes?: number;
  supportedInputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  supportedMaskFormats?: Array<"png">;
  supportedOutputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  upscaleScales?: Array<2 | 4>;
};

export type CanvasAiMaskPayload = {
  dataBase64: string;
  width: number;
  height: number;
  mimeType: "image/png";
};
```

扩展 `ModelCapability`：

```ts
canvasAiActions?: CanvasAiActionCapability;
```

后端 `src-tauri/src/lib.rs` 中的 `ModelCapability`、provider 构建和自定义模型配置也要同步。

建议内置 OpenAI provider 能力：

```rs
canvas_ai_actions: Some(CanvasAiActionCapability {
    remove_background: true,
    upscale: true,
    erase: true,
    max_input_bytes: Some(50 * 1024 * 1024),
    max_mask_bytes: Some(10 * 1024 * 1024),
    supported_input_formats: vec!["png", "webp", "jpg", "jpeg"],
    supported_mask_formats: vec!["png"],
    supported_output_formats: vec!["png", "webp"],
    upscale_scales: vec![2, 4],
})
```

注意：OpenAI Images edits 支持用 mask 指定透明区域进行局部编辑。开发时必须以官方文档为准确认当前模型、参数名和输入限制。

## 七、前端 UI 设计

### 7.1 图片 AI 工具条

新增组件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
```

选中图片时显示在图片上方：

```text
[去除背景] [无损放大] [橡皮擦]
```

图标建议使用 lucide：

1. 去除背景：`Scissors`、`WandSparkles`、`Eraser`。
2. 无损放大：`ZoomIn`、`Expand`、`Maximize2`。
3. 橡皮擦：`Eraser`。

要求：

1. 工具条随 zoom 反向缩放，屏幕尺寸稳定。
2. 不遮挡 resize handles。
3. 不做大卡片，不做营销式说明。
4. loading 时显示 `Loader2`。
5. 置灰时仍可看见功能，但不能发起请求。

### 7.2 AI 橡皮擦编辑模式

点击“橡皮擦”后，不应立刻调用模型，而是进入局部编辑模式：

```text
图片进入 mask 编辑状态
  -> 用户在图片上涂抹
  -> 显示半透明红色/蓝色涂抹区域
  -> 顶部或图片附近显示 [取消] [清除涂抹] [应用]
```

新增组件：

```text
src/components/canvas/CanvasAiEraserOverlay.tsx
```

职责：

1. 覆盖在当前选中图片节点上。
2. 接收 node、asset、zoom。
3. 捕获 pointer 绘制涂抹路径。
4. 生成与原图像素尺寸一致的 PNG mask。
5. 不直接调用 Tauri，只通过 `onApply(maskPayload)` 提交。

交互要求：

1. 画笔大小默认 48px。
2. 提供画笔大小 slider，范围 8px 到 160px。
3. 按住鼠标涂抹，松开保留 mask。
4. 支持多笔涂抹。
5. `清除涂抹` 清空 mask。
6. `取消` 退出橡皮擦模式，不改图片。
7. `应用` 只有 mask 非空时可点。
8. 进入橡皮擦模式后禁用普通图片拖拽和 resize，避免冲突。
9. Esc 退出橡皮擦模式。

### 7.3 mask 视觉

mask overlay 推荐：

```text
涂抹区域：rgba(37, 99, 235, 0.35)
边缘：rgba(37, 99, 235, 0.8)
鼠标圆形 brush cursor：细线圆圈
```

不要用纯白遮住原图，用户需要看清被选区域。

## 八、AI 橡皮擦 mask 生成要求

### 8.1 坐标映射

mask 必须基于原始图片像素尺寸生成，而不是画布显示尺寸。

坐标转换：

```text
displayX = pointerClientX - imageNodeScreenRect.left
displayY = pointerClientY - imageNodeScreenRect.top
imageX = displayX / imageNodeScreenRect.width * asset.width
imageY = displayY / imageNodeScreenRect.height * asset.height
brushRadiusInImagePx = brushRadiusInDisplayPx / imageNodeScreenRect.width * asset.width
```

如果图片节点使用 `object-cover`，必须考虑裁剪映射。更稳的首版方案：

1. AI 编辑模式中图片用 `object-contain` 显示，避免 mask 和原图错位。
2. 或计算 object-cover 的裁剪 offset 和 scale。

本迭代优先建议：橡皮擦编辑模式内临时用 `object-contain`，并以真实显示区域计算 mask。

### 8.2 mask 格式

OpenAI Images edits 的 mask 通常要求：

```text
PNG
与输入图片相同尺寸
透明区域表示需要编辑的区域
不透明区域表示保留区域
```

因此后端发送给 provider 前要保证：

1. mask PNG 尺寸等于输入图片尺寸。
2. 被用户涂抹的区域是透明 alpha 0。
3. 未涂抹区域是不透明 alpha 255。

前端可以直接生成这种 mask，也可以生成涂抹 alpha mask 后由后端转换。建议前端生成 provider-ready mask，后端仍要校验尺寸。

### 8.3 mask 非空检测

前端应记录是否有 stroke；后端也要校验 mask 中确实存在透明编辑区域。

没有 mask 时：

```text
CANVAS_AI_MASK_EMPTY
```

## 九、Tauri command 设计

### 9.1 前端 wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增：

```ts
export type RunCanvasImageActionRequest = {
  projectId: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  action: "remove_background" | "upscale" | "erase";
  sourceAssetId: string;
  sourceImagePathOrUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  scale?: 2 | 4;
  mask?: {
    dataBase64: string;
    width: number;
    height: number;
    mimeType: "image/png";
  };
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

### 9.2 后端 request/response

文件：

```text
src-tauri/src/lib.rs
```

新增：

```rs
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanvasAiMaskPayload {
    data_base64: String,
    width: u32,
    height: u32,
    mime_type: String,
}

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
    mask: Option<CanvasAiMaskPayload>,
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
    // 校验 action/provider/key/input/mask
    // 调用真实 provider image edit
    // 写入生成资产
    // 记录 key usage
    // 返回 asset
}
```

必须注册到 `tauri::generate_handler!`。

### 9.3 后端校验

必须校验：

1. `project_id`、`canvas_document_id`、`source_asset_id` 非空。
2. `action` 只能是 `remove_background`、`upscale`、`erase`。
3. 输入图片路径或 URL 可读取。
4. 图片格式是 provider 支持格式。
5. 图片大小不超过 provider 限制。
6. `erase` 必须提供 mask。
7. mask mimeType 必须是 `image/png`。
8. mask 尺寸必须等于 source width/height。
9. mask 非空。
10. `upscale.scale` 只能是 2 或 4。

新增错误码：

```text
MISSING_PROVIDER_KEY
PROVIDER_DISABLED
CANVAS_IMAGE_ACTION_NOT_SUPPORTED
CANVAS_IMAGE_SOURCE_MISSING
CANVAS_IMAGE_INPUT_TOO_LARGE
CANVAS_IMAGE_FORMAT_UNSUPPORTED
CANVAS_AI_MASK_REQUIRED
CANVAS_AI_MASK_EMPTY
CANVAS_AI_MASK_SIZE_MISMATCH
CANVAS_IMAGE_ACTION_FAILED
CANVAS_IMAGE_RESULT_INVALID
ASSET_WRITE_FAILED
```

`getGenerationErrorMessage()` 需要补中文提示。

## 十、真实模型调用方案

### 10.1 去除背景

目标：输入选中图片，输出透明背景 PNG/WebP。

OpenAI Image API 方向：

```text
POST /v1/images/edits
multipart/form-data
model: gpt-image-1.5 或真实可用 GPT Image 模型
image: 输入图片文件
prompt: 去除背景，只保留主体，保持主体边缘、纹理、比例和颜色，不添加新物体。
background: transparent
output_format: png
quality: high
input_fidelity: high
```

要求：

1. 输出必须支持 alpha，优先 PNG。
2. 后端可检测 PNG alpha，避免白底假透明。
3. 成功历史标签：`AI 去除背景`。

### 10.2 无损放大

目标：输入选中图片，输出更高质量/更高像素版本，尽量保持原内容。

说明：

1. 如果 provider 有专用超分 endpoint，优先使用。
2. 如果使用 OpenAI，则作为 image edit 实现高保真放大。
3. 不能只放大画布 node。

OpenAI Image API 方向：

```text
POST /v1/images/edits
multipart/form-data
model: gpt-image-1.5 或真实可用 GPT Image 模型
image: 输入图片文件
prompt: 将输入图片以 2x/4x 尺寸无损放大，保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。
output_format: png
quality: high
input_fidelity: high
```

如果 provider 输出尺寸不满足 2x/4x，后端可在模型返回后用高质量 resize 到目标尺寸，但不能跳过模型。

成功历史标签：`AI 无损放大`。

### 10.3 AI 橡皮擦

目标：用户涂抹区域中的元素被 AI 清除，并由周围背景自然补全。

OpenAI Image API 方向：

```text
POST /v1/images/edits
multipart/form-data
model: gpt-image-1.5 或真实可用 GPT Image 模型
image: 输入图片文件
mask: 与输入图片同尺寸的 PNG mask
prompt: 清除 mask 透明区域中的物体、文字或瑕疵，使用周围背景自然补全。保持未涂抹区域完全不变，不添加新元素，不改变构图、色彩和风格。
output_format: png
quality: high
input_fidelity: high
```

要求：

1. 必须传 mask。
2. 必须基于用户涂抹区域生成 mask。
3. 未涂抹区域要尽量保持不变。
4. 不能用纯色覆盖涂抹区域。
5. 成功历史标签：`AI 橡皮擦`。

## 十一、结果写回画布

三个 action 默认都替换当前图片节点：

1. 保留原 node 的 `id`、`x`、`y`。
2. 更新 node 的 `assetId` 为新结果 asset id。
3. 去除背景：保持当前 node 显示宽高。
4. 无损放大：保持当前 node 显示宽高，但尺寸 badge 显示新原图尺寸。
5. AI 橡皮擦：保持当前 node 显示宽高。
6. 新 asset 加入 `document.assets`。
7. `selectedNodeId` 保持当前 node id。
8. 记录对应历史标签。
9. 触发 autosave。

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
  { history: "record", historyLabel: getCanvasAiActionHistoryLabel(request.action) }
);
```

## 十二、生成记录和额度记录

建议扩展 `AiGenerationRecord`：

```ts
export type AiGenerationRecordAction =
  | "text_to_image"
  | "image_to_image"
  | "remove_background"
  | "upscale"
  | "erase";
```

新增字段：

```ts
action?: AiGenerationRecordAction;
sourceNodeId?: string;
sourceAssetId?: string;
maskPreviewUrl?: string;
```

要求：

1. 发起 action 时创建 running record。
2. 成功后记录 result asset。
3. 失败后记录错误码和中文错误。
4. key usage event 中 `promptPreview` 能区分三种 action。

## 十三、loading、取消和并发

1. 同一时间只允许一个 canvas AI action 运行。
2. 运行中禁用三个 AI 按钮。
3. 橡皮擦编辑模式尚未点击“应用”时，不算 AI 请求运行中。
4. 橡皮擦编辑模式可以取消。
5. 请求已发出后本迭代可以不支持取消，但 UI 要防止重复提交。
6. 请求完成前如果用户切换节点，回写前必须确认原 node 仍存在。
7. 请求完成前如果用户切换项目，不能写错项目。

## 十四、错误提示

新增文案：

```text
配置模型 key 后可使用 AI 图片工具。
当前模型不支持去除背景。
当前模型不支持无损放大。
当前模型不支持 AI 橡皮擦。
请选择一张图片后再使用。
请先涂抹要清除的区域。
涂抹区域和图片尺寸不匹配，请重新涂抹。
去除背景失败，请检查 key、额度或稍后重试。
无损放大失败，请检查 key、额度或稍后重试。
AI 橡皮擦失败，请检查 key、额度或稍后重试。
输入图片过大，当前模型无法处理。
处理完成，已更新画布图片。
```

## 十五、开发顺序建议

1. 扩展 `CanvasAiActionKind`、provider capability、Tauri request 类型。
2. 新增 AI 图片工具条，先完成置灰和 key 引导。
3. 实现去背景和无损放大的 Tauri action。
4. 实现橡皮擦编辑 overlay 和 mask 生成。
5. 接入 `erase` 后端 image edit。
6. 写回画布、历史、autosave、生成记录。
7. 手动验证三种 action。

## 十六、验证命令

先检查 `package.json` 已有脚本，当前项目使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端改动时，可行时运行：

```bash
npm run tauri:dev
```

## 十七、手动验收流程

### 17.1 无 key 状态

1. 清空 provider key。
2. 进入无边画布并选中图片。
3. 确认“去除背景”“无损放大”“橡皮擦”都可见但置灰。
4. 点击置灰按钮应打开 key 配置弹窗或给出明确配置入口。

### 17.2 去除背景

1. 配置真实可用 key。
2. 选中一张带背景图片。
3. 点击“去除背景”。
4. 等待真实模型返回。
5. 当前图片被替换为透明背景结果。
6. 重启后结果仍存在。
7. 历史记录新增“AI 去除背景”。

### 17.3 无损放大

1. 配置真实可用 key。
2. 选中一张小图。
3. 点击“无损放大”。
4. 等待真实模型返回。
5. 当前图片被替换为更高质量/更高像素结果。
6. 画布显示尺寸不应突然变大。
7. 尺寸 badge 显示新原图尺寸。
8. 历史记录新增“AI 无损放大”。

### 17.4 AI 橡皮擦

1. 配置真实可用 key。
2. 选中一张包含可清除元素的图片。
3. 点击“橡皮擦”。
4. 在图片上涂抹一个物体。
5. 点击“应用”。
6. 等待真实模型返回。
7. 涂抹区域中的物体被清除，背景自然补全。
8. 未涂抹区域尽量保持不变。
9. 历史记录新增“AI 橡皮擦”。
10. 取消、清除涂抹、Esc 退出都正常。

### 17.5 错误回归

必须验证：

1. key 无效。
2. key 额度不足。
3. 模型不支持 action。
4. 输入图片文件丢失。
5. 输入图片过大。
6. 橡皮擦未涂抹直接应用。
7. mask 尺寸不匹配。
8. 请求中切换项目或删除源图片。

## 十八、完成标准

本任务完成必须同时满足：

1. 无 key 时三个 AI 功能显示置灰状态。
2. 有真实 key 时去除背景真实调用模型并产出透明背景结果。
3. 有真实 key 时无损放大真实调用模型并产出更高质量/更高像素结果。
4. 有真实 key 时 AI 橡皮擦可以按用户涂抹 mask 清除局部元素。
5. React 前端不接触明文 key。
6. Tauri 后端完成 provider capability、key、输入文件、mask 和 action 校验。
7. 结果资产写入本地，画布节点真实更新。
8. 历史记录、autosave、生成记录能体现 action。
9. 错误状态有中文提示。
10. `npm run typecheck` 通过。
11. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
12. `npm run build` 通过。

## 十九、官方接口参考

开发时以官方文档为准，尤其是模型名称、图片编辑 endpoint、mask 格式、透明背景参数和输入限制。

参考：

```text
https://platform.openai.com/docs/guides/image-generation
https://platform.openai.com/docs/api-reference/images/createEdit
https://platform.openai.com/docs/api-reference/images/generate
https://platform.openai.com/docs/models/gpt-image-1.5
```

