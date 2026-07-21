# Image2 顶部弹窗、画布图片、项目回收站与侧边栏布局完善开发文档 v30

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段目标是修复几个已经能明确定位的产品细节：顶部历史弹窗位置和外部点击关闭、灵感筛选弹窗外部点击关闭、画布图片去投影、项目删除与项目回收站闭环、侧边栏顶部布局上移并去掉伪 macOS 三色点。

## 一、任务背景

用户反馈四类问题：

1. 项目画布里的历史记录弹窗应贴近顶部栏下边缘，而不是浮在画布中间偏下；点击弹窗外任意位置应关闭弹窗，不应只能再次点击“历史”按钮关闭。灵感采集顶部截图中箭头指向的颜色、标签、时间三个功能弹窗也应该同样支持外部点击关闭。
2. 项目画布中的图片不需要加投影，图片直接放在画布上即可。
3. 需要完善项目文件夹的删除功能，并完善项目回收站页面。
4. 侧边栏顶部截图中画圈的三色点可以去掉；整个下方功能和标题整体上移，让 `Image2` 产品名和缩回 icon 保持在一个水平线上。

## 二、本阶段目标

1. 历史弹窗打开后贴近顶部栏下边缘，视觉上像从顶部“历史”按钮落下，而不是遮在画布中间。
2. 历史弹窗支持点击外部任意位置关闭，同时保留再次点击历史按钮关闭。
3. 灵感采集页顶部颜色、标签、时间弹窗也支持点击外部任意位置关闭。
4. 外部点击关闭不能误伤弹窗内部按钮、输入框、滚动条和菜单选项。
5. 画布图片节点去掉投影，保留必要边框、选中描边和 resize handles。
6. 删除项目改为软删除，进入项目回收站，而不是直接从数组中永久移除。
7. 项目回收站页面可查看已删除项目，支持恢复和永久删除。
8. 侧边栏“项目回收站”显示真实数量，并能进入项目回收站路由。
9. 删除当前打开项目后，应退出画布并进入合适页面；最后打开项目记录不能指向已删除项目。
10. 侧边栏去掉内层三色点，`Image2` 标题上移并与收起 icon 水平对齐。

## 三、当前代码定位

相关文件：

```text
src/app/App.tsx
src/app/routes.ts
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasHistoryPanel.tsx
src/components/canvas/CanvasImageNode.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/trash/CollectionTrashPage.tsx
src/features/projects/types.ts
src/lib/project/project-storage.ts
```

已观察到的现状：

- `CanvasHistoryPanel` 现在是 `absolute right-5 top-20`，挂在 `CanvasViewport` 外层区域内，所以看起来离顶部栏较远。
- `CanvasWorkspacePage` 用本地 `historyPanelOpen` 控制历史面板，只能点历史按钮 toggle，没有外部点击关闭。
- 灵感顶部 `InspirationColorFilter`、`InspirationTagFilter`、`InspirationTimeSort` 都是各自 `relative` 内部弹窗，由 `InspirationToolbar` 的 `openPanel` 控制，但没有外部点击关闭。
- `CanvasImageNode` 的图片按钮 class 中有 `shadow-[0_18px_50px_rgba(15,23,42,0.12)]`，这就是画布图片投影来源。
- `handleDeleteProject` 当前会 `filter` 掉项目，相当于硬删除，项目回收站无法恢复。
- `routes.ts` 当前没有 `project-trash` 路由。
- `Sidebar` 中“项目回收站”数量写死 `98`，也没有 `onClick` 进入项目回收站。
- `Sidebar` 内层顶部有三色点，与 macOS 窗口自身三色点重复；`Image2` 标题位于下一行，和收起 icon 不在同一水平线。

## 四、通用外部点击关闭方案

### 4.1 新增通用 Hook

建议新增文件：

```text
src/hooks/useOutsideInteraction.ts
```

实现：

