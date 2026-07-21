# Image2 v1.4.17 无边画布图片 AI 功能跟随右侧选中模型优化开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要解决截图中的问题：用户已经在右侧对话框选择了模型，点击图片上方的「去除背景 / 无损放大 / 橡皮擦」icon 时，却提示“当前模型未开启画布 AI 功能”。这个提示和交互逻辑对非技术用户不友好，必须调整为“画布 AI 功能自动使用右侧当前选中模型”。

## 一、用户现象

截图中用户已经：

1. 在无边画布中选中了一张图片。
2. 图片上方出现三个 AI icon。
3. 右侧对话框已有当前模型选择。
4. 点击第一个 icon 后，下方 toast 提示：

```text
当前模型未开启画布 AI 功能，请在自定义模型中开启去除背景。
```

用户的理解是：

```text
我右侧已经选了模型，点击这个功能就应该直接用当前选中的模型执行。
```

因此不要再让用户理解“画布 AI 功能开关”“capability”“自定义模型能力”这些技术概念。产品应自动判断，能用就直接用，不能用才明确告诉用户原因。

## 二、目标

### 2.1 正确产品逻辑

无边画布图片 AI 工具必须遵循：

```text
图片已选中
  -> 用户点击图片上方 AI icon
  -> 使用右侧对话框当前选中的模型
  -> 如果 key 有效且模型协议可尝试图片编辑，直接调用
  -> 如果模型真实不支持，再返回明确错误
```

### 2.2 用户不需要手动开启

对 OpenAI Images 兼容模型，尤其是 `gpt-image-*` 模型：

- 不应该要求用户额外开启“画布 AI 功能”。
- 不应该因为自定义模型表单里的能力勾选缺失，就阻止点击。
- 不应该弹出“请在自定义模型中开启”这种技术化提示。

### 2.3 仍然不能做假功能

这不是让所有按钮都假装可用。正确做法是：

- 前端不再用旧的 capability 缺失提前拦截。
- 后端仍然必须真实调用模型接口。
- 如果上游 `/images/edits` 或对应图片编辑接口不支持，再显示真实错误。

## 三、当前代码定位

