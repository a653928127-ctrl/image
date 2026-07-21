# Image2 Chrome 插件 Native Messaging 彻底修复开发文档 v17

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只解决浏览器快捷保存到 Image2 客户端失败的问题，尤其是截图中的 `Access to the specified native messaging host ...` 报错。目标是一次性把 Chrome 插件、Native Messaging Host 注册、错误提示、诊断脚本和验证流程修完整。

## 一、当前问题

用户在网页图片上按住快捷键右键采集时，页面右上角弹出错误：

```text
Access to the specified native messaging host ...
```

从现有代码看，插件使用：

- Chrome Extension Manifest V3
- `chrome.runtime.sendNativeMessage`
- Native host name：`com.image2.capture`

相关文件：

- `browser-extension/image2-capture/manifest.json`
- `browser-extension/image2-capture/src/background/service-worker.ts`
- `browser-extension/image2-capture/src/content/capture-listener.ts`
- `browser-extension/image2-capture/src/shared/capture-types.ts`
- `scripts/install-chrome-capture-host.mjs`
- `src-tauri/native-host/image2-capture-host/src/main.rs`
- `src-tauri/native-host/com.image2.capture.dev.json`

截图中的错误不是快捷键识别失败，也不是图片识别失败，而是 Chrome 拒绝插件访问本机 Native Messaging Host。

## 二、最可能根因

Chrome Native Messaging 报：

```text
Access to the specified native messaging host is forbidden
```

通常说明：

1. Native host manifest 存在。
2. 插件确实调用了 `sendNativeMessage("com.image2.capture", ...)`。
3. 但是 Chrome 判断当前扩展 ID 不在 host manifest 的 `allowed_origins` 里。

也就是说，最大概率是：

```json
{
  "allowed_origins": ["chrome-extension://旧扩展ID/"]
}
```

而用户当前安装的插件 ID 是另一个。

常见触发原因：

- 重新构建或重新加载 unpacked extension 后，Chrome extension ID 变了。
- 用户复制了错误的扩展 ID 去安装 host。
- `scripts/install-chrome-capture-host.mjs` 写入的是旧 ID。
- 安装了多个 Image2 Capture 插件，当前启用的不是 host manifest 允许的那个。
- host manifest 安装在 Google Chrome 路径，但用户实际在 Chrome Canary / Chromium / Edge 测试。
- `allowed_origins` 缺少尾部 `/` 或格式错误。
- 打包分发版本没有固定 extension ID，也没有重新注册 Native Messaging Host。

## 三、本阶段必须修复到什么程度

修完后必须达到：

1. 插件快捷采集不会再出现 `Access to the specified native messaging host is forbidden`。
2. 如果出现配置错误，插件提示必须明确告诉用户是 `扩展 ID 未授权`，而不是笼统说 `Image2 客户端未连接`。
3. 项目提供一键诊断脚本，能检查 Native Messaging Host 是否正确安装。
4. 项目提供一键安装/重装脚本，能用当前扩展 ID 覆盖旧 host manifest。
5. Host manifest 中的 `allowed_origins` 必须包含当前实际 Chrome 插件 ID。
6. Host manifest 的 `path` 必须指向存在且可执行的 `image2_capture_host`。
7. 插件成功保存后，Image2 客户端能消费 pending capture 并显示到灵感采集。

## 四、当前代码问题点

### 4.1 service-worker 错误分类太粗

当前 `browser-extension/image2-capture/src/background/service-worker.ts` 中，所有 `runtime.lastError` 都被映射成：

```ts
errorCode: "NATIVE_HOST_NOT_FOUND"
```

这会把 `forbidden`、`host not found`、`host exited`、`communication error` 全部混成一个错误，导致用户和开发者无法定位。

必须修复。

### 4.2 install 脚本依赖手动传入扩展 ID

当前 `scripts/install-chrome-capture-host.mjs` 要求：

```bash
npm run install:capture-host -- 你的扩展ID
```

但用户非常容易：

- 复制错 ID。
- 换了插件目录后 ID 变化。
- 升级 zip 后忘记重新安装 host。
- 多个 Chrome profile 中实际启用 ID 不同。

必须增加诊断和更清晰的失败提示。

### 4.3 缺少 doctor 脚本

当前没有脚本系统性检查：

- host manifest 是否存在。
- `name` 是否为 `com.image2.capture`。
- `allowed_origins` 是否包含当前扩展 ID。
- host binary 是否存在。
- host binary 是否可执行。
- 插件 manifest 是否有 `nativeMessaging` 权限。
- 当前 dist 是否写入 `.image2-extension-id`。

必须新增。

## 五、错误码和提示文案改造

