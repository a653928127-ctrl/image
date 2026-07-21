# Image2 插件授权修复与双击 Command 截屏采集开发文档 v27

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中解决两个问题：一是插件出现「插件未授权连接 Image2，请重新注册本机桥接」报错；二是新增类似微信截图的手动框选截屏采集能力，用户连续按两下 Command 后可用鼠标框选网页区域，截图区域内的图片、视频画面和可见内容保存到 Image2 灵感采集。

## 一、任务背景

用户当前在网页中采集时看到错误提示：

```text
插件未授权连接 Image2，请重新注册本机桥接
```

该错误不是图片识别失败，而是 Chrome Native Messaging 权限拒绝。Chrome 找到了本机 host，但当前插件 ID 不在 host manifest 的 `allowed_origins` 中。

同时，用户希望新增一个高频采集方式：连续按两下 `Command` 触发截屏模式，像微信截图一样，用鼠标手动框选页面区域，框选区域中的图片和视频都能被采集到灵感采集中。

## 二、本阶段目标

1. 修复当前插件未授权连接 Image2 的问题。
2. 用户能明确看到当前插件 ID 和修复命令，避免扩展 ID 变化后反复踩坑。
3. `npm run doctor:capture-host -- <当前扩展ID>` 能准确检查并提示问题。
4. 连续按两下 `Command` 触发截屏采集模式。
5. 截屏模式展示全页半透明遮罩、十字光标、框选矩形、尺寸提示。
6. 用户按住鼠标拖拽框选区域，松开后保存该区域截图到 Image2 灵感采集。
7. 截屏区域内的图片、视频当前帧、文字和网页视觉都作为一张截图图片保存。
8. `Esc` 可取消截屏模式。
9. 截屏采集复用现有 native host 队列，客户端仍通过 pending queue 导入灵感采集。
10. 原有 `Command/Alt + 右键`、拖拽角标采集和 Instagram 兜底不回退。

## 三、当前代码现状

相关文件：

```text
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/shared/chrome-types.ts
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
src-tauri/native-host/image2-capture-host/src/save_capture.rs
docs/image2-chrome-capture-local-test.md
```

当前已有能力：

- content script 支持 `Command/Alt + 右键` 采集图片。
- content script 支持右侧拖拽角标。
- background service worker 已有 `IMAGE2_CAPTURE_VISIBLE_REGION`，可调用 `chrome.tabs.captureVisibleTab` 并用 `OffscreenCanvas` 裁剪可见区域。
- manifest 已有 `nativeMessaging`、`activeTab`、`host_permissions: ["<all_urls>"]`。
- `install-chrome-capture-host.mjs` 会写 native host manifest。
- `doctor-chrome-capture-host.mjs` 会检查 `allowed_origins`。

## 四、P0：修复插件未授权连接 Image2

### 4.1 根因

报错对应 Chrome lastError：

```text
Access to the specified native messaging host is forbidden.
```

含义：

1. Chrome 找到了 `com.image2.capture` host manifest。
2. host manifest 中的 `allowed_origins` 不包含当前实际插件 ID。
3. Chrome 拒绝当前插件调用 native host。

常见触发：

- 重新加载了另一个插件目录，unpacked extension ID 变了。
- 重新安装过插件，但没有重新执行 `install:capture-host`。
- host manifest 仍写着旧扩展 ID。
- `allowed_origins` 缺少尾部 `/`。
- 用户使用 Chrome Canary / Edge，但 host manifest 写到了普通 Chrome 目录。

### 4.2 用户立即修复步骤

在 `chrome://extensions` 打开 Image2 Capture，复制当前扩展 ID，然后在项目根目录执行：

```bash
npm run install:capture-host -- <当前扩展ID> --browser chrome
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

如果是 Chrome Canary：

```bash
npm run install:capture-host -- <当前扩展ID> --browser canary
npm run doctor:capture-host -- <当前扩展ID> --browser canary
```

如果是 Edge：

```bash
npm run install:capture-host -- <当前扩展ID> --browser edge
npm run doctor:capture-host -- <当前扩展ID> --browser edge
```

然后：

1. 在 `chrome://extensions` 点击 Image2 Capture 的刷新按钮。
2. 必要时重启浏览器。
3. 再试一次 `Command + 右键` 或拖拽采集。

### 4.3 脚本增强要求

文件：

```text
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
```

必须确认：

- `allowed_origins` 写入精确当前 ID：

```json
"allowed_origins": ["chrome-extension://当前扩展ID/"]
```

