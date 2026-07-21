# Image2 v1.4.14 无边画布去除背景与无损放大真实实现开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次不是补 UI，而是把无边画布中图片的「去除背景」和「无损放大」做成真实可调用、可回写画布、可失败兜底、可验收的功能。

## 一、版本信息

- 建议版本号：`v1.4.14`
- 日期：`2026-06-05`
- 模块：无边画布 / 图片节点 / AI 图片处理 / Tauri 模型调用 / 资产回写
- 优先级：P0
- 功能范围：
  - 去除背景
  - 无损放大
- 不在本次范围：
  - AI 橡皮擦 mask 编辑
  - 批量处理多张图片
  - 新增新的模型 key 管理页

## 二、用户需求

用户在无边画布中选中图片后，需要直接使用两个 AI 功能：

1. 去除背景：把当前图片背景移除，保留主体，输出带透明通道的图片。
2. 无损放大：对当前图片做高保真放大，提高图片清晰度，尽量保持原构图、文字、logo、颜色和细节不变。

要求：

- 必须填了模型 key 才能使用。
- 没有 key、key 无效、模型禁用、模型不支持时按钮显示置灰状态。
- 置灰状态不能发起请求。
- 有 key 且模型支持时，点击必须真实调用模型接口并返回处理后的图片。
- 结果必须写回当前画布图片节点，不能只放进生成记录，也不能只弹 toast。
- 不能做假 loading、假按钮、假透明背景或普通文生图冒充图片处理。

## 三、当前代码定位

当前项目已经有部分结构，开发时优先沿用，不要另起一套重复链路。

前端相关文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
```

后端相关文件：

```text
src-tauri/src/lib.rs
```

当前已有线索：

- `CanvasAiActionKind` 已包含 `"remove_background"`、`"upscale"`、`"erase"`。
- `ModelCapability.canvasAiActions` 已包含 `removeBackground`、`upscale`。
- 前端已有 `runCanvasImageAction()` command wrapper。
- `App.tsx` 已有 `handleRunCanvasAiAction()`，会校验选中图片、provider、key、capability，并在成功后替换当前图片节点的 `assetId`。
- Tauri 后端已有 `run_canvas_image_action` 和 `run_openai_canvas_image_action` 雏形。

因此本次开发重点是：逐项确认现有链路是否真实可用，补齐缺失能力，修掉占位逻辑和不稳定参数，最后用真实 key 完成端到端验证。

## 四、正确调用链

完整链路必须是：

```text
用户选中画布图片
  -> 点击去除背景或无损放大 icon
  -> 前端确认图片节点、图片 asset、provider、key 状态、capability
  -> 调用 Tauri command: run_canvas_image_action
  -> 后端读取已保存的 provider key
  -> 后端读取本地或远程原图文件
  -> 后端调用真实图片编辑 / 图片处理模型
  -> 后端把结果图片保存到应用资产目录
  -> 后端返回 GeneratedImageAsset
  -> 前端 upsert asset
  -> 前端把当前图片节点 assetId 替换成新 assetId
  -> 保持节点选中，记录 undo/redo 历史，触发 autosave
  -> 生成记录和 key 用量记录同步更新