### 5.1 扩展错误码

修改 `browser-extension/image2-capture/src/shared/capture-types.ts`：

```ts
export type Image2CaptureResponse = {
  ok: boolean;
  assetId?: string;
  folderId?: string;
  message?: string;
  errorCode?:
    | "APP_NOT_READY"
    | "NATIVE_HOST_NOT_FOUND"
    | "NATIVE_HOST_ACCESS_FORBIDDEN"
    | "NATIVE_HOST_EXITED"
    | "NATIVE_HOST_COMMUNICATION_FAILED"
    | "NATIVE_HOST_INVALID_RESPONSE"
    | "INVALID_PAYLOAD"
    | "UNSUPPORTED_IMAGE"
    | "IMAGE_TOO_LARGE"
    | "DOWNLOAD_FAILED"
    | "SAVE_FAILED";
};
```

### 5.2 service worker 分类 runtime.lastError

修改 `service-worker.ts`，不要所有错误都返回 `NATIVE_HOST_NOT_FOUND`。

建议：

```ts
function getNativeHostErrorResponse(message?: string): Image2CaptureResponse {
  const normalizedMessage = message ?? "Image2 客户端未连接";

  if (normalizedMessage.includes("Access to the specified native messaging host")) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_ACCESS_FORBIDDEN",
      message: "Image2 插件未被授权连接本机桥接，请重新注册 Native Messaging Host。"
    };
  }

  if (normalizedMessage.includes("Specified native messaging host not found")) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_NOT_FOUND",
      message: "未找到 Image2 本机桥接，请先安装 Native Messaging Host。"
    };
  }

  if (normalizedMessage.includes("Native host has exited")) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_EXITED",
      message: "Image2 本机桥接启动后异常退出，请检查 host 路径和权限。"
    };
  }

  return {
    ok: false,
    errorCode: "NATIVE_HOST_COMMUNICATION_FAILED",
    message: normalizedMessage
  };
}
```

在 `sendNativeMessage` callback 中使用：

```ts
if (runtime.lastError) {
  sendResponse(getNativeHostErrorResponse(runtime.lastError.message));
  return;
}
```

### 5.3 content script 展示可行动提示

修改 `capture-listener.ts`，根据错误码提示：

```ts
function getCaptureErrorMessage(response?: Image2CaptureResponse) {
  if (response?.errorCode === "NATIVE_HOST_ACCESS_FORBIDDEN") {
    return "插件未授权连接 Image2，请重新注册本机桥接";
  }

  if (response?.errorCode === "NATIVE_HOST_NOT_FOUND") {
    return "未安装 Image2 本机桥接，请先完成插件连接";
  }

  if (response?.errorCode === "NATIVE_HOST_EXITED") {
    return "Image2 本机桥接启动失败，请重新安装客户端";
  }

  return response?.message ?? "保存失败，请稍后重试";
}
```

不要继续只显示 `Image2 客户端未连接`。

## 六、Native Messaging Host 安装脚本修复

### 6.1 继续支持手动传 ID

保留：

```bash
npm run install:capture-host -- <extensionId>
```

但脚本必须输出更完整的信息：

- 当前写入的 host manifest 路径。
- 当前 host binary 路径。
- 当前 allowed origin。
- 当前扩展 ID。
- 如果已有旧 manifest，输出旧 allowed origins。
- 提示用户重载 Chrome 插件或重启 Chrome。

### 6.2 覆盖旧 allowed_origins

安装脚本必须总是覆盖旧 manifest，不要保留旧 ID。

生成的文件必须类似：

```json
{
  "name": "com.image2.capture",
  "description": "Image2 browser capture bridge",
  "path": "/absolute/path/to/image2_capture_host",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://当前扩展ID/"]
}
```

### 6.3 自动 chmod

安装脚本解析到 host binary 后必须执行：

```js
chmod(resolvedHostBinaryPath, 0o755)
```

确保 host 可执行。

### 6.4 安装路径支持多浏览器

当前脚本只写 Google Chrome：

```text
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.image2.capture.json
```

建议支持参数：

```bash
npm run install:capture-host -- <extensionId> --browser chrome
npm run install:capture-host -- <extensionId> --browser canary
npm run install:capture-host -- <extensionId> --browser chromium
npm run install:capture-host -- <extensionId> --browser edge
```

路径：

```text
Chrome:
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.image2.capture.json

Chrome Canary:
~/Library/Application Support/Google/Chrome Canary/NativeMessagingHosts/com.image2.capture.json

Chromium:
~/Library/Application Support/Chromium/NativeMessagingHosts/com.image2.capture.json

Microsoft Edge:
~/Library/Application Support/Microsoft Edge/NativeMessagingHosts/com.image2.capture.json
```