```ts
import { useEffect, type RefObject } from "react";

type OutsideInteractionOptions = {
  enabled: boolean;
  refs: Array<RefObject<HTMLElement | null>>;
  onOutside: () => void;
  includeEscape?: boolean;
};

export function useOutsideInteraction({
  enabled,
  refs,
  onOutside,
  includeEscape = true
}: OutsideInteractionOptions) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    function isInside(target: EventTarget | null) {
      return refs.some((ref) => {
        const element = ref.current;
        return element && target instanceof Node && element.contains(target);
      });
    }

    function handlePointerDown(event: PointerEvent) {
      if (isInside(event.target)) {
        return;
      }
      onOutside();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (includeEscape && event.key === "Escape") {
        onOutside();
      }
    }

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [enabled, refs, onOutside, includeEscape]);
}
```

注意：

- 使用 capture phase，保证点击外部一定能收到。
- `refs` 要同时包含触发按钮和弹窗本体，否则点击按钮会被误判为外部。
- 不要把子组件定义在父组件函数体里。
- `onOutside` 在父组件中用稳定函数或直接传 setState；避免无意义复杂 memo。

## 五、历史弹窗位置与关闭交互

### 5.1 改造 `CanvasWorkspacePage`

文件：

```text
src/components/canvas/CanvasWorkspacePage.tsx
```

新增 refs：

```ts
const historyButtonRef = useRef<HTMLButtonElement | null>(null);
const historyPanelRef = useRef<HTMLDivElement | null>(null);
```

历史按钮挂 ref：

```tsx
<Button
  ref={historyButtonRef}
  ...
>
```

如果 shadcn `Button` 不转发 ref，则改用原生 `<button>` 或给外层 `<span ref={historyButtonRef}>`。优先保持现有 Button 组件，如不支持再调整。

使用 Hook：

```ts
useOutsideInteraction({
  enabled: historyPanelOpen,
  refs: [historyButtonRef, historyPanelRef],
  onOutside: () => setHistoryPanelOpen(false)
});
```

### 5.2 面板挂在 header 下边缘

当前历史面板在：

```tsx
<div className="relative flex min-h-0 flex-1 overflow-hidden">
  {historyPanelOpen ? <CanvasHistoryPanel ... /> : null}
  <CanvasViewport ... />
</div>
```

建议改为将面板放在 `header` 和画布容器的共同父级内，并让弹窗相对整个左侧主区域定位：

```tsx
<div className="relative flex min-w-0 flex-1 flex-col">
  <header ...>...</header>
  {historyPanelOpen ? (
    <CanvasHistoryPanel
      ref={historyPanelRef}
      steps={historySteps}
      onJumpToStep={(index) => {
        onJumpToHistoryStep(index);
        setHistoryPanelOpen(false);
      }}
    />
  ) : null}
  <div className="flex min-h-0 flex-1 overflow-hidden">
    <CanvasViewport ... />
  </div>
</div>
```

`CanvasHistoryPanel` 位置调整为：

```text
absolute right-5 top-[68px] z-40
```

也就是紧贴 64px header 下边缘，留 4px 间距。不要再用 `top-20` 放在画布区域中。

### 5.3 `CanvasHistoryPanel` 支持 ref

文件：

```text
src/components/canvas/CanvasHistoryPanel.tsx
```

改为：

```ts
import { forwardRef } from "react";

export const CanvasHistoryPanel = forwardRef<HTMLDivElement, CanvasHistoryPanelProps>(
  function CanvasHistoryPanel({ steps, onJumpToStep }, ref) {
    return (
      <section ref={ref} ...>
```

或把 root 改成 `div`。如果保留 `section`，ref 类型可以是 `HTMLElement` 或 `HTMLDivElement` 需要匹配实际元素。简单做法：

```ts
forwardRef<HTMLElement, CanvasHistoryPanelProps>
```

样式调整：

```text
absolute right-5 top-[68px] z-40 flex max-h-[min(640px,calc(100vh-88px))]
```

### 5.4 验收

