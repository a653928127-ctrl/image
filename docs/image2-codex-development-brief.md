# Image2 电脑客户端 Codex 开发任务书

> 用途：这份文档可以直接发给 Codex，让 Codex 按阶段实现 Image2 桌面客户端。  
> 项目路径：`<PROJECT_ROOT>`  
> 原型图：`<PROJECT_ROOT>/MacBook Pro 14_ - 1.png`  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前仓库中开发一个名为 Image2 的电脑客户端。它是一个真实产品工作台，不是营销网站。首屏应直接呈现可用的 AI 图片生成工作流。

开发时必须遵循以下原则：

- 优先实现可运行、可验证、可持续迭代的桌面客户端。
- UI 风格应接近用户提供的原型图：克制、浅色、信息密度适中、产品工具感强。
- 开发 React 组件、hooks、异步数据流、bundle 相关内容时，必须参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。
- React 前端只作为不可信 UI 层；API key、文件系统、系统能力、模型调用安全边界必须放在 Tauri 后端。
- 不要把 key 存储在 localStorage、sessionStorage 或 React state 的长期缓存中。
- 生成图片、采集素材、用户操作、审核和错误都要为后续日志与合规能力预留字段。
- 不要做大型营销 hero，不要做装饰性渐变光斑，不要做 card 套 card。
- 优先使用 shadcn/ui 组件、Tailwind utility class 和 lucide icons。
- 每个阶段结束后，运行项目已有的最小相关验证命令，例如 typecheck、lint、test 或 build。如果项目脚本还不存在，需要先补齐脚本。

## 1. 产品目标

Image2 是一个 AI 设计图片工作台，主要解决四个问题：

1. 用户可以填写自己的模型 key，直接使用 GPT Image、Nano Banana、Midjourney 等主流设计生图模型。
2. 用户可以沉淀、管理和复用提示词模板。
3. 用户可以通过浏览器插件快速采集灵感素材，支持拖拽进客户端保存，或按住 Alt + 鼠标左键直接保存。
4. 用户生成图片后，可以进入类似 Figma 的无边画布，在画布中整理和编辑图片，后续支持画笔、背景消除、字体、图片放大等能力。

产品必须从第一版开始具备合规可持续能力：

- 设计内容审核。
- AI 生成标识。
- 模型调用和用户操作日志。
- 用户协议和隐私政策入口。
- 第三方模型服务提示。
- 基础封控能力。

## 2. 第一张原型图拆解

原型图对应的是“新建对话生成图片页面”。

### 2.1 页面整体布局

页面由两部分组成：

- 左侧固定侧边栏。
- 右侧主内容区。

左侧侧边栏在首页滚动进入第二屏时保持不动，只有右侧主内容区发生滚动或切换。

桌面端建议：

- 应用窗口最小宽度：`1180px`。
- 左侧侧边栏宽度：`300px` 到 `340px`。
- 主内容区最大内容宽度可控制在 `1180px` 到 `1320px`。
- 整体留白充足，但不是营销页面。

### 2.2 左侧侧边栏内容

顶部：

- 圆形头像或品牌占位。
- 产品名：`Image2`。
- 侧边栏折叠按钮。

一级功能：

- 新建项目
- 所有项目
- 提示词模板库

智能知识库分组：

- 灵感采集，当前高亮，右侧有新增按钮。
- 总采集，显示数量。
- 品牌设计，显示数量。
- 视觉素材，显示数量。
- UI 灵感，显示数量。

最近删除分组：

- 项目回收站，显示数量。
- 采集回收站，显示数量。

底部：

- 账号设置 & key。

交互要求：

- 当前导航项使用浅色背景高亮。
- 图标使用 lucide icons。
- 侧边栏支持后续折叠。
- 文本和数量不能在窄屏下溢出。

### 2.3 首页第一屏主内容

顶部标题：

- 主标题：`一站收藏 一键生成`
- 副标题：`记录每一次AI创作，收藏每一个灵感，让素材、提示词和设计资产永不丢失`

中部对话输入区域：