- 有尾部 `/`。
- 输出旧 allowed origins，方便确认是否覆盖旧 ID。
- host binary 路径绝对且存在。
- host binary 可执行。
- `host --health-check` 通过。

建议增强：

- 如果用户没传 extension ID，则读取 `browser-extension/image2-capture/dist/.image2-extension-id`。
- 如果读取到旧 ID，要在输出中提示：

```text
当前使用 stored extension id: xxxx
如果 chrome://extensions 中显示的 ID 不同，请重新传入当前 ID。
```

### 4.4 插件内错误提示增强

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
```

当出现 `NATIVE_HOST_ACCESS_FORBIDDEN`，提示应包含：

- 当前插件 ID。
- 简短修复命令。
- 提醒重载插件。

content script toast 保持短文案：

```text
插件未授权连接 Image2，请重新注册本机桥接
```

popup 中提供更详细信息：

```text
当前扩展 ID：xxxxxxxx
修复命令：npm run install:capture-host -- xxxxxxxx
```

实现：

- `popup.ts` 读取 `chrome.runtime.id`。
- 写入 DOM。
- 不需要复杂框架。

`chrome-types.ts` 需要补充：

```ts
runtime: {
  id: string;
}
```

## 五、截屏采集功能设计

### 5.1 用户交互

触发：

```text
连续按两下 Command
```

推荐判定：

- 监听 `keydown`。
- `event.key === "Meta"` 或 `event.code === "MetaLeft" / "MetaRight"`。
- 两次 keydown 间隔小于 `420ms`。
- 第二次按下时进入截屏模式。
- 如果焦点在 input、textarea、contenteditable，不触发。
- 如果当前已经在截屏模式，不重复触发。

进入截屏模式后：

1. 页面出现半透明遮罩。
2. 鼠标变十字光标。
3. 用户按下左键并拖拽。
4. 拖拽过程中显示选择矩形和尺寸。
5. 松开鼠标后截图保存。
6. 成功提示 `已保存截图到 Image2 灵感采集`。
7. 按 `Esc` 取消。

### 5.2 为什么截图可以采集视频

Chrome 的 `tabs.captureVisibleTab` 会捕获当前标签页可见画面。因此：

- 选区内的 `<img>` 会出现在截图里。
- 选区内正在显示的 `<video>` 当前帧会出现在截图里。
- 选区内的 canvas、CSS 背景图、文字、UI 也会出现在截图里。

本阶段保存的是一张截图图片，不是抽取视频源文件。

### 5.3 截屏范围限制

本阶段使用 `captureVisibleTab`，因此：

- 只能截取当前浏览器可见区域。
- 不能截取页面折叠在视口外的内容。
- 不能跨显示器或跨浏览器窗口。
- 不能截取浏览器地址栏和扩展外部 UI。
- 页面 iframe 内内容可被截图捕获，因为它是可见画面的一部分。

## 六、截屏采集数据结构

### 6.1 扩展用户行为类型

文件：

```text
browser-extension/image2-capture/src/shared/capture-types.ts
src/features/inspiration/types.ts
src-tauri/native-host/image2-capture-host/src/protocol.rs
src-tauri/native-host/image2-capture-host/src/save_capture.rs
```

扩展 TS：

```ts
export type CaptureUserAction =
  | {
      modifier: "meta" | "alt";
      mouseButton: "right";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "none";
      mouseButton: "drag";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "double-meta";
      mouseButton: "screenshot";
      clientX: number;
      clientY: number;
      rect: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
    };
