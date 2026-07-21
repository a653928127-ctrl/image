# Image2 浏览器插件三种采集入口彻底修复开发文档 v29

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`。本阶段集中一次性修复浏览器插件的三种采集入口：连续按两次 `Command` 截屏采集、`Command + 鼠标右键` 快捷采集、拖拽到右侧角标采集。当前用户截图中的核心错误是 `Extension context invalidated.`，这不是普通保存失败，也不是单纯 Native Messaging host 授权失败，必须按扩展上下文失效问题处理。

## 一、用户现象

用户反馈三个入口全部不可用：

1. 连续按两次 `Command` 不成功。
2. `Command + 鼠标右键` 不成功。
3. 拖拽到右侧采集角标不成功。

截图中同时出现：

```text
Extension context invalidated.
保存失败
```

这说明当前网页里运行的 content script 已经变成旧上下文，调用 `chrome.runtime.sendMessage` 或读取 `chrome.runtime` 时失败。只继续改截图逻辑、右键逻辑或拖拽逻辑都不会根治，因为三个入口最终都要经过同一个扩展 runtime 通道。

## 二、一次性修复目标

1. 三个采集入口不再各自直接调用 `chrome.runtime`，统一走一个安全 runtime bridge。
2. 遇到 `Extension context invalidated` 时，不再显示原始英文错误，也不再落到泛化的“保存失败”。
3. 插件更新、重载、重新构建后，已打开网页能自动注入新 content script 或给出明确“刷新当前网页”的操作。
4. 未来即使页面里残留旧 content script，旧实例也会自动静默，不再和新实例抢事件。
5. `Command + 鼠标右键`、拖拽采集、双击 `Command` 截图最终都走同一条 `submitCaptureRequest` 错误处理链路。
6. Native Messaging host 授权错误、host 不存在、host 退出、截图权限失败、扩展上下文失效要分层提示，不能混成一个“保存失败”。
7. 完成后必须在同一浏览器页面中分别验证三个入口都能保存到 Image2 灵感采集。

## 三、根因解释

### 3.1 `Extension context invalidated` 是什么

这个错误通常发生在以下场景：

- 开发时重新执行 `npm run build:extension` 并在 `chrome://extensions` 重载了插件。
- Chrome 自动更新或手动重载了 unpacked extension。
- 当前网页没有刷新，页面里还残留旧 content script 的事件监听和 Shadow DOM。
- 旧 content script 仍能响应用户点击、拖拽、快捷键，但它已经不能和新的 background service worker 通信。

因此三个入口都会失败：

```text
用户操作
  -> 旧 content script 事件监听仍在
  -> 调用 chrome.runtime.sendMessage
  -> Extension context invalidated
  -> 保存失败
```

这类错误不能靠重新注册 native host 解决。native host 授权修的是 `NATIVE_HOST_ACCESS_FORBIDDEN`，而 `Extension context invalidated` 发生得更早，消息还没有成功发到 background。

### 3.2 必须避免继续局部补丁

不要只改：

- `handleScreenshotHotkey`
- `handleCaptureContextMenu`
- `handleDropCapture`

正确做法是增加一个统一的 content runtime bridge，让所有入口在提交前都先经过：

```text
runtime 是否可用
runtime 是否已失效
sendMessage 是否同步抛错
sendMessage callback 是否有 runtime.lastError
错误码是否可映射为用户可理解提示
```

## 四、涉及文件

```text
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/src/shared/chrome-types.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
src-tauri/native-host/image2-capture-host/src/save_capture.rs
```

如需新增文件，建议新增：

```text
browser-extension/image2-capture/src/content/runtime-bridge.ts
```

## 五、P0：新增安全 runtime bridge

文件：

```text
browser-extension/image2-capture/src/content/runtime-bridge.ts
```

新增统一错误码：

```ts
export type ContentRuntimeErrorCode =
  | "EXTENSION_CONTEXT_INVALIDATED"
  | "EXTENSION_RUNTIME_UNAVAILABLE"
  | "EXTENSION_MESSAGE_FAILED";
```

新增检测函数：

```ts
export function isExtensionContextInvalidated(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  return (
    message.includes("Extension context invalidated") ||
    message.includes("Extension context was invalidated") ||
    message.includes("context invalidated")
  );
}
```

新增安全读取 runtime：

