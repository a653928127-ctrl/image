# Image2 画布对话样式继续校准开发文档 v40

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮是 Figma UI refresh 后的精准修正，不是重做页面。目标是把无边画布页的底部工具栏箭头、顶部历史/标题交互、右侧生成对话 metadata、AI 对话头像继续对齐 Figma。

## 一、背景与输入

本轮接在以下文档之后：

```text
docs/image2-figma-ui-refresh-codex-brief-v36.md
docs/image2-figma-icon-canvas-toolbar-correction-codex-brief-v37.md
docs/image2-remaining-figma-icons-codex-brief-v38.md
docs/image2-shell-composer-model-adjustment-codex-brief-v39.md
```

用户最新标注截图：

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-7f714bf2-d1f2-4588-8379-1082d51e34ae.png
```

截图中的红色标记对应本文档的四个问题：

1. 底部工具栏每个工具旁的小三角箭头不能复用模型选择的大下拉箭头。
2. 顶部历史记录入口应移动到标题旁的 icon 上；标题点击即可改名，不再需要单独改名 icon。
3. 右侧生成对话中，生成时间要紧跟在模型名称后面；模型前 logo 应为 Figma 的绿色五角星；模型名称和时间颜色要有区别。
4. 右侧 AI 消息的 logo 要移动到消息左侧头像位置，用 Figma 的 image2 黑色圆形 logo 替换当前红色错误 icon 位置，使其像 AI 在与用户对话。

## 二、必须读取的 Figma Source

Figma 文件：

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

本轮主要以「画布工作区 / 对话样式」为准：

| 目的 | Figma 节点 |
| --- | --- |
| 画布工作区 / 对话样式总画布 | `402:12156` |
| 顶部标题区 | `406:13877` |
| 底部浮动工具栏 | `406:13889` |
| 底部工具栏主体 | `406:13890` |
| 底部小三角箭头按钮示例 | `406:13922` |
| 右侧生成对话列表中 AI 消息 | `406:13958` |
| AI 消息顶部模型绿色五角星 | `402:12228` |
| AI 消息底部/头像 image2 黑色圆形 logo | `402:12213` |
| 右侧输入框模型选择器 | `406:13997` |
| 输入框模型下拉箭头 | `406:14024` |

执行时必须按 Figma skill 流程：

1. 对上表中的相关节点调用 `get_design_context`。
2. 至少对 `402:12156`、`406:13889`、`406:13958` 调用 `get_screenshot` 做视觉对照。
3. 如果 Figma 返回的是临时 asset URL，不要把 URL 直接写进代码；需要落为项目内稳定 SVG/PNG 资产或 React SVG 组件。
4. 不要新增图标包。继续使用 `src/components/icons/figma/index.tsx` 里的项目自有 Figma 图标体系。

## 三、当前代码中优先检查的文件

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasProjectTitleEditor.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/ModelPicker.tsx
src/components/icons/figma/index.tsx
src/features/generation/types.ts
```

不要大范围重构。优先沿用现有组件、状态和 props，把视觉与交互位置修正到 Figma。

## 四、问题 1：底部工具栏小三角箭头必须独立于模型选择箭头

### 当前问题

截图标记 `1` 指向底部浮动工具栏中每个工具旁边的下拉箭头。

当前实现看起来复用了模型选择器的大下拉箭头，导致底部工具栏里的箭头过大、形态不对。用户明确说明：这两个箭头不是同一个。

### Figma 目标

底部工具栏：

```text
406:13889  Container, 底部浮动工具栏
406:13890  Group 16, 工具栏主体
406:13922  Button - 展开形状菜单
406:13925  Button - 展开形状菜单
406:13928  Button - 展开形状菜单
406:13931  Button - 展开形状菜单
406:13934  Button - 展开形状菜单
406:13937  Button - 展开形状菜单
```

模型选择器：

```text
406:13997  右侧输入框
406:14022  模型选择按钮
406:14024  模型选择下拉箭头 Vector
```

### 必须实现

1. 在 `src/components/icons/figma/index.tsx` 中新增或修正一个专用于底部工具栏的图标，例如：

