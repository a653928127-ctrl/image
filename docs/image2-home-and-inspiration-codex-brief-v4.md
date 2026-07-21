# Image2 首页与灵感采集联动 Codex 开发任务书 v4

> 用途：这份文档可以直接发给 Codex，用于修正 Image2 首页、新建项目页、侧边栏收缩、最近项目真实图片，以及新建项目到灵感采集的整屏阻尼切换。  
> 项目路径：`<PROJECT_ROOT>`  
> 参考原型：用户最新发送的首页截图，红色箭头 1 到 5。  
> 技术栈：React + Tauri + shadcn/ui + Tailwind CSS  
> 必须遵循：`AGENTS.md` 和 `.codex/skills/vercel-react-best-practices/SKILL.md`

## 0. 给 Codex 的总指令

你需要在当前 Image2 桌面客户端中继续开发首页和灵感采集联动体验。当前项目已经存在 React + Tauri 代码，不要重新初始化项目。

开发前必须读取：

```text
AGENTS.md
.codex/skills/vercel-react-best-practices/SKILL.md
```

当前重点修改文件：

```text
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/generation/NewProjectPage.tsx
src/components/generation/GenerationComposer.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/projects/ProjectPreviewCard.tsx
src/app/App.tsx
src/app/mock-data.ts
src/features/projects/types.ts
src/features/inspiration/types.ts
```

开发原则：

- 这是桌面产品工作台，不是营销页。
- React 组件小而聚焦，不在父组件函数体内定义子组件。
- 能在 render 推导的数据不要用 effect 再同步到 state。
- 滚轮、整屏切换、侧边栏收缩这类高频或全局交互，要使用明确状态和 ref 控制，避免抖动和大范围重渲染。
- 事件监听必须 cleanup。
- UI 要贴近用户原型，不要自行加入大型说明区或营销化内容。

## 1. v4 最新修正口径

以下要求覆盖旧文档中冲突的描述：

1. 箭头 1：侧边栏需要新增“缩进/收起”功能。点击后侧边栏缩成 icon-only 模式，只保留 icon。
2. 箭头 2：新建项目页中间的对话框高度太大，需要按参考图适当缩小高度。
3. 箭头 3：最近项目卡片里的四宫格图片要换成真实项目图片，不再使用纯色块和占位 icon。
4. 新建项目页下滑切换到灵感采集时，左侧侧边栏的选中状态也要同步从“新建项目”变为“灵感采集”。
5. 新建项目页切换到灵感采集不能是普通长页面滚动方式，而应该是整屏一起切换，带阻尼感、吸附感。

## 2. 侧边栏缩进 / icon-only 模式

### 2.1 功能目标

用户点击侧边栏顶部或品牌区域附近的收起按钮后，侧边栏从完整模式切换为 icon-only 模式。

完整模式：

- 显示 Image2 品牌文字。
- 显示导航 icon + 文案。
- 显示文件夹名称和数量。
- 显示 `+` 新增文件夹按钮。
- 显示底部账号设置文字。

收起模式：

- 侧边栏宽度缩小。
- 只保留导航 icon。
- 不显示导航文案。
- 不显示文件夹数量文本。
- 不显示分组标题文字。
- hover/focus icon 时通过 tooltip/title 展示名称。
- `+` 可以隐藏，或保留为一个 icon-only 新增文件夹按钮，但必须有 `aria-label`。

### 2.2 推荐尺寸

```ts
const SIDEBAR_EXPANDED_WIDTH = 360;
const SIDEBAR_COLLAPSED_WIDTH = 88;
```

可以根据现有视觉微调，但收起模式必须明显只保留 icon。

### 2.3 状态设计

状态建议在 `AppShell` 或 `Sidebar` 中维护：

```ts
const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
```

如果多个页面都需要知道侧边栏宽度，可以把状态放在 `AppShell`。

### 2.4 交互要求

- 收起按钮使用 lucide icon，例如 `PanelLeftClose` / `PanelLeftOpen`。
- 完整模式点击后进入收起模式。
- 收起模式点击后恢复完整模式。
- 切换有自然 width transition。
- 收起模式下 active 状态仍清晰。
- 收起模式下 hover icon 显示 title/tooltip。
- 不要因为侧边栏宽度变化导致主内容重叠或溢出。

