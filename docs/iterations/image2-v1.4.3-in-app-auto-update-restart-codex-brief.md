# Image2 v1.4.3 客户端内自动更新与重启安装开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代目标是：后续有新版本时，客户端左下角按设计小弹窗提示；用户点击 `重启` 后，客户端自动完成更新并重新打开，不再要求用户手动下载安装包。

## 一、版本信息

- 版本号：`v1.4.3`
- 模块：客户端自动更新 / Tauri updater / 左下角更新提示 / 版本发布流程
- 优先级：P0
- 当前日期：2026-06-01

## 二、重要前提

这次要接入的是 Tauri 官方 updater 能力，不是自己写一个下载器。

必须先说明一个上线逻辑：

1. 当前已经安装到用户电脑上的旧版本，如果没有内置 updater，无法凭空在客户端内完成更新。
2. `v1.4.3` 需要用常规方式发布一次安装包，让用户安装到带 updater 的版本。
3. 从 `v1.4.3` 之后的版本开始，才可以实现“客户端检测到新版本，下载准备好后在左下角提示，点击重启完成更新”。

不要为了绕开这个事实去写自定义 shell 下载、执行安装包或替换 `.app` 的逻辑。更新链路必须由 Tauri updater 做签名校验和安装。

## 三、本迭代目标

1. 客户端启动后自动检查新版本。
2. 检测到新版本后，后台下载并安装更新包。
3. 更新准备完成后，在客户端左下角展示小弹窗：
   - 标题：`新版本已准备好`
   - 版本号：`Vx.x.x`
   - 按钮：`重启`
4. 用户点击 `重启` 后，客户端重启并进入新版本。
5. 没有新版本时不展示任何更新 UI。
6. 网络失败、签名失败、服务器无响应时不打断用户当前工作流。
7. 更新状态必须可恢复：用户关闭客户端后再次打开，如果新版本仍可用，应重新检测并继续提示。
8. 版本号要同步更新到 `package.json`、`src-tauri/tauri.conf.json` 和 `src-tauri/Cargo.toml`。

## 四、当前代码定位

相关文件：

```text
package.json
scripts/check-version-sync.mjs
src-tauri/Cargo.toml
src-tauri/tauri.conf.json
src-tauri/src/lib.rs
src/lib/tauri/commands.ts
src/app/App.tsx
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/settings/AccountSettingsPage.tsx
```

当前观察到：

- `package.json` 当前版本为 `1.4.2`。
- `src-tauri/tauri.conf.json` 当前版本为 `1.4.2`。
- `src-tauri/Cargo.toml` 当前 `package.version` 仍是 `0.1.0`，已经和应用版本不一致，这次必须修正。
- `scripts/check-version-sync.mjs` 目前只校验 `package.json` 和 `tauri.conf.json`，没有校验 `Cargo.toml`。
- `src-tauri/src/lib.rs` 已有 `get_app_version` command，账号设置页也已经读取并展示版本号。
- `Sidebar.tsx` 底部已有 `账号设置 & key` 入口，小弹窗应该放在这个入口上方，视觉位置参考用户截图。
- 项目目前没有 `src-tauri/capabilities/default.json`。如果本次选择从前端直接调用 updater/process JS plugin，需要新增 capabilities；如果按本文推荐用 Rust command 包装更新，则前端不直接暴露 updater/process plugin 命令。

## 五、技术方案

### 5.1 推荐方案

采用 Tauri v2 官方 updater plugin，更新检查、下载、安装都在 Tauri 后端通过 Rust command 触发。React 只负责显示状态和发起用户动作。

推荐原因：

1. 更新是高权限能力，放在 Tauri 后端边界更符合项目安全规范。
2. 前端不需要直接拿 updater/process plugin 权限。
3. 可以沿用项目现有 `src/lib/tauri/commands.ts` 的 typed command wrapper 风格。
4. 以后如果要做渠道、灰度、日志、失败重试，可以在 Rust 层集中控制。

不要做：

- 不要在 React 里手写 `fetch` 下载安装包。
- 不要用 shell 执行下载文件。
- 不要绕过 Tauri updater 的签名校验。
- 不要把更新服务器私钥、签名私钥或发布 token 放进前端。