如果暂时只支持 Chrome，也要在脚本输出里明确：`当前只安装到 Google Chrome`。

## 七、新增 doctor 脚本

新增：

```text
scripts/doctor-chrome-capture-host.mjs
```

package.json 增加：

```json
{
  "scripts": {
    "doctor:capture-host": "node scripts/doctor-chrome-capture-host.mjs"
  }
}
```

用法：

```bash
npm run doctor:capture-host -- <extensionId>
```

### 7.1 doctor 必须检查

1. extension ID 格式：

```ts
/^[a-p]{32}$/
```

2. 插件 dist manifest：

```text
browser-extension/image2-capture/dist/manifest.json
```

检查：

- `permissions` 包含 `nativeMessaging`。
- background service worker 存在。

3. Native host manifest 是否存在：

```text
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.image2.capture.json
```

4. Host manifest 内容：

- `name === "com.image2.capture"`
- `type === "stdio"`
- `allowed_origins` 包含：

```text
chrome-extension://<extensionId>/
```

- `path` 是绝对路径。
- `path` 对应文件存在。
- `path` 对应文件可执行。

5. dist 中 `.image2-extension-id`：

- 如果存在，必须等于传入 extension ID。
- 如果不一致，输出警告。

### 7.2 doctor 输出格式

成功：

```text
✅ Chrome extension manifest includes nativeMessaging
✅ Native host manifest exists
✅ allowed_origins includes chrome-extension://xxxx/
✅ host binary exists
✅ host binary is executable
Image2 Chrome Capture bridge looks ready.
```

失败：

```text
❌ allowed_origins does not include current extension id
Expected: chrome-extension://xxxx/
Actual: chrome-extension://yyyy/

Fix:
npm run install:capture-host -- xxxx
Then reload the extension in chrome://extensions.
```

## 八、扩展 ID 稳定策略

### 8.1 当前风险

unpacked extension 的 ID 可能因为加载目录或 manifest key 变化而改变。只要 ID 变了，host manifest 里的 `allowed_origins` 就失效。

### 8.2 必须选择一种策略

二选一：

#### 策略 A：每次加载新插件后重新安装 host

文档和 UI 明确告诉开发者：

1. 打开 `chrome://extensions`。
2. 复制当前 Image2 Capture 扩展 ID。
3. 执行：

```bash
npm run install:capture-host -- 当前扩展ID
```

4. 重新加载扩展。

这是最简单的修复。

#### 策略 B：固定 unpacked extension ID

在构建插件时给 `manifest.json` 注入稳定 `key` 字段，让扩展 ID 不再频繁变化。

如果采用策略 B：

- 不要把私钥随意泄露到公开仓库。
- 可以把开发用 key 放在本地或构建环境。
- release 版本使用稳定 key。
- host manifest 只需要注册一次。

本阶段最低要求：必须把策略 A 做完整；策略 B 可作为增强。

## 九、Native host 自检能力

建议给 `src-tauri/native-host/image2-capture-host/src/main.rs` 增加：

```bash
image2_capture_host --health-check
```

输出：

```json
{"ok":true,"name":"com.image2.capture"}
```

或直接 exit code 0。

doctor 脚本可以执行：

```js
execFileSync(hostPath, ["--health-check"])
```

注意：

- 不要影响 Chrome Native Messaging stdio 协议。
- 只有带 `--health-check` 参数时才走普通 stdout。
- Chrome 调用时无参数，继续读 4 字节长度 + JSON payload。

## 十、Native Messaging 协议不要破坏

`src-tauri/native-host/image2-capture-host/src/main.rs` 当前使用标准协议：

- stdin 前 4 字节 little-endian payload size。
- 接着 JSON payload。
- stdout 前 4 字节 little-endian response size。
- 接着 JSON response。

修复时不要把调试日志写到 stdout。

如果要日志：

- 写 stderr。
- 或写文件日志。

Native Messaging host 的 stdout 只能输出协议响应，否则 Chrome 会认为 host 响应无效。

## 十一、采集链路完整验证

修复后按这个顺序验证。

### 11.1 构建插件

```bash
npm run build:extension
```

加载目录：

```text
browser-extension/image2-capture/dist
```

### 11.2 加载插件

1. 打开 `chrome://extensions`。
2. 开启开发者模式。
3. 加载 `browser-extension/image2-capture/dist`。
4. 复制当前扩展 ID。

### 11.3 注册 host

```bash
npm run install:capture-host -- 当前扩展ID
```

### 11.4 运行 doctor

```bash
npm run doctor:capture-host -- 当前扩展ID
```

