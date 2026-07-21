# Image2 Chrome 插件采集联动开发文档 v11

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段目标是开发一个能与 Image2 Tauri 客户端联动的 Chrome 插件：用户在网页上按住 `Command + 鼠标右键` 或 `Alt + 鼠标右键` 时，抓取当前网页图片并保存到客户端「灵感采集」栏目。

## 一、本阶段目标

Chrome 插件安装后，用户可以在网页图片上执行：

- macOS：按住 `Command` + 鼠标右键。
- 通用：按住 `Alt` + 鼠标右键。

触发后：

1. 插件识别鼠标下方的图片。
2. 抓取图片地址、来源网页地址、页面标题、图片尺寸、alt/title、周边文本等图片信息。
3. 将图片和元数据发送给 Image2 客户端。
4. Image2 客户端保存图片到「灵感采集」。
5. 保存后的图片在灵感采集详情右侧栏中能展示完整来源信息、图片信息、AI 标签、AI 提示词、文件夹等。

本阶段插件只做采集，不做复杂编辑、搜索、筛选或批量采集。

## 二、推荐技术方案

### 2.1 Chrome 插件

使用 Chrome Extension Manifest V3。

插件侧职责：

- 在网页中监听 `contextmenu` 事件。
- 判断是否按住 `Meta(Command)` 或 `Alt`。
- 判断鼠标目标是否为图片或背景图片。
- 抽取网页 DOM 中可获得的图片上下文信息。
- 通过 background service worker 转发给 Image2 客户端。
- 给用户展示轻量反馈，例如 `已保存到 Image2` 或 `保存失败`。

### 2.2 与 Tauri 客户端联动

推荐主方案：Chrome Native Messaging。

原因：

- Chrome 插件不能直接调用 Tauri 前端的 `invoke`。
- Native Messaging 是 Chrome 官方支持的扩展与本机应用通信方式。
- 比本地 HTTP 端口更安全，不需要暴露常驻本地服务。
- 比 deep link 更适合传递结构化数据和较大 payload。

推荐架构：

```text
Web Page
  ↓ contextmenu + modifier
Content Script
  ↓ chrome.runtime.sendMessage
Background Service Worker
  ↓ chrome.runtime.sendNativeMessage
Image2 Native Messaging Host
  ↓ shared storage / Tauri command boundary
Image2 Tauri Client
  ↓
灵感采集栏目
```

如果 Native Messaging Host 暂时未实现，可以先在开发环境使用 mock bridge，但最终产品应走 Native Messaging。

## 三、目录结构建议

建议在项目中新增：

```text
browser-extension/
  image2-capture/
    manifest.json
    package.json
    src/
      background/
        service-worker.ts
      content/
        capture-listener.ts
        page-overlay.ts
      shared/
        capture-types.ts
        image-target.ts
      popup/
        popup.html
        popup.ts
      assets/
        icon-16.png
        icon-48.png
        icon-128.png
```

Tauri / native bridge 侧建议新增：

```text
src-tauri/
  native-host/
    image2-capture-host/
      Cargo.toml
      src/
        main.rs
        protocol.rs
        save_capture.rs
```

如果项目已有 Rust workspace 或 sidecar/native host 约定，按现有结构合并，不要硬建平行体系。

## 四、Manifest V3 配置

示例 `manifest.json`：

```json
{
  "manifest_version": 3,
  "name": "Image2 Capture",
  "description": "Capture web images into Image2 inspiration library.",
  "version": "0.1.0",
  "permissions": ["nativeMessaging", "storage", "notifications"],
  "host_permissions": ["<all_urls>"],
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["capture-listener.js"],
      "run_at": "document_idle",
      "all_frames": true
    }
  ],
  "action": {
    "default_title": "Image2 Capture",
    "default_popup": "popup.html"
  },
  "icons": {
    "16": "assets/icon-16.png",
    "48": "assets/icon-48.png",
    "128": "assets/icon-128.png"
  }
}
```

说明：

- `nativeMessaging`：用于和 Image2 本机 bridge 通信。
- `host_permissions: ["<all_urls>"]`：允许在网页中采集图片。后续上架时可以考虑按用户授权域名收窄。
- `content_scripts.all_frames = true`：支持 iframe 中图片采集。
- 本阶段不需要右键菜单 API，因为需要识别 `Command/Alt + 鼠标右键` 的组合键，应该在 content script 的 `contextmenu` 事件里处理。