```

Rust `is_supported_user_action` 必须允许：

```rust
("screenshot", "double-meta")
```

### 6.2 截图 image metadata

截图保存为 `image/png` dataUrl：

```ts
const image = {
  url: dataUrl,
  originalSrc: window.location.href,
  fileName: `image2-screenshot-${Date.now()}.png`,
  mimeType: "image/png",
  byteSize,
  naturalWidth: Math.round(rect.width * devicePixelRatio),
  naturalHeight: Math.round(rect.height * devicePixelRatio),
  renderedWidth: Math.round(rect.width),
  renderedHeight: Math.round(rect.height),
  dataUrl,
  renderedRect: {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    devicePixelRatio
  },
  captureFallback: "visible-region"
};
```

`domContext.elementTagName` 可用：

```ts
"screenshot-selection"
```

`surroundingText` 可记录 `document.title`。

## 七、截屏 UI 实现方案

### 7.1 建议新增文件

```text
browser-extension/image2-capture/src/content/screenshot-selection.ts
```

职责：

- 安装双击 Command 监听。
- 管理截屏模式状态。
- 创建 Shadow DOM 遮罩层。
- 处理 pointer down/move/up。
- 计算选区 rect。
- 调用 background 的 `IMAGE2_CAPTURE_VISIBLE_REGION`。
- 将结果组装成 `Image2CaptureRequest` 并走现有保存链路。

为了复用 `captureImageTarget`，可以有两种方案：

方案 A：在 `capture-listener.ts` 暴露内部 helper 不方便，直接在同文件内实现截屏。

方案 B：新增 `capture-submit.ts`，把 `captureImageTarget` / `getCaptureErrorMessage` 等提交逻辑抽出去。

推荐方案 B，避免 `capture-listener.ts` 继续变成超大文件。

建议新增：

```text
browser-extension/image2-capture/src/content/capture-submit.ts
```

包含：

- `submitCaptureRequest(request)`
- `captureImageTarget(target, userAction, options?)`
- `getCaptureErrorMessage(response)`
- `embedImageDataForNativeHost(image)`

如果为了本阶段降低改动风险，也可以先在 `capture-listener.ts` 内完成，文档验收以功能正确为准。

### 7.2 Shadow DOM 结构

遮罩 host：

```text
id="image2-screenshot-selection-host"
```

样式要求：

- `position: fixed; inset: 0;`
- `z-index: 2147483647;`
- `cursor: crosshair;`
- 遮罩背景：`rgba(2, 6, 23, 0.24)`
- 选区外暗，选区内透明或轻微高亮。
- 选择框边框：Image2 红 `#ff3b6b`
- 选择框尺寸提示：黑底白字，小圆角。
- 顶部/底部提示短文案：

```text
拖拽选择截图区域，Esc 取消
```

不要使用大段说明，不要做营销式弹层。

### 7.3 选区状态

类型：

```ts
type ScreenshotSelectionState =
  | { type: "idle" }
  | { type: "selecting"; startX: number; startY: number; currentX: number; currentY: number }
  | { type: "saving"; rect: ScreenshotRect };
```

rect 归一化：

```ts
function normalizeSelectionRect(startX, startY, currentX, currentY) {
  return {
    x: Math.min(startX, currentX),
    y: Math.min(startY, currentY),
    width: Math.abs(currentX - startX),
    height: Math.abs(currentY - startY)
  };
}
```

最小尺寸：

```ts
const MIN_SCREENSHOT_SIZE = 12;
```

小于最小尺寸：

- 不保存。
- 提示 `截图区域太小`。
- 退出截屏模式或保持模式由实现决定，推荐退出并显示错误 toast。

### 7.4 双击 Command 检测

监听：

```ts
window.addEventListener("keydown", handleScreenshotHotkey, { capture: true });
```

逻辑：

```ts
const DOUBLE_COMMAND_INTERVAL_MS = 420;
let lastMetaKeyDownAt = 0;
let metaKeyWasDown = false;

function handleScreenshotHotkey(event: KeyboardEvent) {
  if (!isMetaKeyEvent(event) || isEditableTarget(event.target)) {
    return;
  }

  if (metaKeyWasDown && event.repeat) {
    return;
  }

  const now = Date.now();
  const isDoublePress = now - lastMetaKeyDownAt <= DOUBLE_COMMAND_INTERVAL_MS;
  lastMetaKeyDownAt = now;
  metaKeyWasDown = true;

  if (!isDoublePress) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  enterScreenshotSelectionMode();
}

window.addEventListener("keyup", (event) => {
  if (isMetaKeyEvent(event)) {
    metaKeyWasDown = false;
  }
}, { capture: true });
```

注意：

- macOS 单独按 Command 可能触发浏览器或系统快捷键状态，不要阻止第一次按下。
- 第二次识别成功后才阻止默认。
- 在输入框中不触发，避免影响用户输入。

### 7.5 框选完成后截图

框选完成：

```ts
const response = await runtimeSendMessage<Image2CaptureVisibleRegionResponse>({
  type: "IMAGE2_CAPTURE_VISIBLE_REGION",
  payload: {
    rect,
    devicePixelRatio: window.devicePixelRatio || 1,
    maxBytes: MAX_EMBEDDED_IMAGE_BYTES
  }
});
```

然后组装 request：

