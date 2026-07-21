# Image2 v1.4.1 自定义模型接入与软件版本号开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代包含两项：用户可自行增加设计/生图模型并完整使用；账号设置页面展示软件版本号，并确保每次发版版本号同步更新。

## 一、版本信息

- 版本号：`v1.4.1`
- 模块 1：模型管理 / 自定义模型
- 模块 2：账号设置 & key / 软件版本号
- 需求类型：核心能力扩展 + 产品基础信息完善
- 当前日期：2026-05-31

## 二、用户问题

### 2.1 自定义模型

当前客户端内置可选设计模型较少，用户希望自己增加需要用到的模型，并且添加后可以像内置模型一样完整使用。

这里的“完整使用”不是只把模型名字加到下拉列表，而是从配置、验证、保存、选择、生成、用量记录、编辑删除都能跑通。

### 2.2 软件版本号

当前账号设置页面缺少软件版本号。用户希望在 `账号设置 & key` 里能看到当前客户端版本，并且每次更新软件时版本号都要对应更新。

## 三、本阶段目标

### 3.1 自定义模型目标

1. 在账号设置页或模型管理区新增 `添加自定义模型` 入口。
2. 用户可以填写模型名称、服务商类型、Base URL、模型 ID、API key、协议类型等信息。
3. 保存前必须验证 key 和模型是否可用。
4. 添加成功后，自定义模型出现在：
   - 首页快捷模型区。
   - 模型选择弹窗。
   - 画布右侧生成对话。
   - AI 生成记录台。
   - Key 用量数据台。
5. 自定义模型可以真实发起生成请求。
6. 自定义模型支持编辑、禁用、删除。
7. 自定义模型配置持久化保存，重启客户端后仍存在。
8. 明文 key 仍由 Tauri 后端管理，React 层只保存脱敏状态。

### 3.2 软件版本号目标

1. `账号设置 & key` 页面展示当前软件版本号。
2. 版本号来自单一可信来源，不要在 UI 写死。
3. `package.json` 与 `src-tauri/tauri.conf.json` 的版本号需要保持一致。
4. 发版时有脚本或检查机制，避免忘记改版本号。

## 四、当前代码定位

相关文件：

```text
package.json
src-tauri/tauri.conf.json
src/app/App.tsx
src/app/mock-data.ts
src/features/generation/types.ts
src/components/generation/ModelPicker.tsx
src/components/generation/ModelQuickSelect.tsx
src/components/generation/ModelKeyDialog.tsx
src/components/generation/generation-labels.ts
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

当前观察到：

- `package.json` 当前版本：`0.1.0`
- `src-tauri/tauri.conf.json` 当前版本：`0.1.0`
- `ModelProvider` 当前支持 `type: "openai" | "nano-banana" | "midjourney" | "custom"`。
- `App.tsx` 的 `providers` 初始来自 `src/app/mock-data.ts`。
- `ModelPicker` 和 `ModelQuickSelect` 会直接遍历 `providers`。
- Tauri 后端 `ProviderKeyStore` 当前只保存 OpenAI key。
- `generate_image` 当前只有 `provider_id === "openai-gpt-image2"` 能真实生成，其他 provider 直接返回 `PROVIDER_NOT_IMPLEMENTED`。
- `validate_provider_key` 当前也只支持 `openai-gpt-image2`。

## 五、自定义模型需要哪些功能

要让用户自己增加模型并且能完全使用，至少需要以下功能闭环。

### 5.1 模型配置功能

用户需要能填写：

1. 显示名称：例如 `我的 GPT Image`。
2. Provider 类型：
   - OpenAI 兼容接口
   - Image2 官方服务
   - Nano Banana
   - Midjourney
   - 自定义 HTTP 接口
3. 协议类型：
   - `openai_images`
   - `openai_responses`
   - `image2_proxy`
   - `custom_http`
4. Base URL：例如 `https://api.openai.com/v1` 或第三方兼容地址。
5. 模型 ID：例如 `gpt-image-2`、`gpt-image-1`、第三方模型名。
6. API key。
7. 默认尺寸。
8. 默认质量。
9. 是否支持参考图。
10. 是否支持多图输出。
11. 是否启用。