### 2.5 需要修改

```text
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
```

验收：

- 点击收起按钮后，侧边栏只剩 icon。
- 再点一次恢复完整侧边栏。
- icon-only 模式下能看出当前选中项。
- 主内容宽度自适应。

## 3. 新建项目对话框高度缩小

### 3.1 当前问题

箭头 2 指向的生成对话框高度偏大，占据页面中心过多空间。需要根据参考图缩小。

### 3.2 修改目标

修改 `GenerationComposer`：

- 外层容器 padding 减小。
- textarea 最小高度减小。
- 底部工具栏与输入区间距减小。
- 视觉仍保持圆角、轻阴影和可拖拽图片能力。

建议值：

```text
外层 padding：p-4 或 px-5 py-4
textarea min-height：72px 到 88px
底部工具栏 margin-top：mt-3
容器 max-width：保持 820px 或按当前布局微调
```

当前代码中 `Textarea` 类似：

```tsx
className="min-h-[112px] ..."
```

建议改为：

```tsx
className="min-h-[78px] ..."
```

### 3.3 验收

- 对话框整体高度明显小于当前截图。
- 添加图片、素材库、思考模式、模型选择、发送按钮仍然可见。
- 输入多行文本时可以自然增高或滚动，不挤压按钮。
- 窄屏下按钮不重叠。

## 4. 最近项目使用真实项目图片

### 4.1 当前问题

箭头 3 指向的最近项目卡片现在仍然是色块和图片占位 icon。需要改成真实项目图片。

### 4.2 数据模型

更新 `ProjectPreview` 类型，支持真实封面图片：

```ts
export type ProjectPreview = {
  id: string;
  name: string;
  coverAssetIds: string[];
  generationIds: string[];
  inspirationAssetIds: string[];
  canvasId?: string;
  createdAt: string;
  updatedAt: string;
  coverImageUrls: string[];
  lastUpdatedLabel: string;
};
```

如果需要兼容旧字段，可以临时保留 `coverSwatches`，但 UI 应优先使用 `coverImageUrls`。

### 4.3 图片要求

- 每个项目展示 2 x 2 四宫格真实图片。
- 图片使用真实设计图、生成图或项目素材图。
- 不再显示纯色块和 `Image` 占位 icon。
- 图片使用 `object-cover`。
- 每格保持稳定尺寸，避免加载后布局跳动。
- 图片加载失败时才显示 fallback。

### 4.4 mock 数据

更新 `src/app/mock-data.ts`：

- 为每个 `recentProjects` 项目提供 4 张 `coverImageUrls`。
- 图片 URL 必须真实可访问或使用本地 assets。
- 不要使用虚拟链接。

示例：

```ts
coverImageUrls: [
  "https://images.unsplash.com/...",
  "https://images.unsplash.com/...",
  "https://images.unsplash.com/...",
  "https://images.unsplash.com/..."
]
```

### 4.5 需要修改

```text
src/features/projects/types.ts
src/app/mock-data.ts
src/components/projects/ProjectPreviewCard.tsx
src/components/projects/RecentProjectsSection.tsx
```

验收：

- 最近项目卡片展示真实图片。
- 四宫格布局稳定。
- hover 仍有轻微反馈。
- 新建项目卡片仍可保留虚线和 `+`。

## 5. 新建项目下滑到灵感采集时侧边栏 active 联动

### 5.1 当前问题

当用户在新建项目页下滑进入灵感采集第二屏时，左侧侧边栏仍然可能选中“新建项目”。这不符合用户预期。

### 5.2 目标

当右侧主内容切换到灵感采集整屏时：

- 左侧 active 状态切换为“灵感采集”。
- 当用户向上切回新建项目生成屏时：
  - 左侧 active 状态切回“新建项目”。

### 5.3 推荐路由/状态设计

不要把“灵感采集第二屏”完全当成普通独立路由跳走，否则会破坏首页整屏切换体验。

推荐在 `App` 中增加主路由和首页子屏状态：