## 五、快捷右键采集逻辑

### 5.1 触发条件

content script 监听：

```ts
window.addEventListener(
  "contextmenu",
  (event) => {
    const shouldCapture = event.metaKey || event.altKey;

    if (!shouldCapture) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    // 继续识别图片并采集
  },
  { capture: true },
);
```

要求：

- 没有按住 `Command` 或 `Alt` 时，不影响网页原生右键菜单。
- 按住 `Command` 或 `Alt` 时，如果鼠标下方是图片，则阻止默认右键菜单并触发采集。
- 如果鼠标下方不是图片，可以展示轻提示：`未识别到可采集图片`。

### 5.2 图片识别范围

插件需要尽量识别以下图片来源：

1. 普通 `<img>`：
   - `currentSrc`
   - `src`
   - `srcset`
2. `<picture>` 内部图片：
   - 优先取实际渲染的 `img.currentSrc`
3. CSS 背景图：
   - 从事件目标向父级最多查找 5 层。
   - 读取 `getComputedStyle(element).backgroundImage`。
   - 支持 `url("...")`。
4. 懒加载属性兜底：
   - `data-src`
   - `data-original`
   - `data-lazy-src`
   - `data-image`

本阶段不强制支持：

- canvas 中绘制的图片。
- video 当前帧。
- shadow DOM 深层复杂图片。
- 需要登录态并禁止外部读取的 blob 图片。

如果是 `blob:` 或 `data:` 图片：

- 可以尝试读取 blob/data 并转成 bytes/base64。
- 如果超过大小限制，返回错误提示。
- 不要把超大 data URL 直接塞进 deep link 或日志。

## 六、采集数据结构

### 6.1 插件发送给客户端的数据

建议统一类型：

```ts
export type Image2CaptureSource = "browser-extension";

export type Image2CaptureRequest = {
  requestId: string;
  source: Image2CaptureSource;
  capturedAt: string;
  extensionVersion: string;
  page: CapturedPageInfo;
  image: CapturedImageInfo;
  domContext: CapturedDomContext;
  userAction: CaptureUserAction;
};

export type CapturedPageInfo = {
  url: string;
  title: string;
  origin: string;
  referrer?: string;
  language?: string;
};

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
};

export type CapturedDomContext = {
  elementTagName: string;
  elementClasses: string[];
  elementId?: string;
  ariaLabel?: string;
  nearestLinkUrl?: string;
  nearestFigcaption?: string;
  surroundingText?: string;
  selectedText?: string;
  metaDescription?: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  openGraphImage?: string;
};

export type CaptureUserAction = {
  modifier: "meta" | "alt";
  mouseButton: "right";
  clientX: number;
  clientY: number;
};
```

### 6.2 客户端保存后的数据

保存到灵感采集后，建议转成项目已有的灵感素材结构。如果需要扩展：

```ts
export type InspirationAsset = {
  id: string;
  sourceType: "browser-extension" | "local-upload" | "clipboard" | "generated";
  url: string;
  localPath: string;
  width: number;
  height: number;
  folderId: string;
  sourceUrl: string;
  imageUrl: string;
  sourcePageTitle?: string;
  sourceOrigin?: string;
  capturedAt: string;
  capturedMetadata: Image2CaptureRequest;
  tags: string[];
  aiPrompt: string;
  reviewStatus: "pending" | "approved" | "blocked";
  createdAt: string;
  updatedAt: string;
};
```

保存规则：

- 默认保存到 `总采集` 文件夹。
- 如果用户在客户端设置了默认采集文件夹，则保存到默认文件夹。
- 保存成功后，灵感采集栏目数量增加。
- 点击图片后的右侧详情栏必须能看到：
  - 图片预览。
  - 来源网页链接。
  - 原始图片地址。
  - 页面标题。
  - AI 标签。
  - AI 提示词。
  - 所属文件夹。
  - 加入本次生成。
  - 下载。

## 七、AI 标签和 AI 提示词生成

插件本身不负责生成 AI 标签或提示词。

插件负责采集网页可见信息；Image2 客户端负责在保存后生成：

- AI 标签。
- 图片描述。
- 适合生图的 AI 提示词。

建议流程：

```text
插件采集图片和网页信息
  ↓
客户端保存原图和 metadata
  ↓
客户端创建 pending analysis task
  ↓
本地或云端视觉模型分析图片
  ↓
写入 tags 和 aiPrompt
  ↓
详情侧栏展示完整信息
```

