# Image2 v1.4.9 无边画布图片右键菜单九项功能开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本迭代为无边画布中的图片节点增加右键小弹窗菜单。菜单必须包含用户截图中打勾的九个功能，并且每个功能都要真实可用、无阻碍、样式专业。

## 一、版本信息

- 建议版本号：`v1.4.9`
- 日期：`2026-06-04`
- 模块：无边画布 / 图片节点 / 右键菜单 / 图层顺序 / 剪贴板 / 导出 / 删除
- 优先级：P0
- 使用组件：项目已有 shadcn/Radix `src/components/ui/context-menu.tsx`
- 产品原则：这是设计工具基础交互。功能和样式都不能像临时 Demo，否则会显得产品不专业。

## 二、用户需求归纳

用户要求：

1. 在无边画布中选中图片后，鼠标右键需要出现小弹窗。
2. 小弹窗里要有截图中打勾的九个功能。
3. 每个功能都要使用起来无阻碍。
4. 用户是技术小白，交互必须直观、稳定、好看。
5. 如果功能和样式做不好，会影响对老板的交付。

截图中打勾的九个功能：

```text
复制
剪切
粘贴
上移一层
下移一层
移动至顶层
移动至底层
导出
删除
```

不在本次范围内的截图项：

```text
创建副本
发送至对话
创建编组
解除编组
合并图层
显示/隐藏
锁定/解锁
```

这些可保留为未来功能，但本次不要做半成品。

## 三、当前代码定位

相关文件：

```text
src/components/ui/context-menu.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/canvas-node-utils.ts
src/components/canvas/canvas-document-utils.ts
src/features/generation/types.ts
src/app/App.tsx
src/lib/tauri/commands.ts
src-tauri/src/lib.rs
```

现状：

1. 项目已经有 Radix/shadcn context menu 封装。
2. `CanvasImageNode` 当前只支持点击选中、拖拽、resize。
3. 画布节点渲染顺序来自 `document.nodes.map(...)`。
4. 图片、文字、形状、画笔节点组件目前使用 `zIndex: selected ? 2 : 1`，这会让选中态临时浮到上层，但不等同于真实图层顺序。
5. `download_asset` Tauri command 当前是空实现，只返回 ok，不能满足“导出”。

## 四、整体目标

右键图片节点时：

1. 当前图片自动选中。
2. 浏览器默认右键菜单不出现。
3. 显示一块圆角白色小弹窗菜单。
4. 菜单位置跟随右键点，不能超出窗口边界。
5. 菜单项有中文名称、右侧快捷键提示、hover/focus 状态。
6. 禁用项置灰，但可看懂为什么不可用。
7. 点击每个功能后菜单关闭。
8. 每个会修改画布的操作都记录 history 并触发 autosave。
9. 操作失败时给轻量 toast，不弹笨重系统弹窗。

## 五、菜单项和快捷键

必须实现九项：

| 菜单项 | 快捷键提示 | 功能 |
| --- | --- | --- |
| 复制 | `⌘C` / `Ctrl+C` | 复制选中图片到画布内部剪贴板，并尽量复制到系统剪贴板 |
| 剪切 | `⌘X` / `Ctrl+X` | 复制后从画布删除该节点 |
| 粘贴 | `⌘V` / `Ctrl+V` | 从画布内部剪贴板或系统剪贴板粘贴图片/节点 |
| 上移一层 | `⌘]` / `Ctrl+]` | 节点在数组中向后一位，视觉上上一层 |
| 下移一层 | `⌘[` / `Ctrl+[` | 节点在数组中向前一位，视觉下一层 |
| 移动至顶层 | `]` | 节点移动到 nodes 末尾 |
| 移动至底层 | `[` | 节点移动到 nodes 开头 |
| 导出 | `›` | 保存当前图片文件到用户选择的位置 |
| 删除 | `⌫` / `Backspace` | 删除当前图片节点 |

注意：快捷键提示只是菜单右侧文案，本次也建议同步实现键盘快捷键，但如果工期紧，至少菜单点击必须真实可用。