```ts
type AppRoute =
  | "new-project"
  | "all-projects"
  | "prompt-library"
  | "inspiration"
  | "settings";

type HomeScreen = "generation" | "inspiration";
```

`activeRoute` 可以仍是 `"new-project"`，但 Sidebar 的 active 展示需要接收一个 `activeSidebarKey`：

```ts
const activeSidebarKey =
  activeRoute === "new-project" && homeScreen === "inspiration"
    ? "inspiration"
    : activeRoute;
```

也可以在切换到第二屏时调用 `onRouteChange("inspiration")`，但必须保留整屏切换体验，不要变成普通页面跳转。

### 5.4 需要修改

```text
src/app/App.tsx
src/components/generation/NewProjectPage.tsx
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
```

验收：

- 首页第一屏时，侧边栏选中“新建项目”。
- 整屏切换到灵感采集时，侧边栏选中“灵感采集”。
- 向上切回首页生成屏时，侧边栏选中“新建项目”。
- 点击侧边栏“灵感采集”仍然可以直接进入灵感采集页。

## 6. 整屏阻尼切换，而不是普通长页面滚动

### 6.1 当前问题

新建项目下滑到灵感采集现在不应该是普通长页面滚动。用户希望是整屏一起切换，有类似吸附和阻尼感的切屏体验。

### 6.2 目标体验

右侧主内容有两个整屏：

1. 新建项目生成屏。
2. 灵感采集瀑布流屏。

用户滚轮向下：

- 页面不是自由滚动经过一长段内容。
- 累计滚动超过阈值后，整屏从生成屏切换到灵感采集屏。
- 切换有缓动、阻尼、吸附感。

用户滚轮向上：

- 在灵感采集屏顶部继续向上滚动时，整屏切回生成屏。

### 6.3 推荐实现

不要依赖普通文档滚动。建议使用固定高度容器和 transform：

```tsx
<div className="h-full overflow-hidden">
  <div
    className="h-[200%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
    style={{
      transform:
        activeScreen === "generation"
          ? "translateY(0)"
          : "translateY(-50%)"
    }}
  >
    <section className="h-screen">生成屏</section>
    <section className="h-screen">灵感采集屏</section>
  </div>
</div>
```

滚轮控制：

```ts
const wheelAccumulatorRef = useRef(0);
const isAnimatingRef = useRef(false);
```

逻辑：

- `deltaY > 0` 累计超过阈值，切到 inspiration。
- `deltaY < 0` 且灵感采集内部滚动在顶部时，切回 generation。
- 动画期间忽略新的 wheel，避免反复抖动。
- 动画结束后释放 `isAnimatingRef`。

### 6.4 阻尼参数建议

```ts
const SWITCH_DOWN_THRESHOLD = 220;
const SWITCH_UP_THRESHOLD = -180;
const SWITCH_ANIMATION_MS = 700;
```

CSS：

```text
transition-duration: 650ms 到 800ms
easing: cubic-bezier(0.22, 1, 0.36, 1)
```

### 6.5 内部滚动处理

灵感采集瀑布流本身可能需要滚动。

要求：

- 进入灵感采集屏后，瀑布流内部可以正常滚动。
- 只有当瀑布流内部滚动位置在顶部，并且用户继续向上滚动时，才触发整屏切回生成屏。
- 生成屏本身不应该出现长滚动条来滚到灵感采集。
- 避免外层和内层滚动互相抢事件。

### 6.6 需要修改

```text
src/components/generation/NewProjectPage.tsx
src/components/inspiration/InspirationLibraryPage.tsx
```

验收：

- 新建项目到灵感采集是整屏切换，不是普通滚动。
- 切换有明显缓动和吸附感。
- 动画期间不会来回抖动。
- 切换时侧边栏 active 同步变化。
- 灵感采集内部仍能滚动浏览瀑布流。

## 7. 侧边栏折叠栏目仍需保留

继续遵循 v3 的侧边栏规则：

- “灵感采集”栏目默认折叠。
- “最近删除”栏目默认折叠。
- 点击后展开。
- “灵感采集”旁边 `+` 是新增文件夹。
- 文件夹数量从数据推导。
- 侧边栏顶部搜索框删除。