### 5.2 验证功能

保存前要验证：

1. Base URL 是否合法。
2. key 是否为空。
3. 模型 ID 是否为空。
4. 当前 key 是否能访问该模型。
5. 协议类型是否支持生图。
6. 如果支持参考图，要验证请求结构能否接受参考图。

验证结果需要返回：

- 已启用
- Key 无效
- 模型不可用
- 协议不支持
- 网络异常
- 额度不足
- 请求频繁

### 5.3 生成适配功能

添加模型后，生成请求要能根据模型配置路由到正确 adapter：

- OpenAI 兼容模型：走 OpenAI Images 或 Responses 协议。
- Image2 官方模型：走 Image2 后端协议。
- 自定义 HTTP：第一版可以只保存和验证，不开放真实生成，或仅支持 OpenAI 兼容格式。

本迭代建议优先完成：

```text
P0：OpenAI 兼容生图接口自定义模型可完整使用。
P1：Image2 官方/内置 provider 继续兼容。
P2：custom_http 预留配置，不保证本版真实生成。
```

### 5.4 模型管理功能

用户需要能：

1. 新增模型。
2. 编辑模型。
3. 更换 key。
4. 测试连接。
5. 禁用/启用模型。
6. 删除模型。
7. 删除前确认。
8. 删除后从模型选择里消失。
9. 如果删除当前选中的模型，自动切换到第一个可用模型。

### 5.5 持久化功能

必须持久化：

- 模型配置。
- 脱敏 key 状态。
- Base URL。
- 模型能力。
- 启用状态。
- 创建时间/更新时间。

不能持久化到 React localStorage 的内容：

- 明文 API key。

明文 key 应保存到 Tauri 后端安全边界。

## 六、数据模型设计

### 6.1 扩展模型类型

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type ModelProviderSource = "builtin" | "user";

export type ModelApiProtocol =
  | "openai_images"
  | "openai_responses"
  | "image2_proxy"
  | "custom_http";

export type ModelCapability = {
  textToImage: boolean;
  imageToImage: boolean;
  multiReference: boolean;
  multiOutput: boolean;
  maskEdit: boolean;
  supportedSizes: GenerationRequest["size"][];
  supportedQualities: NonNullable<GenerationRequest["quality"]>[];
};

export type CustomModelConfig = {
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  displayName: string;
  description?: string;
  officialDocsUrl?: string;
  defaultSize?: GenerationRequest["size"];
  defaultQuality?: GenerationRequest["quality"];
};
```

扩展 `ModelProvider`：

```ts
export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  source?: ModelProviderSource;
  enabled: boolean;
  baseUrl?: string;
  defaultModel: string;
  protocol?: ModelApiProtocol;
  capabilities?: ModelCapability;
  customConfig?: CustomModelConfig;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  billingMode?: KeyBillingMode;
  usage?: KeyUsageMetric;
  createdAt: string;
  updatedAt: string;
};
```

兼容旧数据：

- 旧 provider 没有 `source` 时，视为 `builtin`。
- 旧 provider 没有 `protocol` 时：
  - `openai` 默认 `openai_images`
  - `custom` 默认 `openai_images`
  - 其他默认 `image2_proxy` 或按现有 provider 处理。

### 6.2 自定义模型表单类型

新增：

```ts
export type CustomModelFormValues = {
  name: string;
  providerType: ModelProvider["type"];
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  defaultSize: GenerationRequest["size"];
  defaultQuality: NonNullable<GenerationRequest["quality"]>;
  supportsImageReference: boolean;
  enabled: boolean;
};
```

表单校验：

- `name.trim().length > 0`
- `modelId.trim().length > 0`
- `apiKey.trim().length > 0`，编辑模型时如果不更换 key 可为空。
- `baseUrl` 必须是 `https://`，本地调试可允许 `http://localhost`。
- `protocol` 必须在支持列表内。