### 5.2 需要新增依赖

在 `src-tauri/Cargo.toml` 添加：

```toml
tauri-plugin-updater = "2"
```

如果最终实现选择前端直接调用 `@tauri-apps/plugin-process` 的 `relaunch()`，再添加：

```toml
tauri-plugin-process = "2"
```

但本文推荐 Rust command 内部使用 `app.restart()`，不强制引入 process plugin。

如果需要使用 Tauri 官方 JS updater API 才安装：

```bash
npm install @tauri-apps/plugin-updater @tauri-apps/plugin-process
```

但推荐的 Rust command 方案不需要这两个 JS 包。

## 六、Tauri updater 配置

### 6.1 tauri.conf.json

文件：

```text
src-tauri/tauri.conf.json
```

需要新增或补充：

```json
{
  "version": "1.4.3",
  "bundle": {
    "active": true,
    "targets": "all",
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "CONTENT_FROM_TAURI_SIGNER_PUBLIC_KEY",
      "endpoints": [
        "https://updates.image2.app/{{target}}/{{arch}}/{{current_version}}"
      ],
      "windows": {
        "installMode": "passive"
      }
    }
  }
}
```

注意：

- `pubkey` 必须是真实公钥内容，不是文件路径。
- `endpoints` 必须是 HTTPS 生产地址。
- 如果还没有正式更新域名，本迭代默认使用“Cloudflare Worker + R2”或已有官网 CDN 作为更新服务。最终域名由发布侧替换。
- 本地开发可以用临时 endpoint，但不要在生产配置里开启不安全传输。

### 6.2 签名密钥

只生成一次 updater 签名密钥：

```bash
npm run tauri signer generate -- -w ~/.tauri/image2-updater.key
```

生成后：