注意：本次新增的“侧边栏缩进 icon-only 模式”和“灵感采集/最近删除默认折叠”是两个不同能力，都要支持。

## 8. 灵感采集模块仍需保留的规则

继续遵循 v3 中的灵感采集规则：

- 顶部颜色搜索、标签排序、时间排序使用 icon-only。
- 三个 icon hover/focus 展示功能名称。
- 缩放区域只保留 slider，不显示放大/缩小 icon。
- 灵感采集瀑布流默认 4 列。
- 图片详情链接必须真实可跳转。
- 每张图片 AI 提示词不同。
- 图片可移动到任意文件夹。
- 文件夹数量同步更新。

## 9. 开发阶段任务

### Phase A：侧边栏 icon-only 收缩

任务：

- 为侧边栏添加收起/展开按钮。
- 实现 expanded/collapsed 两种宽度。
- 收起后只显示 icon。
- icon-only 状态保留 active 样式和 tooltip/title。
- 主内容自适应宽度。

验收：

- 点击可收起，再点击可展开。
- 收起状态只保留 icon。
- 不影响灵感采集、最近删除折叠逻辑。

### Phase B：生成对话框高度调整

任务：

- 缩小 `GenerationComposer` 高度。
- 调整 textarea min-height。
- 调整 padding 和间距。

验收：

- 对话框高度比当前明显更接近参考图。
- 按钮和模型选择仍正常。

### Phase C：最近项目真实图片

任务：

- 更新项目类型和 mock 数据。
- `ProjectPreviewCard` 使用真实图片四宫格。
- 图片失败时 fallback。

验收：

- 最近项目不再是色块占位。
- 四宫格图片真实展示。

### Phase D：整屏阻尼切换

任务：

- 重构 `NewProjectPage` 外层滚动。
- 使用 transform / snap 实现整屏切换。
- 加入阻尼阈值和动画锁。
- 灵感采集内部滚动保持可用。

验收：

- 不是普通长页面滚动。
- 切换有吸附和缓动。
- 不抖动。

### Phase E：侧边栏 active 联动

任务：

- 将 home screen 状态同步给 `AppShell` / `Sidebar`。
- 生成屏 active 为“新建项目”。
- 灵感采集屏 active 为“灵感采集”。

验收：

- 下滑到灵感采集时侧边栏选中状态变化。
- 上滑回生成屏时选中状态恢复。

## 10. 验收清单

完成后逐项检查：

- 侧边栏有收起/展开能力。
- 收起后只显示 icon。
- 对话框高度已缩小。
- 最近项目四宫格是真实图片。
- 新建项目下滑是整屏切换，不是普通滚动。
- 整屏切换有阻尼和吸附感。
- 切换到灵感采集时侧边栏选中“灵感采集”。
- 切回生成屏时侧边栏选中“新建项目”。
- 灵感采集内部仍可滚动。
- v3 中侧边栏默认折叠、删除搜索框、默认四列瀑布流、真实链接等规则仍保留。

## 11. 性能清单

完成后检查：

- wheel 事件不会频繁 setState。
- 使用 ref 累计滚动阈值。
- 动画期间有锁，避免重复触发。
- 没有在组件内部定义子组件。
- 项目卡片图片使用固定 aspect-ratio，避免布局跳动。
- 侧边栏收起不导致主内容文本溢出。
- 没有把可推导状态用 effect 同步。

## 12. 验证命令

开发完成后运行：

```bash
npm run typecheck
npm run lint
npm run build
```

如果修改 Tauri 后端，再运行：

```bash
npm run tauri:build
```

如果命令失败，修复后再交付。若失败来自既有问题，需要在最终回复中说明。

## 13. 不做事项

本阶段不要做：

- 不要重新初始化项目。
- 不要把整屏切换做成普通长页面滚动。
- 不要让下滑到灵感采集时侧边栏仍选中“新建项目”。
- 不要继续使用纯色块作为最近项目图片。
- 不要把生成对话框做得比参考图更高。
- 不要让侧边栏收起后仍显示大量文字。
