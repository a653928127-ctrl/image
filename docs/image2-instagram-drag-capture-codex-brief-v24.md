# Image2 浏览器插件 Instagram 保存与拖拽角标采集开发文档 v24

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段集中解决两个问题：一是 Instagram 图片仍然无法稳定保存；二是在浏览器右侧增加突出的红色拖拽采集角标，用户把网页图片拖到角标上即可保存到 Image2 灵感采集。

## 一、任务背景

当前 Image2 Chrome 插件已经能在大部分网站保存图片，但 Instagram 仍然存在保存失败。用户还希望增加一个更直接的拖拽采集入口：在网页右侧边缘展示一个类似截图红色标注的突出角标，鼠标直接拖抓图片到角标时完成采集。

本功能是浏览器插件采集链路的核心体验，不要只修文案或只做视觉按钮。必须把 Instagram 失败的根因、拖拽手势、原图读取、native host 保存、客户端导入一起打通。

## 二、本阶段目标

1. Instagram feed、profile grid、post detail 中的图片可以通过现有快捷右键采集保存。
2. Instagram 中的图片可以通过右侧红色拖拽角标采集保存。
3. 普通网站图片、Pinterest 类瀑布流图片、CSS 背景图的原有采集能力不回退。
4. 拖拽角标固定在浏览器页面右侧，空闲时小而突出，拖拽时扩大命中区域并显示采集状态。
5. 当拿不到原始图片字节时，允许降级保存当前可见图片区域截图，保证用户“这次采集”不会失败。
6. 采集成功后仍进入 native host 队列，并被 Image2 客户端导入「灵感采集」。

## 三、当前代码现状

当前相关文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/src/shared/image-target.ts
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/background/service-worker.ts
src-tauri/native-host/image2-capture-host/src/save_capture.rs
src-tauri/native-host/image2-capture-host/src/protocol.rs
src-tauri/src/lib.rs
src/app/App.tsx
```

当前已有能力：

- content script 监听 `Command + 右键` / `Alt + 右键`。
- 已经有一个 `image2-capture-drop-target-host` 的右侧 drop target 雏形。
- content script 会尝试把 `data:`、`blob:`、可 canvas 读取的图片、background fetch 成功的图片转成 `dataUrl`。
- background service worker 可以 fetch 图片数据，也可以转发 native messaging。
- native host 会保存图片到：

```text
~/Library/Application Support/Image2/assets/browser-captures
```

- native host 会写入待导入队列：

```text
~/Library/Application Support/Image2/browser-captures/pending-captures.jsonl
```

## 四、Instagram 失败的核心诊断

必须优先修下面这个根因。

### 4.1 native host 当前忽略了 http/https 图片的 dataUrl

`capture-listener.ts` 已经可能给 `request.image.dataUrl` 塞入浏览器侧读取到的图片字节。但 `src-tauri/native-host/image2-capture-host/src/save_capture.rs` 当前逻辑是：

```rust
if url.starts_with("data:") {
    return decode_data_url(url);
}

if url.starts_with("blob:") {
    if let Some(data_url) = request.image.data_url.as_deref() {
        return decode_data_url(data_url);
    }
    return Err(...);
}