## 七、Tauri 命令设计

### 7.1 commands.ts 新增 wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增：

```ts
export type CreateCustomModelRequest = {
  name: string;
  providerType: ModelProvider["type"];
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  defaultSize?: GenerationRequest["size"];
  defaultQuality?: GenerationRequest["quality"];
  capabilities: ModelCapability;
  enabled: boolean;
};

export type UpdateCustomModelRequest = {
  providerId: string;
  patch: Partial<Omit<CreateCustomModelRequest, "apiKey">>;
  apiKey?: string;
};

export type DeleteCustomModelRequest = {
  providerId: string;
};

export type TestCustomModelRequest = {
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey: string;
};

export function listModelProviders() {
  return invokeCommand<ModelProvider[]>("list_model_providers");
}

export function createCustomModel(request: CreateCustomModelRequest) {
  return invokeCommand<ModelProvider>("create_custom_model", { request });
}

export function updateCustomModel(request: UpdateCustomModelRequest) {
  return invokeCommand<ModelProvider>("update_custom_model", { request });
}

export function deleteCustomModel(request: DeleteCustomModelRequest) {
  return invokeCommand<{ ok: true }>("delete_custom_model", { request });
}

export function testCustomModel(request: TestCustomModelRequest) {
  return invokeCommand<TestProviderKeyResponse>("test_custom_model", {
    request
  });
}
```

### 7.2 Rust 新增结构

文件：

```text
src-tauri/src/lib.rs
```

建议把 provider store 从单个 OpenAI 字段改成 Map：

```rust
#[derive(Debug, Default)]
struct ProviderKeyStore {
    keys: HashMap<String, StoredProviderKey>,
    custom_models: HashMap<String, StoredCustomModel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredCustomModel {
    id: String,
    name: String,
    provider_type: String,
    protocol: String,
    base_url: String,
    model_id: String,
    default_size: Option<String>,
    default_quality: Option<String>,
    enabled: bool,
    capabilities: ModelCapability,
    created_at: String,
    updated_at: String,
}
```

如果不想一次重构太大：

- 保留 `openai: Option<StoredProviderKey>` 做兼容。
- 新增 `custom_keys: HashMap<String, StoredProviderKey>`。
- 新增 `custom_models: HashMap<String, StoredCustomModel>`。
- 后续再迁移到统一 Map。

### 7.3 Rust 新增命令

新增：

```rust
#[tauri::command]
async fn create_custom_model(
    request: CreateCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ModelProvider>, String> {}

#[tauri::command]
async fn update_custom_model(
    request: UpdateCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ModelProvider>, String> {}

#[tauri::command]
async fn delete_custom_model(
    request: DeleteCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<DeleteCustomModelResponse>, String> {}

#[tauri::command]
async fn test_custom_model(
    request: TestCustomModelRequest,
) -> Result<CommandResult<ValidateModelKeyResponse>, String> {}
```

注册到：

```rust
tauri::generate_handler![
  get_app_bootstrap,
  list_model_providers,
  validate_model_key,
  save_provider_key,
  create_custom_model,
  update_custom_model,
  delete_custom_model,
  test_custom_model,
  generate_image,
  ...
]
```

## 八、后端生成适配

### 8.1 generate_image 不再硬编码 provider

当前逻辑：

```rust
if request.provider_id != "openai-gpt-image2" {
    return Ok(CommandResult::err(
        "PROVIDER_NOT_IMPLEMENTED",
        "该模型暂未接入真实生成接口。",
        false,
    ));
}
```

需要改成：