```ts
export function getLiveRuntime() {
  try {
    if (typeof chrome === "undefined" || !chrome.runtime) {
      return {
        ok: false,
        errorCode: "EXTENSION_RUNTIME_UNAVAILABLE" as const,
        message: "Image2 插件运行环境不可用，请重载插件。"
      };
    }

    // 关键：这里故意读取 id，失效上下文会在这里或后续 API 调用时抛错。
    const extensionId = chrome.runtime.id;
    return {
      ok: true as const,
      runtime: chrome.runtime,
      extensionId
    };
  } catch (error) {
    return {
      ok: false as const,
      errorCode: isExtensionContextInvalidated(error)
        ? "EXTENSION_CONTEXT_INVALIDATED"
        : "EXTENSION_RUNTIME_UNAVAILABLE",
      message: getContentRuntimeErrorMessage(error)
    };
  }
}
```

新增安全获取版本号：

```ts
export function getExtensionVersion() {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    return runtimeResult;
  }

  try {
    return {
      ok: true as const,
      version: runtimeResult.runtime.getManifest().version
    };
  } catch (error) {
    return {
      ok: false as const,
      errorCode: "EXTENSION_CONTEXT_INVALIDATED" as const,
      message: getContentRuntimeErrorMessage(error)
    };
  }
}
```

新增安全 sendMessage：

```ts
export function sendRuntimeMessage<TResponse>(
  message: Image2RuntimeMessage
): Promise<
  | { ok: true; response: TResponse }
  | { ok: false; errorCode: ContentRuntimeErrorCode; message: string }
> {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    return Promise.resolve(runtimeResult);
  }

  return new Promise((resolve) => {
    try {
      runtimeResult.runtime.sendMessage(message, (response) => {
        const lastError = runtimeResult.runtime.lastError;
        if (lastError?.message) {
          resolve({
            ok: false,
            errorCode: isExtensionContextInvalidated(lastError.message)
              ? "EXTENSION_CONTEXT_INVALIDATED"
              : "EXTENSION_MESSAGE_FAILED",
            message: getContentRuntimeErrorMessage(lastError.message)
          });
          return;
        }

        resolve({ ok: true, response: response as TResponse });
      });
    } catch (error) {
      resolve({
        ok: false,
        errorCode: isExtensionContextInvalidated(error)
          ? "EXTENSION_CONTEXT_INVALIDATED"
          : "EXTENSION_MESSAGE_FAILED",
        message: getContentRuntimeErrorMessage(error)
      });
    }
  });
}
```

错误文案：

```ts
export function getContentRuntimeErrorMessage(error: unknown) {
  if (isExtensionContextInvalidated(error)) {
    return "插件刚刚更新或重载过，请刷新当前网页后再采集。";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return "Image2 插件通信失败，请重载插件后重试。";
}
```

## 六、P0：所有入口改走 runtime bridge

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
```

### 6.1 `captureImageTarget`

当前逻辑里会直接：

```ts
const runtime = getChromeRuntime();
runtime.getManifest().version
```

必须改成：

```ts
const versionResult = getExtensionVersion();
if (!versionResult.ok) {
  showCaptureRuntimeError(versionResult);
  return;
}
```

然后：

```ts
extensionVersion: versionResult.version
```

### 6.2 `submitCaptureRequest`

所有 `runtime.sendMessage` 改为 `sendRuntimeMessage<Image2CaptureResponse>()`。

伪代码：

```ts
const result = await sendRuntimeMessage<Image2CaptureResponse>({
  type: CAPTURE_MESSAGE_TYPE,
  payload: request
});

if (!result.ok) {
  if (updateDropTab) {
    dropTabController?.setState("error");
  }
  showCaptureRuntimeError(result);
  return;
}

const captureResponse = isCaptureResponse(result.response)
  ? result.response
  : undefined;
```

### 6.3 `embedImageViaBackgroundFetch`

当前背景 fetch 也依赖 `sendMessage`。必须改为：

```ts
const result = await sendRuntimeMessage<Image2FetchImageDataResponse>({
  type: FETCH_IMAGE_DATA_MESSAGE_TYPE,
  payload: { ... }
});