- 大圆角输入容器。
- 占位文案：`让 image2 帮你完成你要的一切`
- 左下角：添加图片按钮。
- 右下角：
  - 思考模式按钮。
  - 模型选择按钮。
  - 发送按钮。
- 输入框支持多行输入。
- 粘贴、拖入或点击添加图片后，展示参考图缩略图。

快捷模型按钮：

- GPT image2
- Nano Banana Pro
- Nano Banana 2
- Midjourney

历史项目区域：

- 标题：`历史项目`
- 右侧入口：`全部记录`
- 一行展示 3 个项目卡片。
- 每个项目卡片展示 2 x 2 四图预览。
- 卡片下方展示项目名称和最后更新时间。
- 点击项目进入项目详情或无边画布。
- 点击全部记录进入所有项目页。

### 2.4 首页第二屏：灵感采集栏

用户在首页主内容区多次下滑后进入第二屏。

第二屏建议内容：

- 标题：`灵感采集`
- 搜索框。
- 最近采集素材。
- 分类筛选。
- 插件连接状态。
- 拖拽图片、粘贴图片、保存链接入口。
- 采集来源提示。

实现建议：

- 主内容区使用独立滚动容器。
- 优先用 CSS scroll snap 或明确状态机实现屏幕切换。
- wheel 高频值使用 `useRef`，不要每次滚动都 setState。
- 注册 wheel 或全局监听时必须在 effect cleanup 中移除。

## 3. 推荐项目结构

如果仓库还没有初始化，请先搭建 React + Tauri 项目。推荐结构如下：

```text
src/
  app/
    App.tsx
    routes.tsx
    providers.tsx
  components/
    app-shell/
      AppShell.tsx
      Sidebar.tsx
      SidebarNavItem.tsx
    generation/
      NewProjectPage.tsx
      GenerationComposer.tsx
      AttachmentStrip.tsx
      ModelQuickSelect.tsx
      ModelPicker.tsx
    projects/
      RecentProjectsSection.tsx
      ProjectPreviewCard.tsx
      AllProjectsPage.tsx
    prompts/
      PromptTemplateLibraryPage.tsx
      PromptTemplateList.tsx
      PromptTemplateDetail.tsx
      PromptVariableForm.tsx
    inspiration/
      HomeInspirationScreen.tsx
      InspirationLibraryPage.tsx
      InspirationGrid.tsx
      CaptureImportDropzone.tsx
    canvas/
      CanvasWorkspacePage.tsx
      CanvasToolbar.tsx
      CanvasViewport.tsx
      CanvasInspector.tsx
    settings/
      AccountSettingsPage.tsx
      ProviderKeyList.tsx
      ProviderKeyDialog.tsx
      TermsPanel.tsx
      DiagnosticsLogPanel.tsx
    ui/
  features/
    generation/
      adapters/
      hooks/
      types.ts
    projects/
      hooks/
      types.ts
    prompts/
      hooks/
      types.ts
    inspiration/
      hooks/
      types.ts
    compliance/
      moderation.ts
      types.ts
    audit-log/
      types.ts
  lib/
    tauri/
      commands.ts
      errors.ts
    utils/
      cn.ts
src-tauri/
  src/
    commands/
    model_providers/
    storage/
    compliance/
    audit_log/
    main.rs
docs/
```

## 4. 数据模型草案

开发时可以先在前端使用 mock 数据，随后迁移到 Tauri + SQLite。类型应尽早定义，避免后期重构成本过高。

```ts
export type Project = {
  id: string;
  name: string;
  coverAssetIds: string[];
  generationIds: string[];
  inspirationAssetIds: string[];
  canvasId?: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
};
```

```ts
export type Asset = {
  id: string;
  kind: "generated_image" | "reference_image" | "inspiration" | "canvas_export";
  filePath: string;
  thumbnailPath?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  width?: number;
  height?: number;
  hash?: string;
  tags: string[];
  categoryId?: string;
  aiGenerated: boolean;
  metadata: Record<string, unknown>;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
};
```