```

React 前端不得读取、传递或缓存明文 key。所有真实模型请求必须在 Tauri 后端完成。

## 五、前端实现要求

### 5.1 入口显示

选中图片节点时，在图片选中框附近显示 AI icon 工具条：

```text
[去除背景 icon] [无损放大 icon]
```

要求：

- 只显示 icon，不在按钮内部显示文字。
- 使用 `aria-label`、`title` 或 tooltip 表达功能名。
- 去除背景建议 icon：`Wand2`、`Sparkles` 或 `Scissors`。
- 无损放大建议 icon：`ZoomIn`、`Maximize2` 或 `Expand`。
- 工具条外层必须是 `pointer-events-none`，只有按钮是 `pointer-events-auto`，避免挡住图片拖拽和缩放。
- loading 时当前按钮显示 `Loader2`。
- 一个 AI 动作运行中，其他 AI 动作置灰，防止重复提交。

### 5.2 可用性判断

按钮状态必须由真实 provider 状态决定：

| 条件 | UI 状态 | 行为 |
| --- | --- | --- |
| 未选中图片 | 不显示工具条 | 不触发 |
| 当前节点不是图片 | 不显示工具条 | 不触发 |
| provider 不存在 | 置灰 | 提示“请先选择一个生成模型” |
| provider 未启用 | 置灰 | 提示“该模型已禁用，请在设置中启用” |
| provider key 缺失 | 置灰 | 点击打开 key 配置弹窗或提示配置 key |
| provider key 验证中 | 置灰 | 提示“正在验证 key” |
| provider key 无效 | 置灰 | 点击打开 key 配置弹窗或提示重新配置 |
| provider 不支持该动作 | 置灰 | 提示“当前模型不支持去除背景/无损放大” |
| AI 动作运行中 | 当前按钮 loading，其他按钮置灰 | 不允许重复提交 |
| provider 可用且支持动作 | 可点击 | 发起真实 Tauri 请求 |

不要让无 key 按钮发起后端请求后才失败。前端要先置灰并引导配置。

### 5.3 请求参数

前端调用 `runCanvasImageAction()` 时至少传：

```ts
{
  projectId: currentDocument.projectId,
  canvasDocumentId: currentDocument.id,
  providerId: provider.id,
  modelId: provider.defaultModel,
  action: "remove_background" | "upscale",
  sourceAssetId: sourceAsset.id,
  sourceImagePathOrUrl: getSourceImagePathOrUrl(sourceAsset),
  sourceWidth: sourceAsset.width,
  sourceHeight: sourceAsset.height,
  scale: 2
}
```

说明：

- 去除背景不需要 `mask`。
- 无损放大第一版默认 `2x`，后续如果有 UI 可再扩展 `4x`。
- `sourceImagePathOrUrl` 必须是后端可读取的真实本地路径或远程 URL，不能传浏览器-only 的 object URL。
- 如果当前 asset 只有前端 blob URL，必须先落盘或转成后端可读取的路径。

### 5.4 成功回写

成功返回 `GeneratedImageAsset` 后：

- 调用现有 asset normalize 逻辑，让图片 URL 能在前端显示。
- 把新 asset upsert 到当前 canvas document 的 `assets`。
- 只替换当前图片节点的 `assetId`。
- 默认不改变当前图片节点在画布上的 `x/y/width/height`，避免图片处理完成后突然跳尺寸。
- 对无损放大，asset 的自然尺寸应该变大，但画布显示框保持原大小；这样用户看到位置稳定，同时导出或继续编辑时使用更高清图片。
- 处理后保持当前图片节点选中。
- 写入 history，去除背景 label 用 `AI 去除背景`，无损放大 label 用 `AI 无损放大`。
- 触发 autosave。
- 更新 AI 生成记录为 success。
- 追加 key usage 记录。

### 5.5 失败状态

失败时：

- 不替换原图。
- 不新增空 asset。
- 当前图片仍保持选中。
- loading 状态必须结束。
- AI 生成记录更新为 failed。
- 错误信息必须对用户可理解。

推荐错误映射：

| 错误码 | 用户提示 |
| --- | --- |
| `MISSING_PROVIDER_KEY` | 配置模型 key 后可使用 AI 图片工具。 |
| `INVALID_PROVIDER_KEY` | Key 无效，请检查后重试。 |
| `MODEL_NOT_AVAILABLE` | 该 key 无法使用当前模型。 |
| `CANVAS_IMAGE_ACTION_NOT_SUPPORTED` | 当前模型不支持该功能。 |
| `CANVAS_IMAGE_SOURCE_MISSING` | 原图不可读取，请重新插入图片后再试。 |
| `CANVAS_IMAGE_FORMAT_UNSUPPORTED` | 当前图片格式暂不支持。 |
| `CANVAS_IMAGE_INPUT_TOO_LARGE` | 输入图片过大，当前模型无法处理。 |
| `CANVAS_IMAGE_RESULT_INVALID` | AI 图片处理结果无效，请稍后重试。 |
| `ASSET_WRITE_FAILED` | 生成结果保存失败，请稍后重试。 |
| `NETWORK_ERROR` | 网络异常，请稍后重试。 |

## 六、后端实现要求

### 6.1 command

沿用现有 command：

```rust
#[tauri::command]
async fn run_canvas_image_action(
    request: RunCanvasImageActionRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<RunCanvasImageActionResponse>, String>
```

不要新增一个平行的 `remove_background` command 或 `upscale` command，避免前后端逻辑分叉。

### 6.2 后端校验

后端必须再次校验：

- `project_id` 不为空。
- `canvas_document_id` 不为空。
- `source_asset_id` 不为空。
- `action` 只能是 `"remove_background"` 或 `"upscale"`。
- provider 存在且启用。
- key 存在。
- provider protocol 支持图片编辑。
- provider capability 支持当前 action。
- `scale` 只能是 `2` 或 `4`，第一版 UI 可只传 `2`。
- 原图可读取。
- 原图格式在支持列表内：`png`、`webp`、`jpg`、`jpeg`。
- 原图大小不超过 provider 限制。

### 6.3 模型调用

如果使用当前 OpenAI-compatible 图片协议：

- 用图片编辑 / 图片处理接口，不要用纯文生图接口冒充。
- 请求必须包含原图文件。
- 去除背景必须要求透明背景输出，输出格式优先 `png`。
- 无损放大必须要求高保真、保持构图和细节，不添加新元素。
- 如果 provider 有原生 upscale endpoint，优先走 provider-native upscale。
- 如果 provider 只有 image edit 能力，则用 image edit + 高保真 prompt 实现 upscale，并在 capability 中明确这不是专业超分 endpoint。

去除背景 prompt 建议：

```text
去除背景，只保留主体。保持主体边缘、纹理、比例和颜色，不添加新物体。输出透明背景 PNG。
```

无损放大 prompt 建议：

```text
将输入图片以 2x 尺寸高保真放大，保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。
```

### 6.4 输出尺寸和真实图片尺寸

这是本次必须重点检查的地方。

后端不能只根据请求里的 `size` 字符串来写死 `GeneratedImageAsset.width/height`。模型实际返回图片尺寸可能和期望尺寸不同，尤其是图片编辑、透明背景、upscale 场景。

要求：

- 保存结果图片前或保存后，读取返回图片的真实像素尺寸。
- `GeneratedImageAsset.width` 和 `GeneratedImageAsset.height` 必须使用真实图片尺寸。
- 去除背景结果通常应接近原图比例。
- 无损放大结果应大于原图自然尺寸，至少 2x 目标下应明显大于原图；如果模型限制导致不能达到 2x，要在日志或提示里说明。

不要只写：

```rust
let dimensions = parse_image_size(&size);
```

应改为真实解析输出图片尺寸，例如：

```rust
let dimensions = inspect_image_dimensions(&image_bytes)?;
```

### 6.5 去除背景结果校验

去除背景必须输出带透明通道的 PNG 或 WebP。

要求：

- 校验结果图片是否有 alpha 通道。
- 仅判断 PNG header 的 color type 不够，最好确认存在至少一个透明或半透明像素。
- 如果结果没有透明通道或没有透明像素，返回 `CANVAS_IMAGE_RESULT_INVALID`。
- 不允许用白底图片冒充去背景成功。

### 6.6 资产保存

结果图片必须保存到应用资产目录，例如：

```text
app_support/assets/generated/
```

要求：

- 文件名包含 action 和 timestamp，避免覆盖。
- 去除背景输出扩展名优先 `.png`。
- 保存失败返回 `ASSET_WRITE_FAILED`。
- 返回给前端的 `GeneratedImageAsset.url` 必须能被当前前端 normalize 后显示。

## 七、模型能力和 key 状态

### 7.1 类型

保持或补齐：

```ts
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
```

Rust 侧 `CanvasAiActionCapability` 必须和 TS 字段保持 camelCase / snake_case 序列化一致。

### 7.2 默认 provider 能力

内置支持图片编辑的 provider 可以标记：

```text
removeBackground: true
upscale: true
upscaleScales: [2, 4]
supportedInputFormats: ["png", "webp", "jpg", "jpeg"]
supportedOutputFormats: ["png", "webp"]
```

如果某 provider 没有真实可用接口，必须标记为 false，不允许为了显示按钮而硬开 capability。

## 八、交互细节

### 8.1 去除背景

用户点击去除背景后：

1. 当前图片显示处理中状态。
2. 工具条去除背景 icon 变 loading。
3. 处理成功后，当前图片变为透明背景版本。
4. 图片在画布中的位置和显示大小不变。
5. 用户可以继续拖拽、缩放、复制、导出。

### 8.2 无损放大

用户点击无损放大后：

1. 当前图片显示处理中状态。
2. 工具条无损放大 icon 变 loading。
3. 处理成功后，当前图片替换为高清版本。
4. 图片在画布中的位置和显示大小不变。
5. asset 自然尺寸必须更新为处理后的真实尺寸。
6. 导出时应导出高清结果，不是原图。

### 8.3 并发和切换

- 同一张图片同一时间只能跑一个 AI 动作。
- 一个 AI 动作运行中，其他图片的 AI 动作也建议暂时禁用，避免状态错乱。
- 如果处理过程中用户切换画布或项目，结果不要写入错误画布。
- 如果当前画布已切换，只记录生成结果并提示“处理完成，但当前画布已切换，结果未写入画布”。

## 九、验收清单

### 9.1 无 key 状态

- [ ] 选中图片后能看到去除背景和无损放大 icon。
- [ ] 没有 key 时两个 icon 置灰。
- [ ] 没有 key 时点击不会发起模型请求。
- [ ] 没有 key 时能引导用户配置 key。

### 9.2 去除背景

- [ ] 配置有效 key 后，去除背景 icon 可点击。
- [ ] 点击后按钮进入 loading。
- [ ] 成功后当前图片节点替换为去背景结果。
- [ ] 图片位置和显示尺寸不跳动。
- [ ] 结果图片有透明通道，并且能在画布点阵背景上看到透明效果。
- [ ] 导出该图片时保留透明背景。
- [ ] undo 后恢复原图，redo 后恢复去背景结果。
- [ ] 生成记录显示成功。
- [ ] key usage 增加一条成功记录。

### 9.3 无损放大

- [ ] 配置有效 key 后，无损放大 icon 可点击。
- [ ] 点击后按钮进入 loading。
- [ ] 成功后当前图片节点替换为高清结果。
- [ ] 图片位置和显示尺寸不跳动。
- [ ] 新 asset 自然尺寸大于原图自然尺寸。
- [ ] 导出该图片时使用高清结果。
- [ ] undo 后恢复原图，redo 后恢复高清结果。
- [ ] 生成记录显示成功。
- [ ] key usage 增加一条成功记录。

### 9.4 失败场景

- [ ] key 无效时显示可理解错误，不替换原图。
- [ ] 模型不支持当前功能时按钮置灰或返回明确错误，不替换原图。
- [ ] 原图文件丢失时显示“原图不可读取”，不替换原图。
- [ ] 网络失败时 loading 能结束，并显示网络错误。
- [ ] 模型返回无效图片时不替换原图。
- [ ] 去除背景返回非透明图片时判定失败，不冒充成功。

### 9.5 基础画布交互回归

- [ ] AI 工具条显示时，图片仍可拖拽。
- [ ] AI 工具条显示时，图片 8 个缩放点仍可拖动。
- [ ] 右键菜单仍可打开。
- [ ] 复制、粘贴、删除、导出仍可使用。

## 十、建议验证命令

先确认项目使用 npm，当前 `package.json` 已有：

```bash
npm run typecheck
npm run lint
npm run build
```

开发完成后至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

交互和真实模型能力必须启动本地应用验证：

```bash
npm run dev
```

如涉及 Tauri command 修改，还需要在可行时运行：

```bash
npm run tauri:dev
```

不要只跑 typecheck 就交付。去除背景和无损放大必须用真实 key 至少各跑通一次。

## 十一、交付说明要求

Codex 完成实现后，回复中必须说明：

- 修改了哪些前端文件。
- 修改了哪些 Tauri 后端文件。
- 使用了哪个 provider、哪个模型、哪个 action 接口。
- 去除背景是否真实产生透明图片。
- 无损放大后的 asset 自然尺寸是多少，原图尺寸是多少。
- 是否保持了画布节点位置和显示尺寸。
- 运行了哪些验证命令。
- 如果某 provider 暂不支持，需要明确说明按钮为什么置灰，以及如何配置支持的模型。
