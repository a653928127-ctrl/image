# Image2 侧边栏收起、画布工具、画框与插件下载修正开发文档 v42

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮属于 Figma UI refresh 后的继续修正，目标是一次性修掉用户最新 9 张截图中标注的 12 个问题，并补齐「抓手工具」「画框工具」「浏览器采集插件下载指引」三个产品功能。

## 一、背景与连续性

本轮接在以下文档之后：

```text
docs/image2-figma-ui-refresh-codex-brief-v36.md
docs/image2-figma-icon-canvas-toolbar-correction-codex-brief-v37.md
docs/image2-remaining-figma-icons-codex-brief-v38.md
docs/image2-shell-composer-model-adjustment-codex-brief-v39.md
docs/image2-canvas-conversation-figma-corrections-codex-brief-v40.md
docs/image2-canvas-toolbar-history-counts-cleanup-codex-brief-v41.md
```

不要重做整套 UI。v36-v41 中已经完成或已经明确的内容必须保留：

1. 新版侧边栏尺寸、分组、圆角、Mac 红黄绿窗口按钮。
2. 首页 composer、模型快捷项、最近项目布局。
3. 画布页左右栏、底部工具条、右侧对话样式。
4. 灵感采集页面顶部工具区、搜索入口、瀑布流间距。
5. Figma icon 替换体系：优先使用 `src/components/icons/figma/index.tsx` 中的项目自有图标，不新增图标包。
6. 中文文案使用 `PingFang SC`，英文与数字优先使用 `San Francisco Text` 或系统等价字体。
7. 工具栏小三角和模型选择大箭头不是同一个图标，不能混用。

## 二、用户最新截图输入

用户本轮给出的 9 张截图：

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-e9086e0e-3710-4b3c-8128-443b442ca310.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-5337de3e-7c25-4bf2-9186-180b51b5c3ce.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-8a45d67f-fb6d-4118-962e-36501d2c53ef.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-e0755e15-b5b4-46f2-99b3-3ccd09bbeefd.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-b703606c-03b1-41c6-b855-e76ddd23fd9d.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-4593ca7c-4ac1-4d04-a83c-ffc0778a3b3a.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-cc26b452-6567-451e-8dff-02e705ae4d1b.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-4c198be6-76c8-4a09-a554-f8d24832efbc.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-0b890405-6224-4971-baca-d39e3f237120.png
```

截图问题映射：

| 用户编号 | 页面 / 区域 | 问题 |
| --- | --- | --- |
| 1 | 收起侧边栏 | 收起 icon 应放到 logo 上方 |
| 2 | 收起侧边栏 | hover 到 icon 时显示小气泡说明 |
| 3 | 新建项目首页 composer | 取消上传图片后不应残留「参考图」区域 |
| 4 | 项目画布底部工具栏 | tooltip 默认不展示，只在 hover 停留后展示 |
| 5 | 画布选中图片 | 尺寸标签应实时显示缩放后的画布像素尺寸 |
| 6 | 无边画布背景 | 去掉浅色点阵背景 |
| 7 | 底部工具栏 | 新增抓手工具和画框工具，画框支持底色 |
| 8 | 选中图片浮层 | 去掉代表开发功能的 `</>` icon |
| 9 | 生成失败对话 | 失败时不显示灰色图片占位区域 |
| 10 | 画布点击行为 | 左键点击画布时底部工具栏不能隐藏 |
| 11 | 灵感采集侧边栏 | 灵感采集二级栏目 icon 统一文件夹 |
| 12 | 灵感采集更多菜单 | 菜单贴近 `...`，新增浏览器采集插件下载和图文步骤弹窗 |

## 三、必须参考的 Figma Source

Figma 文件：

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

本轮继续以这些节点为准：

| 目的 | Figma 节点 |
| --- | --- |
| 新建项目 / 生成首页 | `402:11528` |
| 画布工作区 / 未对话 | `402:10094` |
| 画布工作区 / 对话样式 | `402:12156` |
| 灵感采集 | `402:7767` |
| 侧边栏 | `402:7771`、`406:13761` |
| 底部浮动工具栏整体 | `406:13889` |
| 底部工具栏主体 | `406:13890` |
| 底部 tooltip / 功能介绍 | `406:13940` |
| 选择工具按钮 | `406:13919` |
| 记号工具按钮 | `406:13892` |
| 形状工具按钮 | `406:13916` |
| 画笔工具按钮 | `406:13895` |
| 文案工具按钮 | `406:13902` |
| 图片工具按钮 | `406:13908` |
| 图片选中状态、尺寸标记、图片顶部操作条 | 参考 `402:12156` 中对应选中图片状态 |

执行 Figma 对照时：

1. 对相关节点调用 `get_design_context`。
2. 对 `402:11528`、`402:12156`、`402:7767`、`406:13889` 调用 `get_screenshot` 做视觉对照。
3. Figma 返回的临时 asset URL 不能直接写进代码；需要转成项目内稳定 SVG/PNG 资产或 React SVG 组件。
4. 新增 icon 优先补在 `src/components/icons/figma/index.tsx`，组件名必须表达用途。

## 四、当前代码优先检查文件

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/app-shell/InspirationMoreMenu.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/components/canvas/CanvasSelectionSizeBadge.tsx
src/components/canvas/CanvasImageScreenOverlay.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/AttachmentStrip.tsx
src/components/generation/ComposerToolPanel.tsx
src/components/icons/figma/index.tsx
src/features/generation/types.ts
src/features/generation/canvas-instruction-context.ts
src/app/App.tsx
browser-extension/image2-capture
release/Image2-Chrome-Capture-Extension-v0.1.31-v1.4.5-lovart-pointer-fix.zip
```

