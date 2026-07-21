# Image2 v1.4.19 无损放大分辨率选择与停止生成按钮开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次包含两个功能：选中图片点击「无损放大」时先弹出 2K 到 8K 的分辨率选择，并真实按目标尺寸处理；图片生成中发送按钮变为停止按钮，用户可以停止当前生成任务。

## 一、用户需求

### 1.1 无损放大分辨率选择

用户选中图片后，点击图片上方的「无损放大」icon，不应该立刻开始处理，而是先出现一个小弹窗，类似参考图：

```text
2K  2048×2048
3K  3072×3072
4K  4096×4096
5K  5120×5120
6K  6144×6144
7K  7168×7168
8K  8192×8192
```

要求：

- 弹窗靠近无损放大按钮出现。
- 每个选项显示目标档位和实际输出尺寸。
- 点击某个选项后才开始无损放大。
- 功能必须真实实现，不能只是把文案改成 8K。
- 放大后 asset 的真实 `width/height` 必须接近用户选择的目标尺寸。
- 如果模型或上游不支持某个尺寸，要置灰或返回明确错误。

### 1.2 停止生成按钮

右侧对话框底部发送按钮在生成中要变成停止按钮。

要求：

- 未生成时：显示发送按钮。
- 生成中：发送按钮变成停止按钮。
- 点击停止按钮后取消当前生成。
- 右侧生成卡片状态变为 `已取消`。
- 画布中的临时预览移除。
- 不再把取消后的结果写入画布。
- 如果上游已经完成且无法真正取消，也必须忽略返回结果，并提示“已停止生成”。

## 二、当前代码定位

前端相关文件：

```text
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/generation/GenerationComposer.tsx
src/app/App.tsx
src/features/generation/types.ts
src/lib/tauri/commands.ts
```

后端相关文件：

```text
src-tauri/src/lib.rs
```

当前状态：

- `runCanvasImageAction()` 只有 `scale?: 2 | 4`。
- 后端 `resolve_provider_for_canvas_image_action()` 只允许 `2 | 4`。
- 后端 `select_canvas_action_output_size()` 只会选 `1024x1024`、`1024x1536`、`1536x1024` 这类固定尺寸。
- `GenerationComposer` 的发送按钮在 `isSubmitting` 时是 disabled，没有停止能力。
- `AiGenerationRecordStatus` 已有 `cancelled`，但普通生成流程还没有真实取消链路。

## 三、无损放大目标尺寸设计

### 3.1 从倍率改为目标长边

当前 `scale?: 2 | 4` 不够表达 2K 到 8K。需要改成目标尺寸。

新增类型：

```ts
export type CanvasUpscaleTarget =
  | "2k"
  | "3k"
  | "4k"
  | "5k"
  | "6k"
  | "7k"
  | "8k";

export type CanvasUpscaleRequest = {
  target: CanvasUpscaleTarget;
  targetLongEdge: number;
  targetWidth: number;
  targetHeight: number;
};
```

映射：

```ts
const UPSCALE_TARGET_LONG_EDGE: Record<CanvasUpscaleTarget, number> = {
  "2k": 2048,
  "3k": 3072,
  "4k": 4096,
  "5k": 5120,
  "6k": 6144,
  "7k": 7168,
  "8k": 8192
};
```

### 3.2 实际输出尺寸计算

不要强行把所有图片变成正方形。应保持原图比例：

```ts
function getUpscaleTargetSize(width: number, height: number, longEdge: number) {
  if (width >= height) {
    return {
      width: longEdge,
      height: Math.round((height / width) * longEdge)
    };
  }

  return {
    width: Math.round((width / height) * longEdge),
    height: longEdge
  };
}
```

例如：

- 原图 `1024×1024`，4K 显示 `4096×4096`
- 原图 `1024×1536`，4K 显示 `2731×4096`
- 原图 `1536×1024`，4K 显示 `4096×2731`

### 3.3 模型限制

不同上游可能不支持 5K-8K 一次出图。必须真实处理：

1. 如果 provider 原生支持目标尺寸，直接请求目标尺寸。
2. 如果 OpenAI Images 兼容接口只支持固定 size，则先生成最接近尺寸，再使用本地或 provider-native upscale 分段放大。
3. 如果没有任何真实能力达到目标尺寸，选项必须置灰或失败时明确提示：

```text
当前模型不支持 8K 无损放大，请选择较低尺寸或切换模型。
```

禁止：

- 返回 1024 图但标记成 8K。
- 只改 metadata 的 `width/height`。
- 用 CSS 放大冒充无损放大。

## 四、无损放大弹窗 UI

### 4.1 新增组件

建议新增：

```text
src/components/canvas/CanvasUpscaleResolutionMenu.tsx
```