if (!result.ok) {
  return null;
}
```

注意：这里可以返回 `null` 走 visible region fallback，但如果错误是 `EXTENSION_CONTEXT_INVALIDATED`，后续 visible region 也一定失败。因此上层应在 `captureImageTarget` 开始前先检查 runtime 是否活着，避免做无用工作。

### 6.4 `requestVisibleRegionCapture`

截图和 visible fallback 都走这里。必须改为：

```ts
const result = await sendRuntimeMessage<Image2CaptureVisibleRegionResponse>({
  type: CAPTURE_VISIBLE_REGION_MESSAGE_TYPE,
  payload: { rect, devicePixelRatio, maxBytes: MAX_EMBEDDED_IMAGE_BYTES }
});

if (!result.ok) {
  return {
    ok: false,
    errorCode: "VISIBLE_CAPTURE_FAILED",
    message: result.message
  };
}
```

如果 `result.errorCode === "EXTENSION_CONTEXT_INVALIDATED"`，文案必须是刷新页面，而不是截图失败。

### 6.5 `enterScreenshotSelectionMode`

双击 `Command` 后进入截图前，先检查 runtime：

```ts
const runtimeResult = getLiveRuntime();
if (!runtimeResult.ok) {
  showCaptureRuntimeError(runtimeResult);
  return;
}
```

这样不会让用户框选完才失败。

## 七、P0：错误展示要支持“刷新页面”

文件：

```text
browser-extension/image2-capture/src/content/page-overlay.ts
```

当前 toast 只能展示文本。需要增加可选 action：

```ts
export type CaptureOverlayAction = {
  label: string;
  onClick: () => void;
};

export function showCaptureOverlay(
  message: string,
  state: CaptureOverlayState,
  action?: CaptureOverlayAction
)
```

当 action 存在时，在 Shadow DOM 中渲染按钮：

```html
<button class="image2-capture-action" type="button">刷新页面</button>
```

绑定：

```ts
root
  .querySelector(".image2-capture-action")
  ?.addEventListener("click", action.onClick);
```

新增 content helper：

```ts
function showCaptureRuntimeError(error: {
  errorCode: string;
  message: string;
}) {
  if (error.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
    showCaptureOverlay(error.message, "error", {
      label: "刷新页面",
      onClick: () => window.location.reload()
    });
    return;
  }

  showCaptureOverlay(error.message, "error");
}
```

文案统一：

```text
插件刚刚更新或重载过，请刷新当前网页后再采集。
```

不要再直接显示：

```text
Extension context invalidated.
```

## 八、P0：防止旧 content script 和新 content script 抢事件

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
```

新增 active instance 机制。每个 content script 实例启动时写入一个实例 ID：

```ts
const CONTENT_INSTANCE_ID = crypto.randomUUID();
const ACTIVE_INSTANCE_ATTR = "data-image2-capture-instance-id";

function claimActiveCaptureInstance() {
  document.documentElement.setAttribute(
    ACTIVE_INSTANCE_ATTR,
    CONTENT_INSTANCE_ID
  );
}

function isActiveCaptureInstance() {
  return (
    document.documentElement.getAttribute(ACTIVE_INSTANCE_ATTR) ===
    CONTENT_INSTANCE_ID
  );
}
```

启动时：

```ts
claimActiveCaptureInstance();
removeInjectedHosts();
```

`removeInjectedHosts` 移除旧 UI：

```ts
function removeInjectedHosts() {
  for (const id of [
    DROP_TARGET_HOST_ID,
    CAPTURE_OVERLAY_HOST_ID,
    SCREENSHOT_SELECTION_HOST_ID
  ]) {
    document.getElementById(id)?.remove();
  }
}
```

所有事件入口第一行都要判断：

```ts
if (!isActiveCaptureInstance()) {
  return;
}
```

必须覆盖：

- `handleCaptureContextMenu`
- `handleScreenshotHotkey`
- `handlePointerDown`
- `handlePointerMove`
- `handlePointerUp`
- `handleDropCapture`
- native `dragstart`
- native `dragend`
- drop target `drop`

解释：当前版本发布后，未来再重载插件时，旧实例会看到页面上的 active instance 已被新实例更新，于是不会继续处理事件，避免旧实例继续抛 `Extension context invalidated`。

## 九、P0：插件重载后自动向已打开页面注入新 content script

文件：

```text
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/src/background/service-worker.ts
```

manifest 增加：

