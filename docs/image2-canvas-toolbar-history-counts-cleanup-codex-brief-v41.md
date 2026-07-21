# Image2 画布工具栏、历史弹窗、灵感计数与错误重复清理开发文档 v41

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮是 Figma UI refresh 后的继续修正，目标是一次性修掉用户最新截图中仍不符合 Figma 和产品逻辑的 4 个问题。

## 一、背景与输入

本轮接在以下文档之后：

```text
docs/image2-figma-ui-refresh-codex-brief-v36.md
docs/image2-figma-icon-canvas-toolbar-correction-codex-brief-v37.md
docs/image2-remaining-figma-icons-codex-brief-v38.md
docs/image2-shell-composer-model-adjustment-codex-brief-v39.md
docs/image2-canvas-conversation-figma-corrections-codex-brief-v40.md
```

用户最新标注截图：

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-9c60b9d4-20bc-4b03-8bfd-09ecf693eb8a.png
```

截图标记对应本文四个问题：

1. 底部工具栏功能解释 tooltip 层级错误，背景被挡住；「记号」「形状」等工具 icon 仍未替换成 Figma 图标。
2. 点击标题旁历史记录 icon 后，小弹窗仍在旧位置，应该出现在历史 icon 下方。
3. 侧边栏「总采集」和各文件夹数量不对，必须从真实灵感素材数据动态计算。
4. 右侧生成对话中圈出的重复失败元素都去掉，避免同一失败信息重复显示。

## 二、必须读取的 Figma Source

Figma 文件：

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

本轮涉及的 Figma 节点：

| 目的 | Figma 节点 |
| --- | --- |
| 画布工作区 / 对话样式总画布 | `402:12156` |
| 顶部标题与历史 icon 区 | `406:13877` |
| 标题旁历史 icon 按钮 | `406:13878` |
| 底部浮动工具栏整体 | `406:13889` |
| 底部工具栏主体 | `406:13890` |
| 底部 tooltip / 功能介绍 | `406:13940` |
| tooltip 背景 Union | `406:13941` |
| tooltip 文案 | `406:13944` |
| 选择工具按钮 | `406:13919` |
| 记号工具按钮 | `406:13892` |
| 形状工具按钮 | `406:13916` |
| 画笔工具按钮 | `406:13895` |
| 文案工具按钮 | `406:13902` |
| 图片工具按钮 | `406:13908` |
| 灵感采集页面 | `402:7767` |
| 灵感采集侧边栏 | `402:7771` |

执行时必须按 Figma skill 流程：

1. 对相关节点调用 `get_design_context`。
2. 对 `406:13889`、`406:13940`、`406:13877`、`402:7767` 调用 `get_screenshot` 做视觉对照。
3. Figma 返回的临时 asset URL 不能直接写进代码；需要做成项目内稳定 SVG/PNG 资产或 React SVG 组件。
4. 不要新增图标包。继续使用 `src/components/icons/figma/index.tsx` 的项目自有 Figma 图标体系。

## 三、当前代码优先检查文件

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/inspiration/inspiration-utils.ts
src/app/App.tsx
src/components/icons/figma/index.tsx
src/features/inspiration/types.ts
```

不要重做整体布局。只修本轮四个明确问题，并确保不回退 v36-v40 已完成的 UI 调整。

## 四、问题 1：底部 tooltip 层级与工具 icon 替换

### 当前问题

截图标记 `1` 指向底部工具栏：

- 「记号」功能解释 tooltip 的黑色背景被挡住了一块，说明 tooltip 和工具栏主体层级/裁切关系不对。
- 记号功能、形状功能 icon 仍不像 Figma，尤其形状工具不能继续复用记号或通用方形占位 icon。