前端：

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/app/App.tsx
src/components/settings/CustomModelManager.tsx
src/features/generation/types.ts
```

后端：

```text
src-tauri/src/lib.rs
```

重点现状：

- `CanvasWorkspacePage.tsx` 已通过 `selectedProviderId` 找到右侧当前选中的 `selectedProvider`。
- `canvasAiActionBar` 已把这个 `selectedProvider` 传给 `getCanvasAiActionBar()`。
- 但 `getProviderCanvasActionSupport()` 现在依赖：

```ts
provider.capabilities?.canvasAiActions
```

如果 `canvasAiActions` 不存在或对应 action 是 false，就会判定 unsupported，并提示用户去自定义模型里开启。

这就是截图中问题的主要根因。

## 四、交互规则调整

### 4.1 单一模型来源

图片 AI 工具必须只使用右侧当前选中的模型：

```ts
const selectedProvider = providers.find(
  (provider) => provider.id === selectedProviderId
);
```

禁止：

- 点击图片工具时自动切回第一个模型。
- 点击图片工具时用内置默认模型覆盖用户选中的自定义模型。
- key valid 时再次要求用户填写 key。

### 4.2 按钮可点击规则

按钮 disabled 只应该由这些硬条件决定：

| 条件 | 状态 |
| --- | --- |
| 未选中图片 | 不显示工具 |
| 没有选中模型 | 置灰，提示“请先选择一个生成模型” |
| 模型被禁用 | 置灰，提示“该模型已禁用” |
| key 缺失 | 置灰，点击打开 key 配置 |
| key 验证中 | 置灰，提示“正在验证 key” |
| key 无效 | 置灰，点击打开 key 配置 |
| 当前正在处理图片 | 置灰或 loading |

不要因为 `canvasAiActions` 未配置就置灰。

### 4.3 能力判断从“前端阻止”改为“后端确认”

前端可以做轻量判断：

```ts
provider.protocol === "openai_images"
provider.defaultModel.startsWith("gpt-image-")
```

只要满足 OpenAI Images 兼容模型，并且 key valid，就允许点击。

真正是否支持：

- 去除背景
- 无损放大
- 橡皮擦 edits/mask

由后端 `run_canvas_image_action` 调用真实接口后确认。

如果后端返回不支持，前端显示：

```text
当前模型不支持图片编辑接口，请切换支持 /images/edits 的模型。
```

不要再显示：

```text
当前模型未开启画布 AI 功能，请在自定义模型中开启去除背景。
```

## 五、前端修改要求

### 5.1 修改 `CanvasWorkspacePage.tsx`

当前逻辑：

```ts
const unsupported = !getProviderCanvasActionSupport(provider, action);
```

需要改为：

```ts
const unavailableReason = getCanvasAiActionUnavailableReason({
  provider,
  action,
  otherActionRunning
});
```

新的判断函数原则：

```ts
function canAttemptCanvasAiAction(provider: ModelProvider, action: CanvasAiActionKind) {
  if (!provider.enabled) return false;
  if (provider.keyStatus !== "valid") return false;

  // OpenAI Images 兼容模型默认允许尝试，由后端确认是否真实支持。
  if (provider.protocol === "openai_images") {
    return true;
  }

  // 内置或未来 provider 如果明确声明支持，也允许。
  const actions = provider.capabilities?.canvasAiActions;
  return action === "remove_background"
    ? Boolean(actions?.removeBackground)
    : action === "upscale"
      ? Boolean(actions?.upscale)
      : Boolean(actions?.erase);
}
```

注意：

- `protocol === "openai_images"` 时，不要被 `canvasAiActions` 缺失拦截。
- 如果要更保守，可以要求 `defaultModel` 是 `gpt-image-*`，但不能影响已经能生成图的自定义 OpenAI Images 兼容模型。

### 5.2 修改 disabled reason 文案

替换技术化文案：

```text
当前模型未开启画布 AI 功能，请在自定义模型中开启去除背景。
```

改成用户能理解的文案：

```text
当前模型不支持图片编辑，请切换支持图片编辑的模型。
```

如果是 key 问题：

```text
配置当前模型 key 后可使用去除背景。
```

如果是协议问题：

```text
当前模型只能生成图片，不能编辑已选图片。
```

### 5.3 disabled 点击要有反馈

`CanvasImageAiActionBar.tsx` 当前 disabled 时如果不是 key 问题，只会 return。需要保留：

```ts
onDisabledAction?.(state.reason)
```

要求：

- 用户点击灰色 icon 时必须有 toast。
- toast 文案要说明下一步，而不是沉默。
- 如果 key 缺失，点击直接打开 key 配置。
- 如果模型真实不支持，提示切换模型。

### 5.4 `App.tsx` 必须使用当前 selectedProvider

`handleRunCanvasAiAction()` 内部不要 fallback 到 `providers[0]`：

```ts
const provider = selectedProvider;
```

如果没有：

```ts
setGenerationMessage("请先选择一个生成模型。");
return;
```

并且请求必须带当前模型：

```ts
providerId: provider.id
modelId: provider.defaultModel
```

这样右侧选中的自定义模型才会真正被用于去背景、无损放大和橡皮擦。

## 六、自定义模型能力配置优化

### 6.1 不再要求普通用户手动配置

`CustomModelManager.tsx` 里可以继续保留高级能力开关，但默认逻辑必须友好：

当用户选择：

```text
protocol: openai_images
modelId: gpt-image-*
```

默认开启：

```ts
removeBackground: true
upscale: true
erase: true
imageToImage: true
maskEdit: true
```

尤其是从代码片段提取配置时，要自动开启这些能力。

### 6.2 已有自定义模型兼容

对历史保存的自定义模型，如果满足：

```text
protocol === "openai_images"
defaultModel/modelId startsWith "gpt-image-"
keyStatus === "valid"
```

前端应允许尝试画布 AI 动作，不要因为旧配置没有 `canvasAiActions` 就拦截。

后端 `runtime_custom_model_capability()` 也应做兼容：

```rust
if model.protocol == "openai_images" && model.model_id.starts_with("gpt-image-") {
    canvas_ai_actions 默认补齐 remove_background/upscale/erase
}
```

但如果未来用户显式关闭了某个能力，需要有单独字段区分“未配置”和“用户显式关闭”。不要用旧模型的 `false` 直接判断用户真实意图。

### 6.3 高级开关文案

如果保留设置项，文案不要叫“开启画布 AI 功能”，建议改成：

```text
高级：限制当前模型可用的图片编辑功能
```

说明：

```text
默认会根据当前模型自动尝试可用的图片编辑能力。只有当上游不支持某个功能时，才需要在这里关闭。
```

## 七、后端要求

### 7.1 后端仍是最终能力边界

前端允许尝试后，后端必须继续校验：

- provider 存在。
- provider enabled。
- key 存在。
- protocol 支持图片编辑。
- 原图可读取。
- action 合法。

如果接口不支持，返回明确错误码：

```text
CANVAS_IMAGE_EDIT_NOT_SUPPORTED
```

推荐文案：

```text
当前模型不支持图片编辑接口，请切换支持 /images/edits 的模型。
```

### 7.2 不要返回“未开启”

后端也不要返回：

```text
当前模型未开启画布 AI 功能
```

这是配置视角，不是用户视角。用户只关心当前选中的模型能不能做。

### 7.3 OpenAI Images endpoint

如果 Base URL 是：

```text
https://xxx/v1
```

去背景、无损放大、橡皮擦应尝试：

```text
https://xxx/v1/images/edits
```

如果上游只支持：

```text
/images/generations
```

则给出“该模型只能生成图片，不能编辑已选图片”的错误。

## 八、验收清单

### 8.1 当前模型路由

- [ ] 右侧选择内置模型后，点击图片上方去除背景，使用该内置模型。
- [ ] 右侧选择自定义模型后，点击图片上方去除背景，使用该自定义模型。
- [ ] 右侧选择自定义模型后，点击无损放大，使用该自定义模型。
- [ ] key valid 时，不弹 key 配置框。
- [ ] 不会自动切回第一个 provider。

### 8.2 不再错误提示“未开启”

- [ ] OpenAI Images 兼容模型点击 icon 不再提示“未开启画布 AI 功能”。
- [ ] 历史自定义模型没有 `canvasAiActions` 时，也允许尝试调用。
- [ ] 如果上游真实不支持 `/images/edits`，提示“当前模型不支持图片编辑接口”。
- [ ] 如果 key 缺失，点击 icon 打开当前模型 key 配置。

### 8.3 自定义模型默认能力

- [ ] 新建 `gpt-image-*` 自定义模型时，画布 AI 相关能力默认开启。
- [ ] 从代码片段提取 `gpt-image-*` 配置时，画布 AI 相关能力默认开启。
- [ ] 保存后回到画布，选中图片后 icon 可直接点击。

### 8.4 基础回归

- [ ] 图片仍可拖拽和缩放。
- [ ] 右键菜单仍可打开。
- [ ] 去除背景、无损放大、橡皮擦按钮仍是纯 icon。
- [ ] 运行中按钮显示 loading。
- [ ] 失败时不替换原图。

## 九、建议验证命令

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实模型调用，还需要：

```bash
npm run tauri:dev
```

真实验收流程：

1. 创建或选择一个自定义 `gpt-image-*` 模型。
2. 保存 key，并确认 key valid。
3. 在右侧对话框选择这个自定义模型。
4. 在画布选中图片。
5. 点击去除背景 icon。
6. 确认不再出现“未开启画布 AI 功能”。
7. 确认请求使用的是当前选中的自定义模型。

## 十、交付说明要求

Codex 修复完成后，回复中必须说明：

- 画布 AI 工具现在如何获取右侧当前选中模型。
- 哪些情况下按钮会置灰。
- 为什么不再因为 `canvasAiActions` 缺失提前拦截。
- 自定义 `gpt-image-*` 模型如何默认启用画布图片编辑能力。
- 如果模型真实不支持 `/images/edits`，会显示什么错误。
- 实际运行了哪些验证命令。