- 公钥内容写入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`。
- 私钥不要进仓库。
- CI/CD 中用 secret 保存：
  - `TAURI_SIGNING_PRIVATE_KEY`
  - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

构建更新包时，Tauri 官方要求环境变量中能读取私钥。不要依赖 `.env` 文件。

## 七、更新服务协议

### 7.1 推荐动态 endpoint

客户端请求：

```text
https://updates.image2.app/{{target}}/{{arch}}/{{current_version}}
```

示例展开：

```text
https://updates.image2.app/darwin/aarch64/1.4.3
```

服务端行为：

1. 如果没有新版本，返回 `204 No Content`。
2. 如果有新版本，返回 `200 OK` 和 JSON。

动态 JSON 示例：

```json
{
  "version": "1.4.4",
  "pub_date": "2026-06-01T12:00:00Z",
  "url": "https://cdn.image2.app/releases/1.4.4/Image2.app.tar.gz",
  "signature": "CONTENT_FROM_GENERATED_SIG_FILE",
  "notes": "修复视频封面、更新画布工具体验。"
}
```

### 7.2 静态 latest.json 备选

如果第一版不做动态服务，也可以先用静态 JSON：

```json
{
  "version": "1.4.4",
  "notes": "Image2 v1.4.4",
  "pub_date": "2026-06-01T12:00:00Z",
  "platforms": {
    "darwin-aarch64": {
      "signature": "CONTENT_FROM_SIG",
      "url": "https://cdn.image2.app/releases/1.4.4/darwin-aarch64/Image2.app.tar.gz"
    },
    "darwin-x86_64": {
      "signature": "CONTENT_FROM_SIG",
      "url": "https://cdn.image2.app/releases/1.4.4/darwin-x86_64/Image2.app.tar.gz"
    }
  }
}
```

如果使用静态 JSON，`tauri.conf.json` endpoint 可以配置为：

```json
{
  "plugins": {
    "updater": {
      "endpoints": [
        "https://cdn.image2.app/releases/latest.json"
      ]
    }
  }
}
```

注意：静态 JSON 内所有声明的平台都必须完整有效，签名内容必须是 `.sig` 文件内容，不是 `.sig` 文件 URL。

## 八、Tauri 后端实现

### 8.1 初始化 updater plugin

文件：

```text
src-tauri/src/lib.rs
```

在 `run()` 中初始化 updater：

```rust
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            #[cfg(desktop)]
            {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                app.manage(AppUpdateState::default());
            }

            Ok(())
        })
        .manage(ProviderKeyState::default())
        .invoke_handler(tauri::generate_handler![
            // existing commands...
            check_app_update,
            prepare_app_update,
            restart_app_after_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Image2");
}
```

不要破坏已有 `tauri_plugin_dialog::init()`、`ProviderKeyState` 和现有 command。

### 8.2 新增更新状态类型

建议新增：

```rust
use std::sync::Mutex as StdMutex;
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
struct AppUpdateState {
    pending_update: StdMutex<Option<Update>>,
    prepared_update: StdMutex<Option<AppUpdateMetadata>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppUpdateMetadata {
    version: String,
    current_version: String,
    notes: Option<String>,
    date: Option<String>,
}
```

### 8.3 check_app_update

职责：

- 检查是否有更新。
- 如果有更新，把 `Update` 暂存到 `AppUpdateState.pending_update`。
- 返回版本、当前版本、notes 等元数据。
- 如果没有更新，返回 `null`。

返回类型：

```rust
CommandResult<Option<AppUpdateMetadata>>
```

错误要求：

- 网络错误返回 `APP_UPDATE_CHECK_FAILED`。
- 签名/manifest 结构错误返回 `APP_UPDATE_MANIFEST_INVALID`。
- 错误 message 要给用户可理解文案，原始错误只写日志。

### 8.4 prepare_app_update

职责：

- 从 `pending_update` 取出 update。
- 调用 Tauri updater 的 `download_and_install`。
- 安装成功后，把 `prepared_update` 写入 state。
- 返回元数据给前端，前端进入 `ready` 状态并展示左下角卡片。

第一版可以不做进度条，但建议保留进度事件结构。后续如果需要展示 `正在准备新版本 42%`，不要重构后端协议。

建议返回：

```rust
CommandResult<AppUpdateMetadata>
```

错误要求：

- 未找到 pending update：`APP_UPDATE_NOT_PENDING`。
- 下载失败：`APP_UPDATE_DOWNLOAD_FAILED`，`retryable: true`。
- 签名验证失败或安装失败：`APP_UPDATE_INSTALL_FAILED`，`retryable` 视错误判断。

Windows 注意：

- Tauri 官方说明 Windows 在安装步骤可能会自动退出应用，这是 Windows installer 限制。
- 如果后续要完整支持 Windows，不要在后台自动 `prepare_app_update`，而是在用户点击 `重启` 时再开始下载/安装。
- 当前截图和使用场景是 macOS，v1.4.3 可先按 macOS 优化，同时把 Windows 行为写入验收备注。

### 8.5 restart_app_after_update

职责：

- 只在 `prepared_update` 存在时允许重启。
- 调用 `app.restart()`。
- 如果没有准备好的更新，返回 `APP_UPDATE_NOT_READY`。

不要从 React 直接调用 shell 或打开安装包。

## 九、前端 command wrapper

文件：

```text
src/lib/tauri/commands.ts
```

新增类型：

```ts
export type AppUpdateMetadata = {
  version: string;
  currentVersion: string;
  notes?: string | null;
  date?: string | null;
};
```

新增 wrapper：

```ts
export function checkAppUpdate() {
  return invokeCommand<AppUpdateMetadata | null>("check_app_update");
}

export function prepareAppUpdate() {
  return invokeCommand<AppUpdateMetadata>("prepare_app_update");
}

export function restartAppAfterUpdate() {
  return invokeCommand<{ ok: true }>("restart_app_after_update");
}
```

继续使用项目已有 `CommandResult<T>`，不要在组件里直接 `invoke()`。

## 十、前端状态机

新增文件：

```text
src/hooks/useAppUpdater.ts
```

状态：

```ts
type AppUpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "preparing"
  | "ready"
  | "restarting"
  | "error";
```

Hook 返回：

```ts
type UseAppUpdaterResult = {
  status: AppUpdateStatus;
  update: AppUpdateMetadata | null;
  errorMessage: string;
  restart: () => Promise<void>;
  retry: () => Promise<void>;
  dismissError: () => void;
};
```

行为：

1. 应用启动后延迟 1500ms 检查更新，避免和首屏数据加载抢资源。
2. `check_app_update` 返回 `null`：保持 `idle`。
3. 有新版本：
   - macOS/Linux：自动进入 `preparing`，后台调用 `prepare_app_update`。
   - 准备完成：进入 `ready`，展示卡片。
   - 失败：进入 `error`，不展示红色大弹窗，只记录轻量错误，允许下次启动重试。
4. 点击 `重启`：进入 `restarting`，调用 `restart_app_after_update`。
5. React StrictMode 下不要重复触发两次检查。用 `useRef` 记录本轮检查是否已启动。
6. 组件卸载时清理 `setTimeout` 和取消后续 state set。

不要把这个状态写进 `App.tsx` 的大量业务状态里。用独立 hook 管理，最后只把结果传给 `AppShell`/`Sidebar`。

## 十一、左下角更新弹窗 UI

新增文件：

```text
src/components/app-shell/AppUpdateRestartCard.tsx
```

渲染位置：

```text
src/components/app-shell/Sidebar.tsx
```

放在 `账号设置 & key` 入口上方，参考用户截图。

### 11.1 展开侧边栏样式

卡片内容：

```text
新版本已准备好
V1.4.4
[重启]
```

样式要求：

- 宽度跟随侧边栏内容宽度。
- 白色背景。
- 圆角约 `22px`。
- 轻微阴影。
- 内边距约 `24px 26px`。
- 黑色 pill 按钮，文案 `重启`。
- 不要做红色强警告，不要挡住主工作区。
- 不要使用系统通知样式，要像截图中侧边栏内的小卡片。

Tailwind 参考：

```tsx
<div className="mb-5 rounded-[22px] border border-zinc-100 bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.10)]">
  <div className="text-lg font-medium text-zinc-950">新版本已准备好</div>
  <div className="mt-2 text-lg text-zinc-950">V{update.version}</div>
  <button className="mt-4 h-11 rounded-full bg-black px-7 text-base font-medium text-white hover:bg-zinc-800">
    重启
  </button>
</div>
```

### 11.2 收起侧边栏样式

当侧边栏收起时：

- 不展示完整卡片。
- 在设置入口上方展示一个小圆形更新按钮或带蓝点的更新 icon。
- hover tooltip：`新版本已准备好，点击重启`。
- 点击后可以直接调用重启，也可以展开一个小 popover。第一版推荐点击后展开一个小 popover，避免误触直接重启。

### 11.3 不同状态 UI

`preparing`：

```text
正在准备新版本
V1.4.4
```

按钮不可点击，可展示轻量 spinner。

`ready`：

展示用户截图样式，按钮可点击。

`restarting`：

按钮文案改为 `正在重启...`，禁用按钮。

`error`：

不常驻展示卡片。可以在控制台记录，或在账号设置页显示“更新检查失败，可稍后重试”。不要打断工作流。

## 十二、AppShell 集成

文件：

```text
src/app/App.tsx
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
```

实现方式：

1. 在 `App.tsx` 顶层调用 `useAppUpdater()`。
2. 把结果传给 `AppShell`。
3. `AppShell` 继续传给 `Sidebar`。
4. `Sidebar` 在底部渲染 `AppUpdateRestartCard`。

避免：

- 不要在 `Sidebar` 内部自己做更新检查。
- 不要让 `Sidebar` 直接调用 Tauri command。
- 不要让更新检查依赖当前 route，否则用户在画布页可能收不到提示。

## 十三、版本同步

本迭代必须同步改为 `1.4.3`：

```text
package.json
src-tauri/tauri.conf.json
src-tauri/Cargo.toml
```

同时扩展：

```text
scripts/check-version-sync.mjs
```

校验逻辑：

1. 读取 `package.json.version`。
2. 读取 `src-tauri/tauri.conf.json.version`。
3. 读取 `src-tauri/Cargo.toml` 的 `[package] version`。
4. 三者不一致时失败，并打印具体差异。

构建脚本 `npm run build` 当前已经执行 `npm run check:version`，所以扩展脚本后可以防止忘记同步 Cargo 版本。

## 十四、发布流程

### 14.1 首次上线 v1.4.3

1. 更新三个版本号到 `1.4.3`。
2. 配置 updater 公钥和 endpoint。
3. 通过常规安装包发布 `v1.4.3`。
4. 用户安装 `v1.4.3` 后，未来版本才能在客户端内更新。

### 14.2 后续发布 v1.4.4+

每次发布：

1. 修改版本号。
2. 设置 `TAURI_SIGNING_PRIVATE_KEY` 和 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。
3. 运行：

```bash
npm run tauri:build
```

4. 收集 updater artifacts。

macOS 常见产物：

```text
src-tauri/target/release/bundle/macos/Image2.app
src-tauri/target/release/bundle/macos/Image2.app.tar.gz
src-tauri/target/release/bundle/macos/Image2.app.tar.gz.sig
```

5. 上传 `.tar.gz` 到 CDN。
6. 将 `.sig` 文件内容写入更新服务响应。
7. 更新 `latest.json` 或动态服务版本数据。
8. 用已安装的旧版本客户端验证更新。

## 十五、验收标准

### 15.1 基础验收

1. 当前版本无更新时，启动客户端不显示更新卡片。
2. 更新服务返回新版本时，客户端能检测到新版本。
3. 更新包下载并安装成功后，左下角显示：
   - `新版本已准备好`
   - `V新版本号`
   - `重启` 按钮
4. 点击 `重启` 后客户端关闭并重新打开。
5. 重启后账号设置页展示的新版本号正确。
6. 更新卡片不遮挡 `账号设置 & key`，不影响侧边栏导航点击。

### 15.2 异常验收

1. 更新服务返回 `204`：无 UI，无错误提示。
2. 网络断开：不阻断客户端使用。
3. 签名错误：更新失败，不允许安装，不展示 `重启`。
4. 下载失败：下次启动可以重新检查。
5. 用户一直不点击 `重启`：客户端可继续正常使用。

### 15.3 发布验收

1. `package.json`、`tauri.conf.json`、`Cargo.toml` 版本一致。
2. `npm run check:version` 能校验三处版本。
3. `npm run build` 通过。
4. `npm run tauri:build` 能生成 updater artifacts 和 `.sig`。
5. update endpoint 返回的签名内容来自本次构建的 `.sig` 文件。

## 十六、测试建议

开发阶段：

```bash
npm run check:version
npm run build
```

Tauri updater 不能只靠 `tauri dev` 完整验证，必须用打包后的已安装应用验证真实更新。

建议准备一个测试更新通道：

```text
https://updates.image2.app/test/{{target}}/{{arch}}/{{current_version}}
```

测试步骤：

1. 打包安装 `1.4.3-test.1`。
2. 发布 `1.4.3-test.2` updater artifact。
3. 修改 test endpoint 指向 `1.4.3-test.2`。
4. 启动 `1.4.3-test.1`。
5. 等待左下角卡片出现。
6. 点击 `重启`。
7. 重启后确认版本为 `1.4.3-test.2`。

## 十七、官方参考

- Tauri v2 Updater plugin：`https://v2.tauri.app/plugin/updater/`
- Tauri v2 Process plugin：`https://v2.tauri.app/plugin/process/`
- Tauri process `relaunch()` API：`https://tauri.app/reference/javascript/process/`

## 十八、最终交付清单

本迭代完成后应包含：

1. Tauri updater plugin 已接入。
2. 更新签名公钥和 endpoint 已配置。
3. Tauri 后端新增检查、准备、重启更新的 command。
4. 前端新增 `useAppUpdater`。
5. 侧边栏左下角新增更新提示卡片。
6. `v1.4.3` 三处版本号同步。
7. `check-version-sync.mjs` 校验 `Cargo.toml`。
8. 发布流程文档或脚本能生成 updater artifact。
9. 至少完成一次本地打包更新链路验证。