```rust
let provider_config = resolve_provider_config(&request.provider_id, &key_store)?;

match provider_config.protocol.as_str() {
    "openai_images" => generate_openai_image(&request, &stored_key, &provider_config).await,
    "openai_responses" => generate_openai_responses_image(&request, &stored_key, &provider_config).await,
    "image2_proxy" => generate_image2_proxy_image(&request, &stored_key, &provider_config).await,
    _ => Err(ProviderCallError::new(
        "PROVIDER_NOT_IMPLEMENTED",
        "该自定义模型协议暂未支持真实生成。",
        false,
    )),
}
```

本迭代 P0 必须完成 `openai_images` 协议自定义模型可生成。

### 8.2 OpenAI 兼容 adapter

`generate_openai_image` 当前使用 `get_openai_base_url(stored_key.base_url.as_deref())` 和 `stored_key.model_id`。要改成从 provider config 读取：

- `baseUrl`
- `modelId`
- `defaultSize`
- `defaultQuality`

第三方 OpenAI 兼容服务通常和 OpenAI Images API 接口形态接近，但可能不完全一样。第一版按标准 OpenAI Images API 走：

```text
POST {baseUrl}/images/generations
Authorization: Bearer {key}
model: {modelId}
prompt: {prompt}
size: request.size ?? config.defaultSize
quality: request.quality ?? config.defaultQuality
```

如果返回结构不兼容：

- 返回 `CUSTOM_MODEL_RESPONSE_INVALID`
- UI 显示“自定义模型返回格式不兼容，请检查协议类型或 Base URL”

## 九、前端 UI 设计

### 9.1 账号设置页新增模型管理区

在 `账号设置 & key` 中新增：

```text
模型管理
├─ 内置模型
│  ├─ GPT image2
│  ├─ Nano Banana Pro
│  └─ ...
└─ 自定义模型
   ├─ 添加自定义模型
   ├─ 我的模型 A
   └─ 我的模型 B
```

每个自定义模型卡片展示：

- 名称
- 协议类型
- Base URL 域名
- 模型 ID
- key 状态
- 是否启用
- 最近更新时间
- 操作：测试连接、编辑、更换 key、禁用、删除

### 9.2 新增组件

建议新增：

```text
src/components/settings/CustomModelManager.tsx
src/components/settings/CustomModelFormDialog.tsx
src/components/settings/CustomModelCard.tsx
src/components/settings/CustomModelDeleteDialog.tsx
src/components/settings/model-protocol-labels.ts
```

如果 v1.3.8 已拆出 `src/components/settings/AccountSettingsPage.tsx`，继续在该页面接入。若还没拆出，先拆出，避免 `App.tsx` 继续膨胀。

### 9.3 添加自定义模型弹窗字段

弹窗字段：

1. 模型显示名称
2. 协议类型
3. Base URL
4. 模型 ID
5. API key
6. 默认尺寸
7. 默认质量
8. 支持参考图 toggle
9. 支持多图输出 toggle
10. 是否启用 toggle

底部按钮：

- 测试连接
- 保存并启用
- 取消

交互规则：

- 未测试通过时，允许保存为禁用状态。
- 测试通过后，允许保存并启用。
- Base URL/模型 ID/key 任意变更后，测试状态重置。
- 编辑模型时不默认展示明文 key，只展示 maskedKey；要更换 key 时用户重新填写。

### 9.4 模型选择弹窗

`ModelPicker` 需要展示自定义模型：

- 内置模型分组。
- 自定义模型分组。
- 未启用模型不展示，或展示为禁用态。
- 自定义模型旁显示 `自定义` 标签。
- 未配置/无效 key 的模型点击后打开 key 或编辑弹窗。

### 9.5 快捷模型区

`ModelQuickSelect` 当前直接展示所有 providers。需要避免自定义模型过多导致首页被挤满。

建议：