如果分析接口暂未完成：

- 先用 `alt/title/figcaption/surroundingText` 生成临时描述。
- `tags` 可以先为空数组或根据文本做简单关键词。
- UI 中不要伪造不对应图片的 AI 提示词。

## 八、Native Messaging Host

### 8.1 Host 名称

建议命名：

```text
com.image2.capture
```

Chrome Native Messaging Host manifest 示例：

```json
{
  "name": "com.image2.capture",
  "description": "Image2 browser capture bridge",
  "path": "/Applications/Image2.app/Contents/MacOS/image2-capture-host",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://EXTENSION_ID/"]
}
```

开发环境可以先用固定 unpacked extension id 或开发 host manifest；正式发布时必须替换为 Chrome Web Store 分配的 extension id。

### 8.2 Host 职责

Native host 接收 `Image2CaptureRequest` 后：

1. 校验请求来源。
2. 校验数据结构。
3. 校验 URL 协议，只允许 `http:`、`https:`、`data:`、`blob:` 的安全处理路径。
4. 下载或接收图片 bytes。
5. 校验 MIME，只允许图片类型。
6. 限制文件大小，例如默认最大 30MB。
7. 计算 hash，做去重。
8. 保存图片到 Image2 app data 目录。
9. 写入灵感采集数据库。
10. 返回保存结果给插件。

返回类型：

```ts
export type Image2CaptureResponse = {
  ok: boolean;
  assetId?: string;
  folderId?: string;
  message?: string;
  errorCode?:
    | "APP_NOT_READY"
    | "NATIVE_HOST_NOT_FOUND"
    | "INVALID_PAYLOAD"
    | "UNSUPPORTED_IMAGE"
    | "IMAGE_TOO_LARGE"
    | "DOWNLOAD_FAILED"
    | "SAVE_FAILED";
};
```

### 8.3 客户端未打开时

推荐策略：

- Native host 仍可直接写入 Image2 数据库或采集队列。
- 下次 Image2 客户端打开时读取新素材。
- 如果需要唤起客户端，可以在保存成功后触发 `image2://capture-complete?assetId=...` deep link。

不要依赖 deep link 传完整图片数据。deep link 只适合唤起客户端和传递轻量 id。

## 九、插件用户反馈

采集时在网页右上角或鼠标附近展示轻量 overlay。

状态：

- `正在保存到 Image2...`
- `已保存到 Image2 灵感采集`
- `未识别到可采集图片`
- `Image2 客户端未连接`
- `图片过大，无法保存`
- `保存失败，请稍后重试`

overlay 要求：

- 不插入复杂 UI。
- 2 秒左右自动消失。
- 不影响网页布局。
- 使用 shadow root 或足够隔离的 className，避免被网页样式污染。

## 十、权限、隐私与合规

必须遵守：

- 只在用户明确执行 `Command/Alt + 右键` 时采集。
- 不后台扫描网页图片。
- 不自动抓取整页图片。
- 不采集密码框、表单输入内容。
- 不把 key、cookie、token 写入日志。
- source URL 和 image URL 只保存在本机 Image2 数据库中。
- 如果 URL 中包含明显敏感 query，可以同时保存：
  - `rawSourceUrl`：本机私有完整链接。
  - `displaySourceUrl`：给 UI 展示的脱敏链接。
- 插件发送给 native host 的 payload 必须有大小限制。
- 客户端保存图片后，继续走现有内容审核和 AI 标识流程。

建议安全限制：

- 单张图片最大 30MB。
- 单次 payload 最大 35MB。
- 只允许图片 MIME：`image/jpeg`、`image/png`、`image/webp`、`image/gif`、`image/avif`。
- SVG 默认不直接作为可执行内容渲染；如果支持 SVG，必须按图片资源安全处理。

## 十一、客户端灵感采集联动

客户端需要新增或复用以下能力：

### 11.1 数据写入

新增 Tauri/Rust 层保存方法：

```ts
export type SaveBrowserCaptureRequest = Image2CaptureRequest;

export type SaveBrowserCaptureResponse = {
  ok: boolean;
  assetId?: string;
  folderId?: string;
  errorCode?: string;
  message?: string;
};
```

React 层不要直接处理明文文件写入。文件保存、hash、去重、数据库写入在 Tauri/Rust 边界完成。