```text
FigmaToolbarTinyChevronIcon
```

2. 这个小三角只用于 `CanvasBottomToolbar` 的工具菜单按钮。
3. `ModelPicker` 和 composer 中的模型选择继续使用模型选择器自己的大箭头，不要被本轮小三角影响。
4. 底部工具栏菜单按钮仍保持 Figma 尺寸：

```text
button area: 14px x 32px
glyph: 居中显示的小三角/小 v，视觉上明显小于模型选择箭头
color: #1A1A1A
```

5. 不要用 CSS scale 硬缩模型箭头来冒充小三角。应按 Figma 单独做一个小图标组件或稳定 SVG 资产。

### 验收

- 底部工具栏的小三角箭头视觉尺寸和 Figma 一致，比模型选择器箭头小。
- 选择模型处仍使用较大的模型下拉箭头。
- 两处箭头组件命名和使用位置清晰，不再共用一个含糊的 `ChevronDown`。
- 工具栏 tooltip、active 状态、形状菜单展开逻辑不受影响。

## 五、问题 2：历史记录入口移到标题旁 icon，标题点击直接改名

### 当前问题

截图标记 `2` 指向画布顶部标题旁的 icon。用户说明：

- 这个位置应该是「历史记录」功能入口。
- 右侧原本的「历史」入口需要移到这里。
- 更改标题只要点击标题文字即可，不需要特意点击单独的编辑 icon。

当前代码里需要重点检查：

```text
CanvasWorkspacePage.tsx
CanvasProjectTitleEditor.tsx
```

现状可能存在两个冲突：

- 右上角仍有 `历史` 文案按钮。
- `CanvasProjectTitleEditor` 里可能把标题、分隔线和某个 icon 包成一个按钮，导致点击 icon 也触发改名。

### Figma 目标

顶部标题区参考：

```text
406:13877  Container
406:13878  Button, 标题右侧 icon
406:13882  Back circle
406:13883  Back arrow
406:13886  Project title
406:13887  Divider
```

样式参考：

```text
项目标题: PingFang SC Semibold, 14px, line-height 24px, color #09090B
分隔线: 1px x 10px, color #D9D9D9
标题右侧 icon: 16px x 16px, color #8E8E90
```

### 必须实现

1. 顶部右侧原来的「历史」文案按钮不再作为主要入口；不要同时保留两个历史入口。
2. 历史入口移动到标题旁边、分隔线右侧的 icon。
3. 点击标题文字本身进入重命名状态。
4. 点击历史 icon 打开/关闭 `CanvasHistoryPanel`。
5. 标题点击和历史 icon 点击必须是两个独立 hit target，不能互相触发。
6. 历史面板原有能力必须保留：

```text
打开/关闭历史面板
点击外部关闭
Escape 关闭
点击历史步骤跳转
跳转后关闭面板
```

7. 顶部自动保存状态仍保留在右上角，但不要再和历史入口混在同一个按钮组里。

### 推荐组件拆分

可以把 `CanvasProjectTitleEditor` 改成只负责标题文字编辑：

```tsx
<CanvasProjectTitleEditor
  name={document.name}
  onRename={...}
/>
```

然后在 `CanvasWorkspacePage` 中组合：

```tsx
<div className="...top-title-cluster...">
  <BackButton />
  <CanvasProjectTitleEditor ... />
  <Divider />
  <HistoryIconButton ... />
</div>
```

这样标题改名和历史入口的交互边界最清楚。

### 验收

- 点击标题文字：进入改名输入框。
- 点击标题旁历史 icon：打开历史面板，不进入改名。
- 再点历史 icon：关闭历史面板。
- 点击画布空白、右侧对话栏、侧边栏：历史面板关闭。
- 顶部右侧不再出现多余的 `历史` 文案按钮。
- 自动保存状态仍显示为 Figma 风格的绿色点 + `已保存`。

## 六、问题 3：右侧生成对话 metadata 按 Figma 排列与配色

### 当前问题

截图标记 `3` 指向右侧生成对话里的模型名称和生成时间。

当前 UI 里时间被放到了最右侧或距离模型较远，模型前 logo 也不对。用户要求：

