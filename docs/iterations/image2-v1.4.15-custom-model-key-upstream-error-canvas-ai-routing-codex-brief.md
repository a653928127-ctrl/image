# Image2 v1.4.15 自定义模型 key 保存、上游 524 错误与画布 AI 功能路由修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次要解决三个用户已经截图反馈的真实问题：生成记录出现 `error code: 524 · NETWORK_ERROR`、自定义模型 key 保存后再次打开像没保存、无边画布图片 AI 功能点击没有反应或重复要求填 key。

## 一、用户现象

### 现象 1：生成图片失败，记录显示 `524 · NETWORK_ERROR`

截图中失败记录右侧显示：

```text
上游返回：error code: 524 · NETWORK_ERROR
```

这说明请求已经打到自定义模型上游服务，但上游返回了 HTTP 524 或类似超时错误。当前产品把它展示成普通 `NETWORK_ERROR`，用户无法判断是 key 错、模型错、网络错还是上游超时。

### 现象 2：自定义模型 API key 保存后，再打开编辑弹窗像没保存

截图中用户填写 `API key` 后点击保存，但重新打开编辑弹窗时，key 输入框仍显示 `sk-...` 占位符，用户会理解成“刚才没保存”。

当前代码中编辑模式确实会把 `apiKey` 字段设为空：

```ts
apiKey: ""
```

这是安全设计，但 UI 没有明确显示“已保存的 masked key”，并且“测试连接”在编辑模式下仍要求重新输入 key，导致非技术用户认为每次都要重新填写。

### 现象 3：画布图片 AI 功能点击没有反应，或已经选中模型还要求填 key

截图中用户已经选中了图片，也选中了模型或自定义模型，但点击图片上方 AI icon 没有明显反馈。

当前可能原因有三个：

1. 自定义模型 key 没有被正确识别为 `valid`，画布 AI 入口进入重新配置 key 流程。
2. 自定义模型能力没有开启 `imageToImage` / `maskEdit`，导致 `canvasAiActions` 被判断为不支持，按钮置灰但点击无提示。
3. 从代码片段提取配置时，只设置了 `textToImage: true`，没有自动开启画布 AI 需要的图片编辑能力。

这三个点必须一起修，不然用户会继续遇到“我明明选了模型，为什么按钮没反应”的问题。

## 二、当前代码定位

前端：

```text
src/app/App.tsx
src/components/settings/CustomModelManager.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasImageAiActionBar.tsx
src/components/generation/generation-labels.ts
src/lib/tauri/commands.ts
src/features/generation/types.ts
```

后端：

```text
src-tauri/src/lib.rs
```

重点代码链路：

- 自定义模型创建/更新：`CustomModelManager.tsx` -> `createCustomModel()` / `updateCustomModel()`
- 自定义模型 key 持久化：`src-tauri/src/lib.rs` 的 `create_custom_model()`、`update_custom_model()`、`write_provider_key_store()`
- provider 列表刷新：`list_model_providers()`、`build_custom_model_provider()`
- 生成图片：`generate_openai_image()` -> `map_openai_generation_error()`
- 画布 AI：`CanvasWorkspacePage.tsx` -> `getCanvasAiActionBar()` -> `App.tsx` 的 `handleRunCanvasAiAction()` -> `run_canvas_image_action`

## 三、问题 1：上游 524 错误修复要求

### 3.1 根因判断

`524` 一般表示上游服务处理超时。当前后端在 `map_openai_generation_error()` 中把所有 `5xx` 都归为：

```rust
"NETWORK_ERROR"
```

这会误导用户，以为是本地网络或 key 保存问题。

### 3.2 必须修改

在 `src-tauri/src/lib.rs` 中细分上游错误：

```rust
StatusCode::GATEWAY_TIMEOUT => "UPSTREAM_TIMEOUT"
StatusCode::BAD_GATEWAY => "UPSTREAM_BAD_GATEWAY"
StatusCode::SERVICE_UNAVAILABLE => "UPSTREAM_UNAVAILABLE"
status == 524 => "UPSTREAM_TIMEOUT"
```

注意：`524` 不是标准 `StatusCode` 常量时，可以用 `status.as_u16() == 524` 判断。

推荐提示：

```text
上游模型服务处理超时，请稍后重试或切换模型。该问题通常不是 key 未保存。
```

保留原始上游状态用于排查：

```text
HTTP 524
Base URL: https://api.example.com/v1
Endpoint: /images/generations
Model: gpt-image-2
```

不要把这些技术细节全部塞进主 UI，可放到开发日志或详情折叠区。

### 3.3 不要自动重试

图片生成请求可能已经被上游接收并计费。遇到 524 不要自动重试，避免重复扣费。应该提供明确失败提示和手动“复用提示词/重试”入口。

### 3.4 生成记录展示

失败记录需要显示更清晰的状态：

```text
上游超时：模型服务没有在规定时间内返回结果
```

详情中保留：

```text
错误码：UPSTREAM_TIMEOUT
上游状态：524
```

## 四、问题 2：自定义模型 key 保存和回显修复要求

