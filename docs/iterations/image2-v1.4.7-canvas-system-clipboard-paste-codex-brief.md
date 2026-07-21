# Image2 v1.4.7 无边画布系统剪贴板粘贴开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代为无边画布新增系统剪贴板粘贴能力：用户在其他 App、网页、微信、浏览器、设计工具中复制了文案、图片或视频后，回到 Image2 无边画布按 `Command + V` / `Ctrl + V`，内容应像粘贴到微信对话框一样真实进入画布。

## 一、版本信息

- 建议版本号：`v1.4.7`
- 日期：`2026-06-04`
- 模块：无边画布 / 剪贴板 / 本地素材导入 / 图片视频节点 / 文案节点
- 优先级：P0
- 产品原则：这是基础编辑能力。不能继续只支持拖拽或按钮导入，用户复制过来的内容必须能直接粘贴到画布。

## 二、用户需求归纳

用户反馈：

1. 在别的地方复制了图片，在无边画布中需要可以粘贴出来。
2. 在别的地方复制了文案，在无边画布中需要可以粘贴出来。
3. 视频也要支持粘贴。
4. 体验要像微信一样：别的地方复制了文案、图片、视频，都能粘贴到对话框里。

这里的“复制出来”按产品语义应理解为：

```text
用户从外部复制内容
  -> 回到无边画布
  -> Cmd/Ctrl + V
  -> 内容直接出现在画布中
```

不是导入到灵感库后再让用户手动拖入画布。

## 三、当前代码定位

相关前端文件：

```text
src/app/App.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasTextNode.tsx
src/components/canvas/canvas-node-utils.ts
src/components/canvas/canvas-document-utils.ts
src/features/generation/types.ts
src/features/inspiration/types.ts
src/lib/tauri/commands.ts
```

相关后端文件：

```text
src-tauri/src/lib.rs
```

现状：

1. 画布已支持文字节点：`CanvasTextNode`。
2. 画布图片节点当前叫 `CanvasImageNode`，资产类型是 `GeneratedImageAsset`。
3. 本地拖拽导入已经支持图片和视频 bytes：

```text
import_local_media_file_contents
```

4. `InspirationAsset` 已支持 `mediaType?: "image" | "video"` 和 `sourceType?: "clipboard"`。
5. 无边画布底部菜单里目前有 “Image/video...” 入口，但界面仍提示 “Image/video 导入将在后续版本开放。”
6. 当前画布资产 `GeneratedImageAsset` 没有明确 `mediaType`，视频无法在画布里被正确表达和播放。

## 四、目标行为

### 4.1 文案粘贴

当用户复制文本后，在画布中按 `Command + V` / `Ctrl + V`：

1. 创建一个 `CanvasTextNode`。
2. 文案内容等于剪贴板纯文本。
3. 保留换行。
4. 长文案要有合理宽度和高度，不允许溢出到无法选中。
5. 新节点放在当前可视区域中心，或放在最近一次鼠标位置。
6. 新节点自动选中。
7. 记录历史：`粘贴文案`。
8. 触发 autosave。

### 4.2 图片粘贴

当用户复制图片后，在画布中按 `Command + V` / `Ctrl + V`：

1. 从剪贴板读取图片文件或 blob。
2. 通过 Tauri command 写入本地资产目录。
3. 创建画布资产。
4. 创建图片节点。
5. 图片显示在当前可视区域中心，或最近一次鼠标位置。
6. 新图片自动选中。
7. 记录历史：`粘贴图片`。
8. 触发 autosave。
9. 不能只使用临时 `blob:` URL；重启应用后图片仍要存在。

### 4.3 视频粘贴

当用户复制视频后，在画布中按 `Command + V` / `Ctrl + V`：

