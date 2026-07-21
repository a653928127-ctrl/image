# Image2 v1.3.8 账号设置 & Key 用量数据台开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。从 v1.3.8 开始，需求按常规产品迭代文档记录。本迭代聚焦：在 `账号设置 & key` 页面增加 key 的详细使用数据、剩余时间、额度消耗、购买方式区分展示，让用户清楚知道每个 key 当前用了多少、还剩多少、什么时候到期。

## 一、版本信息

- 版本号：`v1.3.8`
- 模块：账号设置 & key
- 需求类型：功能增强 + 数据可视化 + 账务透明度
- 目标用户：个人创作者、团队管理员、高频生成用户
- 当前日期：2026-05-31

## 二、用户问题

当前 `账号设置 & key` 页面只能看到 key 是否已配置、是否可用，无法回答用户真正关心的问题：

1. 我现在这个 key 用了多少？
2. 今天/本月用了多少？
3. 还剩多少次数、点数、余额或天数？
4. 我的套餐什么时候到期？
5. 当前 key 是订阅制、次数包、点数包、按量付费，还是自带 provider key？
6. 不同购买方式下，应该看哪些指标？
7. 额度不足、快到期、请求频繁时，用户该怎么判断原因？

本迭代要把这些信息做成可读、可比较、可追溯的数据台。

## 三、本阶段目标

1. 在 `账号设置 & key` 页面新增 key 用量数据台。
2. 每个 provider/key 展示独立的使用概览。
3. 根据购买方式展示不同的数据结构：
   - 自带 provider key
   - 官方订阅
   - 次数包
   - 点数包/积分包
   - 按量付费
   - 试用/赠送额度
   - 团队共享额度
4. 增加“剩余时间表”，展示到期时间、剩余天数、结算周期。
5. 增加“用量明细表”，展示每次生成消耗。
6. 对真实服务端不可获得的数据，明确标注为“本机统计”或“平台未返回”。
7. 不在 React 层保存明文 key。
8. 后端/Tauri 负责 key 使用数据查询、脱敏、聚合和安全边界。

## 四、当前代码定位

相关文件：

```text
src/app/App.tsx
src/features/generation/types.ts
src/components/generation/ModelKeyDialog.tsx
src/components/generation/generation-labels.ts
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

当前已观察到：

- `AccountSettingsPage` 目前定义在 `src/app/App.tsx` 内部。
- 页面只展示 provider 名称、默认模型、key 状态、输入框和测试连接按钮。
- `ModelProvider` 当前只有：

```ts
export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  enabled: boolean;
  baseUrl?: string;
  defaultModel: string;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  createdAt: string;
  updatedAt: string;
};
```

- `src/lib/tauri/commands.ts` 里已有：
  - `testProviderKey`
  - `saveProviderKey`
  - `createGenerationTask`
- `src-tauri/src/lib.rs` 里已有：
  - `validate_model_key`
  - `save_provider_key`
  - `generate_image`
  - `ProviderKeyStore`
  - `StoredProviderKey`
- 当前后端只保存 key、baseUrl、modelId，没有 usage/plan/billing 数据。

## 五、信息架构

`账号设置 & key` 页面改造成三个区域：

```text
账号设置 & key
├─ 顶部总览
│  ├─ 已配置 key 数
│  ├─ 可用 key 数
│  ├─ 今日生成次数
│  ├─ 本月消耗
│  └─ 即将到期/额度不足提醒
├─ Key 用量数据台
│  ├─ Provider 卡片列表
│  ├─ 每个 key 的购买方式、状态、剩余额度、剩余时间
│  └─ 查看详情/刷新用量/更换 key/购买或续费入口
└─ 详细表格区
   ├─ 用量明细表
   ├─ 剩余时间表
   ├─ 额度流水表
   └─ 错误和限流记录
```

页面不是营销页，不做大 hero。保持工作台风格，信息密度要高，但可扫描。

## 六、购买方式类型

### 6.1 新增购买方式枚举

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type KeyBillingMode =
  | "bring_your_own_key"
  | "subscription"
  | "credit_pack"
  | "usage_based"
  | "trial"
  | "team_shared"
  | "unknown";
```

含义：

- `bring_your_own_key`：用户自己从 OpenAI/Midjourney 等平台购买的 key。Image2 只能展示本机统计，平台真实账单需跳转官方后台。
- `subscription`：Image2 内购买的月/年订阅，有开始时间、结束时间、周期额度。
- `credit_pack`：次数包或点数包，有总额度、已用、剩余。
- `usage_based`：按量付费，有本周期消耗金额、预估费用、结算周期。
- `trial`：试用/赠送额度，有试用截止时间和剩余额度。
- `team_shared`：团队共享额度，有团队总额、个人已用、团队剩余。
- `unknown`：无法判断购买方式。