1. 点击画布顶部“历史”，面板从顶部栏下方出现，贴近顶部边缘。
2. 点击画布空白、右侧生成对话、左侧侧边栏、顶部任意空白处，历史面板关闭。
3. 点击历史面板内部滚动条、历史步骤、预览图，不因为外部点击逻辑误关闭；若点击步骤后产品希望关闭，则由 `onJumpToStep` 主动关闭。
4. 再次点击历史按钮仍可打开/关闭。
5. 按 Escape 可关闭历史面板。

## 六、灵感采集顶部三个弹窗外部点击关闭

### 6.1 在 `InspirationToolbar` 统一处理

文件：

```text
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
```

不要在三个 filter 组件里各自重复注册全局事件。让 `InspirationToolbar` 统一管理。

在 `InspirationToolbar` 新增：

```ts
const colorPanelRef = useRef<HTMLDivElement | null>(null);
const tagPanelRef = useRef<HTMLDivElement | null>(null);
const timePanelRef = useRef<HTMLDivElement | null>(null);
```

但 trigger 和 panel 都在子组件里，推荐让每个 filter forward 一个 root ref：

```ts
type InspirationColorFilterProps = {
  rootRef?: RefObject<HTMLDivElement | null>;
  ...
};
```

子组件根节点：

```tsx
<div ref={rootRef} className="relative">
```

Toolbar 使用：

```ts
useOutsideInteraction({
  enabled: openPanel !== null,
  refs: [colorRootRef, tagRootRef, timeRootRef],
  onOutside: () => onOpenPanelChange(null)
});
```

这样点击当前弹窗内部不会关闭，点击别处会关闭；点击另一个筛选按钮时，由按钮原本的 toggle 切到另一个 panel。

### 6.2 选择后是否关闭

建议：

- 颜色选择后保持弹窗打开，方便微调。
- 标签多选后保持打开。
- 时间排序选择后可以关闭，但不是必须。

本阶段重点是外部点击关闭，不要顺手改变太多筛选业务逻辑。

### 6.3 验收

1. 打开颜色弹窗，点击瀑布流图片区域，弹窗关闭。
2. 打开标签弹窗，点击标签内部，不关闭；点击外部关闭。
3. 打开时间弹窗，点击搜索框或瀑布流区域，弹窗关闭。
4. 按 Escape 关闭当前弹窗。
5. 同一时间只允许一个弹窗打开。

## 七、画布图片去投影

文件：

```text
src/components/canvas/CanvasImageNode.tsx
```

当前 class：

```text
shadow-[0_18px_50px_rgba(15,23,42,0.12)]
```

删除投影：

```tsx
className={cn(
  "block h-full w-full overflow-hidden rounded-[10px] border bg-white text-left outline-none",
  selected
    ? "border-blue-500 ring-2 ring-blue-500/25"
    : "border-zinc-200 hover:border-zinc-300",
  disabled ? "cursor-grab" : "cursor-move"
)}
```

可选优化：

- 如果图片本身就是设计素材，不需要白底，可以把 `bg-white` 改为 `bg-transparent`。
- 保留边框是为了选中和 hover 有可感知边界。
- Resize handles 的小按钮 `shadow-sm` 可以保留，它不是图片投影。

验收：

1. 非选中图片没有投影。
2. 选中图片仍有蓝色边框和 handles。
3. 拖动、缩放、历史记录预览不受影响。

## 八、项目删除改为回收站

### 8.1 路由与派生数据

文件：

```text
src/app/routes.ts
src/app/App.tsx
```

新增 route：

```ts
export type AppRoute =
  | "new-project"
  | "all-projects"
  | "prompt-library"
  | "inspiration"
  | "settings"
  | "canvas"
  | "project-trash"
  | "collection-trash";
```

`App.tsx` 新增：

```ts
const trashedProjects = useMemo(
  () =>
    projects
      .filter((project) => project.deletedAt)
      .sort((a, b) => (b.deletedAt ?? b.updatedAt).localeCompare(a.deletedAt ?? a.updatedAt)),
  [projects]
);
const projectTrashCount = trashedProjects.length;
```

传给 `AppShell`：

```tsx
projectTrashCount={projectTrashCount}
```