1. 从剪贴板读取视频文件或 blob。
2. 通过 Tauri command 写入本地资产目录。
3. 创建画布视频资产。
4. 创建视频节点或媒体节点。
5. 视频在画布中显示为可播放预览，至少显示 poster/首帧/视频占位。
6. 新节点自动选中。
7. 记录历史：`粘贴视频`。
8. 触发 autosave。
9. 不能只提示“后续版本开放”。

### 4.4 优先级

如果剪贴板同时包含多种内容：

1. 优先导入文件类内容：图片、视频。
2. 如果没有文件类内容，再粘贴文本。
3. 如果同时有多个图片/视频文件，全部粘贴，并以瀑布排列或网格排列，避免完全重叠。
4. 如果剪贴板为空或不支持，显示轻量 toast：`剪贴板里没有可粘贴到画布的内容。`

## 五、不能破坏的行为

### 5.1 输入框内粘贴不能被画布抢走

以下场景必须保留原生粘贴：

```text
input
textarea
contenteditable
右侧生成对话输入框
项目标题编辑框
任何弹窗输入框
```

如果焦点在这些元素内，画布不能拦截 `paste`。

### 5.2 其他画布交互不能被影响

1. 空格拖动画布仍正常。
2. `V/B/P/T/R/L/O/S` 工具快捷键仍正常。
3. `Escape` 取消选择仍正常。
4. 拖拽本地文件导入灵感库的现有能力不能回退。

## 六、数据模型调整

### 6.1 画布资产应支持媒体类型

文件：

```text
src/features/generation/types.ts
```

当前：

```ts
export type GeneratedImageAsset = {
  id: string;
  url: string;
  width: number;
  height: number;
  prompt: string;
  providerId: string;
  modelId?: string;
  createdAt: string;
  aiGenerated: true;
  moderationStatus?: ...
};
```

建议最小扩展：

```ts
export type CanvasMediaType = "image" | "video";

export type GeneratedImageAsset = {
  id: string;
  url: string;
  mediaType?: CanvasMediaType;
  thumbnailUrl?: string;
  width: number;
  height: number;
  prompt: string;
  providerId: string;
  modelId?: string;
  createdAt: string;
  aiGenerated: true;
  moderationStatus?: "not_required" | "pending" | "passed" | "warned" | "blocked";
};
```

保持字段名 `GeneratedImageAsset` 可暂不重命名，避免大范围改动。但代码注释和新 helper 里要明确它现在也承载本地/剪贴板视频。

### 6.2 画布节点是否新增视频节点

有两种方案：

#### 方案 A：继续使用 `CanvasImageNode`

优点：改动小。

要求：

1. `CanvasImageNode` 根据 asset.mediaType 渲染 `<img>` 或 `<video>`。
2. 命名虽然不完美，但短期可接受。

#### 方案 B：新增 `CanvasMediaNode`

优点：语义清晰。

要求：

```ts
export type CanvasMediaNode = CanvasNodeBase & {
  type: "media";
  assetId: string;
};
```

并扩展 `CanvasNode`、历史序列化、节点判断 helper、渲染组件。

建议本迭代优先采用方案 A，减少对历史、项目保存、选中、resize 的冲击；如果后续做视频剪辑或时间轴，再升级成独立 media node。

## 七、剪贴板读取方案

### 7.1 浏览器事件路径

在画布容器或 `window` 注册 `paste` 监听：

```ts
window.addEventListener("paste", handleCanvasPaste);
```

必须清理监听：

```ts
return () => window.removeEventListener("paste", handleCanvasPaste);
```

按 `vercel-react-best-practices`：

1. 不要在 render 中创建不可控全局监听。
2. handler 需要读取最新 document/onDocumentChange 时，用 ref 保存最新值，避免依赖频繁重绑。
3. 便宜同步判断先做：route 是否 canvas、是否 editable target、剪贴板是否有内容。
4. 多个 clipboard files 可并发读取，使用 `Promise.all`。

### 7.2 支持的数据源

从 `ClipboardEvent` 读取：