### 4.1 真实持久化校验

后端当前有持久化逻辑：

```rust
write_provider_key_store(&key_store)
provider_key_store_path() -> app_support_path().join("provider-keys.json")
```

开发时必须验证：

1. 新建自定义模型后，`provider-keys.json` 中有对应 `providerId` 的 key 记录。
2. 更新自定义模型 key 后，`provider-keys.json` 中对应记录被更新。
3. 重启应用后，`get_app_bootstrap()` 返回的 custom provider 仍然是：

```ts
keyStatus: "valid"
maskedKey: "sk-****xxxx"
```

如果这三项任何一项不成立，优先修后端持久化或 bootstrap 读取逻辑。

### 4.2 编辑弹窗不能让用户误解为没保存

`CustomModelManager.tsx` 中编辑模式不能只显示一个空的 password input 和 `sk-...` 占位符。

要求：

- 如果 `provider.maskedKey` 存在，在 API key 输入框附近明确显示：

```text
已保存 key：sk-****xxxx
留空保存会继续使用已保存 key
```

- 输入框 placeholder 改成：

```text
输入新 key 才会替换已保存 key
```

- 不要把真实 key 回填到前端输入框。
- 不要把 masked key 当成真实 value 提交。

推荐 UI：

```tsx
<Field label="API key">
  <Input
    type="password"
    value={values.apiKey}
    placeholder={
      mode.type === "edit" && provider.maskedKey
        ? "输入新 key 才会替换已保存 key"
        : "sk-..."
    }
  />
  {mode.type === "edit" && provider.maskedKey ? (
    <p>已保存 key：{provider.maskedKey}，留空保存会继续使用。</p>
  ) : null}
</Field>
```

### 4.3 测试连接不能强迫重新填 key

当前 `handleTestConnection()` 如果 `formValues.apiKey` 为空，会提示：

```text
请输入 API key 后再测试连接。
```

这在编辑已有模型时是错误体验。

修复要求：

- 编辑模式下，如果输入框为空但已有 `provider.maskedKey`，允许使用已保存 key 测试连接。
- 后端可以新增或扩展 command：

```ts
testCustomModel({
  providerId?: string,
  protocol,
  baseUrl,
  modelId,
  apiKey?: string
})
```

后端逻辑：

1. 如果传了新 `apiKey`，用新 key 测试。
2. 如果没传 `apiKey` 但传了 `providerId`，从 `custom_keys[providerId]` 读取已保存 key 测试。
3. 如果两者都没有，才提示需要输入 key。

测试成功后刷新 provider 列表，不要丢失当前选中 provider。

### 4.4 保存后必须刷新全局 provider 状态

保存自定义模型后：

- 调用 `listModelProviders()` 拉最新列表。
- 更新 `providers` state。
- 如果保存的是当前选中的 provider，保持 `selectedProviderId` 不变。
- 如果保存后 provider 返回 `keyStatus: "valid"`，画布 AI 入口必须立即可用。

不要只关闭弹窗，不刷新全局 provider 状态。

## 五、问题 3：画布 AI 功能必须使用当前选中模型

### 5.1 当前选中模型是唯一默认来源

无边画布中点击「去除背景」「无损放大」「橡皮擦」时，必须直接使用当前全局选中的 provider：

```ts
const provider = selectedProvider;
```

不要默认跳回 `providers[0]`，除非当前真的没有选中 provider。

`App.tsx` 中 `handleRunCanvasAiAction()` 当前有：

```ts
const provider = selectedProvider ?? providers[0];
```

需要改成更明确的逻辑：

```ts
const provider = selectedProvider;
if (!provider) {
  setGenerationMessage("请先选择一个生成模型。");
  return;
}
```

这样用户选中自定义模型时，不会被内置默认模型抢走。

### 5.2 有有效 key 时不得再次要求填写

点击 AI 功能前判断：

```ts
provider.keyStatus === "valid"
```

如果是 valid：

- 直接调用 `runCanvasImageAction()`。
- 不打开 key 弹窗。
- 不要求用户重新填写 key。

如果仍然打开 key 弹窗，说明 provider 状态没有刷新或 key 持久化读取失败，必须回到问题 2 修。

### 5.3 不支持功能时必须给明确反馈

现在 icon 可能因为 `unsupported` 被置灰，点击后没有任何明显反馈。对非技术用户来说就是“没反应”。

要求：

- disabled icon 仍可点击时，如果原因不是正在运行，显示 toast 或侧边提示。
- 对 unsupported 提示：

```text
当前模型未开启画布 AI 功能，请在自定义模型中开启去除背景/无损放大。
```

- tooltip 只能辅助，不能作为唯一反馈。

`CanvasImageAiActionBar.tsx` 当前只在 `needsKey` 时调用 `onConfigureKey()`，其他 disabled 原因直接 return。需要新增：

```ts
onDisabledAction?.(state.reason)
```

## 六、自定义模型能力配置修复

### 6.1 当前问题

`CustomModelManager.tsx` 现在只有这些勾选：

```text
参考图
多参考图
多图输出
```

