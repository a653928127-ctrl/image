# Image2 电脑客户端开发项目文档

版本：0.1  
日期：2026-05-24  
项目类型：React + Tauri 桌面客户端  
原型参考：`<PROJECT_ROOT>/MacBook Pro 14_ - 1.png`

## 1. 项目定位

Image2 是面向设计师、品牌创意人员、运营视觉团队和 AI 视觉创作者的桌面客户端。产品目标不是做一个营销展示页，而是提供一个可长期使用的创意生产工作台：用户可以接入自己的模型 key，管理提示词和灵感素材，生成图片，并在无边画布中持续整理、编辑和再创作。

核心价值：

- 一站式连接主流生图模型，降低多平台切换成本。
- 把每次 AI 创作、提示词、参考图、灵感素材和生成结果沉淀为项目资产。
- 通过灵感采集、提示词模板库、无边画布和图片编辑，形成从收集到生成再到整理交付的闭环。
- 从第一版开始建立合规、审核、AI 标识、日志、用户协议和封控能力，避免后期补救成本过高。

## 2. 技术原则

技术栈：

- React：桌面客户端 UI 层。
- Tauri：桌面外壳、系统能力、文件访问、安全边界和本地服务。
- shadcn/ui：可复用基础组件。
- Tailwind CSS：样式系统。

React 开发必须参考项目内 `vercel-react-best-practices` skill，路径为：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

本项目适用重点：

- 独立异步任务使用 `Promise.all` 并发执行，避免请求瀑布。
- 能从 render 推导出的数据不要同步进 state。
- 不在父组件函数体内定义子组件。
- 高频临时值使用 `ref` 保存，避免拖拽、画布缩放、鼠标移动导致重复渲染。
- 大型低频功能使用 lazy import，例如无边画布编辑器、图片背景消除、模型高级参数面板。
- 直接 import 可 tree-shaking 的模块，避免过宽 barrel import。
- Tauri command 边界使用类型明确的 request/response，React 层不得直接处理 secrets、文件系统高权限和 shell 执行。

## 3. 产品范围

### 3.1 第一阶段目标

第一阶段需要做出可运行的桌面客户端 MVP，包括：

- 新建对话生成图片首页。
- 侧边栏导航。
- API key 填写与本地安全存储。
- 模型选择和快捷热门模型入口。
- 文生图和图生图基础流程。
- 历史项目列表。
- 提示词模板库基础版。
- 灵感采集区基础版。
- 生成结果保存到项目。
- 合规基础能力：用户协议入口、AI 生成标识、请求日志、错误日志、模型调用审计字段。

### 3.2 第二阶段目标

- 浏览器插件接入灵感采集。
- 支持拖拽网页图片或按住 Alt + 鼠标左键快速保存到客户端。
- 灵感素材分类、标签、搜索、来源 URL 记录。
- 无边画布基础版：图片拖拽、缩放、排列、分组、注释、导出。
- 提示词模板高级版：变量、分类、收藏、评分、套用到对话。

### 3.3 第三阶段目标

- 无边画布交互式图片编辑：画笔、橡皮擦、局部重绘、背景移除、文字排版、图片放大。
- 画布内多图生成、局部变体、参考图权重、版本历史。
- 模型能力抽象和多模型并行生成。
- 团队或云同步能力预留。
- 更完整的风控策略、审核队列和违规内容处理流程。

## 4. 用户角色

### 4.1 个人创作者

关注点：

- 快速填 key 后能开始生成。
- 提示词和灵感不丢失。
- 生成结果可以继续编辑、整理和导出。

### 4.2 设计师和品牌人员

关注点：

- 能围绕项目沉淀素材和风格。
- 灵感采集足够快，来源可追溯。
- 画布像 Figma 一样适合整理视觉方向。

### 4.3 团队管理员或高级用户

关注点：

- 模型 key 和调用日志可管理。
- 内容安全和合规可配置。
- 成本、失败率、封控状态可查看。

## 5. 信息架构

主导航位于左侧固定侧边栏：