### 6.2 购买方式展示规则

不同购买方式展示不同核心指标：

| 购买方式 | 必须展示 | 次要展示 | 不展示或弱化 |
| --- | --- | --- | --- |
| 自带 provider key | 本机生成次数、本机预估消耗、官方账单入口、最近错误 | 本机成功率、本机调用模型分布 | 不承诺展示官方真实余额 |
| 订阅制 | 套餐名、周期、到期时间、剩余天数、周期额度、已用额度 | 下次续费时间、续费状态 | 单次购买余额 |
| 次数包 | 总次数、已用次数、剩余次数、过期时间 | 近 7 天消耗速度、预计可用天数 | 金额账单 |
| 点数包/积分包 | 总点数、已用点数、剩余点数、点数消耗规则 | 按模型消耗拆分 | 订阅周期 |
| 按量付费 | 本周期费用、预算上限、已用预算、预估账单 | 单次请求成本、模型费用拆分 | 固定剩余次数 |
| 试用/赠送 | 试用剩余额度、试用结束时间、升级入口 | 试用期消耗明细 | 团队配额 |
| 团队共享 | 团队总额度、团队剩余额度、个人已用、成员用量排行 | 管理员入口、预算告警 | 个人独立余额 |

## 七、数据模型设计

### 7.1 Provider 增强

文件：

```text
src/features/generation/types.ts
```

扩展：

```ts
export type KeyUsageDataSource =
  | "provider_api"
  | "image2_server"
  | "local_estimate"
  | "manual"
  | "unavailable";

export type KeyUsageRefreshStatus =
  | "idle"
  | "refreshing"
  | "success"
  | "failed";

export type KeyUsageWindow = {
  startsAt: string;
  endsAt?: string;
  label: string;
};

export type KeyUsageQuota = {
  unit: "request" | "image" | "credit" | "token" | "usd" | "cny";
  total?: number;
  used: number;
  remaining?: number;
  reserved?: number;
  resetAt?: string;
};

export type KeyBillingPlan = {
  mode: KeyBillingMode;
  planName?: string;
  purchaseId?: string;
  billingCycle?: "none" | "daily" | "weekly" | "monthly" | "yearly";
  startsAt?: string;
  expiresAt?: string;
  renewsAt?: string;
  autoRenew?: boolean;
  officialBillingUrl?: string;
};

export type KeyUsageMetric = {
  providerId: string;
  modelId?: string;
  billingPlan: KeyBillingPlan;
  dataSource: KeyUsageDataSource;
  refreshStatus: KeyUsageRefreshStatus;
  refreshedAt?: string;
  quota: KeyUsageQuota[];
  today: KeyUsageQuota[];
  currentCycle: KeyUsageQuota[];
  lifetime: KeyUsageQuota[];
  estimatedCost?: {
    amount: number;
    currency: "USD" | "CNY";
    source: KeyUsageDataSource;
  };
  warnings: KeyUsageWarning[];
};

export type KeyUsageWarning = {
  id: string;
  level: "info" | "warning" | "critical";
  code:
    | "expiring_soon"
    | "quota_low"
    | "quota_exceeded"
    | "rate_limited"
    | "provider_usage_unavailable"
    | "local_estimate_only";
  message: string;
  createdAt: string;
};
```

扩展 `ModelProvider`：

```ts
export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  enabled: boolean;
  baseUrl?: string;
  defaultModel: string;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  billingMode?: KeyBillingMode;
  usage?: KeyUsageMetric;
  createdAt: string;
  updatedAt: string;
};
```

注意：

- `usage` 只存脱敏后的汇总数据。
- 不在 `usage` 中保存明文 key。
- 不同 provider 无法提供真实余额时，`dataSource` 必须是 `local_estimate` 或 `unavailable`。

### 7.2 用量明细类型

新增：

```ts
export type KeyUsageEventStatus =
  | "success"
  | "failed"
  | "cancelled";

export type KeyUsageEvent = {
  id: string;
  providerId: string;
  modelId: string;
  projectId?: string | null;
  generationRecordId?: string | null;
  status: KeyUsageEventStatus;
  promptPreview: string;
  imageCount: number;
  inputImageCount: number;
  units: KeyUsageQuota[];
  estimatedCost?: {
    amount: number;
    currency: "USD" | "CNY";
  };
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
};
```

说明：