if url.starts_with("http://") || url.starts_with("https://") {
    return download_image(url, request.image.mime_type.as_deref());
}
```

这意味着：

- 普通 `http/https` 图片即使 content script 或 background service worker 已经成功嵌入 `dataUrl`，native host 仍然会丢掉这份数据。
- native host 随后用自己的 `ureq` 直接下载图片。
- Instagram CDN 图片经常依赖浏览器登录态、签名 URL、referrer、短时有效参数或防盗链策略，native host 直接下载容易 403、过期、拿到非图片响应或下载失败。

本阶段 P0 修复：

> native host 应该优先使用 `request.image.dataUrl`，不论 `request.image.url` 是 `http`、`https`、`blob` 还是 `data`。只有没有可用 `dataUrl` 时，才走 native host 直连下载兜底。

### 4.2 Instagram 经常阻断原生拖拽

当前拖拽角标主要依赖：

- `window.dragstart` 缓存 `activeDragTarget`
- `drop` 读取 `dataTransfer`

但 Instagram 可能出现：

- 图片元素或父容器阻止默认拖拽。
- `dataTransfer` 不包含图片 URL。
- 用户拖的是包装层、overlay、carousel 控件，而不是 `<img>` 本身。
- 图片 URL 是跨域 CDN，canvas 可能 tainted。

所以不能只依赖 HTML5 drag/drop。必须增加自定义 pointer 拖拽采集手势：

- `pointerdown` 时识别并缓存鼠标下方图片。
- `pointermove` 达到拖拽阈值后进入采集拖拽态。
- 指针移动到右侧角标命中区时高亮。
- `pointerup` 在命中区内时触发采集。

这样即使页面禁用了原生拖拽，Image2 仍可通过自己的 pointer gesture 完成采集。

### 4.3 必须有截图裁剪兜底

Instagram 图片原始字节可能因为 CORS、登录态、签名过期等原因读取失败。为了用户体验，最后一层兜底应保存当前可见的图片区域截图：

```text
content script 识别图片 rect
  -> service worker 调 chrome.tabs.captureVisibleTab
  -> 按 rect * devicePixelRatio 裁剪
  -> 生成 image/png dataUrl
  -> native host 保存 dataUrl
```

这个兜底不是替代原图采集，而是保证用户拖拽到角标后不会因为 Instagram 防护直接失败。

## 五、目标交互设计

### 5.1 右侧拖拽角标

角标固定在页面右侧边缘，默认状态类似截图红色标注：

- 位置：`position: fixed; right: 0; top: 52%;`
- 空闲尺寸：视觉宽度约 `42-48px`，高度约 `40-48px`
- 形状：左侧圆角、右侧贴边
- 主色：Image2 采集红，例如 `#ff3b6b` / `#f43f5e`
- 内容：相机或加号图标，hover/拖拽时展开显示 `采集`
- 层级：低于 toast，高于网页内容
- 不遮挡页面滚动条，不影响普通点击、选择文字和页面交互

建议命中区与视觉区分离：

- 空闲时只有视觉角标响应 hover。
- 拖拽态时启用更大的透明命中区，例如 `96px * 144px`。
- 命中区只在拖拽态启用，避免长期挡住网页右侧内容。

### 5.2 角标状态

必须支持以下状态：

```text
idle      空闲，小角标
armed     已识别到正在拖拽图片，角标展开
over      指针或原生 drag 位于命中区，高亮
saving    已释放，正在保存
success   保存成功
error     保存失败
```

状态文案：

- `拖到这里采集`
- `松开保存`
- `正在保存到 Image2...`
- `已保存到 Image2 灵感采集`
- `未识别到可采集图片`
- `原图读取失败，已保存可见画面`

### 5.3 右键采集保持不变

现有快捷采集必须保留：

- macOS：`Command + 右键`
- 通用：`Alt + 右键`

普通右键不能触发采集，也不能被阻止。

## 六、技术架构

推荐最终链路：

```text
用户右键/拖拽图片
  ↓
content script 识别图片目标与 DOM 上下文
  ↓
content script 优先读取图片 bytes / dataUrl
  ↓
background service worker 跨域 fetch 或可见区域截图兜底
  ↓
native messaging
  ↓
native host 优先保存 dataUrl，失败才直连下载
  ↓
pending-captures.jsonl
  ↓
Image2 Tauri 客户端 consume_pending_browser_captures
  ↓
灵感采集瀑布流
```

职责边界：

- 插件 content script：识别图片、处理交互、尽量用浏览器上下文拿到图片数据。
- 插件 background：跨域 fetch、截图裁剪、native messaging 转发。
- native host：校验 payload、保存文件、写入导入队列。
- Tauri 客户端：消费 pending 队列并转换为 `InspirationAsset`。

## 七、数据结构调整

### 7.1 扩展 `CapturedImageInfo`

在 `browser-extension/image2-capture/src/shared/capture-types.ts` 和 `src/features/inspiration/types.ts` 中保持兼容扩展。

建议新增可选字段：

```ts
export type CapturedImageInfo = {
  url: string;
  originalSrc?: string;
  currentSrc?: string;
  srcset?: string;
  alt?: string;
  title?: string;
  fileName?: string;
  mimeType?: string;
  byteSize?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  renderedWidth?: number;
  renderedHeight?: number;
  dataUrl?: string;
  sha256?: string;

  candidateUrls?: string[];
  renderedRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
    devicePixelRatio: number;
  };
  captureFallback?: "original-bytes" | "visible-region";
};
```