必须全部通过。

### 11.5 重载插件

在 `chrome://extensions` 中点击 Image2 Capture 的刷新按钮。

必要时重启 Chrome。

### 11.6 测试网页采集

1. 打开普通网页图片。
2. 普通右键应保持网页菜单。
3. 按住 `Command + 右键` 或 `Alt + 右键`。
4. 页面出现 `正在保存到 Image2...`。
5. 成功后出现 `已保存到 Image2 灵感采集`。

### 11.7 检查 pending 队列

Host 成功后应写入：

```text
~/Library/Application Support/Image2/browser-captures/pending-captures.jsonl
```

图片文件应写入：

```text
~/Library/Application Support/Image2/assets/browser-captures
```

### 11.8 检查客户端导入

打开 Image2 客户端：

- 灵感采集数量增加。
- 新采集图片显示在灵感采集。
- 详情侧栏能看到来源 URL 和图片信息。

## 十二、失败场景与期望提示

### 12.1 allowed_origins 不匹配

Chrome lastError：

```text
Access to the specified native messaging host is forbidden.
```

插件提示：

```text
插件未授权连接 Image2，请重新注册本机桥接
```

doctor 提示：

```text
allowed_origins does not include current extension id
```

### 12.2 host manifest 不存在

Chrome lastError：

```text
Specified native messaging host not found.
```

插件提示：

```text
未安装 Image2 本机桥接，请先完成插件连接
```

### 12.3 host binary 不存在或无执行权限

可能表现：

```text
Native host has exited.
```

或 communication error。

插件提示：

```text
Image2 本机桥接启动失败，请重新安装客户端
```

doctor 必须能提前发现。

## 十三、要改的文件清单

必须改：

- `browser-extension/image2-capture/src/background/service-worker.ts`
- `browser-extension/image2-capture/src/shared/capture-types.ts`
- `browser-extension/image2-capture/src/content/capture-listener.ts`
- `scripts/install-chrome-capture-host.mjs`
- `package.json`

建议新增：

- `scripts/doctor-chrome-capture-host.mjs`

建议改：

- `src-tauri/native-host/image2-capture-host/src/main.rs`
- `docs/image2-chrome-capture-local-test.md`

可选增强：

- `browser-extension/image2-capture/scripts/build-extension.mjs`
- 为开发/发布版本固定 extension ID。

## 十四、验收标准

必须全部通过：

1. `npm run build:extension` 成功。
2. `npm run install:capture-host -- 当前扩展ID` 能覆盖旧 host manifest。
3. 安装脚本输出当前 allowed origin。
4. 安装脚本确保 host binary 可执行。
5. `npm run doctor:capture-host -- 当前扩展ID` 全部通过。
6. host manifest 的 `allowed_origins` 精确包含当前扩展 ID。
7. 插件 manifest 包含 `nativeMessaging` 权限。
8. service worker 不再把所有错误都映射成 `NATIVE_HOST_NOT_FOUND`。
9. allowed origins 错误时，插件显示“未授权连接”类提示。
10. host 不存在时，插件显示“未安装本机桥接”类提示。
11. host 启动失败时，插件显示“桥接启动失败”类提示。
12. 按住 `Command + 右键` 能采集图片。
13. 按住 `Alt + 右键` 能采集图片。
14. 普通右键不触发采集。
15. 成功采集后，pending queue 有记录。
16. Image2 客户端能导入该记录到灵感采集。
17. 不再出现截图中的 `Access to the specified native messaging host ...`。

## 十五、实现注意事项

- 不要只改 overlay 文案，必须修 Native Messaging Host 注册和诊断。
- 不要继续把 `forbidden` 当成 `host not found`。
- 不要让 host 往 stdout 写调试日志，否则会破坏 Native Messaging 协议。
- 不要假设扩展 ID 永远不变。
- 每次用户重新加载不同插件目录，都可能需要重新安装 host。
- `allowed_origins` 必须有尾部 `/`：

```text
chrome-extension://abcdefghijklmnopabcdefghijklmnop/
```

- host manifest 的 `path` 必须是绝对路径。
- 二进制名当前是 `image2_capture_host`，不要和 `image2-capture-host` 混用。
- 如果同时支持 Chrome/Canary/Edge，要把 manifest 写到对应浏览器目录。

## 十六、最终交付说明

本问题修复完成后，最终回复需要包含：

- 修改了哪些文件。
- 当前使用的扩展 ID。
- Native host manifest 实际路径。
- host binary 实际路径。
- doctor 检查结果。
- 插件采集成功的验证结果。

如果无法现场验证 Chrome，需要明确说明未验证哪一步，以及用户需要执行的命令。