- 新建项目
- 所有项目
- 提示词模板库
- 智能知识库
  - 灵感采集
  - 总采集
  - 品牌设计
  - 视觉素材
  - UI 灵感
- 最近删除
  - 项目回收站
  - 采集回收站
- 账号设置 & key

主工作区根据导航切换：

- 新建项目页：对话生成图片 + 历史项目。
- 所有项目页：项目列表、筛选、搜索、批量操作。
- 提示词模板库：模板浏览、编辑、变量填写、应用。
- 灵感采集区：采集素材网格、分类、来源、标签。
- 无边画布页：项目资产和图片编辑工作台。
- 账号设置 & key：账号、API key、合规协议、日志设置。

## 6. 首页原型拆解

### 6.1 整体布局

参考第一张原型图，首页采用左右结构：

- 左侧为固定侧边栏，宽度建议 300 到 340 px。
- 右侧为主内容区，宽度自适应。
- 窗口整体保留大圆角和轻量桌面感，但页面主体保持工作台风格，不做营销 hero。
- 侧边栏在首页滚动切换第二屏时保持不动，仅中间主内容区域切换。

### 6.2 左侧侧边栏

顶部区域：

- 圆形头像或品牌占位。
- 产品名称 `Image2`。
- 折叠侧边栏按钮。

主功能区：

- 新建项目
- 所有项目
- 提示词模板库

智能知识库：

- 分组标题使用弱化颜色。
- `灵感采集` 作为当前高亮的父级入口，右侧有新增按钮。
- 子分类展示名称和数量。
- 数量右对齐，颜色弱化。

最近删除：

- 项目回收站
- 采集回收站

底部：

- `账号设置 & key`
- 进入账号、模型 key、合规协议和日志设置。

交互要求：

- 当前激活项使用浅底色。
- 图标优先使用 lucide icons。
- 可折叠侧边栏需要保留图标模式。
- 所有导航项文本在窄屏下不得溢出。

### 6.3 第一屏主内容

顶部文案：

- 主标题：`一站收藏 一键生成`
- 副标题：`记录每一次AI创作，收藏每一个灵感，让素材、提示词和设计资产永不丢失`

对话输入区：

- 大圆角输入容器。
- 占位文案：`让 image2 帮你完成你要的一切`
- 左下角添加图片按钮。
- 右下角依次为：
  - 思考模式按钮。
  - 模型选择按钮。
  - 发送按钮。
- 输入框支持多行文本。
- 粘贴图片或拖入图片后展示参考图缩略图。

快捷模型区：

- 横向 pill 按钮。
- 默认展示：
  - GPT image2
  - Nano Banana Pro
  - Nano Banana 2
  - Midjourney
- 点击后切换当前模型或打开模型参数预设。

历史项目区：

- 标题：`历史项目`
- 右侧入口：`全部记录`
- 项目卡片一行 3 个，宽度随窗口自适应。
- 每个项目展示 2 x 2 四图预览。
- 下方展示项目名称和最后更新时间。
- 点击项目进入项目详情或无边画布。
- 点击 `全部记录` 进入所有项目页。

### 6.4 首页第二屏：灵感采集栏

交互：

- 用户在首页主内容区域多次向下滚动后进入第二屏。
- 左侧侧边栏保持固定。
- 主内容区可以使用滚动吸附或阈值切换。
- 从第二屏向上滚动回到第一屏。

第二屏内容建议：

- 顶部显示 `灵感采集` 和搜索框。
- 显示最近采集、分类、来源、标签。
- 支持拖入图片、链接、网页截图。
- 显示浏览器插件连接状态。
- 展示快捷分类：总采集、品牌设计、视觉素材、UI 灵感。

实现建议：

- 首页右侧主内容使用独立滚动容器。
- 使用 `wheel` 事件时必须节流或基于累计 delta 阈值处理，并清理监听。
- 优先使用 CSS scroll snap 或状态机控制屏幕切换，避免滚动时高频 React state 更新。
- 高频滚动累计值保存在 `useRef`。