### 11.2 灵感采集刷新

保存成功后：

- 如果客户端正在运行，灵感采集列表自动出现新图片。
- 如果当前就在灵感采集页面，可以插入到当前文件夹或 `总采集` 顶部。
- 如果不在灵感采集页面，侧边栏数量更新即可。

可以通过：

- Tauri event。
- 数据库订阅。
- 页面重新聚焦时刷新。

按项目现有方式选择，不要新建多套状态源。

### 11.3 图片详情侧栏

从插件保存的素材点击进入详情时，右侧栏展示的信息必须和普通灵感素材一致，并补齐浏览器采集字段：

- 图片预览。
- 来源网页链接，可点击跳转浏览器。
- 原图地址。
- 页面标题。
- 采集时间。
- AI 标签。
- AI 提示词。
- 文件夹选择。
- 加入本次生成。
- 下载。

## 十二、开发任务拆分

### 阶段 1：插件最小可用

- 创建 Manifest V3 插件目录。
- 实现 content script 监听 `Command/Alt + 右键`。
- 实现图片识别。
- 实现 metadata 抽取。
- 实现 overlay 反馈。
- service worker 接收 content script 消息。

### 阶段 2：Native Messaging 联动

- 创建 `com.image2.capture` native host。
- 实现 service worker 到 native host 的消息发送。
- 实现 native host payload 校验。
- 实现保存到本机采集队列或数据库。
- 插件收到成功/失败响应后更新 overlay。

### 阶段 3：客户端灵感采集接入

- 客户端读取 browser capture asset。
- 保存到 `总采集` 或默认文件夹。
- 更新侧边栏数量。
- 灵感采集瀑布流展示新素材。
- 图片详情侧栏展示完整来源信息。

### 阶段 4：AI 分析和补全

- 保存后创建 AI 分析任务。
- 基于图片和网页上下文生成标签。
- 基于图片和网页上下文生成 AI 提示词。
- 分析失败时保留原始 metadata，不影响图片保存。

## 十三、验收标准

完成后逐项检查：

1. 插件可以在 Chrome 中安装并启用。
2. 普通右键不影响网页默认菜单。
3. 按住 `Command + 鼠标右键` 点击图片时触发采集。
4. 按住 `Alt + 鼠标右键` 点击图片时触发采集。
5. 点击非图片区域时提示未识别图片。
6. `<img>` 图片可以成功采集。
7. CSS background 图片可以成功采集。
8. 插件能采集来源网页 URL。
9. 插件能采集原始图片 URL。
10. 插件能采集页面标题、图片 alt/title、尺寸和周边文本。
11. Image2 客户端能收到采集请求。
12. 图片保存到灵感采集栏目。
13. 保存后图片详情侧栏能展示来源链接和图片信息。
14. AI 标签和 AI 提示词能在客户端生成或进入待分析状态。
15. 保存成功后网页上有轻量成功提示。
16. 保存失败时网页上有明确失败提示。
17. 客户端未连接时有明确提示，不静默失败。
18. 插件不会后台自动扫描网页图片。
19. 明文敏感信息不会写入日志。

## 十四、建议验证

Chrome 插件验证：

- 使用 Chrome `chrome://extensions` 加载 unpacked extension。
- 打开普通网页图片。
- 测试 `Command + 右键`。
- 测试 `Alt + 右键`。
- 测试普通右键是否仍正常。
- 测试 iframe 页面。
- 测试 CSS background image。

Image2 客户端验证：

- 启动 Tauri 客户端。
- 确认 native host 已注册。
- 从网页采集图片。
- 回到 Image2 灵感采集查看新素材。
- 点击新素材查看详情侧栏。
- 确认来源链接可跳转。

建议运行项目已有检查：

```bash
npm run typecheck
npm run lint
npm run build
```

如果 extension 单独有构建脚本，也需要运行：

```bash
npm run build:extension
```

如果项目没有这些脚本，不要编造命令，最终回复里说明缺失。

## 十五、参考文档

- Chrome Extension Content Scripts：https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- Chrome Extension Native Messaging：https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
- Chrome Extension contextMenus API：https://developer.chrome.com/docs/extensions/reference/api/contextMenus
- Tauri Deep Linking：https://tauri.app/plugin/deep-linking/

本阶段以 Native Messaging 为主链路，Deep Linking 只作为唤起客户端或传递轻量 id 的补充方案。