当前已知代码问题点：

1. `CanvasBottomToolbar.tsx` 的 tooltip state 当前默认是 `{ label: "记号", left: 54 }`，导致项目画布一进入就显示 tooltip。
2. `CanvasSelectionSizeBadge.tsx` 当前优先显示 `assetWidth / assetHeight`，所以展示的是原图尺寸，不是用户拖拽缩放后的画布显示尺寸。
3. `CanvasViewport.tsx` 背景当前通过 `radial-gradient(...)` 画点阵，需要去掉。
4. `CanvasViewport.tsx` 当前 `toolbarDisabled = interactionViewState !== "idle" && interactionViewState !== "space-pan-ready"`，正常点击/拖拽中可能把底部工具栏隐藏。
5. `CanvasImageScreenOverlay.tsx` 当前存在 `Code2` 或等价 `</>` 开发 icon，需要删除。
6. `Sidebar.tsx` 当前收起时 logo 和收起按钮在同一横排，用户要求收起按钮在 logo 上方。
7. `Sidebar.tsx` 当前灵感采集二级 icon 部分使用 `FigmaLayersIcon` / `FigmaInspirationIcon`，用户要求二级栏目全部用文件夹 icon。
8. `InspirationMoreMenu.tsx` 当前菜单定位会使用 `rect.right + 12`，在灵感采集页里看起来离 `...` 太远。

## 五、问题 1：收起侧边栏时，收起 / 展开 icon 放在 logo 上方

### 当前问题

截图 1 左侧箭头指向收起侧边栏中的折叠 icon。当前收起状态下，折叠 icon 和 logo 基本在同一横排，位置不符合用户 Figma。

### 目标

侧边栏收起后只保留窄栏：

```text
顶部 Mac 红黄绿按钮
收起 / 展开 icon
Image2 圆形 logo
主功能 icon 列表
灵感采集 icon
废纸篓 icon
底部账号 icon
```

其中收起 / 展开 icon 要位于 logo 上方，视觉上靠近截图箭头所指位置，而不是放在 logo 右侧。

### 实现要求

1. 修改 `Sidebar.tsx` 中收起状态的 header 布局。
2. 收起状态下 header 使用竖向布局：

```tsx
sidebarCollapsed ? (
  <div className="flex flex-col items-center ...">
    <button aria-label="展开侧边栏">...</button>
    <FigmaBrandMarkIcon ... />
  </div>
) : (
  <div className="flex items-center justify-between ...">
    <FigmaImage2Logo variant="sidebar" />
    <button aria-label="收起侧边栏">...</button>
  </div>
)
```

3. 展开状态仍保持 logo 左侧、折叠 icon 右侧。
4. 收起状态不要显示 `image` 文字 logo，只显示圆形品牌 mark。
5. 收起按钮 hover / focus 状态仍要可见，不能被拖拽区域遮挡。
6. 如果有 `title`，避免和后续自定义 tooltip 重复；建议仅用 `aria-label`，自定义 tooltip 接管视觉说明。

### 验收

- 收起状态：折叠 icon 在 logo 上方。
- 点击折叠 icon 可以恢复展开，展开后仍能再收起。
- Mac 红黄绿按钮位置不变。
- 窄侧边栏整体宽度不被撑大。

## 六、问题 2：收起侧边栏 icon hover 展示小气泡说明

### 当前问题

收起侧边栏只显示 icon，用户不知道每个 icon 对应功能。

### 目标

鼠标 hover 到每个收起状态下的 icon 时，右侧出现小气泡说明，例如：

```text
新建项目
所有项目
生成记录
提示模板
灵感采集
项目废纸篓
账号与设置
展开侧边栏
```

### 实现要求

1. 优先在 `SidebarNavItem.tsx` 里支持 collapsed tooltip，避免每个入口重复写逻辑。
2. Tooltip 只在 `collapsed === true` 时展示。
3. Tooltip 延迟展示，建议 300-450ms，避免鼠标扫过时满屏闪烁。
4. Tooltip 位置：

```text
left = icon item right + 8px
垂直中心对齐当前 icon
z-index 高于侧边栏和内容区
```

5. Tooltip 样式参考底部工具栏小气泡：

```text
背景: #1E1E1E
文字: #FFFFFF
字号: 12px
圆角: 6px 左右
内边距: 6px 8px
带一个朝左的小三角或直接圆角气泡均可
```

6. 不要使用浏览器原生 `title`，否则会和自定义 tooltip 重复。
7. 需要覆盖：

```text
主导航项
灵感采集一级项
回收站项
账号与设置项
收起 / 展开按钮
```

8. tooltip 组件可以是 `SidebarCollapsedTooltip`，也可以复用已有小气泡组件，但不要引入新依赖。

### 验收

- 收起侧边栏中任意 icon hover 停留后出现说明。
- 鼠标移开 tooltip 消失。
- 展开侧边栏不显示这些 tooltip。
- tooltip 不遮挡点击，不影响路由切换。

## 七、问题 3：取消上传图片后，不要残留「参考图」区域