```json
"permissions": [
  "nativeMessaging",
  "storage",
  "notifications",
  "activeTab",
  "scripting"
]
```

保留：

```json
"host_permissions": ["<all_urls>"]
```

将 content script 注入时机提前：

```json
"run_at": "document_start"
```

在 service worker 中添加安装和更新后的注入：

```ts
const CONTENT_SCRIPT_FILE = "content/capture-listener.js";

chrome.runtime.onInstalled.addListener(() => {
  void reinjectContentScriptIntoOpenTabs();
});

async function reinjectContentScriptIntoOpenTabs() {
  const chromeApi = getChromeApi();
  if (!chromeApi?.tabs || !chromeApi.scripting) {
    return;
  }

  const tabs = await chromeApi.tabs.query({});
  await Promise.allSettled(
    tabs.map(async (tab) => {
      if (typeof tab.id !== "number" || !isInjectableTabUrl(tab.url)) {
        return;
      }

      await chromeApi.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: [CONTENT_SCRIPT_FILE]
      });
    })
  );
}
```

需要同步扩展 `chrome-types.ts` 类型，补上：

```ts
runtime.onInstalled
tabs.query
scripting.executeScript
```

过滤不可注入页面：

```ts
function isInjectableTabUrl(url?: string) {
  if (!url) {
    return false;
  }

  return url.startsWith("http://") || url.startsWith("https://");
}
```

注意：

- Chrome 扩展页、设置页、Web Store、PDF viewer 等页面不可注入，失败要吞掉。
- 自动注入不能保证修复已经存在的旧版本事件监听，所以第八节 active instance 仍然必须做。
- 如果某个页面仍无法自动注入，错误 toast 的“刷新页面”按钮必须可用。

## 十、P1：统一错误码和文案

文件：

```text
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/background/service-worker.ts
```

`Image2CaptureResponse.errorCode` 增加：

```ts
| "EXTENSION_CONTEXT_INVALIDATED"
| "EXTENSION_RUNTIME_UNAVAILABLE"
| "EXTENSION_MESSAGE_FAILED"
```

`getCaptureErrorMessage` 分层：

```ts
if (response?.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
  return "插件刚刚更新或重载过，请刷新当前网页后再采集。";
}

if (response?.errorCode === "NATIVE_HOST_ACCESS_FORBIDDEN") {
  return "插件未授权连接 Image2，请打开插件弹窗复制修复命令。";
}

if (response?.errorCode === "NATIVE_HOST_NOT_FOUND") {
  return "未安装 Image2 本机桥接，请打开插件弹窗复制安装命令。";
}
```

不能再让这些错误落到：

```text
保存失败，请稍后重试
```

## 十一、P1：Popup 增加“当前状态诊断”

文件：

```text
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
```

Popup 必须展示：

1. 当前扩展 ID。
2. 安装 native host 命令。
3. doctor 命令。
4. “复制安装命令”按钮。
5. “复制 doctor 命令”按钮。
6. 明确提示：如果网页上出现 `Extension context invalidated`，请刷新当前网页。

示例：

```text
当前扩展 ID：abcdefghijklmnopabcdefghijklmnop

安装/重装桥接：
npm run install:capture-host -- abcdefghijklmnopabcdefghijklmnop --browser chrome

检查桥接：
npm run doctor:capture-host -- abcdefghijklmnopabcdefghijklmnop --browser chrome

如果页面提示插件刚刚更新或重载过，请刷新当前网页后再采集。
```

## 十二、P1：Native host 授权仍要验证，但不要混淆根因

如果修复 `Extension context invalidated` 后继续出现：

```text
NATIVE_HOST_ACCESS_FORBIDDEN
```

再执行：

```bash
npm run install:capture-host -- <当前扩展ID> --browser chrome
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

这两个错误的区别：

```text
Extension context invalidated
  content script 到 background 的通道已失效
  解决：自动重注入或刷新当前网页

NATIVE_HOST_ACCESS_FORBIDDEN
  background 到 native host 的通道未授权
  解决：用当前扩展 ID 重新安装 native host manifest