- 只展示已启用且常用的前 6 个模型。
- 自定义模型可以有 `pinned` 字段控制是否出现在快捷区。
- 没有 `pinned` 时，最近使用的自定义模型优先展示。
- 其他模型通过 `ModelPicker` 选择。

## 十、持久化

### 10.1 Tauri 本地文件

第一版可保存到：

```text
$APPDATA/model-providers.json
```

结构：

```json
{
  "version": 1,
  "customModels": []
}
```

明文 key 不写入该文件。

### 10.2 Key 安全存储

当前 `ProviderKeyStore` 是内存态，应用重启可能丢失。自定义模型要完整可用，至少需要本地持久化 key。

建议：

- P0：沿用现有安全边界，但把 key 按 providerId 存入 Tauri 管理的 key store。
- P1：接入系统 keychain/keyring。
- 如果本版暂时仍用本地文件，必须加密或明确标注开发版限制，不要把明文 key 写入普通 JSON。

## 十一、软件版本号

### 11.1 展示位置

在 `账号设置 & key` 页面底部或顶部弱化区域展示：

```text
Image2 v1.4.1
```

建议位置：

- 页面底部 `关于 Image2` 区域。
- 或账号设置页标题右侧小 badge。

内容：

- 当前版本号
- 构建渠道：开发版 / 正式版
- 可选：构建时间

### 11.2 单一来源

不要在 React UI 写死版本号。

推荐来源：

1. Tauri `get_app_version` command。
2. 或前端使用 `import.meta.env.VITE_APP_VERSION`，由构建脚本从 `package.json` 注入。

Tauri 方案更适合桌面客户端：

```rust
#[tauri::command]
fn get_app_version(app: tauri::AppHandle) -> CommandResult<AppVersionInfo> {
    CommandResult::ok(AppVersionInfo {
        version: app.package_info().version.to_string(),
        product_name: app.package_info().name.to_string(),
        build_channel: option_env!("IMAGE2_BUILD_CHANNEL")
            .unwrap_or("development")
            .to_string(),
    })
}
```

前端 wrapper：

```ts
export type AppVersionInfo = {
  version: string;
  productName: string;
  buildChannel: "development" | "stable" | "beta" | string;
  buildTime?: string;
};

export function getAppVersion() {
  return invokeCommand<AppVersionInfo>("get_app_version");
}
```

### 11.3 版本同步规则

每次发版必须同步更新：

```text
package.json
src-tauri/tauri.conf.json
```

当前两处都是 `0.1.0`。从本迭代开始，发布 `v1.4.1` 时应改为：

```json
"version": "1.4.1"
```

注意：

- 文档版本 `v1.4.1` 与 app 版本 `1.4.1` 对齐。
- Release 文件命名也使用 `v1.4.1`。

### 11.4 版本检查脚本

新增脚本：

```text
scripts/check-version-sync.mjs
```

功能：

1. 读取 `package.json` version。
2. 读取 `src-tauri/tauri.conf.json` version。
3. 不一致则退出 1。
4. 一致则输出当前版本。

`package.json` 增加：

```json
"check:version": "node scripts/check-version-sync.mjs"
```

`build` 或 `tauri:build` 前建议调用：

```json
"build": "npm run check:version && tsc --noEmit && vite build"
```

如果担心影响开发速度，至少在 `tauri:build` 前调用。

## 十二、和 v1.3.8 的关系

如果 v1.3.8 已完成 key 用量数据台：

- 自定义模型必须接入 `KeyUsageMetric`。
- 自定义模型生成成功/失败也要写 `KeyUsageEvent`。
- 用量表支持按自定义模型筛选。
- 购买方式默认 `bring_your_own_key` 或 `unknown`，除非用户配置 Image2 官方购买方式。

如果 v1.3.8 尚未实现：

- 本迭代仍要保证自定义模型的 `keyStatus`、`maskedKey`、`billingMode` 字段兼容。
- 不要因为 usage 为空导致模型选择或生成崩溃。