```ts
event.clipboardData?.files
event.clipboardData?.items
event.clipboardData?.getData("text/plain")
event.clipboardData?.getData("text/html")
```

优先：

1. `clipboardData.files` 中的 image/video。
2. `clipboardData.items` 中 `kind === "file"` 的 image/video。
3. `text/plain`。
4. 可选：从 `text/html` 中解析 `<img src>`，如果 src 是 data URL 或本地可读 URL，再作为图片导入。

注意：系统剪贴板在 macOS/Chrome/Tauri 中可能只暴露一种格式，必须兼容 files/items/text 三条路径。

### 7.3 Tauri clipboard plugin

如果浏览器 `ClipboardEvent` 无法拿到某些系统图片或视频，允许新增 Tauri 剪贴板 command 作为补充：

```text
read_clipboard_media
```

但优先复用 Web paste event，因为用户按 `Cmd+V` 时浏览器会提供 clipboardData。

## 八、复用本地导入 command

图片/视频 bytes 不要在前端长期保留。推荐复用现有后端：

```text
import_local_media_file_contents
```

文件：

```text
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

当前 request：

```ts
export type ImportLocalMediaFileContent = {
  fileName: string;
  mimeType?: string;
  dataBase64: string;
};
```

本迭代可增加来源：

```ts
export type ImportLocalMediaFileContent = {
  fileName: string;
  mimeType?: string;
  dataBase64: string;
  sourceType?: "drop" | "clipboard";
};
```

后端 `build_local_media_asset` 中 source_type 应根据来源写为：

```text
clipboard
```

而不是统一 `local-upload`。

如果不想改动 `ImportLocalMediaFileContent`，也可以新增专用 command：

```text
import_clipboard_media_file_contents
```

但建议优先复用，避免重复落盘逻辑。

## 九、画布插入逻辑

### 9.1 新增 helper

建议新增：

```text
src/components/canvas/canvas-paste-utils.ts
```

职责：

1. 判断 editable target。
2. 从 clipboardData 提取 files/text。
3. 生成默认文件名。
4. 文本尺寸估算。
5. 多个媒体节点排列。

### 9.2 插入点

新增或复用：

```ts
getVisibleCanvasInsertionPoint(document)
```

当前在 `src/app/App.tsx` 里是局部函数。建议移到：

```text
src/components/canvas/canvas-document-utils.ts
```

这样 `CanvasViewport` 或 `App` 都能复用。

插入点优先级：

1. 最近一次画布 pointer 位置。
2. 当前可视区域中心。

### 9.3 文本节点创建

当前 `createCanvasTextNode(x, y)` 会创建默认“输入文字”。新增：

```ts
export function createCanvasTextNodeFromClipboard({
  x,
  y,
  text
}: {
  x: number;
  y: number;
  text: string;
}): CanvasTextNode
```

建议尺寸：

```text
width: clamp(180, 420, 根据最长行和字符数估算)
height: clamp(56, 320, 根据行数估算)
fontSize: 24
```

长文本规则：

1. 保留换行。
2. 去掉首尾多余空白，但不要压扁内部换行。
3. 超过 4000 字符时截断，并提示“已粘贴前 4000 个字符”。

### 9.4 媒体节点创建

把 `InspirationAsset` 转为画布 asset。

当前已有：

```ts
createCanvasAssetFromInspirationAsset(asset, createdAt)
createCanvasNodeForAsset(asset, x, y)
```

需要调整：

1. 保留 `mediaType`。
2. 视频使用 `thumbnailUrl ?? imageUrl` 作为封面。
3. `providerId` 可设为 `"clipboard"`。
4. `modelId` 可设为 `"local-media"`.
5. `prompt` 可设为：

```text
剪贴板图片：{title}
剪贴板视频：{title}
```

多个媒体节点排列：

```text
每行最多 3 个
间距 32px
最大显示宽度 320px
视频默认 320x180
```

## 十、视频渲染要求

当前 `CanvasImageNode` 只渲染 `<img>`。

需要支持：

```tsx
{asset.mediaType === "video" ? (
  <video
    src={asset.url}
    poster={asset.thumbnailUrl}
    className="h-full w-full select-none object-cover"
    controls={selected}
    muted
    playsInline
    preload="metadata"
    draggable={false}
  />
) : (
  <img ... />
)}
```

注意：

1. 未选中时不建议显示 controls，避免画布拖拽被视频控件抢走。
2. 选中时可以显示 controls，或在后续做独立视频浮窗。
3. 视频节点仍应可拖拽、resize、选中。
4. 如果视频无法播放，显示文件名和视频图标占位，不能空白。

## 十一、UI 反馈

建议新增 toast 文案：

```text
已粘贴文案到画布。
已粘贴 1 张图片到画布。
已粘贴 1 个视频到画布。
已粘贴 3 个媒体素材到画布。
剪贴板里没有可粘贴到画布的内容。
当前输入框正在编辑，已使用原生粘贴。
图片或视频过大，无法粘贴。
暂不支持该剪贴板内容。
```

不要弹大 modal。

## 十二、开发顺序建议

1. 先实现纯文本粘贴到画布。
2. 再实现图片粘贴，复用 `import_local_media_file_contents`。
3. 再扩展画布 asset 的 `mediaType` 和视频渲染。
4. 最后补多文件排列、toast、错误态和测试。

## 十三、验证命令

先检查 `package.json` 已有脚本，当前项目使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端改动时，可行时运行：

```bash
npm run tauri:dev
```

## 十四、手动验收流程

### 14.1 文案粘贴

1. 在浏览器或微信中复制一段中文文案。
2. 回到 Image2 无边画布。
3. 点击画布空白处。
4. 按 `Command + V`。
5. 确认文案节点出现在画布可视区域。
6. 确认文本内容、换行正确。
7. 确认节点被选中。
8. 确认历史记录新增“粘贴文案”。
9. 在右侧生成输入框中按 `Command + V`，确认仍是输入框原生粘贴，不会创建画布节点。

### 14.2 图片粘贴

1. 在浏览器、Finder、微信或截图工具里复制图片。
2. 回到无边画布按 `Command + V`。
3. 确认图片出现在画布中。
4. 确认图片节点可拖拽、resize、选中。
5. 重启应用后打开项目，确认图片仍存在。
6. 确认历史记录新增“粘贴图片”。

### 14.3 视频粘贴

1. 在 Finder 或其他来源复制视频文件。
2. 回到无边画布按 `Command + V`。
3. 确认视频节点出现在画布中。
4. 确认视频至少显示封面/占位，不是空白。
5. 选中后确认可播放或可打开预览。
6. 重启应用后打开项目，确认视频仍存在。
7. 确认历史记录新增“粘贴视频”。

### 14.4 混合内容

1. 同时复制多张图片。
2. 粘贴到画布。
3. 确认多张图片都出现，并且没有完全重叠。
4. 复制图片加文本的富内容，确认优先粘贴图片。
5. 复制普通 URL，确认不会误当成图片，除非明确支持 URL 抓取。

## 十五、完成标准

本任务完成必须同时满足：

1. `Command + V` / `Ctrl + V` 在画布中可粘贴文本。
2. `Command + V` / `Ctrl + V` 在画布中可粘贴图片。
3. `Command + V` / `Ctrl + V` 在画布中可粘贴视频，至少有真实节点和本地持久化文件。
4. 输入框、textarea、contenteditable 内的原生粘贴不被抢走。
5. 图片和视频不是临时 blob，重启后仍可显示。
6. 粘贴操作写入画布历史和 autosave。
7. 多文件粘贴不会完全重叠。
8. 不支持的剪贴板内容有明确提示。
9. `npm run typecheck` 通过。
10. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
11. `npm run build` 通过。