当前代码重点检查：

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/icons/figma/index.tsx
```

### Figma 目标

底部工具栏在 Figma 中是分层的：

```text
406:13889  Container, 整体
406:13890  Group 16, 工具栏主体，位于 y=861，高 48
406:13940  功能介绍 tooltip，位于 y=835，高约 29.445
406:13941  tooltip 背景 Union
406:13944  tooltip 文案「记号」
```

这意味着 tooltip 是工具栏主体的上一层，不应该被 toolbar 背景、按钮 hover 背景或 wrapper 裁切。

工具按钮映射：

```text
406:13919  选择工具
406:13892  记号工具
406:13916  形状工具
406:13895  画笔工具
406:13902  文案工具
406:13908  图片工具
```

### 必须实现

1. Tooltip 渲染层级必须高于工具栏主体：

```text
tooltip z-index > toolbar body z-index > canvas content
```

2. Tooltip 不允许放在有 `overflow-hidden`、固定高度裁切、或可能被按钮 hover 背景覆盖的容器里。
3. 如果当前 `CanvasBottomToolbar` 用一个 `relative h-[74px]` 容器同时包 toolbar 和 tooltip，必须确认 tooltip 的 wrapper 没有被裁切；必要时将 tooltip 单独绝对定位到 toolbar body 的兄弟层。
4. Tooltip 背景使用 Figma 的 Union 形状或等效 CSS 形状：

```text
black background: #1E1E1E
width: 72px
height: 29px 左右
text: white, 12px
pointer-events: none
```

5. 替换工具栏 icon：

```text
记号工具: 使用 Figma `406:13892` 的图标形态
形状工具: 使用 Figma `406:13916` 的图标形态
```

6. 不要让 `shape` 继续使用 `FigmaMarkerIcon` 或任何记号工具 icon。
7. 建议在 `src/components/icons/figma/index.tsx` 中新增明确命名：

```text
FigmaToolbarMarkerIcon
FigmaToolbarShapeIcon
FigmaToolbarBrushIcon
FigmaToolbarTextIcon
FigmaToolbarImageIcon
```

如果已有同名或等价组件，复用即可，但组件名和使用位置必须清楚。

8. 保留 v40 中要求的工具栏小三角：

```text
FigmaToolbarTinyChevronIcon
```

不要再用模型选择的大箭头。

### 验收

- Hover/Focus 到「记号」时，tooltip 完整显示，黑色背景不被白色 toolbar 或按钮背景挡住。
- Tooltip 始终位于工具栏上方一层。
- 记号、形状 icon 与 Figma 对应节点一致，不再互相复用。
- 工具栏按钮位置、hover、active、shape menu 打开逻辑都不变。
- 浏览器原生 `title` 不应造成和自定义 tooltip 同时出现的尴尬重复；如需保留可访问性，使用 `aria-label`。

## 五、问题 2：历史弹窗必须锚定在历史 icon 下方

### 当前问题

截图标记 `2` 指向顶部标题旁的历史记录 icon。

v40 已经把历史入口移动到标题旁，但点击后 `CanvasHistoryPanel` 仍然出现在旧位置。当前代码可能仍使用：

```text
absolute right-5 top-[68px]
```

这会导致弹窗继续挂在画布右上区域，而不是历史 icon 下方。

### Figma / 产品目标

历史入口位置参考：

```text
406:13877  顶部标题区
406:13878  标题旁 icon / 历史入口
```

用户明确要求：历史记录点击后的小弹窗应该在历史记录 icon 下面。

### 必须实现

1. `CanvasHistoryPanel` 不能再使用固定 `right-5 top-[68px]` 作为主要定位。
2. 弹窗需要以 `historyButtonRef` 为锚点定位：

```text
top = history icon bottom + 8px 左右
left = history icon left 或以 icon 中心对齐后做边界 clamp
```

3. 如果画布容器有 `overflow-hidden`，需要保证面板仍显示完整；可以在同一个 relative canvas wrapper 里用 absolute 定位，也可以用 portal，但不要被裁切。
4. 推荐实现方式：

```tsx
const canvasChromeRef = useRef<HTMLDivElement | null>(null);
const historyButtonRef = useRef<HTMLButtonElement | null>(null);
const [historyPanelPosition, setHistoryPanelPosition] = useState({ left: 0, top: 0 });