职责：

- 展示 2K 到 8K 选项。
- 根据当前图片尺寸计算目标宽高。
- 根据 provider 能力禁用不可用选项。
- 用户点击后回调 `onSelect(targetRequest)`。

### 4.2 交互

点击无损放大 icon：

```text
如果按钮不可用 -> 显示原有原因
如果按钮可用 -> 打开分辨率小弹窗
```

不要立刻执行：

```ts
onRunAction("upscale")
```

而是：

```ts
onOpenUpscaleMenu()
```

用户选择具体档位后：

```ts
onRunAction("upscale", {
  upscale: {
    target: "4k",
    targetLongEdge: 4096,
    targetWidth: 4096,
    targetHeight: 4096
  }
})
```

### 4.3 样式

参考截图：

```text
白色圆角浮层
轻阴影
每行：4K 4096×4096
当前推荐项可高亮
不可用项置灰
```

要求：

- 不要遮挡图片缩放控制点。
- 外层 `pointer-events-none`，弹窗和按钮 `pointer-events-auto`。
- 点击外部关闭。
- Esc 关闭。
- 当前正在处理时弹窗关闭，按钮显示 loading。

## 五、请求参数修改

### 5.1 前端 command 类型

文件：

```text
src/lib/tauri/commands.ts
src/features/generation/types.ts
```

将：

```ts
scale?: 2 | 4;
```

扩展为：

```ts
scale?: 2 | 4; // 兼容旧逻辑
upscaleTarget?: CanvasUpscaleTarget;
targetLongEdge?: number;
targetWidth?: number;
targetHeight?: number;
```

### 5.2 `App.tsx`

`handleRunCanvasAiAction()` 请求类型增加：

```ts
upscaleTarget?: CanvasUpscaleTarget;
targetLongEdge?: number;
targetWidth?: number;
targetHeight?: number;
```

生成记录 prompt / action label 要包含目标：

```text
AI 无损放大至 4K
```

成功后：

- 不改变画布显示框大小，避免图片突然变大。
- 新 asset 的真实自然尺寸必须是目标尺寸或接近目标尺寸。
- 生成记录里显示目标尺寸。

## 六、后端无损放大实现要求

### 6.1 Rust request

`RunCanvasImageActionRequest` 增加：

```rust
upscale_target: Option<String>,
target_long_edge: Option<u32>,
target_width: Option<u32>,
target_height: Option<u32>,
```

校验：

```rust
target_long_edge in [2048, 3072, 4096, 5120, 6144, 7168, 8192]
target_width > source_width
target_height > source_height
target_width <= 8192
target_height <= 8192
```

### 6.2 后端能力策略

无损放大必须输出真实更大的图。

推荐策略：

1. 如果 provider 有原生 upscale API，优先使用。
2. 如果当前 OpenAI Images edits 只能输出固定 size，先请求最大支持尺寸。
3. 如果目标还没达到，使用本地高质量 resize 作为最后一步，但必须保留模型增强结果作为输入。

本地 resize 只能作为最终尺寸适配，不允许只用本地 resize 替代 AI 无损放大。

### 6.3 输出校验

保存结果前或保存后读取真实图片尺寸：

```rust
let inspection = inspect_generated_image(&image_bytes)?;
```

要求：

- `GeneratedImageAsset.width` 使用真实宽度。
- `GeneratedImageAsset.height` 使用真实高度。
- 如果用户选 4K，长边必须接近 4096。
- 允许少量模型限制误差，但不能低于目标长边的 90%。

如果达不到：

```text
UPSCALE_TARGET_NOT_REACHED
```

提示：

```text
当前模型没有生成目标尺寸，请选择较低档位或切换模型。
```

## 七、停止生成按钮

### 7.1 前端 UI

`GenerationComposer.tsx` 当前发送按钮：

```tsx
<ArrowUp />
disabled={!canAttemptSend}
```

需要改为：

```text
未生成：发送按钮 ArrowUp
生成中：停止按钮 Square / StopCircle
```

新增 props：

```ts
isSubmitting: boolean;
onStopGeneration?: () => void;
```

按钮逻辑：

```ts
if (isSubmitting) {
  return stop button;
}
return send button;
```

运行中按钮：

- 图标建议 `Square` 或 `CircleStop`。
- aria-label：`停止生成`
- tooltip：`停止当前生成`
- 点击后立即禁用 300-500ms 防重复点击。

### 7.2 状态文案

生成中输入框下方：

```text
AI 无损放大处理中，请稍候。
```

点击停止后：

```text
已停止生成。
```

右侧生成卡片状态：

```text
已取消
```

## 八、取消任务技术实现

### 8.1 前端任务状态

`App.tsx` 需要记录当前运行任务：