### 当前问题

截图 1 中间箭头指向 composer 下方的「参考图」区域。用户取消上传图片后，页面应该回到原始状态，但现在多出一块「参考图 / 已添加的参考图会显示在这里」区域。

### 目标

1. 用户点击上传图片。
2. 系统打开文件选择器。
3. 用户取消选择。
4. Composer 和首页应恢复到点击前状态，不展示参考图面板，也不展示空参考图占位。

### 重点检查

```text
src/components/generation/GenerationComposer.tsx
src/components/generation/AttachmentStrip.tsx
src/components/generation/ComposerToolPanel.tsx
src/app/App.tsx
```

### 实现要求

1. 不要在「打开文件选择器」时立即把 tool panel 切到 `reference`。
2. 只有真正添加了至少 1 个文件后，才允许展示参考图附件区或参考图 panel。
3. 如果文件选择返回空数组、`null`、用户取消、或拖拽内容无有效图片：

```text
attachments 保持原值
activeComposerTool 恢复到上一个状态，或清空
不显示 ComposerToolPanel 的 reference 空状态
```

4. 如果用户删除最后一个参考图：

```text
attachments.length === 0
隐藏 AttachmentStrip
隐藏参考图说明 panel
composer 回到纯输入状态
```

5. 如果当前有真实附件，再展示参考图缩略图，不展示「空参考图」大面板。
6. 不要删除后续真实上传、粘贴、拖拽图片的能力。

### 验收

- 点击上传后取消，首页不会多出「参考图」区域。
- 上传 1 张真实图片后，缩略图正常出现。
- 删除最后一张参考图后，页面恢复初始状态。
- 画布页右侧 composer 同样符合上述行为。

## 八、问题 4：项目画布底部工具提示默认不展示，只在 hover 延迟后展示

### 当前问题

截图 2 中底部工具提示「记号」在进入项目后默认展示。用户要求默认不展示，只有鼠标滑到对应功能区并停留一小段时间后才展示。

当前 `CanvasBottomToolbar.tsx` 里存在类似逻辑：

```tsx
const [visibleTooltip, setVisibleTooltip] = useState(...(() => ({
  label: "记号",
  left: 54
})));
```

### 目标

底部工具栏进入画布时安静展示，不自动冒出任何 tooltip。

### 实现要求

1. `visibleTooltip` 初始值必须是 `null`。
2. hover / focus 某个工具按钮或小三角后，延迟 350ms 左右展示 tooltip。
3. 鼠标移出、blur、点击按钮、切换菜单、切换工具时立即隐藏 tooltip。
4. 不要让 tooltip 被 toolbar 白底挡住，继续保留 v41 的层级修复：

```text
tooltip z-index > toolbar body z-index > canvas content
tooltip 不在 overflow-hidden 容器里
```

5. tooltip 文案沿用 Figma：

```text
选择
抓手
记号
画框
形状
画笔
文案
图片
```

6. 如果鼠标在工具栏上快速移动，不应该连续闪烁多个 tooltip。清理 `setTimeout`。

### 验收

- 进入项目画布后底部工具栏没有默认 tooltip。
- hover 到工具按钮停留后才出现 tooltip。
- tooltip 完整显示，不被遮挡。
- 点击画布或点击工具按钮后 tooltip 消失，但工具栏本身不消失。

## 九、问题 5：选中图片尺寸标签实时显示当前画布像素尺寸

### 当前问题

截图 3 箭头指向选中图片底部蓝色尺寸标签。用户要求：当用户把图片拉升、放大、缩小时，下面尺寸应实时展示当前显示像素尺寸，像 Figma 一样。

当前 `CanvasSelectionSizeBadge.tsx` 可能优先显示：

```tsx
const visibleWidth = Math.round(assetWidth ?? nodeWidth);
const visibleHeight = Math.round(assetHeight ?? nodeHeight);
```

这会让标签显示原始资产尺寸，而不是当前节点尺寸。

### 目标

尺寸标签永远显示当前画布中该图片节点的显示尺寸：

```text
Math.round(node.width) × Math.round(node.height)
```

如果用户拖拽 resize，标签在拖拽过程中实时更新。

### 实现要求

1. 修改 `CanvasSelectionSizeBadge.tsx`：

```tsx
const displayWidth = Math.round(nodeWidth);
const displayHeight = Math.round(nodeHeight);
```

2. 渲染文本使用 `displayWidth × displayHeight`，不要用 `assetWidth / assetHeight` 作为主展示。
3. `assetWidth / assetHeight` 可以保留在 `title` 或调试信息里，但不要影响主展示。
4. `CanvasImageScreenOverlay.tsx` 传参可以继续传 asset 尺寸，但 `CanvasSelectionSizeBadge` 内主展示必须以 node 尺寸为准。
5. resize 过程中如果使用临时 draft node，需要 badge 读取 draft 后的尺寸，而不是 resize 前的旧尺寸。
6. 保持蓝色 badge 与 Figma 一致：

```text
背景: #0D99FF 或 Figma 对应蓝色
文字: 白色
位置: 选区底部居中
```

### 验收

- 原图 1671×1647 被缩小到 500×493 时，badge 显示约 `500 × 493`。
- 拖拽 resize 过程中，数字实时变化。
- 松手后数字保持最终尺寸。
- 不影响图片生成上下文中对原图真实尺寸的读取。