## 六、样式要求

菜单应接近用户截图的高级工具风格：

```text
宽度：240px - 280px
圆角：18px - 22px
背景：white / bg-white
边框：border-zinc-200
阴影：大而柔和，例如 0 18px 60px rgba(15,23,42,0.16)
内边距：8px
菜单项高度：42px - 48px
菜单文字：15px - 16px，font-medium
快捷键：右侧，灰色，等宽或轻字重
分割线：浅灰，左右留白
删除项：可保持黑色文字，也可 hover 红色，但不要默认大红
```

不要：

1. 不要做浏览器默认菜单。
2. 不要做很窄的开发者菜单。
3. 不要文字溢出。
4. 不要菜单项挤在一起。
5. 不要卡片套卡片。

建议新增组件：

```text
src/components/canvas/CanvasImageContextMenu.tsx
```

内部使用：

```ts
ContextMenu
ContextMenuTrigger
ContextMenuContent
ContextMenuItem
ContextMenuSeparator
ContextMenuShortcut
```

## 七、右键触发行为

### 7.1 在图片上右键

文件：

```text
src/components/canvas/CanvasImageNode.tsx
src/components/canvas/CanvasViewport.tsx
```

要求：

1. 右键图片时先选中该图片。
2. 不启动拖拽 interaction。
3. 阻止默认浏览器菜单。
4. 打开自定义 context menu。

推荐用 Radix ContextMenu：

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>
    <button ... />
  </ContextMenuTrigger>
  <CanvasImageContextMenu ... />