- 每次生成，无论成功失败，都形成一条事件。
- 成功记录真实输出数量和估算消耗。
- 失败记录保存错误 code，方便用户判断是额度不足、key 无效还是限流。
- `promptPreview` 最多保留 80 字，避免账务表格暴露完整隐私提示词。

## 八、Tauri 命令设计

### 8.1 新增命令 wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增：

```ts
export type ListKeyUsageRequest = {
  providerId?: string;
  includeEvents?: boolean;
  startsAt?: string;
  endsAt?: string;
};

export type ListKeyUsageResponse = {
  providers: ModelProvider[];
  usageEvents: KeyUsageEvent[];
};

export type RefreshKeyUsageRequest = {
  providerId: string;
};

export type RefreshKeyUsageResponse = {
  provider: ModelProvider;
  usageEvents: KeyUsageEvent[];
};

export function listKeyUsage(request: ListKeyUsageRequest) {
  return invokeCommand<ListKeyUsageResponse>("list_key_usage", { request });
}

export function refreshKeyUsage(request: RefreshKeyUsageRequest) {
  return invokeCommand<RefreshKeyUsageResponse>("refresh_key_usage", {
    request
  });
}
```

### 8.2 Rust 后端新增命令

文件：

```text
src-tauri/src/lib.rs
```

新增 Tauri command：

```rust
#[tauri::command]
async fn list_key_usage(
    request: ListKeyUsageRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ListKeyUsageResponse>, String> {
    // 返回本地已知 usage summary 和 events
}

#[tauri::command]
async fn refresh_key_usage(
    request: RefreshKeyUsageRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<RefreshKeyUsageResponse>, String> {
    // 尝试查询 provider 或 Image2 服务端用量
}
```

并注册到：

```rust
tauri::generate_handler![
  validate_model_key,
  save_provider_key,
  generate_image,
  list_key_usage,
  refresh_key_usage,
  ...
]
```

### 8.3 数据来源策略

必须区分三类数据：

1. 平台真实数据：
   - 来自 provider API 或 Image2 自有服务端。
   - `dataSource = "provider_api"` 或 `"image2_server"`。
   - 可以展示“真实余额/真实到期时间”。
2. 本机估算数据：
   - 来自本机 `generate_image` 成功/失败记录。
   - `dataSource = "local_estimate"`。
   - UI 必须标注“仅统计本机使用，不等于官方账单”。
3. 不可用数据：
   - provider 不提供余额接口或 key 不支持查询。
   - `dataSource = "unavailable"`。
   - UI 展示“平台未返回用量”，并给官方账单入口。

不要把估算数据包装成真实余额。

## 九、用量事件采集

### 9.1 生成开始

在 `runGeneration` 或 Tauri `generate_image` 边界创建 usage event。

推荐后端记录为主：

- React 层只传请求。
- Tauri 后端知道 provider、model、输出数量、错误 code。
- Tauri 后端写入本地 usage store。

### 9.2 生成成功

记录：

- providerId
- modelId
- projectId
- generationRecordId
- imageCount
- inputImageCount
- estimated units
- estimated cost
- completedAt
- status = success

### 9.3 生成失败

记录：

- providerId
- modelId
- projectId
- status = failed
- errorCode
- errorMessage
- createdAt/completedAt

额度相关错误要映射：

- `QUOTA_EXCEEDED` -> 额度不足
- `RATE_LIMITED` -> 限流
- `INVALID_PROVIDER_KEY` -> key 无效
- `MODEL_NOT_AVAILABLE` -> 模型不可用

## 十、本地持久化

### 10.1 React 本地缓存

可以在 React 层缓存最近一次查询结果，但不能作为唯一事实来源。

建议新增：

```text
src/lib/key-usage/key-usage-storage.ts
```

仅用于 UI 快速恢复：

```ts
const KEY_USAGE_CACHE_STORAGE_KEY = "image2.keyUsage.cache.v1";
```

注意：

- 只存脱敏 usage。
- 不存明文 key。
- 启动后仍要调用 Tauri `listKeyUsage` 同步。

### 10.2 Tauri usage store

第一版可以用本地 JSON 文件保存：

```text
$APPDATA/key-usage-events.json
```

结构：

```json
{
  "version": 1,
  "events": [],
  "providerUsage": []
}
```

后续可迁移 SQLite。

## 十一、UI 设计要求

### 11.1 页面顶部总览

展示 4 到 5 个紧凑统计块：

1. 已配置 key：`3 / 5`
2. 可用 key：`2`
3. 今日生成：`18 张`
4. 本月消耗：根据数据源显示 `320 credits` 或 `$4.82`
5. 风险提醒：`1 个 key 即将到期`