## 十、问题 6：去掉无边画布背景浅色点点

### 当前问题

用户要求把项目中无边画布背景上的浅色点点去掉。当前 `CanvasViewport.tsx` 里用 `radial-gradient` 绘制点阵：

```tsx
backgroundImage:
  "radial-gradient(circle, rgba(24,24,27,0.06) 1px, transparent 1px)"
```

### 目标

画布背景为干净纯色，不再显示点阵。

### 实现要求

1. 删除或禁用 `CanvasViewport.tsx` 中点阵背景 overlay。
2. 同时清理不再使用的变量：

```text
GRID_SIZE
gridX
gridY
backgroundPosition
backgroundSize
```

如果 `GRID_SIZE` 仍被其他功能使用，则仅移除背景相关引用，不要误删。

3. 画布背景色保持 Figma 的浅灰 / 近白：

```text
#F7F7F7 / #F8F8F8 / Figma 实际色值
```

4. 不影响 pan、zoom、选择框、图片定位和拖拽。

### 验收

- 新建项目画布和已有项目画布都没有点阵。
- 缩放、拖拽画布时不会出现点阵残影。
- 右侧对话栏、侧边栏背景不受影响。

## 十一、问题 7A：底部选择工具菜单新增「抓手工具」

### 当前问题

用户要求底部第一个「选择功能展示栏」新增抓手工具。选择后变成画布抓手工具，功能和按住键盘空格键抓手拖动画布一样。

### 目标

底部工具栏第一个工具组支持：

```text
选择工具
抓手工具
```

选择抓手工具后：

1. 鼠标 cursor 变成 `grab`。
2. 按下鼠标左键拖动时 cursor 变成 `grabbing`。
3. 拖动行为是 pan canvas，不创建选框、不选择节点、不移动节点。
4. 松开鼠标后仍保持抓手工具，直到用户切回选择或其他工具。
5. 键盘 Space 抓手仍保留，并且可以临时覆盖当前工具。

### 类型修改

修改 `src/features/generation/types.ts`：

```ts
export type CanvasTool =
  | "select"
  | "hand"
  | "brush"
  | "text"
  | "marker"
  | "frame"
  | "shape";
```

如果先实现抓手、不实现画框，也必须预留 `"frame"`，因为本轮同时要求画框。

### UI 实现

1. 在 `CanvasBottomToolbar.tsx` 中第一个工具 slot 仍显示当前 active icon：

```text
activeTool === "select" => 选择箭头 icon
activeTool === "hand"   => 抓手 icon
```

2. 点击第一个主按钮：

```text
如果当前不是 select，则切回 select；
如果当前是 select，则保持 select；
```

3. 点击第一个小三角，展开一个小菜单：

```text
选择工具
抓手工具
```

4. 菜单样式参考 `CanvasShapeToolMenu.tsx`，不要做成浏览器原生 select。
5. 新增 icon：

```text
FigmaToolbarHandIcon
```

可以参考 Figma 或使用项目现有 icon 体系绘制，不能引入新包。

### 交互实现

在 `CanvasViewport.tsx` 中：

1. `activeTool === "hand"` 时，world pointer down 直接进入 pan interaction。
2. 复用 Space pan 的核心逻辑，避免复制两套 pan 算法。
3. cursor：

```text
hand idle: grab
hand dragging: grabbing
space-pan-ready: grab
panning: grabbing
```

4. 抓手模式下点击图片不选中图片，拖拽不移动图片。
5. Esc 可以回到 select，或者保持现有 Esc 行为但不能破坏 pan。

### 验收

- 从底部第一个菜单能选择抓手工具。
- 抓手工具下左键拖动画布，效果与按住 Space 拖动画布一致。
- 抓手工具下不会误创建选框或选中图片。
- 切回选择工具后原选择/拖拽节点能力恢复。

## 十二、问题 7B：底部记号菜单新增「画框工具」

### 当前问题

用户要求第二个「记号功能展示栏目」新增画框功能。画框像 Figma frame：把图片放进同一个画框中后，移动画框即可移动画框内所有图片；在画框中对图片添加修改备注，也应理解为修改画框中的图片信息。

### 产品目标

画框是画布上的一种容器节点，用于组织图片和上下文。它不是普通矩形装饰，也不是单纯的 shape。

基础能力：

1. 用户从底部记号菜单选择「画框」。
2. 在画布上拖拽创建一个画框。
3. 画框默认白色底色。
4. 图片位于画框区域内时，被视为属于该画框。
5. 移动画框时，画框内图片一起移动。
6. 选中画框时，出现颜色选择功能，可调整画框底色。
7. AI 读取上下文时，如果用户选中画框或在画框中发起生成，应能把画框里的图片、备注、标注理解为同一组上下文。

### 类型设计

修改 `src/features/generation/types.ts`，建议新增：

```ts
export type CanvasFrameNode = CanvasNodeBase & {
  type: "frame";
  name?: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  note?: string;
};
```

并更新 union：

```ts
export type CanvasNode =
  | CanvasFrameNode
  | CanvasImageNode
  | CanvasTextNode
  | CanvasShapeNode
  | CanvasBrushNode
  | CanvasMarkerNode;
```

同时扩展 `CanvasNodeBase`：

```ts
frameId?: string | null;
```

说明：

