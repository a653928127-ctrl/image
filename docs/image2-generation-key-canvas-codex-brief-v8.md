# Image2 生成流程、模型 Key 与无边画布阶段开发文档 v8

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只处理“首页生成输入、模型选择、模型 key、发送生成、进入无边画布”相关功能，暂时不要继续改瀑布流宽度适配问题。

## 一、技术栈与开发约束

- 项目是 React + Tauri + shadcn/ui + Tailwind CSS 桌面客户端，不是营销网站。
- React 开发必须遵守 `vercel-react-best-practices`：
  - 不在父组件函数体内定义子组件。
  - 能由 render 推导的值不要同步到 state。
  - 用户交互触发的逻辑放事件处理函数，不要塞进 effect。
  - Tauri 监听、浏览器监听、计时器必须清理。
  - 异步任务尽量并发，避免异步瀑布。
  - 只在确有收益时使用 `useMemo/useCallback`。
- React 层不能长期保存明文 key，不能把 key 写入 localStorage。key 应通过 Tauri command 存入安全存储或后端安全边界；前端只保留 `keyStatus`、`maskedKey` 等状态。
- 本阶段如果真实模型接口暂未完成，可以先做 mock command 或 mock service，但 UI 流程、类型、状态和错误处理必须按真实产品方式实现。

## 二、本阶段目标

围绕首页原型图和无边画布原型图，实现以下闭环：

1. 用户在首页对话框输入 prompt 后，发送按钮点亮。
2. 点击发送时，如果当前选中模型没有有效 key，弹窗提示用户填写该模型 key。
3. 用户填写并验证 key 成功后，可以直接继续向对应模型发送生成请求。
4. 生成成功后，自动跳转到无边画布页面，并把生成图片展示在画布中。
5. 画布页面右侧固定为对话框/生成侧栏，整体布局参考第二张原型图。
6. 模型快捷按钮只有在“该模型被选中且 key 有效”时才显示选中高亮状态。
7. 首页对话框右下角的模型按钮是“模型选择功能”，不是“填写 key 功能”。

## 三、需要优先查看的现有文件