### 8.2 Sidebar 增加项目回收站真实入口

文件：

```text
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
```

`AppShellProps` 新增：

```ts
projectTrashCount: number;
```

`SidebarProps` 新增同名字段。

把写死的：

```tsx
count="98"
```

改为：

```tsx
count={String(projectTrashCount)}
active={activeSidebarKey === "project-trash"}
onClick={() => onRouteChange("project-trash")}
```

### 8.3 删除项目：软删除

文件：

```text
src/app/App.tsx
```

当前 `handleDeleteProject` 会：

```ts
const remainingProjects = latestProjectsRef.current.filter((item) => item.id !== projectId);
commitProjects(remainingProjects);
```

改为软删除：

```ts
const deletedAt = new Date().toISOString();
const nextProjects = latestProjectsRef.current.map((item) =>
  item.id === projectId
    ? { ...item, deletedAt, updatedAt: deletedAt }
    : item
);
commitProjects(nextProjects);
```

删除后：

- 如果重命名弹窗指向该项目，关闭重命名弹窗。
- 如果 `lastOpenProjectId === projectId`，清空或改成最新未删除项目。
- 如果当前正在打开该项目画布，清空 `canvasDocument`，进入 `project-trash` 或 `all-projects`。
- 删除后给 toast：`已移入项目回收站`。

不要用 `window.confirm` 做最终产品交互。可先保留 confirm 作为最低成本兜底，但文档要求完善时建议用 shadcn `Dialog` 或现有项目风格的确认弹窗。若时间有限，至少文案要明确“移入项目回收站”，不是永久删除。

### 8.4 恢复项目

新增：

```ts
function handleRestoreProject(projectId: string) {
  const restoredAt = new Date().toISOString();
  commitProjects((currentProjects) =>
    currentProjects.map((project) =>
      project.id === projectId
        ? { ...project, deletedAt: undefined, updatedAt: restoredAt }
        : project
    )
  );
  setToastMessage("项目已恢复");
}
```

### 8.5 永久删除项目

新增：

```ts
function handlePermanentlyDeleteProject(projectId: string) {
  const project = latestProjectsRef.current.find((item) => item.id === projectId);
  if (!project?.deletedAt) {
    return;
  }

  if (!window.confirm(`永久删除「${project.name}」吗？此操作不可恢复。`)) {
    return;
  }

  commitProjects((currentProjects) =>
    currentProjects.filter((item) => item.id !== projectId)
  );
  setToastMessage("项目已永久删除");
}
```

如果项目永久删除且是最后打开项目，清理 `lastOpenProjectId`。

### 8.6 项目回收站页面

新增文件：

```text
src/components/trash/ProjectTrashPage.tsx
```

组件 props：

```ts
type ProjectTrashPageProps = {
  projects: GeneratedProject[];
  onRestore: (projectId: string) => void;
  onDeletePermanently: (projectId: string) => void;
};
```

页面布局参照 `CollectionTrashPage`，但更适合项目卡片：

- 标题：`项目回收站`
- 右侧数量：`共 X 个`
- 空状态：`项目回收站为空`
- 列表：三列或四列项目卡片。
- 每张卡展示封面、项目名、删除时间、生成图片数量。
- 操作按钮：`恢复`、`永久删除`。

不要复用 `ProjectPreviewCard` 的打开项目行为，因为回收站里的项目不能直接打开。可以抽一个 `ProjectTrashCard`。

在 `App.tsx` 渲染：

```tsx
{activeRoute === "project-trash" ? (
  <ProjectTrashPage
    projects={trashedProjects}
    onRestore={handleRestoreProject}
    onDeletePermanently={handlePermanentlyDeleteProject}
  />
) : null}
```

### 8.7 回收站验收

1. 在最近项目或所有项目中删除项目，项目从正常列表消失。
2. 侧边栏“项目回收站”数字增加。
3. 点击项目回收站可进入页面。
4. 恢复项目后，项目回到所有项目，回收站数量减少。
5. 永久删除项目后，项目从回收站消失，刷新后仍不存在。
6. 删除当前打开画布的项目后，不再停留在已删除项目画布。
7. `加入本次生成` 不会把素材加入已删除项目。