## 7. 关键功能需求

### 7.1 多模型 key 接入

目标：

用户可以填写对应服务的 key，直接在客户端调用 GPT Image、Nano Banana、Midjourney 等主流设计生图模型。

功能：

- 支持添加、编辑、删除模型 provider。
- 每个 provider 支持独立 key、base URL、默认模型、默认参数和启用状态。
- key 校验：格式校验、连接测试、最小可用调用测试。
- key 状态：未配置、待验证、可用、失效、额度不足、被限流。
- 多 key 轮询或备用 key 预留。
- 请求失败时展示用户可理解的错误，而不是原始接口错误。

安全要求：

- key 不得存储在 React localStorage。
- key 应通过 Tauri 后端写入系统安全存储，例如 macOS Keychain、Windows Credential Manager 或平台等价能力。
- React 层只拿到 key 的脱敏状态，例如 `sk-****abcd`。
- 所有模型调用经过 Tauri command 或本地安全服务统一转发。

模型适配：

- 通过 `ModelProviderAdapter` 抽象不同模型。
- 每个 adapter 负责参数转换、请求、响应解析、错误归一化和能力声明。
- Midjourney 等模型如果通过授权 API、中转服务或第三方兼容接口接入，需要在设置页明确标记接口来源和合规责任。

### 7.2 图片生成对话

输入能力：

- 文本提示词。
- 参考图片。
- 模型选择。
- 思考模式或增强提示词模式。
- 尺寸、比例、风格、数量、种子、质量等参数。

生成流程：

1. 用户输入提示词。
2. 选择模型或使用快捷模型。
3. 上传或拖入参考图。
4. 前端进行基本校验。
5. Tauri 后端进行 key 状态、合规策略、请求参数校验。
6. 创建 generation task。
7. 发送模型请求。
8. 返回生成进度、图片 URL 或本地文件路径。
9. 保存到项目和历史记录。
10. 自动添加 AI 生成标识和生成元数据。

状态：

- 空状态
- 编辑中
- 上传中
- 排队中
- 生成中
- 部分成功
- 成功
- 失败
- 被风控拦截
- 用户取消

### 7.3 提示词模板库

模板字段：

- 标题
- 分类
- 适用模型
- 正向提示词
- 反向提示词
- 变量列表
- 示例图片
- 推荐参数
- 标签
- 收藏状态
- 使用次数
- 创建时间
- 更新时间

功能：

- 模板列表、搜索、分类筛选。
- 模板详情和预览。
- 一键套用到新建项目页。
- 变量填写，例如 `{产品名}`、`{风格}`、`{主色}`。
- 收藏和最近使用。
- 用户自定义模板。
- 官方模板和用户模板区分。

性能要求：

- 模板搜索可先本地索引。
- 高频筛选使用 `Map` 或预计算分类索引。
- 模板详情面板 lazy load，避免首页 bundle 变大。

### 7.4 灵感采集

目标：

用户在浏览器看到灵感图、参考图、设计案例或素材时，可以快速保存到 Image2 客户端。

采集方式：

- 浏览器插件内拖拽图片到客户端保存。
- 浏览器插件中按住 Alt + 鼠标左键点击图片，直接保存到客户端。
- 复制图片或链接后在客户端粘贴保存。
- 客户端内手动拖入图片文件。

采集内容：

- 图片文件或截图。
- 原始 URL。
- 页面标题。
- 来源网站。
- 采集时间。
- 图片尺寸和格式。
- 用户选择的分类。
- 标签。
- 备注。
- 版权或来源提示。

浏览器插件与客户端通信：

- 插件负责捕获网页中的图片、链接和用户触发事件。
- 插件将采集请求发送到本地客户端通信通道。
- Tauri 客户端提供本地安全接收能力，可以使用 localhost loopback、deep link、自定义协议或 Tauri 插件能力。
- 通信需要有一次性配对 token，避免任意网页或恶意插件写入用户素材库。

合规要求：