- 生成时间要和 Figma 一样紧跟在模型名称后面。
- 模型前面的 logo 应该是 Figma 的绿色五角星。
- 模型名称和时间需要有颜色区别，按 Figma 来。

### Figma 目标

参考节点：

```text
406:13958  AI 消息容器
402:12227  GPT Image2 Medium
402:12228  Image 15 1, 绿色五角星
402:12229  2026 , 06 , 12
```

Figma 样式：

```text
绿色五角星: 18px x 18px
模型名称: San Francisco Text Medium, 14px, color #8E8E90
日期时间: San Francisco Text Regular, 14px, color #B2B2B1
排列: [绿色五角星] [模型名称] [日期/时间]，三者在同一行，从左向右紧贴排列
```

### 必须实现

1. 在 `CanvasGenerationConversationList.tsx` 中调整 AI 消息 metadata 行。
2. metadata 行左侧应为一个连续 inline cluster：

```text
[绿色五角星 icon] [模型名称] [生成时间]
```

3. 生成时间不要再放在整行最右侧。
4. 不要把时间塞进 footer。顶部 metadata 的时间应跟在模型名后面。
5. 模型名称与时间必须有明显颜色区别：

```text
model name: #8E8E90
time/date: #B2B2B1
```

6. 字体：

```text
model name: San Francisco Text / font-latin
time/date: San Francisco Text / font-latin
```

7. 绿色五角星必须按 Figma 资产或本地 SVG 实现。可以新增：

```text
FigmaModelStarIcon
```

不要复用画布形状工具里的空心 `FigmaStarIcon`。那个是形状工具，不是模型品牌 logo。

### 时间格式

Figma 示例是：

```text
2026 , 06 , 12
```

如果当前业务希望显示完整日期，按 Figma 使用空格逗号格式。若需要继续显示相对耗时，保留在底部状态行，例如：

```text
努力生成中...        54s / 2分钟
失败                3s
```

但顶部 metadata 日期必须紧跟模型名。

### 验收

- AI 消息顶部行视觉为：绿色五角星、模型名、日期，紧凑排列。
- 模型名和日期颜色不同。
- 不再出现模型名左侧的黑色 image2 圆形 logo。
- 不再出现日期孤立在消息右侧的布局。
- running、success、failed 三种状态都使用同一 metadata 行。

## 七、问题 4：AI 消息头像位置使用 image2 黑色圆形 logo

### 当前问题

截图标记 `4` 指向右侧生成对话里某条 AI 消息左侧位置。用户要求：

- 把 image2 logo 移动到箭头指向的位置。
- 当前红色 `X` 错误 icon 的位置不应该是红色错误 icon。
- 应改成 logo，就像 AI 在和用户对话一样。

### Figma 目标

参考节点：

```text
406:13958  AI 消息容器
402:12213  Group 46, image2 黑色圆形 logo / AI avatar
```

Figma 里 AI 消息底部状态行左侧有一个 24px 的黑色圆形 image2 品牌头像，后面跟状态文案：

```text
[image2 black round logo] 努力生成中...        54s / 2分钟
```

### 必须实现

1. AI 消息的“角色头像”应使用 Figma 的 image2 黑色圆形 logo。
2. 这个 logo 放在 AI 回复内容左侧/状态行左侧的位置，模拟 AI 与用户对话。
3. 红色错误 icon 不要占据头像位置。
4. 失败状态的错误提示仍然要保留，但错误图标只能作为错误提示辅助图标或状态标识，不要替代 AI 头像。
5. 推荐新增或复用本地图标组件：

```text
FigmaImage2AssistantAvatarIcon
```

6. 头像尺寸参考 Figma：

```text
24px x 24px
```

7. 如果当前 footer 同时承担状态展示，建议结构为：

```text
<div className="message-footer">
  <span className="left-status">
    <FigmaImage2AssistantAvatarIcon />
    <span>{statusLabel}</span>
  </span>
  <span>{duration}</span>
</div>
```

8. 失败状态可在下方红色错误框中展示具体错误文案：

```text
AI 图片处理结果无效，请稍后重试。
```

但不要在头像位置放红色 X。