```ts
const request: Image2CaptureRequest = {
  requestId: crypto.randomUUID(),
  source: "browser-extension",
  capturedAt: new Date().toISOString(),
  extensionVersion: runtime.getManifest().version,
  page: getCapturedPageInfo(),
  image,
  domContext,
  userAction: {
    modifier: "double-meta",
    mouseButton: "screenshot",
    clientX: Math.round(rect.x + rect.width / 2),
    clientY: Math.round(rect.y + rect.height / 2),
    rect
  }
};
```

提交给 native host：

```ts
runtime.sendMessage({
  type: "IMAGE2_CAPTURE_IMAGE",
  payload: request
}, callback);
```

### 7.6 截屏时隐藏插件自己的 UI

截屏前必须隐藏：

- 截图遮罩层本身。
- 右侧拖拽角标。
- capture toast。

原因：`captureVisibleTab` 会截取当前页面可见内容，如果不隐藏，截图会把插件 UI 截进去。

实现：

- 遮罩 host 在调用截图前加 class `is-hidden-for-capture`，设置 `opacity: 0`。
- drop target host 可临时 `style.visibility = "hidden"`。
- 等一帧：

```ts
await nextAnimationFrame();
```

- 调 background capture。
- 完成后恢复或直接销毁遮罩。

### 7.7 采集视频说明

不需要读取 `<video>` 源文件，也不需要录制视频片段。本阶段保存的是截图区域中视频当前帧所在的视觉画面。

验收方式：

1. 打开包含视频的网页。
2. 播放视频。
3. 连按两下 Command。
4. 框选包含视频的区域。
5. 保存后在灵感采集中看到包含视频当前帧的截图。

## 八、background 截图能力增强

文件：

```text
browser-extension/image2-capture/src/background/service-worker.ts
```

当前已有 `captureVisibleRegion`，需要确认和增强：

1. `sender.tab.windowId` 必须存在。
2. `chrome.tabs.captureVisibleTab(windowId, { format: "png" })` 错误要返回 `VISIBLE_CAPTURE_FAILED`。
3. 裁剪 rect 需要 clamp 到 source image 范围内。
4. `OffscreenCanvas` 不可用时要有 fallback 或明确错误。
5. byteSize 超过 `MAX_EMBEDDED_IMAGE_BYTES` 返回 `IMAGE_TOO_LARGE`。
6. 返回结构包含：

```ts
{
  ok: true,
  dataUrl,
  source: "visible-region",
  mimeType: "image/png",
  byteSize
}
```

## 九、native host 兼容截图行为

文件：

```text
src-tauri/native-host/image2-capture-host/src/save_capture.rs
src-tauri/native-host/image2-capture-host/src/protocol.rs
```

必须修改：

```rust
fn is_supported_user_action(mouse_button: &str, modifier: &str) -> bool {
    matches!(
        (mouse_button, modifier),
        ("right", "meta")
            | ("right", "alt")
            | ("drag", "none")
            | ("screenshot", "double-meta")
    )
}
```

如果 `CaptureUserAction` Rust struct 当前只接收 `modifier/mouse_button/client_x/client_y`，新增 `rect` 可选字段：

```rust
pub rect: Option<serde_json::Value>,
```

或者保持 serde 忽略额外字段，但建议显式接收，便于后续详情展示。

native host 读取图片 bytes 时必须优先 `request.image.data_url`，截图 `url` 本身可能就是 dataUrl。

## 十、popup 帮助文案更新

文件：

```text
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
```

展示：

```text
采集方式
Command + 右键：采集鼠标下图片
Alt + 右键：采集鼠标下图片
拖到右侧角标：采集图片
连续按两下 Command：框选截图采集

当前扩展 ID：xxxx
本机桥接异常时，请执行：
npm run install:capture-host -- xxxx
```

要求：

- popup 宽度可增加到 `320px`。
- 命令文本可选中复制。
- 如果 `chrome.runtime.id` 读不到，显示 `无法读取扩展 ID`。

## 十一、文件修改清单