- 采集时保留来源 URL 和时间。
- 对疑似受版权保护内容显示来源提醒。
- 不默认移除来源信息。
- 用户导出或商用前提示自行确认授权。

### 7.5 无边画布

目标：

生成图片后进入类似 Figma 页面的大画布，用户可以整理、比较、编辑和再生成。

第一版能力：

- 无限平移和缩放。
- 图片节点拖拽。
- 多选、框选、复制、删除。
- 图片对齐和简单网格吸附。
- 添加文字注释。
- 画布缩略导航。
- 画布保存和恢复。
- 导出选中图片或画布区域。

后续编辑能力：

- 画笔。
- 橡皮擦。
- 背景消除。
- 字体和文字排版。
- 图片放大。
- 局部重绘。
- 图片变体。
- 蒙版和选区。

技术建议：

- 画布核心状态与 React 表单状态分离。
- 鼠标移动、拖拽、缩放等高频值使用 ref、外部 store 或画布引擎管理。
- 画布编辑器 lazy import。
- 大图使用缩略图和原图分层加载。
- 对历史记录使用 command stack，避免每次操作保存整份画布。

候选实现：

- Konva 或 Fabric.js：适合 2D 图片、文本、选择和导出。
- tldraw：适合白板式交互和协作预留。
- 自研 canvas 渲染：灵活但成本高，建议第三阶段前不要优先选择。

### 7.6 项目管理

项目包含：

- 项目名称。
- 创建时间和更新时间。
- 生成会话记录。
- 生成图片。
- 参考图。
- 使用过的提示词和模型参数。
- 关联的灵感素材。
- 画布文件。

功能：

- 新建项目。
- 打开项目。
- 重命名。
- 复制。
- 删除到回收站。
- 从回收站恢复。
- 永久删除。
- 搜索和筛选。

历史项目首页展示：

- 默认展示最近更新的 3 个项目。
- 每个项目展示最多 4 张代表图。
- 代表图优先级：用户设为封面、最近生成、收藏、最新导入。

## 8. 合规与可持续能力

### 8.1 设计内容审核

审核目标：

- 阻止明显违法违规、侵权、色情、暴力、仇恨、未成年人不当内容。
- 降低模型滥用和平台风险。
- 为后续商业化和团队场景预留合规能力。

审核位置：

- 用户输入提示词前置审核。
- 参考图片上传审核。
- 生成结果后置审核。
- 灵感采集素材入库审核。
- 导出前合规提示。

审核结果：

- 通过。
- 警告，需要用户确认。
- 拦截，不允许生成或保存。
- 进入人工或高级审核队列。

产品表现：

- 不直接暴露底层审核供应商原始错误。
- 给出可理解的原因和修改建议。
- 保留申诉或反馈入口预留。

### 8.2 AI 标识

要求：

- 所有生成图片保存时附带 AI 生成元数据。
- UI 中对生成图展示 `AI 生成` 标识。
- 导出时可选择是否添加可见水印，但默认保留元数据标识。
- 项目记录中保存模型、提示词、生成时间、参数和版本。

元数据建议：

- `aiGenerated: true`
- `provider`
- `model`
- `promptHash`
- `promptText`
- `negativePrompt`
- `referenceAssetIds`
- `createdAt`
- `generationId`
- `watermarkPolicy`

### 8.3 日志与审计

日志类型：

- 客户端运行日志。
- 模型调用日志。
- 合规审核日志。
- 用户操作日志。
- 错误日志。
- 插件采集日志。

日志原则：

- 默认不记录完整 key。
- 敏感字段脱敏。
- 用户可在设置中导出诊断日志。
- 本地日志设置保留周期，例如 7 天、30 天、90 天。
- 明确区分本地日志和上传日志。

模型调用日志字段：

- request id。
- provider。
- model。
- project id。
- generation id。
- 状态。
- 耗时。
- 图片数量。
- token 或计费字段。
- 错误类型。
- 审核结果。

### 8.4 用户协议和隐私

需要内置：