```ts
type ActiveGenerationTask = {
  recordId: string;
  clientTaskId: string;
  kind: "generation" | "canvas-ai-action";
  startedAt: string;
};
```

```ts
const [activeGenerationTask, setActiveGenerationTask] =
  useState<ActiveGenerationTask | null>(null);
const cancelledTaskIdsRef = useRef(new Set<string>());
```

提交时：

- 创建 `clientTaskId`。
- 设置 active task。
- 请求带上 `clientTaskId`。

停止时：

- 标记 cancelled。
- 调用 Tauri cancel command。
- 更新 record 为 `cancelled`。
- 移除画布 preview。
- `isSubmittingGeneration` 设为 false。

### 8.2 Tauri cancel command

新增 command：

```rust
#[tauri::command]
async fn cancel_generation_task(
    request: CancelGenerationTaskRequest,
    state: tauri::State<'_, GenerationTaskState>,
) -> Result<CommandResult<CancelGenerationTaskResponse>, String>
```

请求：

```rust
struct CancelGenerationTaskRequest {
    client_task_id: String,
}
```

响应：

```rust
struct CancelGenerationTaskResponse {
    status: String, // "cancelled" | "not_found" | "already_completed"
}
```

### 8.3 后端取消机制

需要新增任务注册表：

```rust
type GenerationTaskState = Mutex<HashMap<String, CancellationToken>>;
```

生成开始：

- 创建 token。
- 放入 map。
- 请求完成或失败后移除。

生成时使用：

```rust
tokio::select! {
  result = actual_generation_future => result,
  _ = token.cancelled() => Err(cancelled_error)
}
```

取消错误码：

```text
GENERATION_CANCELLED
```

提示：

```text
已停止生成。
```

### 8.4 如果上游无法真正取消

部分 HTTP 请求可能已经发出，无法保证上游停止计费。前端必须做到：

- 用户点击停止后，UI 立即进入 cancelled。
- 如果后端稍后返回成功，前端检查 `cancelledTaskIdsRef`，忽略结果。
- 不把结果加入画布。
- 不把 record 改回 success。

## 九、取消适用范围

停止按钮需要覆盖：

1. 右侧对话普通生成。
2. 基于选中图片的自然语言编辑。
3. 图片上方 AI 去除背景。
4. 图片上方 AI 无损放大。
5. AI 橡皮擦应用。

如果第一版只能先覆盖普通生成和无损放大，必须在文档交付里明确未覆盖项，但最终目标是全部覆盖。

## 十、验收清单

### 10.1 无损放大分辨率选择

- [ ] 选中图片后点击无损放大 icon，不会立刻开始处理。
- [ ] 弹出 2K、3K、4K、5K、6K、7K、8K 选项。
- [ ] 每个选项显示对应实际尺寸。
- [ ] 横图、竖图、方图都保持比例显示目标尺寸。
- [ ] 点击 4K 后开始处理，并显示 `AI 无损放大至 4K`。
- [ ] 成功后 asset 真实长边接近 4096。
- [ ] 点击 8K 后如果模型支持，真实生成 8K；如果不支持，给明确错误。
- [ ] 放大后画布显示框不突然变大。
- [ ] 原图不被覆盖，除非后续产品明确要求。

### 10.2 停止生成

- [ ] 未生成时按钮显示发送箭头。
- [ ] 提交生成后按钮变成停止按钮。
- [ ] 点击停止后右侧卡片变成 `已取消`。
- [ ] 点击停止后画布临时预览移除。
- [ ] 点击停止后不会继续把返回结果加入画布。
- [ ] 取消后可以再次输入并发起新生成。
- [ ] 连续点击停止不会造成状态错乱。

### 10.3 回归

- [ ] 去除背景 icon 仍可直接执行。
- [ ] 橡皮擦流程仍可执行。
- [ ] 图片拖拽和缩放仍正常。
- [ ] 右键菜单仍正常。
- [ ] 生成记录页面能看到 cancelled 状态。

## 十一、建议验证命令

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实任务取消，还需要：

```bash
npm run tauri:dev
```

真实验收：

1. 选中 1024×1024 图片。
2. 点击无损放大。
3. 选择 4K。
4. 确认输出真实接近 4096×4096。
5. 再选择 8K，确认支持或明确失败。
6. 发起一次生成，生成中点击停止。
7. 确认结果不会写入画布。

## 十二、交付说明要求

Codex 完成后必须说明：

- 2K 到 8K 选项如何计算实际尺寸。
- 后端如何真实达到目标尺寸。
- 哪些模型/上游不支持高分辨率时如何提示。
- 停止生成如何取消 Tauri 任务。
- 如果上游无法真正取消，前端如何忽略晚到结果。
- 实际运行了哪些验证命令。