1. `frameId` 用在图片、文字、画笔、记号等子节点上，表示该节点属于哪个画框。
2. 不建议只在 frame 上维护 `childNodeIds`，否则拖拽、删除、复制时容易产生双向状态不一致。
3. 如果确实需要 `childNodeIds` 做性能缓存，也必须以 `node.frameId` 为事实来源。

新增 helper：

```ts
export function isCanvasFrameNode(node: CanvasNode): node is CanvasFrameNode {
  return node.type === "frame";
}
```

### 创建画框

在 `CanvasViewport.tsx` 中新增 frame draw interaction：

1. `activeTool === "frame"` 且用户在空白画布 pointer down。
2. 拖拽过程中显示 draft frame。
3. pointer up 后，如果宽高超过最小尺寸则创建 frame node。
4. 最小尺寸建议：

```text
width >= 80
height >= 80
```

5. 新 frame 默认值：

```ts
{
  type: "frame",
  fill: "#FFFFFF",
  stroke: "#D9D9D9",
  strokeWidth: 1,
  width,
  height,
  x,
  y,
  rotation: 0,
  locked: false
}
```

6. 创建后选中该 frame，并切回 `select` 或保持 `frame` 均可；优先参考 Figma。如果没有明确设计，建议创建后保持 frame 工具，方便连续创建。

### 渲染层级

画框必须在图片下面，像容器背景：

```text
frame fill / stroke
frame 内图片、文字、标注
选中态边框和控制点
```

实现时注意：

1. frame 节点渲染顺序应在普通图片节点之前，除非用户手动调整层级。
2. frame 的背景不能盖住图片。
3. frame 选中边框可以使用 Figma 蓝色，但不要影响图片选中边框。
4. frame 可以有名字/备注，但本轮不强制做文本标题 UI，除非 Figma 已有。

### 节点归属规则

需要定义稳定的 frame membership：

1. 图片拖进 frame 范围内并松手后，设置 `image.frameId = frame.id`。
2. 图片拖出 frame 范围并松手后，清空 `image.frameId`。
3. 判断是否在 frame 内：

```text
优先使用图片中心点是否在 frame bounds 内
或者图片与 frame 的交集面积超过图片面积 50%
```

推荐使用中心点，逻辑简单、接近 Figma 初始体验。

4. 新增节点如果创建在 frame bounds 内，也自动设置 `frameId`。
5. 删除 frame 时：

```text
默认只删除 frame，不删除里面图片
同时清空这些子节点 frameId
```

除非已有产品逻辑规定删除容器要删除子节点，本轮不要做破坏性删除。

### 移动画框

选中 frame 并拖拽移动时：

1. frame 自身移动。
2. 所有 `node.frameId === frame.id` 的子节点同步移动同样 delta。
3. 同步移动应包括：

```text
图片
文字
形状
画笔
记号
```

4. 历史记录中应作为一次操作记录，不要为每个子节点单独生成一条 history。
5. undo / redo 后 frame 和子节点位置一起恢复。

### 画框底色选择

用户要求：选中画框后，在截图 5 左边箭头所示位置增加颜色选择功能，用于调整画框底色，默认白色。

实现要求：

1. 只在选中 frame 时显示颜色选择入口。
2. 位置参考选中图片顶部操作条左侧箭头所指处，可在 frame 顶部浮层显示一个色块按钮。
3. 色块按钮打开颜色面板：

```text
默认白色 #FFFFFF
常用色板
自定义颜色 input type="color"
透明 / 无填充如不在 Figma 中出现，本轮不强制
```

4. 选择颜色后更新 `frame.fill`。
5. 更新应进入 history，支持 undo / redo。
6. 不要把颜色选择入口显示在普通图片选中态上。

### AI 上下文理解

修改 `src/features/generation/canvas-instruction-context.ts` 和相关调用：

1. 如果当前选中的是 frame，把 frame 内所有图片作为同一组上下文。
2. 如果用户在 frame 内添加备注、文字、箭头、记号，需要把这些标注和该 frame 内图片关联。
3. prompt 里要描述清楚：

```text
用户选中了一个画框，画框包含 N 张图片 / 标注 / 文字。用户的指令应优先理解为作用于这个画框内的图片集合。
```

4. 如果用户选中 frame 内某张图片，仍以选中图片为主，但可以补充 frame 内其他素材作为上下文。

### 工具栏入口

用户说「第二个记号功能展示栏目中新增画框功能」，所以不要放进形状工具菜单。

建议：

1. 第二个工具主按钮仍是「记号」。
2. 第二个小三角展开菜单：

```text
记号
画框
```

3. 当前 activeTool 为 `"frame"` 时，第二个工具组主 icon 可显示画框 icon，tooltip 显示「画框」。
4. 新增 icon：

```text
FigmaToolbarFrameIcon
```

### 验收

- 底部第二个工具菜单能选择「画框」。
- 拖拽可以创建白底画框。
- 图片拖进画框后，移动画框会带动图片移动。
- 图片拖出画框后，再移动画框不会带动该图片。
- 选中画框出现颜色选择入口，能改底色。
- undo / redo 对创建、移动、改色都有效。
- AI 对选中画框内的图片和备注有上下文理解。

## 十三、问题 8：去掉选中图片右侧 `</>` 开发 icon

### 当前问题

截图 5 右侧箭头指向图片选中态右上附近的 `</>` icon。用户明确要求去掉。

### 目标