开发前先阅读这些文件，按现有结构改，不要大规模重构：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/app/mock-data.ts`
- `src/features/generation/types.ts`
- `src/components/generation/GenerationComposer.tsx`
- `src/components/generation/ModelQuickSelect.tsx`
- `src/components/generation/ModelPicker.tsx`
- `src/components/generation/NewProjectPage.tsx`
- `src/components/app-shell/*`

如果项目中已有 Tauri command wrapper，也要优先复用；没有则新建清晰的 wrapper，不要在组件里直接散落 `invoke`。

## 四、模型数据与状态设计

### 4.1 模型列表

首页暂时展示这些模型：

- `GPT image2`
- `Nano Banana Pro`
- `Nano Banana 2`
- `Midjourney`
- `Design`
- `Branding`

不要把 `Design`、`Branding` 写成和模型状态无关的静态按钮。它们也应该进入统一的 `ModelProvider` 数据结构，后续方便继续扩展设计类模型。

建议模型结构继续使用或扩展现有 `ModelProvider`：

```ts
export type ModelKeyStatus =
  | "missing"
  | "pending"
  | "valid"
  | "invalid"
  | "quota_exceeded"
  | "rate_limited";

export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  enabled: boolean;
  baseUrl?: string;
  defaultModel?: string;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  updatedAt?: string;
};
```

### 4.2 选中状态规则

模型按钮的高亮状态必须同时满足：

```ts
selectedProviderId === provider.id && provider.keyStatus === "valid"
```

也就是说：

- 只点了模型但没填 key：不能高亮成已选中状态。
- key 无效：不能高亮。
- key 有效并被选中：才显示蓝色描边/蓝色文字等选中态。

## 五、首页对话框发送逻辑

### 5.1 发送按钮状态

箭头 1 指向的是发送按钮。

要求：

- prompt 为空或只包含空格：发送按钮保持禁用/弱状态，点击无动作。
- prompt 有内容：发送按钮点亮，代表可以尝试发送。
- 如果 prompt 有内容但模型 key 缺失，点击发送后不要静默失败，要弹出 key 填写弹窗。

建议逻辑：

```ts
const trimmedPrompt = prompt.trim();
const canAttemptSend = trimmedPrompt.length > 0 && !isSubmitting;
const selectedProvider = providers.find((item) => item.id === selectedProviderId);
const selectedProviderHasValidKey = selectedProvider?.keyStatus === "valid";
```

`canAttemptSend` 控制按钮视觉点亮；`selectedProviderHasValidKey` 控制是否能真正发给模型。

### 5.2 发送点击流程

点击发送后按这个顺序处理：

1. 如果 prompt 为空，直接 return。
2. 如果没有选中模型，打开模型选择弹层或默认选择第一个模型后弹 key 填写框。
3. 如果当前模型 key 不是 `valid`，打开 key 填写弹窗，弹窗目标模型为当前模型。
4. 用户在弹窗中填入 key，并验证成功后：
   - 更新该模型 `keyStatus = "valid"`。
   - 保存 `maskedKey`。
   - 保持或设置该模型为当前选中模型。
   - 如果弹窗是由发送动作触发的，则继续执行刚才的发送请求。
5. 调用生成请求。
6. 生成成功后，跳转到无边画布页面。
7. 生成失败时，留在当前页面，展示用户可理解的错误信息。

不要把原始错误直接展示给用户。错误文案可以转成：

- “模型 key 校验失败，请检查后重试”
- “模型额度不足，请更换 key 或模型”
- “请求过于频繁，请稍后再试”
- “生成失败，请稍后重试”

## 六、模型快捷按钮逻辑

箭头 2 指向的是快捷模型按钮区域。

点击快捷模型按钮时：

- 如果该模型 `keyStatus === "valid"`：立即选中，并显示高亮。
- 如果该模型没有有效 key：打开该模型的 key 填写弹窗。
- key 验证成功后，才设置为当前选中模型并显示高亮。
- key 验证失败时，不要选中，不要高亮。

箭头 3 的状态必须只出现在“模型已选中 + key 有效”时。

## 七、模型选择按钮逻辑

箭头 4 指向的是对话框右下角的模型按钮。

这个按钮不是填写 key 的入口，而是模型选择功能。

要求：

- 点击后打开模型选择 Popover/Dialog/Sheet，展示所有可选模型。
- 每个模型项展示：
  - 模型名称
  - key 状态，例如“未配置 / 已启用 / key 无效 / 额度不足”
  - 可选的已配置 key 掩码，例如 `sk-****1234`
- 选择已有有效 key 的模型：直接选中。
- 选择没有有效 key 的模型：关闭或保持模型选择层，并打开 key 填写弹窗。
- key 填写成功后，选中该模型。

不要让模型按钮直接跳到“账号设置 & key”页面。账号设置可以继续作为全局管理入口，但本阶段模型选择应该在当前生成流程内完成。

## 八、Key 填写弹窗

建议新增组件：

- `src/components/generation/ModelKeyDialog.tsx`

弹窗内容：

- 标题：`填写 {模型名} key`
- 说明：`使用该模型生成前，需要先配置可用 key。key 会保存到本机安全存储中。`
- 输入框：key
- 可选输入框：base URL，仅对 custom 或需要自定义 endpoint 的模型展示。
- 主要按钮：`验证并使用`
- 次要按钮：`取消`

弹窗行为：

- 输入为空时主按钮禁用。
- 点击“验证并使用”后进入 loading。
- 验证成功：
  - 保存 key。
  - 更新模型状态。
  - 关闭弹窗。
  - 如果来源是模型选择，则选中该模型。
  - 如果来源是发送，则继续发送。
- 验证失败：
  - 不关闭弹窗。
  - 展示错误。
  - 不选中模型。

前端不要永久保存明文 key。组件关闭后清空 key input。

## 九、Tauri Command / Service 建议

建议增加或整理一层类型化 wrapper，例如：

- `src/lib/tauri/generation.ts`
- 或复用项目已有 `src/lib/tauri/commands.ts`

建议接口：

```ts
export type TestProviderKeyRequest = {
  providerId: string;
  key: string;
  baseUrl?: string;
};

export type TestProviderKeyResponse = {
  ok: boolean;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  message?: string;
};

export type SaveProviderKeyRequest = {
  providerId: string;
  key: string;
  baseUrl?: string;
};

export type GenerationRequest = {
  providerId: string;
  prompt: string;
  thinkingEnabled: boolean;
  attachmentIds: string[];
};

export type GeneratedImageAsset = {
  id: string;
  url: string;
  width: number;
  height: number;
  prompt: string;
  providerId: string;
  createdAt: string;
  aiGenerated: true;
};
```

Wrapper 方法：

```ts
export async function testProviderKey(
  request: TestProviderKeyRequest,
): Promise<TestProviderKeyResponse>;

export async function saveProviderKey(
  request: SaveProviderKeyRequest,
): Promise<TestProviderKeyResponse>;

export async function createGenerationTask(
  request: GenerationRequest,
): Promise<GeneratedImageAsset[]>;
```

如果 Tauri 后端还没有实现，先在 wrapper 内提供 mock fallback，但调用方不要知道 mock 细节。后续接真实模型时只替换 wrapper/command 实现。

## 十、无边画布页面

生成成功后进入第二张原型图对应页面。

### 10.1 路由

建议新增路由：

```ts
export type AppRoute =
  | "new-project"
  | "all-projects"
  | "prompt-library"
  | "inspiration"
  | "settings"
  | "canvas";
```

`App.tsx` 中新增：

- 当前 canvas document 状态。
- 生成成功后设置 canvas document。
- 切换 `activeRoute` 到 `"canvas"`。

跳转到 canvas 属于非紧急 UI 更新，可以用 `startTransition` 包一下，避免阻塞输入响应。

### 10.2 画布数据结构

建议新增：

```ts
export type CanvasImageNode = {
  id: string;
  type: "image";
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CanvasDocument = {
  id: string;
  name: string;
  projectId: string;
  nodes: CanvasImageNode[];
  assets: GeneratedImageAsset[];
  createdAt: string;
  updatedAt: string;
};
```

生成成功后，把返回图片转成 canvas node：

- 第一张图放在画布中央偏上。
- 多张图横向或网格排布。
- 保持图片原始比例。

### 10.3 页面布局

建议新增组件：

- `src/components/canvas/CanvasWorkspacePage.tsx`
- `src/components/canvas/CanvasViewport.tsx`
- `src/components/canvas/CanvasImageNode.tsx`
- `src/components/canvas/CanvasGenerationSidebar.tsx`

布局参考第二张原型：

- 左侧继续使用现有 App sidebar。
- 中间是大面积无边画布，背景浅灰或接近白色。
- 画布顶部左侧：
  - 返回按钮。
  - 项目名：`新项目系统名字（单击更改）`
  - 项目名可点击编辑，至少预留交互。
- 右侧是固定宽度生成侧栏：
  - 大圆角白色面板。
  - 底部固定对话框。
  - 对话框包含：添加图片、思考模式、模型选择、发送按钮。

### 10.4 画布交互 MVP

本阶段最低实现：

- 生成图片展示在画布中。
- 可滚动画布区域。
- 画布内容不被右侧侧栏盖住。
- 返回按钮能回到新建项目页。
- 右侧对话框能输入新的 prompt。

可以预留后续能力，但不要在本阶段强行实现复杂编辑：

- 拖拽图片。
- 缩放图片。
- 画笔。
- 背景消除。
- 字体。
- 放大图片。

如果做预留，使用清晰的 TODO 或空 toolbar，不要做不可用的假按钮堆叠。

## 十一、组件改造建议

### 11.1 `GenerationComposer.tsx`

需要改：

- 增加 `onSubmitGeneration` prop。
- 增加 `isSubmitting` prop。
- 增加 `onOpenModelPicker` prop 或让 `ModelPicker` 自己打开选择层。
- 发送按钮根据 `prompt.trim()` 点亮。
- 点击发送时，把 prompt、attachments、thinking mode 交给父层处理，不在组件内决定 key。
- 发送成功后清空输入，失败时不要清空。

不要在组件内部直接调用 Tauri command。

### 11.2 `ModelQuickSelect.tsx`

需要改：

- `Design`、`Branding` 进入统一 providers 数据，不再写死额外按钮。
- 点击按钮调用 `onSelectProvider(provider.id)`。
- 高亮逻辑改成“选中且 key 有效”。
- 对 key 未配置的模型，可以显示普通态，hover tooltip 可提示“需要配置 key”。

### 11.3 `ModelPicker.tsx`

需要改：

- 从“模型设置按钮”改成“模型选择按钮”。
- 点击打开模型选择 Popover/Dialog。
- `aria-label` 改成模型选择相关，例如 `选择生成模型`。
- 不要直接打开账号设置或 key 设置。

### 11.4 `NewProjectPage.tsx`

需要承担或向上透传：

- 当前 `selectedProviderId`。
- 模型选择点击。
- key 弹窗打开。
- 生成提交。
- 生成成功回调。

如果状态已经集中在 `App.tsx`，则 `NewProjectPage` 只接收 props，不重复维护 provider 状态。

### 11.5 `App.tsx`

需要新增：

- providers state，不能继续只用静态 mock。
- selectedProviderId state。
- key dialog state：

```ts
type KeyDialogIntent =
  | { type: "select"; providerId: string }
  | { type: "submit"; providerId: string; pendingPrompt: string };
```

- canvas document state。
- generation submit handler。
- route `"canvas"` 渲染。

注意使用函数式 state 更新，避免并发更新覆盖。

## 十二、合规与产品要求

本阶段生成链路必须保留这些合规能力的状态入口：

- AI 生成标识默认开启，首页右上角继续展示 `AI 生成标识已开启`。
- 生成成功的 asset 必须带 `aiGenerated: true`。
- generation request 需要保留日志字段：
  - prompt
  - providerId
  - createdAt
  - result asset id
  - error code if failed
- key 不进入普通日志。
- 如果后续有内容审核，本阶段可以预留 `moderationStatus` 字段。

建议类型：

```ts
export type GenerationLogEntry = {
  id: string;
  providerId: string;
  prompt: string;
  createdAt: string;
  status: "success" | "failed";
  assetIds: string[];
  errorCode?: string;
  aiGenerated: true;
};
```

## 十三、验收标准

完成后逐项检查：

1. 首页 prompt 为空时，发送按钮是弱状态且不可发送。
2. 输入 prompt 后，发送按钮点亮。
3. 未配置 key 时点击发送，会弹出当前模型 key 填写弹窗。
4. key 验证失败时，弹窗不关闭，模型不高亮。
5. key 验证成功后，模型被选中并高亮。
6. key 验证成功且由发送触发时，会继续发送生成请求。
7. 点击快捷模型按钮，如果该模型没 key，会先弹 key 弹窗，不会直接高亮。
8. 对话框右下角模型按钮打开的是模型选择功能，不是 key 填写页面。
9. 生成成功后进入无边画布页。
10. 生成图片展示在画布上，比例正确，不被右侧侧栏遮挡。
11. 右侧生成侧栏固定在画布页右侧，底部有对话框。
12. 画布页返回按钮可回到新建项目页。
13. AI 生成资产带 `aiGenerated: true`。
14. React 层不会把明文 key 写入 localStorage 或日志。

## 十四、建议验证命令

先看 `package.json` 中实际脚本和包管理器，再运行项目已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复里明确说明缺失。

视觉验证：

- 启动本地开发服务。
- 打开首页，测试 prompt、发送按钮、模型选择、key 弹窗。
- mock 或真实生成成功后，确认进入 canvas 页面。
- 缩小和放大客户端窗口，确认首页对话框、模型按钮、画布右侧栏没有明显遮挡或溢出。

## 十五、非本阶段范围

本阶段不要继续处理：

- 灵感采集瀑布流宽度适配。
- Pinterest 图片抓取。
- 图片详情 prompt 重写。
- 画布复杂编辑工具。
- 插件拖拽采集。
- 用户协议完整页面。

这些已经有其他阶段文档或后续阶段处理。本阶段只保证生成链路和画布跳转跑通。