useLayoutEffect(() => {
  if (!historyPanelOpen) return;
  const root = canvasChromeRef.current?.getBoundingClientRect();
  const anchor = historyButtonRef.current?.getBoundingClientRect();
  if (!root || !anchor) return;
  setHistoryPanelPosition({
    left: clamp(anchor.left - root.left - 16, 16, root.width - 332 - 16),
    top: anchor.bottom - root.top + 8
  });
}, [historyPanelOpen, document.name]);
```

也可以把 `CanvasHistoryPanel` 放进标题区的相对容器中作为 icon 的 sibling，只要最终视觉是「从历史 icon 下方弹出」即可。

5. 保留外部点击关闭逻辑：

```text
historyButtonRef + historyPanelRef 都要在 outside interaction refs 中
点击面板内部不关闭
点击画布空白/右侧对话/侧边栏关闭
Escape 关闭
```

6. 跳转历史步骤后继续关闭面板。

### 验收

- 点击标题旁历史 icon，弹窗出现在该 icon 下方，而不是画布右上旧位置。
- 改变项目标题长度后，历史 icon 位置变化，弹窗仍跟着 icon。
- 窄窗口下弹窗不会超出右边界，必要时向左 clamp。
- 外部点击、Escape、步骤跳转行为正常。

## 六、问题 3：灵感采集侧边栏计数必须真实动态

### 当前问题

截图标记 `3` 圈出侧边栏数字：

```text
总采集 153
品牌设计 12
视觉素材 21
UI 灵感 6
```

用户说明这些数值不对：

- 「总采集」应该展示当前实际总共采集数量。
- 下面每个文件夹也应该展示对应文件夹的正确数量。

### 正确数据口径

不要使用 Figma 里的静态数字，也不要使用硬编码 mock 数字。计数必须从当前 `assets` 状态计算：

```text
总采集 / all:
  count = 所有未删除、未进灵感废纸篓的 InspirationAsset 数量

普通文件夹:
  count = folderId 等于该文件夹 id 且未删除、未进灵感废纸篓的 InspirationAsset 数量

灵感废纸篓:
  count = status === "trashed" 或 deletedAt 存在的 InspirationAsset 数量
```

如果某个 asset 的 `folderId` 不存在于当前 folders：

- 它仍然计入「总采集」。
- 不应该错误计入「品牌设计 / 视觉素材 / UI 灵感」任意一个文件夹。
- 可选择在数据修复层把未知 folderId 归到 `all`，但不要造成重复计数。

### 当前代码重点

```text
src/components/inspiration/inspiration-utils.ts
  getFolderCounts(...)

src/app/App.tsx
  const folderCounts = useMemo(...)
  collectionTrashCount

src/components/app-shell/Sidebar.tsx
  folderCounts.get(folder.id)

src/components/app-shell/SidebarNavItem.tsx
  count 渲染
```

### 必须实现

1. 审计 `getFolderCounts`，确保：

```text
all = active assets total
folder count = active assets by exact folderId
trashed/deleted assets 不进入 all 和普通文件夹
```

2. 审计所有会改变资产归属/状态的路径，确保 `assets` state 被正确更新：

```text
导入本地素材
浏览器采集
拖拽素材到文件夹
详情面板修改文件夹
移入灵感废纸篓
从灵感废纸篓恢复
永久删除
重复素材清理
```

3. 侧边栏展示数字必须来自 `folderCounts` 和 `collectionTrashCount`，不得来自：

```text
Figma 示例数字
folder.count 静态字段
硬编码 fallback
旧 localStorage envelope 里的缓存 count
```

4. 如果 `loadStoredInspirationFolders` 读到旧 folder 数据里带了脏的 `count` 字段，不要使用它。
5. 建议增加一个轻量测试或至少本地临时断言：

```text
assets = [
  { id: "1", folderId: "all" },
  { id: "2", folderId: "brand-design" },
  { id: "3", folderId: "brand-design", status: "trashed" },
  { id: "4", folderId: "unknown" }
]

all 应为 3
brand-design 应为 1
trash 应为 1
unknown 不计入任何普通文件夹
```

### 验收

- 新增一条灵感素材后，「总采集」+1，对应文件夹 +1。
- 拖动素材到「品牌设计」，原文件夹 -1，「品牌设计」+1，「总采集」不变。
- 移入灵感废纸篓后，「总采集」-1，原文件夹 -1，「灵感废纸篓」+1。
- 从灵感废纸篓恢复后，「总采集」+1，恢复目标文件夹 +1，「灵感废纸篓」-1。
- 刷新/重启应用后数字保持正确。

## 七、问题 4：去掉右侧生成对话中的重复失败元素

### 当前问题

截图标记 `4` 圈出的失败元素和上方内容重复：

- 小红色错误 icon 已经不是 v40 目标头像逻辑的一部分。
- 红色错误提示框与上方失败文案重复。
- 同一条失败记录里不应该同时出现多处相同失败信息。

当前代码重点：

```text
src/components/canvas/CanvasGenerationConversationList.tsx
```

尤其检查：

```text
getRecordNarrative(record)