选中图片时只保留 Figma 设计里的操作按钮和尺寸标签，不显示开发功能 icon。

### 实现要求

1. 修改 `CanvasImageScreenOverlay.tsx`。
2. 删除 `Code2` import 或任何 `</>` 开发图标 import。
3. 删除渲染 `</>` icon 的 `<div>`。
4. 删除对应变量：

```text
CODE_ICON_SIZE
codeIconTop
```

如果还有其他地方使用，先确认后再删。

5. 不要影响：

```text
图片顶部操作条
选中边框
resize handles
尺寸标签
```

### 验收

- 选中图片后不再出现 `</>`。
- 顶部图片操作条仍正常。
- 图片缩放、拖拽、尺寸 badge 正常。

## 十四、问题 9：生成失败时不显示灰色图片占位区域

### 当前问题

截图 6 中，生成失败记录下方显示一个大灰色图片占位区域，用户打叉要求去掉。

### 目标

生成失败时：

1. 只显示失败状态、失败文案、必要的错误提示。
2. 不显示灰色图片占位。
3. 不显示写着「生成失败」的大灰图。

### 重点检查

```text
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/app/App.tsx
```

如果失败占位来自进度组件，也检查：

```text
src/components/canvas/CanvasInlineAiTaskProgressOverlay.tsx
```

### 实现要求

1. 渲染对话记录时：

```tsx
if (record.status === "failed" && !record.resultImageUrl) {
  // render error text only
  // do not render image placeholder
}
```

2. 只有以下情况才显示图片区域：

```text
生成成功并有图片
生成中并有真实 preview / streaming preview
用户上传了参考图并需要展示参考缩略图
```

3. 失败记录可以保留：

```text
Image2 logo / AI 头像
标题「生成失败」
状态「失败 · 2s」
错误文案
用户 prompt 气泡
```

4. 不要把失败文案重复显示两遍。保留 Figma 风格的一处主文案即可。

### 验收

- 失败记录没有灰色大占位。
- 连续失败多条记录时，对话栏高度明显更紧凑。
- 成功记录图片仍正常展示。
- 生成中 preview 不受影响。

## 十五、问题 10：点击画布时底部功能悬浮栏必须一直存在

### 当前问题

截图 7 表示：在画布中点击鼠标左键时，下方功能悬浮栏会隐藏。用户要求它应该一直存在。

当前 `CanvasViewport.tsx` 可能有：

```tsx
const toolbarDisabled =
  interactionViewState !== "idle" && interactionViewState !== "space-pan-ready";

{!toolbarDisabled && !eraserActive && !expandActive ? (
  <CanvasBottomToolbar ... />
) : null}
```

这会导致只要进入某些 pointer interaction，toolbar 就被卸载。

### 目标

底部工具栏是画布固定悬浮控制，不应该因为普通左键点击、选择、拖拽空白、移动图片、框选而消失。

### 实现要求

1. 修改 toolbar 显示条件。
2. 普通 canvas interaction 不应隐藏 toolbar：

```text
idle
space-pan-ready
panning
marquee-selecting
dragging-node
resizing-node
drawing-shape
drawing-frame
```

这些状态下工具栏都应存在。

3. 只有真正会冲突的专用模式可以隐藏，例如：

```text
eraserActive
expandActive
全屏 modal / 裁剪 modal
```

如果无冲突，也可以在 eraser / expand 时保留，但不要影响现有功能。

4. 不要用卸载 toolbar 的方式关闭 tooltip。tooltip 自己管理显示隐藏。
5. `CanvasBottomToolbar` 的 `onPointerDown={(event) => event.stopPropagation()}` 继续保留，避免点击工具栏触发画布 pointer down。

### 验收

- 左键点击空白画布，工具栏不隐藏。
- 左键拖动画布中的图片，工具栏不隐藏。
- 框选、resize 时工具栏不闪烁。
- 工具栏不会挡住 resize handle 的基础操作；如果挡住，确认 z-index 和位置。

## 十六、问题 11：灵感采集二级栏目 icon 全部使用文件夹 icon

### 当前问题

截图 8 中，灵感采集下方二级栏目有不同 icon，例如图层 icon、灯泡 icon。用户要求所有二级栏目都以文件夹 icon 展示。

### 目标

灵感采集展开后：

```text
总采集
品牌设计
视觉素材
UI 灵感
```

这些二级栏目左侧全部使用相同文件夹 icon。

### 实现要求

1. 修改 `Sidebar.tsx` 中 folders map。
2. 移除基于 folder id 的特殊 icon 分支：

```tsx
const icon = FigmaFolderIcon;
```

3. 只影响灵感采集二级栏目。
4. 一级「灵感采集」仍使用 Figma 的灵感采集 icon，不要改成文件夹。
5. 回收站二级栏目不受本条影响。

### 验收

- 灵感采集所有二级栏目 icon 都是文件夹。
- 当前选中项高亮背景、数字、拖拽投放能力不变。
- 一级灵感采集 icon 仍保留。

## 十七、问题 12A：灵感采集 `...` 菜单贴近按钮

### 当前问题

截图 9 中，灵感采集点击 `...` 后的小弹窗离 `...` 太远。

当前 `InspirationMoreMenu.tsx` 使用：

```tsx
const nextLeft =
  rect.right + 12 + width <= window.innerWidth
    ? rect.right + 12
    : Math.max(8, rect.left - width - 12);
```