</ContextMenu>
```

如果 Radix trigger 和当前 pointerdown 拖拽冲突，需要确保：

1. `onPointerDown` 只处理 `button === 0`。
2. `onContextMenu` 或 context trigger 处理右键。
3. 右键时调用 `selectNode(node.id)`。

### 7.2 空白处右键

本次可以不做空白画布菜单。空白处右键应保持无操作，或只显示“粘贴”未来菜单，但不要影响图片菜单。

## 八、图层顺序的真实模型

### 8.1 不要继续依赖 selected z-index

当前节点组件有：

```ts
zIndex: selected ? 2 : 1
```

这会导致选中节点永远临时浮在上面，用户无法可靠判断真实图层顺序。

本迭代必须调整：

1. 视觉堆叠顺序以 `document.nodes` 数组顺序为准。
2. 后面的节点显示在上层。
3. selected 只增加选中框/控制点，不应该改变真实 z-index。
4. 如果必须保留 selected 控制点高亮，可让 selection handles 单独更高层，但图片内容本身不能因为 selected 而盖住其他图层。

建议：

```tsx
style={{
  height: node.height,
  left: node.x,
  top: node.y,
  width: node.width,
  zIndex: nodeIndex + 1
}}
```

`CanvasViewport` map 时传入 `index`。

### 8.2 图层操作 helper

建议新增：

```text
src/components/canvas/canvas-layer-utils.ts
```

函数：

```ts
export function moveCanvasNodeOneLayerUp(nodes: CanvasNode[], nodeId: string): CanvasNode[];
export function moveCanvasNodeOneLayerDown(nodes: CanvasNode[], nodeId: string): CanvasNode[];
export function moveCanvasNodeToTop(nodes: CanvasNode[], nodeId: string): CanvasNode[];
export function moveCanvasNodeToBottom(nodes: CanvasNode[], nodeId: string): CanvasNode[];
export function canMoveCanvasNodeUp(nodes: CanvasNode[], nodeId: string): boolean;
export function canMoveCanvasNodeDown(nodes: CanvasNode[], nodeId: string): boolean;
```

规则：

```text
nodes[0] = 最底层
nodes[n - 1] = 最顶层
```

历史标签：

```text
上移一层
下移一层
移动至顶层
移动至底层
```

## 九、复制、剪切、粘贴

### 9.1 画布内部剪贴板

建议新增：

```text
src/components/canvas/canvas-clipboard-utils.ts
```

类型：

```ts
export type CanvasClipboardPayload = {
  schemaVersion: 1;
  copiedAt: string;
  sourceCanvasDocumentId: string;
  nodes: CanvasNode[];
  assets: GeneratedImageAsset[];
};
```

当前本次只需要单图片节点，但结构要支持未来多选。

React 中用 ref 保存内部剪贴板：

```ts
const canvasClipboardRef = useRef<CanvasClipboardPayload | null>(null);
```

也可以保存到 `sessionStorage`，方便页面刷新后仍可粘贴：

```text
image2.canvasClipboard.v1
```

### 9.2 复制

点击“复制”：

1. 找到当前图片 node 和对应 asset。
2. 写入画布内部剪贴板。
3. 尽量写入系统剪贴板：
   - 如果可读取本地文件 bytes，可写 image/png。
   - 如果系统 clipboard API 权限不足，至少内部剪贴板成功。
4. 不修改画布，不记录 history。
5. toast：`已复制图片`。

注意：系统剪贴板失败不能导致内部复制失败。

### 9.3 剪切

点击“剪切”：

1. 先执行复制。
2. 从 `document.nodes` 中删除该图片节点。
3. `selectedNodeId` 置为 null 或选择下一个邻近节点。
4. 不删除 asset 文件，不从 `document.assets` 删除 asset，避免其他节点还引用。
5. 记录 history：`剪切图片`。
6. toast：`已剪切图片`。

### 9.4 粘贴

点击“粘贴”：

1. 优先读取画布内部剪贴板。
2. 如果内部剪贴板为空，再尝试系统剪贴板图片。
3. 粘贴出来的新 node 必须生成新 id。
4. 粘贴位置相对原节点偏移：

```text
x + 32
y + 32
```

5. 如果是从菜单打开时粘贴，可粘贴到右键位置附近。
6. 新 node 自动选中。
7. 记录 history：`粘贴图片`。
8. toast：`已粘贴图片`。

如果没有可粘贴内容：

```text
没有可粘贴的图片。
```

## 十、删除

点击“删除”：

1. 从 `document.nodes` 删除当前图片节点。
2. 不立即删除 asset 文件。
3. 如果该 asset 没有任何节点引用，可以保留在 document.assets 或做清理。本次建议保留，避免误删历史资产。
4. `selectedNodeId` 清空。
5. 记录 history：`删除图片`。
6. toast：`已删除图片`。

同时建议支持键盘：

```text
Backspace
Delete
```

仅在画布聚焦且选中节点时生效；输入框内不能拦截。

## 十一、导出

当前后端：

```text
download_asset
```

是空实现，不能满足本功能。

### 11.1 新增真实导出 command

建议新增或改造：

```ts
export type ExportCanvasAssetRequest = {
  assetId: string;
  sourcePathOrUrl: string;
  suggestedFileName: string;
};

export function exportCanvasAsset(request: ExportCanvasAssetRequest) {
  return invokeCommand<void>("export_canvas_asset", { request });
}
```

Tauri 后端：

```rs
#[tauri::command]
async fn export_canvas_asset(
    app: tauri::AppHandle,
    request: ExportCanvasAssetRequest,
) -> CommandResult<()>
```

行为：

1. 打开系统保存对话框。
2. 默认文件名来自 asset prompt 或 id。
3. 扩展名根据源文件推断，默认 png。
4. 如果 `sourcePathOrUrl` 是本地绝对路径，直接 copy。
5. 如果是 http/https，先下载再保存。
6. 如果保存成功，toast：`已导出图片`。
7. 如果用户取消，toast：`已取消导出`。
8. 如果失败，toast：`导出失败，请稍后重试`。

导出必须真实把文件保存到用户选择的位置，不能只返回 ok。

### 11.2 导出子菜单

截图中“导出”右侧有箭头。本次可以做：

```text
导出 >
  导出原图