```ts
export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  enabled: boolean;
  baseUrl?: string;
  defaultModel: string;
  keyStatus: "missing" | "pending" | "valid" | "invalid" | "quota_exceeded" | "rate_limited";
  maskedKey?: string;
  createdAt: string;
  updatedAt: string;
};
```

```ts
export type GenerationTask = {
  id: string;
  projectId: string;
  providerId: string;
  model: string;
  prompt: string;
  negativePrompt?: string;
  referenceAssetIds: string[];
  parameters: Record<string, unknown>;
  status: "draft" | "queued" | "running" | "partial_success" | "success" | "failed" | "blocked" | "cancelled";
  resultAssetIds: string[];
  moderationStatus: "not_required" | "pending" | "passed" | "warned" | "blocked";
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
};
```

```ts
export type PromptTemplate = {
  id: string;
  title: string;
  category: string;
  providerTypes: string[];
  prompt: string;
  negativePrompt?: string;
  variables: Array<{
    name: string;
    label: string;
    required: boolean;
    defaultValue?: string;
  }>;
  recommendedParameters: Record<string, unknown>;
  exampleAssetIds: string[];
  tags: string[];
  favorite: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
};
```

```ts
export type CanvasDocument = {
  id: string;
  projectId: string;
  version: number;
  nodes: CanvasNode[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
  createdAt: string;
  updatedAt: string;
};
```

## 5. Tauri Command 设计

React 层必须通过类型化 wrapper 调用 Tauri command。不要在组件里散落 `invoke`。

建议 commands：

```text
get_app_bootstrap()
accept_terms(request)

list_projects(request)
create_project(request)
update_project(request)
move_project_to_trash(request)
restore_project(request)

save_provider_key(request)
test_provider_key(request)
list_model_providers()

create_generation_task(request)
cancel_generation_task(request)
list_generation_tasks(request)

save_asset(request)
list_assets(request)
receive_inspiration_capture(request)

moderate_prompt(request)
moderate_asset(request)
write_audit_log(request)
export_diagnostics(request)
```

统一响应建议：

```ts
export type CommandResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        retryable?: boolean;
      };
    };
```

错误码示例：

```text
KEY_MISSING
KEY_INVALID
KEY_QUOTA_EXCEEDED
MODEL_RATE_LIMITED
MODERATION_BLOCKED
ASSET_SAVE_FAILED
CAPTURE_TOKEN_INVALID
GENERATION_CANCELLED
UNKNOWN_PROVIDER_ERROR
```

## 6. 开发阶段任务

### Phase 0：初始化应用骨架

目标：创建可运行的 React + Tauri 客户端。

任务：

- 初始化项目。
- 配置 Tailwind CSS。
- 配置 shadcn/ui。
- 配置 lucide-react。
- 建立 `AppShell` 和基础路由。
- 建立 `lib/tauri/commands.ts`。
- 加入基础 mock 数据。
- 补齐 `package.json` scripts。

建议 scripts：

```json
{
  "scripts": {
    "dev": "vite",
    "tauri:dev": "tauri dev",
    "build": "vite build",
    "tauri:build": "tauri build",
    "typecheck": "tsc --noEmit",
    "lint": "eslint ."
  }
}
```

验收：

- 应用可以启动。
- 空白 AppShell 可见。
- `npm run typecheck` 或项目实际包管理器等价命令可通过。
- `npm run build` 或等价命令可通过。

### Phase 1：首页 UI 与交互

目标：按原型完成新建对话生成图片首页。

任务：

- 实现固定左侧侧边栏。
- 实现首页第一屏。
- 实现大输入框。
- 实现添加图片按钮。
- 实现思考模式按钮。
- 实现模型选择按钮。
- 实现发送按钮。
- 实现快捷模型 pill 按钮。
- 实现历史项目三列卡片。
- 实现首页第二屏灵感采集栏。
- 实现主内容区滚动切换，侧边栏保持固定。

组件：