在侧边栏内，这会把菜单推到内容区较远的位置。

### 目标

菜单应贴近 `...`：

```text
水平：菜单右上或左上与 ... 按钮靠近，间距 6-8px
垂直：菜单顶部接近 ... 按钮顶部或底部，参考 Figma
```

### 实现要求

1. 修改 `InspirationMoreMenu.tsx` 定位策略。
2. 推荐侧边栏内定位：

```tsx
const width = 220; // 新增下载插件后可能变宽
const gap = 8;
const nextLeft = clamp(rect.right - width, 8, window.innerWidth - width - 8);
const nextTop = clamp(rect.bottom + gap, 8, window.innerHeight - height - 8);
```

如果 Figma 菜单是在 `...` 右侧，则使用：

```tsx
const nextLeft = clamp(rect.left - width + rect.width, 8, ...)
```

核心原则：菜单要靠近 `...`，不要漂到瀑布流中央。

3. 菜单高度要根据实际 item 数量更新，不要继续写死 `132`。
4. 新增下载插件 item 后，菜单需要能完整显示。
5. 点击菜单内部不关闭；点击外部关闭。

### 验收

- 点击灵感采集 `...` 后，菜单紧贴该按钮。
- 窗口缩小时菜单不会溢出屏幕。
- 菜单项 hover、click、outside close 正常。

## 十八、问题 12B：新增浏览器采集插件下载功能

### 产品目标

在灵感采集 `...` 菜单中新增「下载浏览器采集插件」。这是之前开发的浏览器抓取图片插件，用户下载后可以拖进浏览器使用。下载完成后弹出一个带图文步骤的使用说明弹窗。

### 已有资源

仓库中已有插件目录和 release 包：

```text
browser-extension/image2-capture/
browser-extension/image2-capture/dist/
browser-extension/image2-capture/manifest.json
browser-extension/image2-capture/scripts/build-extension.mjs
release/Image2-Chrome-Capture-Extension-v0.1.31-v1.4.5-lovart-pointer-fix.zip
```

优先复用最新稳定 zip：

```text
release/Image2-Chrome-Capture-Extension-v0.1.31-v1.4.5-lovart-pointer-fix.zip
```

如果要重新打包，使用已有脚本，不要手写 zip 逻辑。

### 菜单项

在 `InspirationMoreMenu.tsx` 中新增：

```text
下载浏览器采集插件
```

建议顺序：

```text
导入本地文件夹
扫描重复文件
导入文档
下载浏览器采集插件
```

icon 可新增或使用现有 lucide / Figma icon：

```text
FigmaBrowserPluginIcon / Download icon
```

如果当前菜单已使用 lucide，保持一致即可，但不要为了一个 icon 新增依赖。

### 下载实现方案

因为这是 Tauri 桌面应用，推荐实现一个 Tauri command 或前端封装：

```text
exportBrowserCaptureExtension()
```

行为：

1. 找到应用内置资源或项目 release 中的插件 zip。
2. 复制到用户 Downloads，或弹出 save dialog 让用户选择保存位置。
3. 返回保存路径。
4. 如果复制失败，显示用户可理解的错误。

如果项目当前没有把 `release/*.zip` 打入应用包：

1. 开发环境可直接从 `release/...zip` 复制。
2. 生产环境需要将插件 zip 放入 Tauri resource / sidecar resource。
3. 文档或代码注释中明确资源路径，避免打包后找不到。

不要让 React 前端直接假设可以用 Node fs 读写文件。文件复制必须走 Tauri API / command 边界。

### 下载状态

需要有清晰状态：

```text
idle
exporting
success
error
```

UI 行为：

1. 点击菜单项后关闭菜单或保持菜单都可以，建议关闭菜单。
2. 导出中可显示 toast：「正在准备浏览器采集插件...」
3. 成功后显示 toast：「插件已保存到 Downloads」或具体文件名。
4. 成功后立即打开使用说明弹窗。
5. 失败后显示 toast：「插件下载失败，请稍后重试」并记录 console error。

### 图文步骤弹窗

下载成功后弹窗展示操作步骤，步骤需要配图说明。

新增组件建议：

```text
src/components/app-shell/BrowserPluginInstallGuideDialog.tsx
```

弹窗内容建议：

```text
标题：安装浏览器采集插件
副标题：插件已下载，请按步骤拖入浏览器扩展页使用。

步骤 1：解压插件包
说明：在下载目录找到 Image2-Chrome-Capture-Extension...zip，双击或右键解压。
图片：展示 zip 文件和解压后的文件夹。

步骤 2：打开浏览器扩展页
说明：在 Chrome 或 Edge 地址栏输入 chrome://extensions 或 edge://extensions。
图片：展示扩展管理页面入口。

步骤 3：开启开发者模式
说明：打开右上角「开发者模式」开关。
图片：展示开发者模式开关位置。

步骤 4：拖入或加载已解压插件
说明：将解压后的插件文件夹拖入扩展页，或点击「加载已解压的扩展程序」选择该文件夹。
图片：展示拖入/选择文件夹。

步骤 5：开始采集图片
说明：打开网页后使用 Image2 插件采集图片，素材会进入 Image2 灵感采集。
图片：展示浏览器插件按钮与采集结果。
```

图片要求：

1. 不允许使用坏链或外部临时 URL。
2. 可以新增本地静态图：