必须修改：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/background/service-worker.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/shared/chrome-types.ts
browser-extension/image2-capture/src/popup/popup.html
browser-extension/image2-capture/src/popup/popup.ts
src-tauri/native-host/image2-capture-host/src/protocol.rs
src-tauri/native-host/image2-capture-host/src/save_capture.rs
docs/image2-chrome-capture-local-test.md
```

建议新增：

```text
browser-extension/image2-capture/src/content/screenshot-selection.ts
browser-extension/image2-capture/src/content/capture-submit.ts
```

建议检查：

```text
scripts/install-chrome-capture-host.mjs
scripts/doctor-chrome-capture-host.mjs
browser-extension/image2-capture/manifest.json
```

## 十二、实现顺序

建议按以下顺序开发：

1. 先用当前扩展 ID 执行 `install:capture-host` 和 `doctor:capture-host`，修复截图中的授权错误。
2. 更新 popup，显示当前扩展 ID 和修复命令。
3. 扩展 `CaptureUserAction`，native host 允许 `screenshot/double-meta`。
4. 抽取或复用 capture submit 逻辑，确保截图和普通采集走同一保存链路。
5. 实现双击 Command 检测。
6. 实现截屏选择遮罩和框选矩形。
7. 框选完成后调用 `IMAGE2_CAPTURE_VISIBLE_REGION`。
8. 将截图 dataUrl 组装成 `Image2CaptureRequest` 并保存。
9. 更新本地测试文档。
10. 构建插件、重载插件、重新注册 native host。
11. 手动验证普通采集、截图采集、视频当前帧截图采集。

## 十三、验证命令

构建插件：

```bash
npm run build:extension
```

注册 host：

```bash
npm run install:capture-host -- <当前扩展ID> --browser chrome
```

诊断：

```bash
npm run doctor:capture-host -- <当前扩展ID> --browser chrome
```

TypeScript：

```bash
npm run typecheck
```

native host：

```bash
cargo test --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml
cargo build --release --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml
```

如果只改插件且当前没有 Rust test，可至少运行：

```bash
npm run build:extension
npm run typecheck
```

## 十四、手动验收标准

### 14.1 授权错误修复

必须全部通过：

1. `doctor:capture-host` 显示 `allowed_origins includes chrome-extension://当前扩展ID/`。
2. `doctor:capture-host` 显示 host binary exists。
3. `doctor:capture-host` 显示 host binary health-check passes。
4. `Command + 右键` 采集不再出现「插件未授权连接 Image2」。
5. popup 能显示当前扩展 ID 和修复命令。

### 14.2 截屏采集

必须全部通过：

1. 连续按两下 `Command` 进入截屏模式。
2. 页面出现半透明遮罩和十字光标。
3. 鼠标拖拽时显示选择矩形和尺寸。
4. 松开鼠标后保存截图。
5. `Esc` 能取消截屏模式。
6. 小于最小尺寸的选区不保存并提示。
7. 截图结果不包含插件遮罩、角标或 toast。
8. 截图保存后 pending queue 有记录。
9. 打开 Image2 客户端后，灵感采集出现这张截图。
10. 截图详情中来源页面 URL 和页面标题正确。
11. 截图包含选区内图片内容。
12. 截图包含选区内视频当前帧。

### 14.3 回归

必须全部通过：

1. `Command + 右键` 图片采集仍可用。
2. `Alt + 右键` 图片采集仍可用。
3. 拖拽到右侧角标仍可用。
4. Instagram 图片采集不回退。
5. 普通网页输入框里连续按 Command 不触发截屏。
6. 截屏模式退出后页面点击、滚动、拖拽恢复正常。

## 十五、注意事项

- 不要把截图遮罩截进截图里。
- 不要把截图功能做成浏览器 action popup 里的按钮作为唯一入口；双击 Command 是必须入口。
- 不要尝试下载视频文件，本阶段保存视频当前帧所在截图。
- 不要让 content script 在每次热更新/重复注入时安装多套监听；用 host id 或模块级 flag 防重复。
- 不要让 native host 往 stdout 打日志，否则会破坏 Native Messaging 协议。
- 不要扩大 native host 权限；截图在浏览器扩展侧完成，native host 只保存 dataUrl。
- 如果 `chrome.tabs.captureVisibleTab` 因权限失败，优先检查 manifest `activeTab` 和用户手势链路。
- 双击 Command 的第一次按下不要 preventDefault，避免影响系统/浏览器正常快捷键。

## 十六、最终交付说明模板

完成后最终回复应包含：

```text
已完成：
- 修复 Native Messaging allowed_origins 授权问题。
- popup 显示当前扩展 ID 和桥接修复命令。
- 连续按两下 Command 可进入截图采集模式。
- 框选截图会保存到 Image2 灵感采集，包含图片和视频当前帧。

已验证：
- npm run build:extension
- npm run typecheck
- npm run doctor:capture-host -- <当前扩展ID>
- Command + 右键采集
- 双击 Command 截屏采集
- 视频当前帧截图采集
- Image2 客户端导入 pending queue

未验证：
- 如无法访问某网站或无法启动客户端，在这里说明。
```