```text
AppShell
Sidebar
SidebarNavItem
NewProjectPage
GenerationComposer
AttachmentStrip
ModelQuickSelect
RecentProjectsSection
ProjectPreviewCard
HomeInspirationScreen
```

视觉要求：

- 背景以白色和浅灰为主。
- 控件圆角接近原型，但不要把所有元素做成大卡片。
- 卡片只用于项目预览这类重复项。
- 按钮内文字不能溢出。
- 图标按钮优先使用 lucide icons。

React 性能要求：

- 不在 `NewProjectPage` 内定义子组件。
- 滚动累计值使用 `useRef`。
- 只有屏幕切换结果进入 state。
- 最近项目 mock 数据可以放在模块级常量或独立 mock 文件。

验收：

- 首页与原型结构一致。
- 侧边栏固定。
- 主内容能切换第一屏和第二屏。
- 项目卡片显示 2 x 2 四图预览。
- 窄屏下文字不溢出。

### Phase 2：账号设置与模型 key

目标：用户能填写 provider key，并看到 key 状态。

任务：

- 实现 `AccountSettingsPage`。
- 实现 provider 列表。
- 实现新增/编辑 key dialog。
- 实现 key 脱敏展示。
- 实现 key 测试按钮。
- 建立 Tauri command wrapper。
- 后端预留系统安全存储接口。

UI 字段：

- provider 名称。
- base URL。
- key。
- 默认模型。
- 启用状态。
- 测试连接。

安全要求：

- key 不进 localStorage。
- key 不写入普通日志。
- React 只展示 `maskedKey`。
- 保存和测试 key 必须经过 Tauri command。

验收：

- 可以添加 provider。
- 可以测试 key。
- key 状态能从 missing/pending/valid/invalid 中切换。
- 错误提示用户可理解。

### Phase 3：生成任务链路

目标：从首页输入提示词发起生成任务，并保存结果到项目。

任务：

- 完成 `create_generation_task` wrapper。
- 前端建立 generation hook。
- 输入 prompt 后点击发送创建任务。
- 支持参考图附件。
- 支持模型选择。
- 展示任务状态。
- 使用 mock adapter 返回模拟图片，后续替换真实 provider。
- 生成成功后创建 asset 和 project history。

状态：

```text
draft
queued
running
partial_success
success
failed
blocked
cancelled
```

合规预留：

- 生成前调用 `moderate_prompt`。
- 图片结果保存时写入 AI 生成元数据。
- 写入 audit log。

验收：

- 用户输入 prompt 后能看到生成任务状态。
- 成功后历史项目更新。
- 失败后展示明确错误。
- 日志中记录 request id、provider、model、status、duration。

### Phase 4：提示词模板库

目标：让用户可管理、搜索、套用提示词模板。

任务：

- 实现模板库页面。
- 实现模板分类。
- 实现搜索。
- 实现模板详情。
- 实现变量填写表单。
- 实现一键套用到首页 composer。
- 实现收藏和最近使用。

性能要求：

- 模板列表和详情拆分。
- 详情面板可以 lazy load。
- 搜索和分类索引避免反复全量扫描。
- 简单派生值直接 render 推导，不用 effect 同步 state。

验收：

- 模板可创建、编辑、删除、收藏。
- 模板可套用到生成输入框。
- 变量能被替换。
- 搜索筛选流畅。

### Phase 5：灵感采集基础版

目标：客户端内先完成素材采集管理。

任务：

- 实现灵感采集页面。
- 实现图片拖入保存。
- 实现粘贴图片保存。
- 实现链接保存。
- 实现分类和标签。
- 实现采集素材网格。
- 实现来源信息展示。
- 实现采集回收站。

字段：

```text
filePath
thumbnailPath
sourceUrl
sourceTitle
sourceSite
capturedAt
categoryId
tags
note
```

合规：

- 保存来源 URL。
- 显示版权和来源提醒。
- 不默认移除来源信息。

验收：

- 可导入本地图片。
- 可保存链接。
- 可按分类查看。
- 删除后进入回收站。

### Phase 6：浏览器插件采集

目标：实现浏览器到客户端的灵感采集。