{record.status === "failed" && record.errorMessage ? (
  <div className="...red error box...">
    {record.errorMessage}
  </div>
) : null}

footer 中的 FigmaErrorIcon
```

### 必须实现

1. AI 回复头像仍按 v40 使用 image2 黑色圆形 logo，不使用红色 X 替代头像。
2. 失败状态 footer 只保留：

```text
[image2 avatar] 生成失败        失败 · 3s
```

或 Figma 对应的简洁状态，不要额外加红色 X。

3. 失败原因只显示一次。建议以正文 narrative 作为唯一可见失败原因：

```text
生成失败，请稍后重试。
```

4. 如果 `getRecordNarrative(record)` 已经返回 `record.errorMessage`，就不要再在下方渲染同样的红色错误框。
5. 如果确实需要保留技术细节，必须折叠或仅在详情/调试区域展示，不要在主对话流里重复。
6. 保留生成图片预览失败占位里的简短「生成失败」即可，因为这是图片区域状态，不是重复的错误文本；但不要再额外显示一整条红色错误框。
7. `needs_clarification`、`running`、`success` 的展示不要受影响。

### 验收

- 同一条失败 AI 消息中，失败原因只出现一次。
- 右侧对话中不再出现被用户圈出的底部红色重复错误框。
- 失败状态旁不再出现额外红色 X icon。
- AI avatar 始终是 image2 黑色圆形 logo。
- 多条失败记录各自可以显示一次自己的失败原因，但每条内部不能重复。

## 八、实现顺序建议

1. 先读取 Figma 节点 `406:13889`、`406:13940`、`406:13877`、`402:7767`。
2. 修 `CanvasBottomToolbar`：
   - tooltip 层级
   - Figma marker/shape icons
   - 保持 v40 小三角逻辑
3. 修 `CanvasHistoryPanel` 定位：
   - 从固定右上角改为 history icon anchor。
4. 修灵感计数：
   - 从数据口径开始审计，不要只改显示。
5. 修 `CanvasGenerationConversationList`：
   - 去掉失败红色 X 和重复错误框。
6. 本地启动应用，按用户截图四个标记逐项验收。

## 九、不可破坏的已有能力

- v36-v40 已完成的布局、logo、composer、模型选择器、AI 头像、metadata 不能回退。
- 底部工具栏选择/记号/形状/画笔/文案/图片工具仍可点击。
- 形状菜单仍可打开并选择形状。
- 历史面板仍可点击步骤回退。
- 灵感采集筛选、搜索、瀑布流、拖拽入文件夹仍可用。
- 生成对话 still scrolls to latest record。
- 失败状态仍能让用户知道失败原因，只是不重复显示。

## 十、验证要求

先检查 `package.json`，使用项目现有包管理器。当前项目通常使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

视觉和交互验证：

```bash
npm run dev
```

必要时：

```bash
npm run tauri:dev
```

验收清单：

1. 打开有画布和对话记录的项目。
2. Hover 底部工具栏「记号」和「形状」：
   - tooltip 不被遮挡。
   - icon 对齐 Figma。
3. 点击标题旁历史 icon：
   - 历史弹窗在 icon 下方。
   - 点击外部关闭。
4. 打开灵感采集：
   - 总采集和每个文件夹数量与真实素材数量一致。
   - 移动/删除/恢复素材后数字即时变化。
5. 查看失败生成记录：
   - 没有重复红色错误框。
   - 没有额外红色 X。
   - AI avatar 是 image2 黑色圆形 logo。

## 十一、完成后汇报格式

完成后简短说明：

```text
已完成 v41 修正：
- 底部工具栏 tooltip 层级已修复，记号/形状 icon 已替换为 Figma 版本；
- 历史弹窗已锚定到标题旁历史 icon 下方；
- 灵感采集总数和文件夹数量已改为真实动态计算；
- 右侧生成对话重复失败元素已移除；
- 已运行 npm run typecheck / npm run lint / npm run build。
```

如果某项测试无法运行，必须说明具体失败原因和替代验证方式。