但画布 AI 功能依赖：

```ts
imageToImage || maskEdit
```

如果用户只勾了“多图输出”，`canvasAiActions` 不会开启，导致画布上的去除背景/无损放大被判定为不支持。

### 6.2 必须新增明确能力开关

自定义模型编辑页需要增加一组明确的能力设置：

```text
画布 AI 功能
[ ] 去除背景
[ ] 无损放大
[ ] AI 橡皮擦
```

说明文案：

```text
这些功能需要上游支持图片编辑接口 /images/edits。只支持 /images/generations 的模型无法使用。
```

保存时直接写入：

```ts
canvasAiActions: {
  removeBackground: values.removeBackground,
  upscale: values.upscale,
  erase: values.erase,
  maxInputBytes: 50 * 1024 * 1024,
  maxMaskBytes: 10 * 1024 * 1024,
  supportedInputFormats: ["png", "webp", "jpg", "jpeg"],
  supportedMaskFormats: ["png"],
  supportedOutputFormats: ["png", "webp"],
  upscaleScales: [2, 4]
}
```

不要再只用 `imageToImage` / `maskEdit` 隐式推导，至少 UI 上必须让用户知道这些功能有没有开启。

### 6.3 从代码片段提取配置时的默认值

用户截图中的代码片段是 OpenAI Images 兼容格式：

```text
https://api.example.com/v1/images/generations
model: gpt-image-2
```

当提取到 `protocol: "openai_images"` 且模型 ID 为 `gpt-image-*` 时，默认能力建议：

```ts
textToImage: true
imageToImage: true
removeBackground: true
upscale: true
erase: true
```

同时提示用户：

```text
已按 OpenAI Images 兼容模型开启画布 AI 功能。如果上游不支持 /images/edits，可手动关闭。
```

如果只提取到 `/images/generations`，保存时仍允许开启画布 AI，但真实调用时必须走 `/images/edits` 并给出明确错误。

## 七、端到端验收清单

### 7.1 自定义模型 key

- [ ] 新建自定义模型，填写 Base URL、model ID、API key，保存成功。
- [ ] 保存后模型列表显示 `key 有效` 和 masked key。
- [ ] 关闭编辑弹窗再打开，输入框不显示真实 key，但显示“已保存 key：sk-****xxxx”。
- [ ] 编辑模式不重新输入 key，直接保存，key 不丢失。
- [ ] 编辑模式不重新输入 key，点击测试连接，可以使用已保存 key 测试。
- [ ] 重启应用后，自定义模型仍显示 `keyStatus: valid`。
- [ ] 重启应用后，画布 AI 入口不要求重新填写 key。

### 7.2 生成失败 524

- [ ] 当上游返回 524 时，记录错误码为 `UPSTREAM_TIMEOUT`。
- [ ] UI 文案显示“上游模型服务处理超时”，不再只显示 `NETWORK_ERROR`。
- [ ] 失败记录保留原始 HTTP 状态，便于排查。
- [ ] 不自动重试，避免重复扣费。
- [ ] 用户可以手动复用提示词重新提交。

### 7.3 画布 AI 使用当前模型

- [ ] 选择内置模型并配置有效 key，选中图片后点击去除背景，直接调用当前内置模型。
- [ ] 选择自定义模型并配置有效 key，选中图片后点击去除背景，直接调用当前自定义模型。
- [ ] 选择自定义模型并配置有效 key，选中图片后点击无损放大，直接调用当前自定义模型。
- [ ] provider `keyStatus: valid` 时，不弹 key 配置框。
- [ ] provider 不支持功能时，点击 icon 显示明确提示，不是无反应。
- [ ] 自定义模型开启画布 AI 能力后，icon 从置灰变为可用。
- [ ] AI 动作成功后，结果替换当前画布图片节点，并写入 undo/redo。

### 7.4 能力开关

- [ ] 自定义模型编辑页能看到“画布 AI 功能”分组。
- [ ] 去除背景、无损放大、AI 橡皮擦能力可单独开启/关闭。
- [ ] 从 OpenAI Images 代码片段提取配置后，默认开启图片编辑相关能力。
- [ ] 保存后 `provider.capabilities.canvasAiActions` 与 UI 勾选一致。

## 八、建议测试命令

先运行静态检查：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri command 和 key 持久化，必须运行桌面应用验证：

```bash
npm run tauri:dev
```

需要真实验证：

1. 用自定义模型保存 key。
2. 重启应用。
3. 确认 key 状态仍然有效。
4. 用该自定义模型生成一次图片。
5. 用该自定义模型在画布中对图片执行去除背景或无损放大。

## 九、交付说明要求

Codex 修复完成后，回复中必须说明：

- 524 错误现在映射成什么错误码和用户文案。
- 自定义模型 key 保存在哪个后端文件路径，如何验证重启后仍有效。
- 编辑弹窗如何显示已保存 key，为什么不回填真实 key。
- 画布 AI 功能如何确保使用当前选中模型。
- 自定义模型能力开关如何影响去除背景/无损放大按钮。
- 实际运行过哪些命令和真实操作验收。