```text
src/assets/plugin-guide/step-1.png
src/assets/plugin-guide/step-2.png
src/assets/plugin-guide/step-3.png
src/assets/plugin-guide/step-4.png
src/assets/plugin-guide/step-5.png
```

3. 如果没有真实截图，先用项目风格的简洁示意图生成或绘制，但必须能在应用中正常显示。
4. 弹窗中的图片要有固定宽高 / aspect-ratio，避免布局跳动。

### 弹窗交互

1. 弹窗可关闭。
2. 弹窗内提供：

```text
打开下载位置
我知道了
重新下载
```

3. 「打开下载位置」通过 Tauri shell/open path 实现。
4. 「重新下载」再次调用 export command。
5. 弹窗不应阻塞应用其他状态；关闭后用户能继续浏览灵感采集。

### 验收

- 灵感采集 `...` 菜单中出现「下载浏览器采集插件」。
- 点击后可以得到插件 zip 或保存到用户选择路径。
- 成功后弹出图文安装步骤弹窗。
- 弹窗图片全部正常显示。
- 打包后的 app 也能找到插件 zip，不只开发环境可用。

## 十九、数据与历史记录注意事项

本轮有功能性变更，必须注意数据兼容：

1. 旧画布文档没有 `frameId`，读取时应兼容 undefined。
2. 旧画布文档没有 `type: "frame"`，新增 union 不应破坏旧节点渲染。
3. 旧 history 记录 replay 时，不能因为新增 tool 类型报错。
4. `CanvasDocument` 序列化 / 反序列化如果有 schema 校验，需要加入 frame node。
5. 如果有复制 / 粘贴画布节点逻辑，复制 frame 时要处理子节点：
   - 只复制选中 frame：可以只复制 frame 外壳。
   - 同时选中 frame 和内部图片：复制时保持新的 frameId 映射。
6. 如果有删除选中节点逻辑，删除 frame 不应误删内部图片，除非用户同时选中内部图片。

## 二十、建议执行顺序

按以下顺序实现，降低互相影响：

1. 修 UI 低风险项：
   - 收起侧边栏 collapse icon 位置。
   - 收起侧边栏 hover tooltip。
   - 灵感采集二级 icon 全部文件夹。
   - 灵感菜单贴近 `...`。
2. 修画布现有问题：
   - 底部 toolbar tooltip 默认不展示。
   - 点击画布时 toolbar 不隐藏。
   - 去掉画布点阵背景。
   - 尺寸 badge 改为实时显示 node 尺寸。
   - 删除 `</>` 开发 icon。
   - 失败对话去掉灰色占位。
3. 修 composer 上传取消状态。
4. 新增抓手工具：
   - 类型。
   - 工具栏菜单。
   - pan interaction。
5. 新增画框工具：
   - 类型。
   - 创建 / 渲染 / 选中。
   - membership。
   - 移动画框带动子节点。
   - 底色选择。
   - AI 上下文。
6. 新增浏览器采集插件下载：
   - Tauri command / wrapper。
   - 菜单项。
   - 下载状态。
   - 图文步骤弹窗。
   - 打包资源确认。

## 二十一、验证清单

### 静态检查

先看 `package.json`，使用项目已有脚本。通常至少运行：

```bash
npm run typecheck
npm run lint
```

如果本轮改到 Tauri command 或资源打包，再运行可行的构建检查：

```bash
npm run build
```

不要凭空编造不存在的脚本。

### 手动视觉验证

启动开发应用后检查：

1. 新建项目首页：
   - 收起侧边栏 icon 在 logo 上方。
   - 收起状态 hover icon 有 tooltip。
   - 点击上传图片后取消，不出现参考图空面板。
2. 画布工作区：
   - 背景没有点阵。
   - 底部工具栏进入页面默认没有 tooltip。
   - hover 停留后 tooltip 出现。
   - 左键点击画布，工具栏不隐藏。
   - 选中图片没有 `</>` icon。
   - resize 图片，尺寸 badge 实时变化。
   - 失败生成记录没有灰色占位。
3. 抓手工具：
   - 选择抓手后左键拖动画布。
   - Space 抓手仍可用。
4. 画框工具：
   - 创建画框。
   - 图片拖入画框。
   - 移动画框带动图片。
   - 改画框底色。
5. 灵感采集：
   - 二级栏目全部文件夹 icon。
   - `...` 菜单靠近按钮。
   - 插件下载成功。
   - 安装说明弹窗图文正常。

### 回归风险

重点防止以下回退：

1. 不要让底部工具栏的小三角变成模型选择大箭头。
2. 不要让模型选择器显示纯数字，仍要显示选中模型名称和下拉箭头。
3. 不要让标题编辑重新依赖单独 edit icon，标题点击即可编辑。
4. 不要把历史弹窗移回右侧旧位置。
5. 不要恢复画布点阵背景。
6. 不要让失败对话重复显示多个失败文案。
7. 不要让侧边栏收起后没有可访问的 tooltip。

## 二十二、最终交付说明

实现完成后，在回复用户时说明：

1. 改了哪些文件。
2. 哪些问题已经对应解决。
3. 跑了哪些检查。
4. 如果插件 zip 的生产打包资源路径还需要用户确认，必须明确写出。

不要只说“已优化”。必须按用户 12 个问题逐项对照说明完成情况。