### 验收

- 每条 AI 回复左侧/状态行左侧都有 image2 黑色圆形 logo。
- 失败状态也显示 AI logo，而不是红色 X 头像。
- 红色错误信息框仍保留，能表达失败原因。
- 整体视觉像用户与 image2 AI 的对话，不像系统报错列表。

## 八、图标资产要求

本轮至少要区分四类图标，不要混用：

| 用途 | 推荐组件名 | 来源节点 | 说明 |
| --- | --- | --- | --- |
| 底部工具栏小三角 | `FigmaToolbarTinyChevronIcon` | `406:13922` | 小，工具菜单专用 |
| 模型选择下拉箭头 | `FigmaChevronDownIcon` 或更明确的模型箭头 | `406:14024` | 选择模型使用，尺寸较大 |
| 模型前绿色五角星 | `FigmaModelStarIcon` | `402:12228` | 18px，绿色填充/黑色描边 |
| AI 对话头像 | `FigmaImage2AssistantAvatarIcon` | `402:12213` | 24px，黑色圆形 image2 mark |

注意：

- 不要用 lucide icon 替代这些 Figma 特定图标。
- 不要把 Figma 临时 URL 写入代码。
- 不要使用截图裁切作为长期图标，优先 SVG/React SVG。
- 如果无法精确手写 SVG，先通过 Figma MCP 下载资产落到 `src/assets/figma/`，再由 `src/components/icons/figma/index.tsx` 包装。

## 九、实现顺序建议

1. 读取 Figma 节点和截图，确认本轮四处目标视觉。
2. 先补齐本地图标组件：工具栏小三角、模型绿色五角星、AI 头像。
3. 修改 `CanvasBottomToolbar`，把工具栏小三角替换为独立组件。
4. 修改 `CanvasProjectTitleEditor` 和 `CanvasWorkspacePage`，拆开标题编辑与历史 icon 入口。
5. 修改 `CanvasGenerationConversationList`，调整 metadata 行和 AI 头像/状态行。
6. 回归 `GenerationComposer` / `ModelPicker`，确认模型选择箭头没有被工具栏小三角影响。
7. 本地启动应用，打开画布对话样式场景，对照用户截图和 Figma 截图验收。

## 十、不可破坏的已有能力

- 侧边栏、首页、灵感采集的 v36-v39 调整不要回退。
- 画布拖拽、缩放、选择、底部工具栏切换、形状菜单仍可用。
- 历史记录面板仍能打开、关闭、点击步骤回退。
- 标题改名仍能保存到项目。
- 右侧生成对话仍按项目记录滚动到底部。
- 生成失败、生成中、生成成功都要正常展示。
- Composer 的上传图片、思考模式、模型选择、提交/停止生成仍可用。

## 十一、验证要求

先检查 `package.json`，使用项目现有包管理器。当前项目通常使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉验证：

1. 启动本地应用：

```bash
npm run dev
```

必要时启动 Tauri：

```bash
npm run tauri:dev
```

2. 打开一个有对话记录的画布项目。
3. 对照用户截图检查四个红色标记：

```text
1. 底部工具栏小三角是小三角，不是模型大箭头。
2. 顶部历史入口在标题旁 icon，标题点击编辑，右上不再有重复历史文案入口。
3. 右侧 AI 消息 metadata 是绿色五角星 + 模型名 + 时间，时间紧跟模型后面。
4. AI 回复头像位置是 image2 黑色圆形 logo，不是红色 X。
```

4. 对照 Figma 节点截图：

```text
402:12156
406:13877
406:13889
406:13958
```

## 十二、完成后给用户的汇报格式

完成后简短说明：

```text
已完成 v40 画布对话样式校准：
- 底部工具栏小三角已与模型选择箭头拆分；
- 历史入口已移动到标题旁 icon，标题点击直接改名；
- 右侧生成对话 metadata 已改为绿色五角星 + 模型名 + 时间；
- AI 回复头像已改为 image2 黑色圆形 logo；
- 已运行 npm run typecheck / npm run lint / npm run build。
```

如果某项测试无法运行，必须说明具体失败原因和已做的替代验证。