说明：

- `candidateUrls` 用于 background fetch 尝试多个候选 URL。
- `renderedRect` 用于截图裁剪兜底。
- `captureFallback` 用于详情侧栏和调试判断本次保存的是原图还是可见区域。

### 7.2 扩展 fetch message

```ts
export type Image2FetchImageDataRequest = {
  urls: string[];
  pageUrl: string;
  origin: string;
  mimeType?: string;
  maxBytes: number;
};
```

兼容旧字段：

- 旧的 `url` 可以保留一版，内部统一转成 `urls`。
- `urls` 去重后按优先级尝试。

### 7.3 新增 visible region 截图 message

```ts
export type Image2CaptureVisibleRegionRequest = {
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  devicePixelRatio: number;
  maxBytes: number;
};

export type Image2CaptureVisibleRegionResponse =
  | {
      ok: true;
      dataUrl: string;
      mimeType: "image/png";
      byteSize: number;
    }
  | {
      ok: false;
      errorCode: "VISIBLE_CAPTURE_FAILED" | "IMAGE_TOO_LARGE";
      message: string;
    };
```

## 八、具体实现方案

### 8.1 P0：修 native host 优先保存 dataUrl

文件：

```text
src-tauri/native-host/image2-capture-host/src/save_capture.rs
```

改造 `read_image_bytes`：

```rust
fn read_image_bytes(
    request: &Image2CaptureRequest,
) -> Result<(Vec<u8>, String), CaptureStoreError> {
    let url = request.image.url.trim();

    if let Some(data_url) = request.image.data_url.as_deref() {
        match decode_data_url(data_url) {
            Ok(decoded) => return Ok(decoded),
            Err(error) => {
                if url.starts_with("data:") || url.starts_with("blob:") {
                    return Err(error);
                }
                // http/https 可以继续尝试直连下载兜底
            }
        }
    }

    if url.starts_with("data:") {
        return decode_data_url(url);
    }

    if url.starts_with("blob:") {
        return Err(CaptureStoreError::Unsupported(
            "blob 图片需要浏览器转发原始数据，请刷新插件后重试".to_string(),
        ));
    }

    if url.starts_with("http://") || url.starts_with("https://") {
        return download_image_with_context(
            url,
            request.image.mime_type.as_deref(),
            request.page.url.as_str(),
        );
    }

    Err(CaptureStoreError::Unsupported("图片协议不受支持".to_string()))
}
```

同时增强 direct download 兜底：

- User-Agent 改成接近浏览器的 UA，不要继续只用 `Image2CaptureHost/0.1`。
- 设置 `Accept: image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8`。
- 设置 `Referer` 为 `request.page.url`。
- 仍然不要把 cookies 或 secrets 放进 native host。

### 8.2 P1：native host 写队列前去掉巨大 dataUrl

文件：

```text
src-tauri/native-host/image2-capture-host/src/save_capture.rs
```

当前 `append_pending_capture` 会把完整 `request` 写入 JSON，包括可能很大的 `capture.image.dataUrl`。保存文件已经成功后，队列不需要再保留 base64 原图。

建议：

- 写队列前 clone 一份 request。
- 将 `capture.image.dataUrl` 置空。
- 保留 `localPath`、`sha256`、`mimeType`、`byteSize`。
- 如需调试，可记录 `hadEmbeddedData: true`。

目的：

- 避免 pending queue 体积暴涨。
- 避免 JSONL 反复保存 10MB 级 base64。
- 客户端在 Tauri 环境优先用 `localPath` 展示，不依赖 dataUrl。

### 8.3 增强图片目标识别

文件：

```text
browser-extension/image2-capture/src/shared/image-target.ts
```

必须增强：

1. `getBestSrcsetUrl` 不要简单取最后一个，应解析 `w` / `x` 描述符，选最大候选。
2. `getImageElementInfo` 增加 `candidateUrls`：
   - `currentSrc`
   - `src`
   - parsed `srcset`
   - lazy 属性
   - 最近 `picture source[srcset]`
   - 最近 `meta[property="og:image"]`