## 十三、验收清单

### 13.1 自定义模型添加

1. 打开 `账号设置 & key`。
2. 点击 `添加自定义模型`。
3. 填写 OpenAI 兼容 Base URL、模型 ID、API key。
4. 点击测试连接。
5. 测试成功后保存并启用。
6. 自定义模型出现在模型选择弹窗。
7. 重启客户端后模型仍存在。

### 13.2 自定义模型生成

1. 选择刚添加的自定义模型。
2. 输入提示词生成图片。
3. 请求走自定义 Base URL 和 modelId。
4. 生成成功后图片进入画布。
5. AI 生成记录台显示该自定义模型名称。
6. Key 用量数据台记录该模型消耗。

### 13.3 编辑和删除

1. 编辑模型名称后，模型选择弹窗同步更新。
2. 更换 key 后需要重新验证。
3. 禁用模型后，模型选择弹窗不再作为可选项。
4. 删除模型前有确认弹窗。
5. 删除当前选中模型后，自动切换到其他可用模型。

### 13.4 错误态

1. Base URL 无效时显示明确错误。
2. Key 无效时显示 `Key 无效，请检查后重试。`
3. 模型不存在时显示 `模型不可用`。
4. 返回格式不兼容时显示自定义模型返回格式错误。
5. 网络异常时不导致页面崩溃。

### 13.5 软件版本号

1. `账号设置 & key` 页面能看到 `Image2 v1.4.1`。
2. 版本号不是 UI 写死，而是来自 Tauri 或构建注入。
3. `package.json` 和 `src-tauri/tauri.conf.json` 均为 `1.4.1`。
4. 运行版本检查脚本，不一致时构建失败。

## 十四、建议验证命令

当前 `package.json` 已有：

```bash
npm run typecheck
npm run lint
npm run build
npm run tauri:dev
```

本迭代新增后还应有：

```bash
npm run check:version
```

完成后至少验证：

```bash
npm run check:version
npm run typecheck
npm run lint
npm run build
npm run tauri:dev
```

手动验证重点：

- 添加自定义 OpenAI 兼容模型。
- 测试连接。
- 保存后重启仍存在。
- 使用自定义模型生成。
- 禁用/删除模型。
- 账号设置页显示版本号。

## 十五、实现顺序建议

1. 新增模型协议、能力、来源类型。
2. 扩展 `ModelProvider`。
3. 后端 provider/key store 从硬编码 OpenAI 改成支持自定义 provider。
4. 新增自定义模型 CRUD Tauri command。
5. 修改 `generate_image`，按 provider config 路由 adapter。
6. 先完成 `openai_images` 自定义模型生成。
7. 新增设置页自定义模型管理 UI。
8. 模型选择弹窗和快捷模型区接入自定义模型。
9. 接入 AI 生成记录和 key 用量记录。
10. 新增 `get_app_version` Tauri command。
11. 账号设置页展示版本号。
12. 新增版本同步检查脚本。
13. 更新 `package.json` 和 `src-tauri/tauri.conf.json` 到 `1.4.1`。
14. 跑完整验证。

## 十六、给 Codex 的最终交付说明模板

完成后可以这样回复：

```text
已完成 v1.4.1：

- 账号设置页新增自定义模型管理，支持添加、测试连接、编辑、禁用和删除模型。
- OpenAI 兼容协议的自定义模型可以保存 key、出现在模型选择中，并真实发起生成。
- 自定义模型接入 AI 生成记录和 key 用量统计。
- 账号设置页新增软件版本号展示，版本来自 Tauri/构建信息，不在 UI 写死。
- 新增版本同步检查，保证 package.json 与 src-tauri/tauri.conf.json 版本一致。

已验证：
- npm run check:version
- npm run typecheck
- npm run lint
- npm run build
- npm run tauri:dev 手动验证自定义模型添加、生成、删除和版本号展示
```
