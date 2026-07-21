# Image2 画布缩放稳定性、模型 Key 真校验与真实生成开发文档 v14

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中修复 5 个问题：画布点阵不应跟随缩放、模型 key 不能随便填都启用、生成图片必须调用真实模型、模型选择弹窗点击外部关闭、画布图片缩放/拖拽后容易卡住。

## 一、本阶段目标

需要完成：

1. 无边画布缩放时，背景点阵保持固定屏幕大小，不跟随画布 zoom 放大或缩小。
2. 选择模型并填写 key 时，必须验证 key 是否真实可用，且是否能用于对应模型。
3. 填写有效 key 后，对话生成图片必须调用真实模型接口，不能随机给几张本地图片或 mock 图片。
4. 模型选择弹窗打开后，点击弹窗外任意位置自动关闭。
5. 修复画布中图片选中后放大缩小容易卡住，导致不能继续缩放或移动的问题。

本阶段不要顺手开发：

- 新模型市场。
- 复杂计费系统。
- 多人协作。
- 完整历史版本管理。
- 画笔、背景消除、字体等后续编辑工具。

## 二、优先查看文件

开发前先查看现有实现，按项目结构改：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/app/mock-data.ts`
- `src/components/canvas/*`
- `src/components/generation/*`
- `src/components/projects/*`
- `src/features/generation/types.ts`
- `src/features/canvas/*`
- `src/lib/tauri/*`
- `src-tauri/src/*`

如果当前项目还没有 provider adapter 或 Tauri command wrapper，本阶段需要新增清晰边界，不要把真实 key 和模型请求直接写在 React 组件里。

## 三、画布点阵不跟随 zoom 缩放

### 3.1 当前问题

无边画布缩放时，背景点点会跟着变大或变小。用户希望点点固定大小，不随画布 zoom 变化。

### 3.2 正确结构

画布需要拆成两层：

```text
CanvasViewport
  ├─ CanvasBackgroundGrid   固定屏幕空间，不进入 scale transform
  └─ CanvasWorld            承载图片节点，进入 translate + scale transform
```

也就是说：

- 图片节点跟随 `panX/panY/zoom`。
- 背景点阵不放在 `.canvas-world` 里面。
- 背景点阵只根据 pan 做轻微偏移，不根据 zoom 改变点大小和点间距。

### 3.3 CSS 实现建议

```css
.canvas-viewport {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 100%;
  overscroll-behavior: none;
  touch-action: none;
}

.canvas-background-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, rgba(0, 0, 0, 0.12) 1px, transparent 1px);
  background-size: 24px 24px;
  background-position: var(--grid-x) var(--grid-y);
}

.canvas-world {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  transform-origin: 0 0;
  will-change: transform;
}
```

React：

```tsx
<div className="canvas-background-grid"
  style={{
    "--grid-x": `${viewport.panX % 24}px`,
    "--grid-y": `${viewport.panY % 24}px`,
  } as React.CSSProperties}
/>

<div
  className="canvas-world"
  style={{
    transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
  }}
>
  {nodes.map(...)}
</div>
```

注意：

- 不要写 `backgroundSize: 24 * zoom`。
- 不要把 grid 放进 `.canvas-world`。
- 点阵可以跟随 pan 做位置偏移，但大小和间距保持屏幕固定。

## 四、模型 Key 必须真实校验

### 4.1 当前问题

现在用户填写任意 key 或任意字符，模型都显示 `已启用`。这是错误的。

### 4.2 正确规则

模型状态不能只看输入框是否有内容，必须通过对应 provider 的真实 API 验证。

状态建议：

```ts
export type ModelKeyStatus =
  | "missing"
  | "validating"
  | "valid"
  | "invalid"
  | "model_not_available"
  | "quota_exceeded"
  | "rate_limited"
  | "network_error";
```

显示规则：

- `missing`：未配置。
- `validating`：验证中。
- `valid`：已启用。
- `invalid`：key 错误。
- `model_not_available`：key 是真的，但不能用当前模型。
- `quota_exceeded`：额度不足。
- `rate_limited`：请求过于频繁。
- `network_error`：网络或服务异常。

只有 `status === "valid"` 时，模型按钮和模型列表才显示 `已启用`。

### 4.3 校验必须在 Tauri/Rust 或安全边界完成

不要在 React 组件中直接请求真实模型 API。

原因：

- React 层是不可信 UI。
- key 不应该长期暴露在前端状态、日志或 localStorage。
- 真实 provider 调用需要统一错误处理、日志脱敏、超时和重试策略。

建议 Tauri command：

```ts
export type ValidateModelKeyRequest = {
  providerId: string;
  modelId: string;
  apiKey: string;
  baseUrl?: string;
};

export type ValidateModelKeyResponse = {
  ok: boolean;
  status: ModelKeyStatus;
  providerId: string;
  modelId: string;
  maskedKey?: string;
  message?: string;
};
```

React wrapper：

```ts
export async function validateModelKey(
  request: ValidateModelKeyRequest,
): Promise<ValidateModelKeyResponse>;
```

### 4.4 Provider Adapter 架构

后端建议实现 provider adapter：

```ts
export type ProviderAdapter = {
  providerId: string;
  validateKey: (request: ValidateModelKeyRequest) => Promise<ValidateModelKeyResponse>;
  generateImage: (request: GenerateImageRequest) => Promise<GenerateImageResponse>;
};
```

每个模型走自己的 adapter：

- OpenAI / GPT Image adapter。
- Nano Banana adapter。
- Midjourney adapter。
- Design adapter。
- Branding adapter。

不要用一个“只判断 key 长度”的通用假校验。

### 4.5 校验策略

校验流程：

1. 前端先做便宜同步校验：
   - key 是否为空。
   - provider 是否存在。
   - modelId 是否存在。
2. 调用 Tauri `validateModelKey`。
3. 后端 adapter 调用 provider 官方接口验证：
   - key 是否有效。
   - key 是否能访问所选模型。
   - 是否有额度或权限。
4. 返回明确状态。
5. 只有返回 `valid`，前端才保存 `maskedKey` 和 `已启用`。

OpenAI / GPT Image 说明：

- 按 OpenAI 官方图像生成文档，GPT Image 可通过 Images API 或 Responses API 生成/编辑图片。
- 校验时不要产生高成本图片，优先用轻量模型/权限查询；如果 provider 没有轻量校验接口，则用最小成本请求并明确这是校验成本。
- key 有效但没有目标模型权限时，返回 `model_not_available`，不要显示已启用。

## 五、生成图片必须调用真实模型

### 5.1 当前问题

现在填写 key 后，对话生成图似乎随机展示几张图片。这不符合产品逻辑。

### 5.2 正确规则

当用户选择模型并发送 prompt：

- 必须调用当前选中 provider 的真实生成接口。
- 不能从 mock 数据、灵感采集图片、项目图片里随机挑几张展示。
- 不能在生产逻辑中用 placeholder 模拟成功。
- 如果真实调用失败，应该展示失败状态，而不是伪造成功。

### 5.3 生成请求结构

```ts
export type GenerateImageRequest = {
  projectId: string;
  canvasDocumentId?: string;
  providerId: string;
  modelId: string;
  prompt: string;
  referenceAssetId?: string | null;
  referenceNodeId?: string | null;
  size?: "1024x1024" | "1024x1536" | "1536x1024";
  quality?: "low" | "medium" | "high";
};

export type GenerateImageResponse = {
  ok: boolean;
  assets: GeneratedImageAsset[];
  providerRequestId?: string;
  usage?: unknown;
  errorCode?: string;
  message?: string;
};
```

### 5.4 生成结果落库

真实生成成功后：

- 保存 provider 返回的图片 bytes 或 URL。
- 写入本地 asset。
- 写入 `aiGenerated: true`。
- 写入 `providerId`、`modelId`、`prompt`、`createdAt`。
- 如果在无边画布中生成，则创建 canvas node。
- 如果是基于选中图片生成，则新图放在选中图片右侧。

### 5.5 开发模式 mock 限制

允许保留开发 mock，但必须满足：

- 默认关闭。
- 只能通过显式环境变量开启，例如 `VITE_IMAGE2_USE_MOCK_GENERATION=true`。
- UI 中要能区分 mock 和真实结果，至少开发日志中明确。
- 生产构建不能默认走 mock。

如果没有真实 provider adapter，不要返回随机图片，应该返回：

```text
该模型暂未接入真实生成接口
```

## 六、模型选择弹窗点击外部关闭

### 6.1 当前问题

现在模型选择弹窗打开后，必须重新点击模型 icon 才能关闭。

### 6.2 正确交互

模型选择弹窗打开后：

- 点击弹窗外任意位置，关闭弹窗。
- 按 `Escape`，关闭弹窗。
- 点击模型项后：
  - 如果模型 key 有效，选中模型并关闭弹窗。
  - 如果模型 key 无效，关闭弹窗或保留弹窗均可，但必须打开 key 校验弹窗。
- 点击弹窗内部滚动条或列表项，不应误关闭。

### 6.3 实现建议

优先使用 shadcn/ui `Popover` 或 `Dialog`：

```tsx
<Popover open={isModelPickerOpen} onOpenChange={setIsModelPickerOpen}>
  <PopoverTrigger asChild>
    <button type="button" aria-label="选择生成模型">
      ...
    </button>
  </PopoverTrigger>
  <PopoverContent align="end" side="top">
    ...
  </PopoverContent>
</Popover>
```

不要自己只用一个 boolean + 重新点击 icon toggle。

如果必须自定义：

- 使用 `pointerdown` 监听 document。
- 检查 target 是否在弹窗或 trigger 内。
- 不在则关闭。
- 组件卸载时清理监听。

## 七、画布图片缩放/拖拽卡住修复

### 7.1 当前问题

在画布里选中图片后，放大缩小很容易卡住，之后不能继续放大缩小，也不能移动图片。

### 7.2 必须修复的交互生命周期

统一处理以下事件：

- `pointerdown`
- `pointermove`
- `pointerup`
- `pointercancel`
- `lostpointercapture`
- `window blur`
- `Escape`

任何 resize、drag、pan session 都必须能结束。

### 7.3 单一交互状态机

不要让 `isDragging`、`isResizing`、`isPanning` 多个 boolean 互相冲突。

建议：

```ts
export type CanvasInteraction =
  | { type: "idle" }
  | { type: "pan-ready" }
  | { type: "panning"; pointerId: number }
  | { type: "dragging-node"; pointerId: number; nodeId: string }
  | { type: "resizing-node"; pointerId: number; nodeId: string; handle: ResizeHandle };
```

优先级：

1. `resizing-node` 时只允许 resize。
2. `dragging-node` 时只允许 drag。
3. `panning` 时只允许 pan。
4. 空格按住时优先 pan。
5. 空格没按住时，节点 pointerdown 才进入 drag/resize。

### 7.4 pointer capture 规则

开始 drag/resize/pan 时：

```ts
event.currentTarget.setPointerCapture(event.pointerId);
```

结束时：

```ts
if (element.hasPointerCapture(pointerId)) {
  element.releasePointerCapture(pointerId);
}
```

必须处理：

- pointerup。
- pointercancel。
- lostpointercapture。
- 组件卸载。

### 7.5 Selection overlay 与 handle

选中框 overlay 常见 bug 是挡住图片或 handle。

要求：

- 选中框容器可以 `pointer-events: none`。
- resize handle 必须 `pointer-events: auto`。
- handle 的 z-index 高于图片。
- 图片本身 `draggable={false}`。
- handle pointerdown 必须 `preventDefault()` 和 `stopPropagation()`。

示例：

```tsx
<div className="selection-outline pointer-events-none">
  <button
    type="button"
    className="resize-handle pointer-events-auto"
    onPointerDown={handleResizePointerDown}
    aria-label="缩放图片"
  />
</div>
```

### 7.6 stale closure 修复

拖拽/缩放过程中不要依赖过期闭包里的 viewport/nodes。

建议：

- `viewportRef.current = viewport`
- `nodesRef.current = nodes`
- pointermove 中读取 ref。
- 更新节点用函数式 setState。

```ts
setNodes((currentNodes) =>
  currentNodes.map((node) =>
    node.id === nodeId ? { ...node, ...nextPatch } : node,
  ),
);
```

### 7.7 requestAnimationFrame 合批

pointermove 高频更新建议用 RAF：

```ts
const pendingFrameRef = useRef<number | null>(null);

function scheduleNodePatch(nodeId: string, patch: Partial<CanvasImageNode>) {
  latestPatchRef.current = { nodeId, patch };

  if (pendingFrameRef.current != null) {
    return;
  }

  pendingFrameRef.current = requestAnimationFrame(() => {
    pendingFrameRef.current = null;
    const latest = latestPatchRef.current;
    if (!latest) {
      return;
    }
    updateNode(latest.nodeId, latest.patch);
  });
}
```

组件卸载时：

```ts
if (pendingFrameRef.current != null) {
  cancelAnimationFrame(pendingFrameRef.current);
}
```

## 八、错误处理与 UI 文案

### 8.1 Key 校验错误

根据状态展示：

- `invalid`：`Key 无效，请检查后重试`
- `model_not_available`：`该 key 无法使用当前模型`
- `quota_exceeded`：`当前 key 额度不足`
- `rate_limited`：`请求过于频繁，请稍后重试`
- `network_error`：`网络异常，请稍后重试`

不要显示原始 provider 错误全文，避免泄露敏感信息。

### 8.2 生成错误

生成失败时：

- 不创建 canvas node。
- 不随机填图。
- 对话栏展示失败状态。
- 用户可以重新发送。

文案：

```text
生成失败，请检查模型 key、额度或稍后重试。
```

## 九、验收标准

### 9.1 画布点阵

1. 放大画布时，图片变大，但背景点点大小不变。
2. 缩小画布时，图片变小，但背景点点大小不变。
3. 平移画布时，点阵可以偏移，但点大小和点间距保持固定。

### 9.2 模型 Key 校验

1. 输入任意随机字符，不会显示已启用。
2. 输入错误 key，显示 key 无效。
3. 输入真实 key 但不能访问当前模型，显示模型不可用。
4. 输入真实且可用于当前模型的 key，才显示已启用。
5. key 校验期间显示验证中状态。
6. React 层不长期保存明文 key，不写入 localStorage。

### 9.3 真实生成

1. 发送生成请求时调用当前选中 provider adapter。
2. 生产逻辑不再随机取本地图片展示。
3. 真实生成失败时显示失败，不伪造成功。
4. 真实生成成功后，使用 provider 返回图片创建 asset。
5. 在无边画布内生成时，新图片创建为 canvas node。
6. 生成 asset 包含 `aiGenerated: true`、`providerId`、`modelId`、`prompt`。

### 9.4 模型弹窗关闭

1. 点击模型 icon 打开弹窗。
2. 点击弹窗外任意位置关闭弹窗。
3. 按 Escape 关闭弹窗。
4. 点击弹窗内部滚动条不会误关闭。
5. 选择模型后按 key 状态正确处理并关闭或跳 key 弹窗。

### 9.5 图片缩放/拖拽稳定性

1. 选中图片后可以拖拽移动。
2. 选中图片后可以放大缩小。
3. 连续缩放 20 次不卡住。
4. 连续拖拽 20 次不卡住。
5. 缩放中鼠标离开画布后松开，状态能恢复。
6. 拖拽中鼠标离开画布后松开，状态能恢复。
7. resize handle 不会被 overlay 挡住。
8. 空格抓手不会和图片缩放/拖拽冲突。

## 十、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉和交互验证：

- 启动本地开发服务。
- 进入无边画布，缩放画布，确认点阵不变大变小。
- 打开模型选择弹窗，点击外部关闭。
- 输入错误 key，确认不会启用。
- 输入真实 key，确认后端真实校验后才启用。
- 用真实模型生成图片，确认生成结果来自 provider。
- 连续拖拽和缩放画布图片，确认不再卡住。

## 十一、参考资料

- OpenAI Image Generation Guide：https://platform.openai.com/docs/guides/image-generation
- OpenAI Image API Reference：https://platform.openai.com/docs/api-reference/images

OpenAI 文档显示 GPT Image 可通过 Images API 或 Responses API 做图像生成/编辑。本项目实现 OpenAI provider adapter 时应以官方文档为准，不要硬编码过期模型或用 mock 伪造成功。