```

如果暂时只有一个选项，也可点击“导出”直接保存。但样式上建议保留子菜单箭头，后续可扩展：

```text
导出 PNG
导出 JPG
复制文件路径
```

本次必须至少实现“导出原图”。

## 十二、键盘快捷键

建议同步实现：

```text
⌘C / Ctrl+C -> 复制
⌘X / Ctrl+X -> 剪切
⌘V / Ctrl+V -> 粘贴
⌘] / Ctrl+] -> 上移一层
⌘[ / Ctrl+[ -> 下移一层
] -> 移动至顶层
[ -> 移动至底层
Backspace/Delete -> 删除
```

要求：

1. 只在画布聚焦且选中节点时生效。
2. 输入框、textarea、contenteditable 内不能拦截。
3. 和已有画布工具快捷键不冲突。
4. 快捷键执行后行为必须和菜单点击一致。

## 十三、状态置灰规则

| 功能 | 置灰条件 |
| --- | --- |
| 复制 | 未选中图片或 asset 缺失 |
| 剪切 | 未选中图片或 asset 缺失 |
| 粘贴 | 内部剪贴板为空且系统剪贴板无可用图片 |
| 上移一层 | 当前节点已是最顶层 |
| 下移一层 | 当前节点已是最底层 |
| 移动至顶层 | 当前节点已是最顶层 |
| 移动至底层 | 当前节点已是最底层 |
| 导出 | asset 缺失或 asset.url 不可用 |
| 删除 | 未选中图片 |

置灰项必须保留在菜单里，不要消失，否则用户会觉得功能不稳定。

## 十四、验收流程

### 14.1 右键菜单显示

1. 进入无边画布。
2. 选中或不选中图片都可以。
3. 鼠标右键点击图片。
4. 确认图片被选中。
5. 确认出现白色圆角菜单。
6. 确认菜单项包含九项：
   - 复制
   - 剪切
   - 粘贴
   - 上移一层
   - 下移一层
   - 移动至顶层
   - 移动至底层
   - 导出
   - 删除
7. 确认浏览器默认菜单没有出现。
8. 确认菜单没有超出窗口。

### 14.2 复制、剪切、粘贴

1. 右键图片，点击复制。
2. 再右键画布或图片，点击粘贴。
3. 确认新图片节点出现，位置偏移，自动选中。
4. 右键图片，点击剪切。
5. 确认图片从画布消失。
6. 点击粘贴。
7. 确认剪切的图片可以恢复为新节点。
8. 历史记录可撤销剪切和粘贴。

### 14.3 图层顺序

准备两张重叠图片：

1. 右键底部图片，点击上移一层。
2. 确认它视觉上来到上一层。
3. 点击下移一层，确认回到下一层。
4. 点击移动至顶层，确认在最上面。
5. 点击移动至底层，确认在最下面。
6. 到顶层后“上移一层”和“移动至顶层”置灰。
7. 到底层后“下移一层”和“移动至底层”置灰。
8. 撤销/重做后图层顺序正确。

### 14.4 导出

1. 右键图片，点击导出。
2. 系统保存对话框出现。
3. 选择路径并保存。
4. 确认文件真实出现在目标位置。
5. 打开文件确认内容正确。
6. 取消导出时不报错。

### 14.5 删除

1. 右键图片，点击删除。
2. 图片从画布消失。
3. history 记录“删除图片”。
4. 撤销后图片恢复。
5. autosave 最终显示“已保存”。

## 十五、验证命令

先检查 `package.json` 已有脚本，当前项目使用 npm。

至少运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 导出 command 时，可行时运行：

```bash
npm run tauri:dev
```

## 十六、完成标准

本任务完成必须同时满足：

1. 图片右键菜单样式专业，和截图方向一致。
2. 菜单包含九个指定功能。
3. 九个功能都能真实使用，不是空实现。
4. 复制、剪切、粘贴可正常工作。
5. 四个图层顺序操作真实改变节点数组顺序。
6. 导出真实保存文件，不是空返回 ok。
7. 删除可撤销。
8. 所有画布修改都写入 history 并触发 autosave。
9. 输入框内快捷键不被画布抢走。
10. 置灰状态正确。
11. `npm run typecheck` 通过。
12. `npm run lint` 通过，或明确记录已有 lint 问题与本次改动无关。
13. `npm run build` 通过。