任务：

- 设计插件与客户端配对流程。
- 实现本地接收接口或 deep link。
- 插件捕获拖拽图片。
- 插件捕获 Alt + 鼠标左键。
- 插件发送图片 URL、页面 URL、标题、图片尺寸。
- 客户端校验 token。
- 客户端保存素材。

安全要求：

- 未配对插件不能写入客户端。
- token 无效必须拒绝。
- 接收端限制频率。
- 采集请求写 audit log。

验收：

- 插件可以向客户端发送采集素材。
- Alt + 点击可以保存。
- token 无效时被拒绝。
- 客户端能看到来源 URL 和页面标题。

### Phase 7：无边画布基础版

目标：生成图片后进入类似 Figma 的画布。

任务：

- 实现画布页面。
- 支持无限平移。
- 支持缩放。
- 支持图片节点拖拽。
- 支持多选、框选、复制、删除。
- 支持文字注释。
- 支持保存和恢复画布。
- 支持导出选中图片或区域。

技术建议：

- 优先评估 Konva、Fabric.js 或 tldraw。
- 不要自研复杂画布引擎作为第一选择。
- 画布模块 lazy import。
- 高频交互状态不要放入 React 全局 state。
- 大图使用缩略图优先渲染。

验收：

- 多张图片拖动和缩放不卡顿。
- 项目可以打开对应画布。
- 画布状态可恢复。
- 可导出选区。

### Phase 8：图片编辑能力

目标：在无边画布中逐步加入图片编辑。

任务：

- 画笔。
- 橡皮擦。
- 背景消除。
- 字体和文字排版。
- 图片放大。
- 局部重绘。
- 图片变体。
- 蒙版和选区。

要求：

- 编辑生成新版本，不覆盖原图。
- 保留编辑历史。
- 保留 AI 元数据。
- 支持撤销/重做。

验收：

- 编辑结果可保存。
- 原图可恢复。
- 操作历史可回退。
- AI 标识和编辑元数据存在。

## 7. 合规与风控开发要求

### 7.1 用户协议

必须提供：

- 用户协议。
- 隐私政策。
- AI 生成内容声明。
- 第三方模型服务提示。
- API key 本地安全存储说明。
- 灵感采集版权提醒。

交互：

- 首次启动要求确认协议。
- 设置页可查看协议。
- 协议版本更新后要求重新确认。

### 7.2 内容审核

审核入口：

- 提示词提交前。
- 参考图上传时。
- 生成结果返回后。
- 灵感采集入库前。
- 导出前。

审核结果：

```text
passed
warned
blocked
pending_review
```

要求：

- 拦截时展示可理解提示。
- 不暴露审核服务原始错误。
- 审核记录写入日志。

### 7.3 AI 标识

所有生成图片必须保存：

```text
aiGenerated
provider
model
prompt
promptHash
referenceAssetIds
generationId
createdAt
watermarkPolicy
```

UI 中应展示 `AI 生成` 标识。

### 7.4 日志

日志类型：

- 客户端运行日志。
- 模型调用日志。
- 审核日志。
- 用户操作日志。
- 错误日志。
- 插件采集日志。

要求：

- key 必须脱敏。
- 用户可导出诊断日志。
- 日志保留周期可配置。
- 明确区分本地日志和上传日志。

### 7.5 封控

封控对象：

- 用户。
- 设备。
- provider key。
- 模型。
- 项目。
- 提示词。
- 素材。
- 插件 token。

策略：

- 敏感词拦截。
- 生成频率限制。
- 并发任务限制。
- key 连续失败暂停。
- 插件采集频率限制。
- 高风险素材阻断。

## 8. UI 细节规范

必须：

- 使用真实可用的产品界面。
- 保持信息密度和可扫描性。
- 使用 shadcn/ui 的 Button、Dialog、Tabs、Dropdown、Input、Textarea 等组件。
- 使用 lucide icons。
- 使用 Tailwind CSS utilities。
- 卡片圆角不超过 8px，除非原型中的输入框等特定大容器需要更大圆角。
- 图片预览使用固定 aspect-ratio，避免布局跳动。
- 文本在按钮、tabs、侧边栏、紧凑面板中不能溢出。