## 九、侧边栏顶部布局调整

文件：

```text
src/components/app-shell/Sidebar.tsx
```

当前结构：

```tsx
<div className="flex items-center justify-between gap-2 px-1">
  {sidebarCollapsed ? null : <div className="flex gap-2">三色点</div>}
  <button>收起 icon</button>
</div>

{sidebarCollapsed ? null : (
  <div className="mt-8 px-1">
    <div>Image2</div>
  </div>
)}
```

改为同一行：

```tsx
<div className="flex h-10 items-center justify-between gap-3 px-1">
  {sidebarCollapsed ? (
    <span className="sr-only">Image2</span>
  ) : (
    <div className="truncate text-[30px] font-semibold leading-none tracking-normal text-zinc-950">
      Image2
    </div>
  )}
  <button ...>
    ...
  </button>
</div>
```

删除内层三色点。窗口最外层 macOS 原生三色点已经存在，不需要在侧边栏内部再画一组。

调整间距：

```tsx
<nav className={sidebarCollapsed ? "mt-8 space-y-2" : "mt-8 space-y-2"}>
```

或根据视觉再减到 `mt-7`。目标是整体向上移动，不让顶部出现大片空白。

折叠状态：

- 折叠时只显示收起/展开 icon。
- 宽度保持当前逻辑。
- 不要因为删掉标题导致导航垂直位置突然跳得太大；折叠态可保持 `mt-8`。

验收：

1. 侧边栏内部不再有三色点。
2. 展开态 `Image2` 与收起 icon 在同一水平线。
3. 下方“新建项目”等导航整体上移。
4. 折叠/展开动画不抖动。
5. 窄屏下标题不挤压收起 icon。

## 十、实现顺序

建议按顺序改，方便验证：

1. 新增 `useOutsideInteraction`。
2. 改历史面板位置、ref 和外部点击关闭。
3. 改灵感顶部三个筛选弹窗外部点击关闭。
4. 删除画布图片投影。
5. 改项目删除为软删除，并新增项目回收站数据、路由、侧边栏入口。
6. 新增 `ProjectTrashPage` 与卡片。
7. 调整侧边栏顶部布局。
8. 跑检查和手动验收。

## 十一、验证命令

先查看 `package.json`，使用项目已有脚本。建议最少运行：

```bash
npm run typecheck
npm run build
```

如果改动中引入 lint 相关问题，也运行：

```bash
npm run lint
```

本阶段都是 React/UI 与本地状态变更，不需要运行插件构建或 native host 测试。

## 十二、最终验收清单

弹窗：

- 历史弹窗贴顶部栏下边缘。
- 点击历史弹窗外任意位置关闭。
- 颜色、标签、时间弹窗点击外部关闭。
- Escape 可关闭当前弹窗。

画布：

- 图片无投影。
- 选中、拖动、缩放正常。
- 历史记录面板仍可跳转。

项目删除和回收站：

- 删除项目进入项目回收站。
- 项目回收站数量真实。
- 项目回收站页面能恢复和永久删除。
- 刷新后删除/恢复状态仍保持。

侧边栏：

- 内部三色点移除。
- `Image2` 与收起 icon 同一水平线。
- 导航整体上移，视觉更紧凑。

## 十三、给用户的交付说明模板

完成后回复用户时说明：

```text
已完成：
1. 历史弹窗贴近顶部栏，并支持点击外部和 Escape 关闭；灵感页顶部三个筛选弹窗也支持外部点击关闭。
2. 画布图片已去掉投影，只保留选中描边和缩放控点。
3. 项目删除改为进入项目回收站，项目回收站支持恢复和永久删除。
4. 侧边栏去掉内层三色点，Image2 标题和收起按钮对齐，导航整体上移。

已验证：
- npm run typecheck
- npm run build
```

如果没有完成视觉手动验收，必须明确说明。