- 用户协议。
- 隐私政策。
- AI 生成内容声明。
- 第三方模型服务条款提示。
- API key 本地存储说明。
- 灵感采集版权提醒。

关键交互：

- 首次启动要求用户确认协议。
- 设置页可以查看协议版本。
- 协议更新后提示重新确认。
- 采集和导出时在必要位置提示来源与授权风险。

### 8.5 封控能力

封控对象：

- 用户账号或本地设备。
- provider key。
- 单个模型。
- 单个项目。
- 单条提示词。
- 单张素材或生成图。
- 浏览器插件接入 token。

封控策略：

- 本地规则：敏感词、频率、失败次数、key 失效次数。
- 远程规则预留：黑名单、灰名单、策略版本。
- 速率限制：每分钟生成次数、并发任务数、失败重试次数。
- 风险等级：正常、警告、限制生成、禁止生成、禁止采集。

必须支持：

- 生成前拦截。
- 采集入库前拦截。
- key 异常时暂停模型调用。
- 日志记录封控原因。
- 用户可理解的提示文案。

## 9. 数据模型草案

### 9.1 Project

```ts
type Project = {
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

### 9.2 ModelProvider

```ts
type ModelProvider = {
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

### 9.3 GenerationTask

```ts
type GenerationTask = {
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

### 9.4 Asset

```ts
type Asset = {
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

### 9.5 PromptTemplate

```ts
type PromptTemplate = {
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

### 9.6 CanvasDocument

```ts
type CanvasDocument = {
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

## 10. Tauri Command 边界

React 只能调用类型化 command wrapper，不直接访问高权限能力。

建议 command：

- `get_app_bootstrap()`
- `accept_terms(request)`
- `list_projects(request)`
- `create_project(request)`
- `update_project(request)`
- `move_project_to_trash(request)`
- `restore_project(request)`
- `save_provider_key(request)`
- `test_provider_key(request)`
- `list_model_providers()`
- `create_generation_task(request)`
- `cancel_generation_task(request)`
- `list_generation_tasks(request)`
- `save_asset(request)`
- `list_assets(request)`
- `receive_inspiration_capture(request)`
- `moderate_prompt(request)`
- `moderate_asset(request)`
- `write_audit_log(request)`
- `export_diagnostics(request)`

边界要求：

- 所有 request 在 Tauri 层校验字段类型和长度。
- 所有 response 返回统一结构。
- 错误使用稳定错误码，例如 `KEY_INVALID`、`MODERATION_BLOCKED`、`RATE_LIMITED`。
- React 层只处理可展示状态，不解析 provider 原始错误。

## 11. 本地存储建议

数据类型和位置：

- API key：系统安全存储。
- 图片原图：应用数据目录下的 assets。
- 缩略图：应用缓存目录或 assets thumbnails。
- 项目、模板、日志、画布索引：SQLite。
- 临时上传文件：临时目录，任务结束后清理。

SQLite 表建议：

- `projects`
- `assets`
- `generation_tasks`
- `prompt_templates`
- `model_providers`
- `canvas_documents`
- `audit_logs`
- `moderation_records`
- `capture_sources`
- `trash_records`

## 12. UI 组件规划

应用框架：

- `AppShell`
- `Sidebar`
- `MainWorkspace`
- `TopWindowControls` 或 Tauri 窗口控制区

首页：

- `NewProjectPage`
- `HeroPromptHeader`
- `GenerationComposer`
- `AttachmentStrip`
- `ModelQuickSelect`
- `RecentProjectsSection`
- `ProjectPreviewCard`
- `HomeInspirationScreen`

设置：

- `AccountSettingsPage`
- `ProviderKeyList`
- `ProviderKeyDialog`
- `TermsAndPrivacyPanel`
- `DiagnosticsLogPanel`
- `RiskControlSettings`

提示词：

- `PromptTemplateLibraryPage`
- `PromptTemplateList`
- `PromptTemplateDetail`
- `PromptVariableForm`

灵感：

- `InspirationLibraryPage`
- `InspirationGrid`
- `CaptureSourceBadge`
- `CategorySidebar`
- `CaptureImportDropzone`

画布：

- `CanvasWorkspacePage`
- `CanvasToolbar`
- `CanvasViewport`
- `CanvasLayerPanel`
- `CanvasNodeInspector`
- `CanvasExportDialog`

组件实现要求：

- 小而聚焦，props 明确。
- 不在父组件中定义子组件。
- 事件触发逻辑放在事件处理函数，不滥用 effect。
- 长列表使用虚拟列表或分页。
- 图片网格使用固定 aspect ratio，避免加载后布局跳动。

## 13. 状态管理建议

状态分类：

- 服务端或本地数据库状态：项目、资产、任务、模板。
- UI 状态：侧边栏折叠、当前页面、面板开合。
- 高频交互状态：画布拖拽、鼠标位置、滚轮累计、框选状态。
- 安全状态：key 状态、协议确认、风控状态。

建议：

- 项目初始化阶段可用 React state + context + typed command wrappers。
- 数据复杂后引入轻量 store，例如 Zustand。
- 异步数据用明确的 query hook 封装。
- 高频画布状态不要直接放入会导致大范围重渲染的 React state。

## 14. 开发阶段计划

### Phase 0：项目初始化

目标：

- 初始化 React + Tauri + Tailwind + shadcn/ui。
- 建立目录结构、lint、typecheck、build。
- 建立基础 AppShell 和路由。
- 建立 typed command wrapper 规范。

验收：

- 桌面客户端可启动。
- 首页空壳可渲染。
- package scripts 明确存在。
- lint/typecheck/build 可运行。

### Phase 1：新建项目首页 MVP

目标：

- 按原型完成首页第一屏布局。
- 完成侧边栏导航。
- 完成输入框、图片添加、模型快捷选择、发送按钮。
- 完成历史项目卡片静态和本地数据版。
- 完成首页滚动切换第二屏基础效果。

验收：

- UI 与原型结构一致。
- 侧边栏固定，主内容区可切换第一屏和第二屏。
- 窄屏下按钮和文本不溢出。
- 视觉风格克制、产品化，不是营销页。

### Phase 2：模型 key 和生成链路

目标：

- 账号设置 & key 页面。
- key 安全存储。
- provider adapter 抽象。
- 支持至少一个真实 provider 的生成调用。
- 生成任务状态和历史保存。

验收：

- 用户能填写 key 并测试。
- 生成成功后图片进入项目。
- 失败状态可理解。
- 日志记录 request id、provider、model、状态、耗时。

### Phase 3：提示词模板库

目标：

- 模板列表、分类、搜索。
- 模板详情和变量填写。
- 一键套用到生成输入框。
- 自定义模板 CRUD。

验收：

- 模板可创建、编辑、删除、收藏。
- 套用模板不会制造额外异步瀑布。
- 搜索和筛选响应流畅。

### Phase 4：灵感采集基础版

目标：

- 客户端灵感采集区。
- 拖入图片、粘贴图片或链接保存。
- 分类、标签、来源信息。
- 插件通信协议设计和本地接收入口。

验收：

- 客户端可保存采集素材。
- 来源 URL 和采集时间可追溯。
- 可按分类查看。
- 采集日志可查看。

### Phase 5：浏览器插件

目标：

- 插件安装和配对。
- 拖拽进客户端保存。
- Alt + 鼠标左键保存。
- 插件与客户端安全通信。

验收：

- 配对后插件可以发送采集请求。
- 未配对或 token 无效请求被拒绝。
- 采集失败有明确提示。

### Phase 6：无边画布基础版

目标：

- 项目进入画布。
- 图片节点拖拽、缩放、选择、删除。
- 文字注释。
- 画布保存和恢复。
- 导出图片或区域。

验收：

- 画布支持大量图片的基础操作。
- 拖拽和缩放不明显卡顿。
- 画布状态持久化。

### Phase 7：高级编辑和风控增强

目标：

- 背景移除、画笔、文字排版、图片放大。
- 局部编辑和变体生成。
- 更细的审核和封控策略。
- 诊断日志导出。

验收：

- 图片编辑能力可在画布中闭环。
- AI 标识和生成元数据完整保留。
- 风险内容能被拦截并记录。

## 15. 验证策略

每次 React 或 UI 相关开发前：

- 检查 `package.json` 的已有脚本。
- 使用项目现有包管理器。
- 运行范围最小但相关的检查，例如 lint、typecheck、test 或 build。

视觉变更：

- 启动本地应用。
- 检查桌面尺寸和窄屏尺寸。
- 确认文字不溢出、控件不重叠、图片比例稳定。

Tauri 变更：

- 验证 React 调用路径。
- 验证 command 入参校验。
- 验证错误码和 UI 状态。
- 验证 key 不进入前端可读存储。

当前仓库状态：

- 目前仓库尚未初始化应用代码。
- 当前没有 `package.json`，因此暂时没有可运行的 lint、typecheck、test 或 build 脚本。
- 后续完成项目初始化后，必须补齐并执行相应验证命令。

## 16. 风险和待确认事项

需要确认：

- `Nano Banana` 具体接入来源、API 形态和模型名称。
- Midjourney 接入方式是官方、授权中转还是用户自定义兼容接口。
- 是否需要登录账号体系，还是第一版完全本地单机。
- 图片和项目是否需要云同步。
- 浏览器插件优先支持 Chrome、Edge、Firefox 还是 Safari。
- 内容审核使用本地规则、模型 provider 自带审核，还是独立审核服务。
- AI 标识是否需要可见水印、隐形水印，还是仅保留元数据。

主要风险：

- 多模型 provider 的接口能力和限制差异较大，需要 adapter 层避免 UI 被模型细节污染。
- 浏览器插件和桌面客户端通信涉及安全边界，必须配对和鉴权。
- 无边画布和图片编辑是性能高风险模块，需要从第一版就避免把高频状态放进 React 热路径。
- 合规能力不能等到上线前补，应从生成、采集、导出三个入口持续接入。

## 17. 推荐目录结构

```text
src/
  app/
    App.tsx
    routes.tsx
  components/
    app-shell/
    generation/
    projects/
    prompts/
    inspiration/
    canvas/
    settings/
    ui/
  features/
    generation/
      model-adapters/
      hooks/
      types.ts
    projects/
    prompts/
    inspiration/
    compliance/
    audit-log/
  lib/
    tauri/
      commands.ts
      errors.ts
    storage/
    utils/
src-tauri/
  src/
    commands/
    model_providers/
    storage/
    compliance/
    audit_log/
    main.rs
docs/
  image2-client-development-project-doc.md
```

## 18. 第一版页面优先级

P0：

- AppShell 和侧边栏。
- 新建项目首页第一屏。
- 输入框和模型快捷选择。
- 历史项目展示。
- 账号设置 & key 基础页。
- 生成结果保存到项目。

P1：

- 首页第二屏灵感采集。
- 提示词模板库。
- 灵感采集本地导入。
- 生成任务日志。
- 用户协议和 AI 标识。

P2：

- 浏览器插件。
- 无边画布基础版。
- 图片高级编辑。
- 高级风控策略。

## 19. MVP 验收清单

- 用户打开客户端后看到与原型一致的新建项目工作台。
- 用户可以进入账号设置填写模型 key。
- 用户可以选择模型、输入提示词、添加参考图并发起生成。
- 用户可以看到生成状态、失败原因和结果图片。
- 用户生成的图片自动保存到项目历史。
- 用户可以打开提示词模板库并套用模板。
- 用户可以在灵感采集区保存本地图片或链接。
- 用户可以看到 AI 生成标识和生成元数据。
- 客户端有用户协议入口、隐私说明、第三方模型服务提示。
- 客户端记录关键调用日志，并能导出诊断日志。
- 风控规则能拦截基础违规输入。
- 开发过程遵循 `vercel-react-best-practices` 中适用于 React/Tauri 的性能规则。