不要做大面积 hero。

### 11.2 Provider 用量卡片

每个 key 一行或卡片：

```text
GPT image2
sk-••••••1234   已启用   订阅制 Pro 月付
本周期已用 382 / 1000 张    剩余 618 张
剩余时间 12 天              下次续费 2026-06-12
[刷新用量] [更换 key] [查看官方账单]
```

不同购买方式：

- 自带 key：显示“本机统计”和“官方账单入口”。
- 订阅：显示进度条 + 到期/续费。
- 次数包：显示剩余次数进度条。
- 点数包：显示 credits 进度条。
- 按量付费：显示预算进度条和预估账单。
- 试用：显示试用倒计时。
- 团队：显示团队剩余额度和个人占用。

### 11.3 Key 详细使用数据表

表格列建议：

```text
时间 | 模型 | 来源项目 | 状态 | 输出图片 | 参考图 | 消耗 | 预估费用 | 错误
```

要求：

- 默认展示最近 50 条。
- 支持按 provider 筛选。
- 支持按状态筛选。
- 失败记录也要展示。
- 错误列要展示用户可理解文案。
- 长提示词不要直接铺满表格，放到 tooltip 或详情抽屉。

### 11.4 剩余时间表

表格列建议：

```text
Provider | 购买方式 | 周期开始 | 周期结束 | 剩余天数 | 自动续费 | 状态
```

状态：

- 正常
- 7 天内到期
- 已过期
- 未知
- 平台未返回

### 11.5 额度表

表格列建议：

```text
Provider | 单位 | 总额度 | 已用 | 剩余 | 使用率 | 重置时间 | 数据来源
```

单位支持：

- `张`
- `次`
- `credits`
- `tokens`
- `USD`
- `CNY`

### 11.6 空状态

没有 key 时：

```text
还没有配置可用 key
配置 key 后，这里会显示用量、剩余额度和到期时间。
```

已配置 key 但用量不可查：

```text
当前平台未返回真实用量。Image2 会展示本机生成统计，你也可以前往官方后台查看账单。
```

## 十二、组件拆分

建议从 `App.tsx` 中拆出账号设置页面。

新增：

```text
src/components/settings/AccountSettingsPage.tsx
src/components/settings/KeyUsageOverview.tsx
src/components/settings/KeyUsageProviderCard.tsx
src/components/settings/KeyUsageDataTable.tsx
src/components/settings/KeyRemainingTimeTable.tsx
src/components/settings/KeyQuotaTable.tsx
src/components/settings/KeyUsageSourceBadge.tsx
src/components/settings/key-usage-formatters.ts
```

职责：

- `AccountSettingsPage`：页面编排、加载状态、刷新事件。
- `KeyUsageOverview`：顶部总览。
- `KeyUsageProviderCard`：每个 provider/key 的核心用量。
- `KeyUsageDataTable`：生成调用明细。
- `KeyRemainingTimeTable`：剩余时间和周期。
- `KeyQuotaTable`：额度拆分。
- `KeyUsageSourceBadge`：展示真实数据/本机估算/不可用。
- `key-usage-formatters.ts`：格式化日期、剩余天数、额度单位、费用。

React 规范：

- 不要在 `AccountSettingsPage` 内部定义子组件。
- 独立请求用 `Promise.all` 并发。
- 搜索/筛选用 `useMemo` 派生。
- 表格行较多时，先做分页，不要一次渲染过多 DOM。
- 刷新按钮事件放在 handler 里，不要用 effect 触发。

## 十三、交互流程

### 13.1 进入页面

1. 用户点击左侧 `账号设置 & key`。
2. 页面先展示缓存或 providers 基础状态。
3. 并发请求：
   - `listModelProviders`
   - `listKeyUsage({ includeEvents: true })`
4. 合并 provider 与 usage。
5. 展示总览、provider 卡片、明细表。

### 13.2 刷新用量

点击某个 provider 的 `刷新用量`：

1. 设置该 provider `refreshStatus = "refreshing"`。
2. 调用 `refreshKeyUsage({ providerId })`。
3. 成功后更新该 provider 的 usage 和 events。
4. 失败后保留旧数据，并显示错误提示。

### 13.3 更换 key

点击 `更换 key`：

1. 打开现有 `ModelKeyDialog`。
2. 成功验证并保存 key。
3. 刷新该 provider usage。
4. 原 usage event 保留，但 provider 卡片使用新 maskedKey。

### 13.4 官方账单入口

如果 `billingPlan.officialBillingUrl` 存在：

- 按钮文案：`查看官方账单`
- 调用 Tauri open external URL。