禁止：

- 不要做营销落地页。
- 不要使用装饰性渐变光斑。
- 不要做 card 套 card。
- 不要用一整套单一紫色、蓝紫色、棕橙色、米色主题。
- 不要在 React 层引入 Node-only 包。

## 9. React 性能执行清单

开发时逐条检查：

- 独立请求是否使用 `Promise.all`。
- 是否避免组件内定义子组件。
- 是否避免无必要 `useMemo` / `useCallback`。
- effect 依赖是否为明确原始值。
- 用户交互触发的逻辑是否放在事件处理函数中。
- Tauri 事件监听和浏览器全局监听是否 cleanup。
- 高频鼠标、滚轮、拖拽状态是否使用 ref 或画布内部状态。
- 大模块是否 lazy import。
- import 是否静态可分析。
- 是否避免过宽 barrel import。
- 是否避免把可推导值同步进 state。

## 10. 验证要求

每个阶段完成后：

1. 查看 `package.json` 中已有脚本。
2. 使用项目当前包管理器。
3. 运行最小相关验证命令。

优先命令：

```bash
npm run typecheck
npm run lint
npm run build
```

如果实际项目使用 pnpm、yarn 或 bun，应使用对应命令。

视觉变更后：

- 启动本地应用。
- 检查桌面视口。
- 检查窄屏视口。
- 检查文字不溢出。
- 检查控件不重叠。
- 检查图片比例稳定。

Tauri 变更后：

- 验证 React 调用 command。
- 验证 command 入参校验。
- 验证错误码。
- 验证 key 不进入前端可读存储。

## 11. MVP 完成标准

MVP 必须满足：

- 应用可启动。
- 首页 UI 接近原型。
- 左侧侧边栏固定。
- 主内容第一屏可生成，第二屏可展示灵感采集。
- 用户可进入账号设置填写模型 key。
- 用户可选择模型。
- 用户可输入提示词并添加参考图。
- 用户可发起生成任务。
- 生成结果保存到历史项目。
- 历史项目展示 2 x 2 四图预览。
- 用户可打开提示词模板库。
- 模板可套用到生成输入框。
- 用户可保存灵感素材。
- 生成图带 AI 生成标识。
- 有用户协议和隐私入口。
- 有模型调用日志。
- 有基础审核和封控拦截。
- 有可运行的 typecheck、lint 或 build 验证。

## 12. 开发顺序建议

请按以下顺序开发，不要一开始就做高级画布或复杂模型接入：

1. 初始化项目。
2. AppShell + Sidebar。
3. 首页第一屏静态 UI。
4. 首页第二屏灵感采集静态 UI。
5. mock 数据和项目卡片。
6. 账号设置 & key 页面。
7. Tauri command wrapper。
8. mock 生成任务链路。
9. 接入第一个真实模型 provider。
10. 提示词模板库。
11. 灵感采集基础版。
12. 浏览器插件。
13. 无边画布基础版。
14. 图片高级编辑。
15. 合规和封控增强。

## 13. 当前仓库状态说明

当前仓库只有项目说明、原型图和文档，还没有完整应用代码。如果你是接下来负责开发的 Codex，请先检查：

```bash
ls
find . -maxdepth 2 -type f | sort
```

如果没有 `package.json`，先执行 Phase 0 初始化。不要凭空运行不存在的脚本。

## 14. 首次开发任务建议

如果要立刻开始第一轮开发，请执行：

1. 读取 `AGENTS.md`。
2. 读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。
3. 检查仓库是否已有 React/Tauri 项目。
4. 如果没有，初始化 React + Tauri + Tailwind + shadcn/ui。
5. 实现 AppShell、Sidebar 和首页第一屏静态 UI。
6. 使用 mock 数据实现历史项目卡片。
7. 运行 typecheck/build。
8. 汇报改动文件、验证结果和下一步建议。