3. `getImageElementInfo` 增加 `renderedRect`：
   - `x/y/width/height` 使用 `getBoundingClientRect()`
   - `devicePixelRatio` 使用 `window.devicePixelRatio || 1`
4. 背景图支持：
   - `background-image: url(...)`
   - `image-set(...)` 中的 URL
   - 多 background 时选第一张有效图片
5. 识别 overlay 场景：
   - 鼠标目标不是 `<img>` 时，从 `elementsFromPoint` 和祖先/后代中找视觉面积最大的图片。
   - 对 `article`、`figure`、`a[href]`、`[role="button"]` 内的图片做候选，但不要写死只适配 Instagram class。

不要做：

- 不要依赖 Instagram 当前 className。
- 不要只通过 `document.querySelector("img")` 找第一张。
- 不要把过小头像误采为主图。头像和图标应通过尺寸、面积占比、鼠标点距离降权。

### 8.4 重构拖拽角标安装逻辑

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
```

建议拆成小函数：

```ts
installCaptureDropTab();
installNativeDragCapture();
installPointerDragCapture();
captureImageTarget(target, userAction);
```

模块级状态：

```ts
let activeDragTarget: CapturedImageTarget | null = null;
let pointerDragSession: {
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  target: CapturedImageTarget;
  activated: boolean;
} | null = null;
```

角标 Shadow DOM 要提供：

- `setDropTabState("idle" | "armed" | "over" | "saving")`
- `isPointInsideDropTarget(x, y)`
- `resetDropTabState()`

### 8.5 原生 HTML5 drag/drop 通道

继续保留当前能力，但要增强：

- `dragstart` 时用 `findCapturedImageTarget` 缓存图片。
- `dragenter/dragover/drop` 命中角标时阻止默认行为。
- `drop` 时优先使用 `activeDragTarget`。
- 其次从 `dataTransfer` 读取：
  - `Files` 中的图片文件，转 dataUrl。
  - `text/uri-list`
  - `text/plain`
  - `text/html` 中的 `<img src>`。
- `dragend/drop` 后清理状态。

### 8.6 自定义 pointer 拖拽通道

这是 Instagram 成功率的关键。

监听：

```ts
window.addEventListener("pointerdown", handlePointerDown, { capture: true });
window.addEventListener("pointermove", handlePointerMove, { capture: true });
window.addEventListener("pointerup", handlePointerUp, { capture: true });
window.addEventListener("pointercancel", resetPointerDrag, { capture: true });
```

触发条件：

- 只处理鼠标左键：`event.button === 0`。
- `pointerdown` 下方必须能识别到图片。
- 移动距离超过 `8px` 后才进入 armed。
- 为减少干扰，建议偏向右侧拖动时才激活：

```ts
const dx = event.clientX - session.startX;
const dy = event.clientY - session.startY;
const moved = Math.hypot(dx, dy) > 8;
const movingTowardTab = dx > 4 && Math.abs(dx) > Math.abs(dy) * 0.45;
```

行为：

- `pointerdown` 只缓存，不阻止页面默认行为。
- 进入 armed 后展开角标。
- 指针进入命中区后状态变 `over`，提示 `松开保存`。
- `pointerup` 如果在命中区内，调用 `captureImageTarget`。
- 只在 activated 后适度 `preventDefault`，避免影响普通点击、轮播、页面滚动。

### 8.7 图片数据读取策略

文件：

```text
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/background/service-worker.ts
```

`embedImageDataForNativeHost` 的优先级：

1. `data:`：直接带上 dataUrl。
2. `blob:`：content script fetch blob 并转 dataUrl。
3. 已加载 `<img>` 且 canvas 未 taint：canvas 转 dataUrl。
4. background service worker 用 `candidateUrls` fetch 原图。
5. visible region 截图裁剪兜底。
6. 所有方式失败才返回错误。

对 Instagram：

- 不要依赖 native host 直连下载作为主路径。
- 插件侧拿到 dataUrl 后，native host 必须优先保存 dataUrl。
- 如果原图 bytes 无法读取，保存截图裁剪结果，并把 `captureFallback` 标记为 `visible-region`。

### 8.8 background fetch 增强

文件：

```text
browser-extension/image2-capture/src/background/service-worker.ts
```

实现要求：

- 对 `urls` 去重。
- 过滤非 http/https/data/blob 协议。
- 每个 fetch 设置超时，例如 `8000ms`。
- 使用 `credentials: "include"`。
- 使用 `cache: "force-cache"` 或 `cache: "default"`。
- 尽量通过 `referrer: pageUrl` 保留页面来源语义。
- 检查 `content-type` 必须是 `image/*`，或 fallback mime 是图片。
- 检查 `blob.size <= MAX_EMBEDDED_IMAGE_BYTES`。

可以按优先级串行尝试，避免同时打多个 CDN URL。也可以对少量候选使用并发，但要控制数量，例如最多前三个。

### 8.9 visible region 截图裁剪

文件：

```text
browser-extension/image2-capture/src/background/service-worker.ts
```

新增 message：

```ts
IMAGE2_CAPTURE_VISIBLE_REGION
```

实现思路：

1. service worker 从 `sender.tab.windowId` 获取当前活动窗口。
2. 调用 `chrome.tabs.captureVisibleTab(windowId, { format: "png" })`。
3. 根据 content script 传来的 rect 和 DPR 裁剪：

```ts
const sx = Math.max(0, Math.round(rect.x * devicePixelRatio));
const sy = Math.max(0, Math.round(rect.y * devicePixelRatio));
const sw = Math.round(rect.width * devicePixelRatio);
const sh = Math.round(rect.height * devicePixelRatio);
```

4. 使用 `createImageBitmap` + `OffscreenCanvas` 裁剪。
5. 导出 PNG dataUrl。

Manifest 注意：

- 当前已有 `host_permissions: ["<all_urls>"]`。
- 如 `captureVisibleTab` 权限不足，增加 `"activeTab"`，并在文档里记录 Chrome 权限提示。
- 如果 Chrome 仍限制无用户手势截图，则保留 visible region 为可选兜底，并确保原图 bytes 路径已修好。

限制：

- 仅保证顶层页面坐标正确。
- iframe 内图片的截图坐标需要额外换算 frame offset，本阶段可先不作为 Instagram 必过项。

## 九、Instagram 专项验收页面

至少手动覆盖：

1. Instagram 首页 feed 单图。
2. Instagram 首页 feed 多图 carousel 当前图。
3. Instagram 个人主页 grid 缩略图。
4. Instagram post detail 单图。
5. Instagram post detail 多图 carousel 当前图。
6. 图片靠近页面右侧时拖到角标。
7. 页面滚动后再拖到角标。
8. 高 DPI 屏幕下截图兜底裁剪不偏移。

如果没有登录态测试条件，需要在最终交付中明确说明未验证 Instagram 登录态页面。

## 十、客户端导入要求

当前 `src/app/App.tsx` 已有 `consumePendingBrowserCaptures` 导入逻辑。只要 native host 写入 pending queue，并提供 `localPath`，客户端会转换为 `InspirationAsset`。

需要确认：

- 新增资产 `id` 稳定，例如 `browser-capture-${sha256前16位}`。
- 同一张图片重复采集不会在同一轮导入中重复出现。
- `filePath` / `thumbnailPath` 使用 `localPath`。
- `sourceUrl` 是 Instagram 页面 URL，而不是 CDN 图片 URL。
- `originalImageUrl` 保留 CDN 图片 URL。
- `capturedMetadata.image.captureFallback` 能在详情调试时看到。

本阶段不要求把灵感库从内存状态改成正式数据库，但如果已有持久化接口，应复用项目现有存储方式。

## 十一、错误提示与用户反馈

必须避免用户看到技术错误。

建议映射：

```text
NATIVE_HOST_NOT_FOUND
  未安装 Image2 本机桥接，请先完成插件连接

NATIVE_HOST_ACCESS_FORBIDDEN
  插件未授权连接 Image2，请重新注册本机桥接

IMAGE_TOO_LARGE
  图片过大，无法保存

UNSUPPORTED_IMAGE
  暂不支持该图片格式

FETCH_FAILED + visible region 成功
  原图读取失败，已保存可见画面

FETCH_FAILED + visible region 失败
  无法读取图片数据，请刷新页面后重试
```

## 十二、文件修改清单

必须修改：

```text
src-tauri/native-host/image2-capture-host/src/save_capture.rs
browser-extension/image2-capture/src/shared/capture-types.ts
browser-extension/image2-capture/src/shared/image-target.ts
browser-extension/image2-capture/src/content/capture-listener.ts
browser-extension/image2-capture/src/background/service-worker.ts
```

建议修改：

```text
src-tauri/native-host/image2-capture-host/src/protocol.rs
src/features/inspiration/types.ts
src/components/inspiration/InspirationDetailPanel.tsx
docs/image2-chrome-capture-local-test.md
browser-extension/image2-capture/manifest.json
```

可选修改：

```text
browser-extension/image2-capture/src/content/page-overlay.ts
browser-extension/image2-capture/scripts/build-extension.mjs
```

## 十三、验证命令

先检查已有脚本：

```bash
npm run build:extension
npm run typecheck
npm run lint
```

native host 单独验证：

```bash
cd src-tauri/native-host/image2-capture-host
cargo test
cargo build --release
```

注册和诊断：

```bash
npm run install:capture-host -- <当前 Chrome 扩展 ID>
npm run doctor:capture-host -- <当前 Chrome 扩展 ID>
```

如只改插件代码，至少运行：

```bash
npm run build:extension
```

如改了 Tauri / Rust，至少运行：

```bash
npm run typecheck
cargo test --manifest-path src-tauri/native-host/image2-capture-host/Cargo.toml
```

## 十四、手动验收标准

必须全部通过：

1. 普通右键网页图片，不触发 Image2 采集。
2. `Command + 右键` 普通网页图片，能保存。
3. `Alt + 右键` 普通网页图片，能保存。
4. `Command + 右键` Instagram 图片，能保存。
5. `Alt + 右键` Instagram 图片，能保存。
6. 右侧红色角标在普通网页展示，不挡住主要内容。
7. 普通网页图片拖到角标，能保存。
8. Instagram 图片拖到角标，能保存。
9. Instagram 禁用原生 dragstart 时，自定义 pointer 拖拽仍能保存。
10. 图片原始 bytes 获取失败时，visible region 截图兜底能保存当前可见图片。
11. 保存成功后出现 `已保存到 Image2 灵感采集`。
12. pending queue 写入新记录。
13. assets/browser-captures 写入实际图片文件。
14. 打开或聚焦 Image2 客户端后，灵感采集数量增加。
15. 灵感详情里来源 URL 是 Instagram 页面，不是单纯 CDN URL。
16. 重复采集同一张图不会生成同批重复导入。
17. 插件 service worker 控制台无未处理 Promise rejection。
18. content script 不影响网页滚动、点击、文本选择和原生右键。

## 十五、实现注意事项

- P0 是 native host 优先使用 `dataUrl`，这一步不修，Instagram 仍可能失败。
- 不要只依赖 Instagram className。
- 不要只依赖 HTML5 `dragstart`，必须加 pointer drag 手势。
- 不要把截图兜底当成第一优先级，先尽量拿原图 bytes。
- 不要让 native host 往 stdout 写调试日志，否则会破坏 Native Messaging 协议。
- 不要把超大 dataUrl 长期写入 pending queue。
- 不要新增前端依赖；插件逻辑用原生 DOM / Chrome Extension API 即可。
- 对独立异步读取候选图片时，避免瀑布式等待；能并发的少量候选可并发，但要控制请求数量和超时。
- 所有事件监听要可清理或只安装一次，避免 content script 重复注入后出现多次采集。

## 十六、最终交付说明模板

完成后最终回复应包含：

```text
已修复：
- Instagram 图片保存失败：native host 现在优先保存插件传来的 dataUrl，http/https 不再强制直连下载。
- 右侧拖拽采集角标：支持原生 drag/drop 和自定义 pointer 拖拽。
- 原图读取失败兜底：保存当前可见图片区域截图。

已验证：
- npm run build:extension
- npm run typecheck / lint
- cargo test
- 普通网页右键采集
- 普通网页拖拽采集
- Instagram 右键采集
- Instagram 拖拽采集
- pending queue 和客户端导入

未验证：
- 如没有 Instagram 登录态或 Chrome 权限限制，在这里明确说明。
```