```

开发和验收时必须分别验证，不要把第二层修复当作第一层修复。

## 十三、三种入口的最终链路

### 13.1 `Command + 鼠标右键`

```text
contextmenu capture listener
  -> isActiveCaptureInstance
  -> getLiveRuntime
  -> findCapturedImageTarget
  -> embedImageDataForNativeHost
  -> submitCaptureRequest
  -> background IMAGE2_CAPTURE_IMAGE
  -> native host com.image2.capture
  -> pending-captures.jsonl
  -> Image2 consumePendingBrowserCaptures
```

### 13.2 拖拽到右侧角标

```text
dragstart / pointer drag
  -> isActiveCaptureInstance
  -> drop target saving state
  -> getLiveRuntime
  -> captureImageTarget
  -> submitCaptureRequest
  -> background
  -> native host
  -> Image2 导入
```

### 13.3 连续按两次 Command 截图

```text
keydown Meta
  -> isActiveCaptureInstance
  -> getLiveRuntime
  -> enter screenshot mode
  -> user draws rect
  -> requestVisibleRegionCapture
  -> background IMAGE2_CAPTURE_VISIBLE_REGION
  -> chrome.tabs.captureVisibleTab
  -> crop via OffscreenCanvas
  -> submitCaptureRequest
  -> native host
  -> Image2 导入
```

任意入口中，只要 `getLiveRuntime` 失败，就直接展示 runtime 错误并停止，不再进入保存链路。

## 十四、验证命令

先运行：

```bash
npm run typecheck
npm run build:extension
npm run build
cargo test --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml
```

然后复制 Chrome 当前扩展 ID：

```bash
npm run install:capture-host -- <当前扩展ID> --browser chrome
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

如果使用 Chrome Canary 或 Edge，替换 `--browser`。

## 十五、手动验收流程

必须完整跑完，不要只验证其中一个入口。

### 15.1 干净安装

1. 执行 `npm run build:extension`。
2. 在 `chrome://extensions` 加载 `browser-extension/image2-capture/dist`。
3. 打开 popup，确认当前扩展 ID 可见。
4. 执行 install 和 doctor。
5. 重载扩展。
6. 打开一个普通网页图片页面。

### 15.2 三入口保存

1. 对图片执行 `Command + 鼠标右键`，应保存成功。
2. 拖拽图片到右侧角标，应保存成功。
3. 连续按两次 `Command`，框选包含图片或视频画面的区域，应保存成功。
4. 回到 Image2 客户端，灵感采集中应出现三条新素材。

### 15.3 重载扩展后的自愈

1. 保持测试网页不刷新。
2. 在 `chrome://extensions` 重载 Image2 Capture。
3. 回到原网页。
4. 再试 `Command + 鼠标右键`。
5. 期望结果：
   - 优先：自动重注入后直接保存成功。
   - 可接受兜底：出现中文提示“插件刚刚更新或重载过，请刷新当前网页后再采集”，并提供“刷新页面”按钮。
6. 绝不能再出现原始英文 `Extension context invalidated.`。

### 15.4 授权错误分层

1. 故意用错误扩展 ID 安装 native host。
2. 尝试保存。
3. 应显示“插件未授权连接 Image2，请打开插件弹窗复制修复命令”。
4. 不应显示“Extension context invalidated”。

## 十六、完成标准

本任务只有在以下条件全部满足时才算完成：

1. 三种入口都不再显示原始 `Extension context invalidated.`。
2. 三种入口在正常授权状态下都能保存成功。
3. 插件重载后，当前页面要么自动恢复可采集，要么给出中文刷新提示和刷新按钮。
4. native host 授权错误有独立文案和 popup 修复命令。
5. `npm run typecheck` 通过。
6. `npm run build:extension` 通过。
7. 至少一次手动验证 `Command + 鼠标右键`、拖拽角标、双击 `Command` 截图。

## 十七、给用户的交付说明模板

完成后回复用户时使用：

```text
这次修的是插件三种入口共同的底层断点：旧 content script 在插件重载后仍留在网页里，导致 Extension context invalidated。现在三种入口都统一走安全 runtime bridge，失效时会中文提示并提供刷新页面动作；正常状态下 Command + 右键、拖拽角标、双击 Command 截图都走同一条保存链路。

已验证：
- npm run typecheck
- npm run build:extension
- npm run build
- npm run doctor:capture-host -- <扩展ID> --browser chrome
- 手动验证三种采集入口
```

如果无法拿到当前 Chrome 扩展 ID 或无法操作浏览器验收，必须如实说明未完成手动验收。