如果不存在：

- 按钮禁用或不显示。

## 十四、错误和告警

### 14.1 告警规则

生成 warning：

- 到期时间 7 天内：`expiring_soon`
- 剩余额度低于 10%：`quota_low`
- 额度为 0：`quota_exceeded`
- 最近 1 小时出现 3 次 `RATE_LIMITED`：`rate_limited`
- provider 不支持 usage API：`provider_usage_unavailable`
- 数据来自本机统计：`local_estimate_only`

### 14.2 UI 状态

- `critical`：红色文字/浅红底，必须能一眼看到。
- `warning`：黄色/琥珀色提示。
- `info`：灰色或蓝色提示。

不要使用夸张弹窗轰炸用户。页面内提示优先。

## 十五、安全和隐私

1. React 层不得持久保存明文 key。
2. 明文 key 不进入 usage event。
3. 错误日志不得包含完整 key。
4. `promptPreview` 只保留截断文本，避免完整敏感提示词进入账务表。
5. 如果用户导出用量数据，默认不导出 promptPreview，除非用户显式勾选。
6. `officialBillingUrl` 必须校验为 `https://`。
7. Tauri command 返回的数据必须类型收窄，不能把 provider 原始响应完整透传给 React。

## 十六、验收清单

### 16.1 基础展示

1. 打开 `账号设置 & key`。
2. 能看到顶部总览。
3. 能看到每个 provider/key 的用量卡片。
4. 已配置 key 显示 maskedKey。
5. 未配置 key 显示空状态和配置入口。

### 16.2 购买方式展示

至少 mock 或真实验证这些模式：

1. 自带 provider key：显示本机统计和官方账单入口。
2. 订阅制：显示套餐名、到期时间、剩余天数和周期用量。
3. 次数包：显示总次数、已用、剩余。
4. 点数包：显示 credits。
5. 按量付费：显示本周期预估费用。
6. 试用：显示试用结束时间。
7. 团队共享：显示团队剩余和个人已用。

### 16.3 用量明细

1. 成功生成后，表格新增成功记录。
2. 失败生成后，表格新增失败记录。
3. 额度不足、限流、key 无效能显示对应错误。
4. 表格可按 provider 和状态筛选。

### 16.4 剩余时间

1. 到期时间存在时，显示剩余天数。
2. 7 天内到期有 warning。
3. 已过期显示 critical。
4. 平台未返回时显示“平台未返回”，不要显示假日期。

### 16.5 刷新

1. 点击刷新用量有 loading。
2. 成功后更新时间。
3. 失败后保留旧数据并显示错误。
4. 不会因为某个 provider 刷新失败导致整页崩溃。

## 十七、建议验证命令

先检查 `package.json`，当前已有：

```bash
npm run typecheck
npm run lint
npm run build
npm run tauri:dev
```

本迭代完成后至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

需要手动验证：

```bash
npm run tauri:dev
```

重点验证：

- 账号设置页进入速度。
- key 用量刷新。
- 明细表筛选。
- Tauri command 失败态。
- 不保存明文 key。

## 十八、实现顺序建议

1. 新增 key usage 相关类型。
2. 新增 Tauri command wrapper。
3. 后端新增本地 usage event store。
4. 在 `generate_image` 成功/失败时写 usage event。
5. 新增 `list_key_usage` 和 `refresh_key_usage`。
6. 拆出 `AccountSettingsPage` 到 `src/components/settings`。
7. 实现顶部总览和 provider 用量卡片。
8. 实现明细表、剩余时间表、额度表。
9. 接入 `ModelKeyDialog` 的更换 key 流程。
10. 完成不同购买方式 mock 数据和真实数据兼容。
11. 跑 typecheck/lint/build。
12. 用 `tauri:dev` 手动验证。

## 十九、给 Codex 的最终交付说明模板

完成后可以这样回复：

```text
已完成 v1.3.8 账号设置 & key 用量数据台：

- 账号设置页新增 key 用量总览、provider 用量卡片、用量明细表、剩余时间表和额度表。
- 不同购买方式分别展示订阅周期、次数/点数余额、按量费用、试用到期、团队共享额度等关键数据。
- 生成成功和失败都会写入 key 用量事件，方便用户追踪消耗和错误。
- 明确区分 provider 真实数据、Image2 服务端数据、本机估算数据和不可用数据，不展示假余额。
- key 仍由 Tauri 后端管理，React 层只展示脱敏状态和统计数据。

已验证：
- npm run typecheck
- npm run lint
- npm run build
- npm run tauri:dev 手动验证账号设置页、刷新用量和错误态
```
