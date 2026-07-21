# Image2 首页新建项目直接进入无边画布开发文档 v16

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只处理首页「最近项目」里的新建项目加号卡片：点击后应立即创建一个新项目和空无边画布，并跳转到项目画布页面，用户在画布右侧对话栏继续生图。

## 一、本阶段目标

当前首页「最近项目」区域中有一个带 `+` 的「新建项目」卡片。用户点击后，期望不是停留在首页，也不是只聚焦首页输入框，而是：

1. 立即创建一个新的用户生成项目。
2. 同时创建该项目对应的空无边画布。
3. 直接跳转到该项目的画布页面。
4. 画布中间区域为空画布，等待生成图片加入。
5. 右侧展示生成对话交互栏。
6. 用户可以在右侧对话栏输入 prompt 并生成图片。
7. 生成成功后，新图片直接落到当前新建项目的无边画布中。

本阶段不要顺手改：

- 首页主输入框布局。
- 灵感采集瀑布流。
- 画布拖拽/缩放稳定性。
- 模型 key 校验逻辑。
- Chrome 插件采集。
- 回收站。

## 二、涉及页面和组件

优先查看这些文件，按现有结构改：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/app/mock-data.ts`
- `src/components/generation/NewProjectPage.tsx`
- `src/components/projects/RecentProjectsSection.tsx`
- `src/components/projects/ProjectCard.tsx`
- `src/components/canvas/CanvasWorkspacePage.tsx`
- `src/components/canvas/CanvasViewport.tsx`
- `src/components/canvas/CanvasGenerationSidebar.tsx`
- `src/features/projects/types.ts`
- `src/features/generation/types.ts`

如果项目已有 `handleCreateProject` 或 `onCreateProject`，优先改造现有函数，不要新增一套平行入口。

## 三、核心交互流程

### 3.1 首页点击新建项目

用户在首页最近项目区域点击 `+ 新建项目` 卡片后：

```text
点击首页新建项目卡片
  ↓
创建 GeneratedProject
  ↓
创建空 CanvasDocument
  ↓
写入 projects 状态
  ↓
设置 canvasDocument 状态
  ↓
切换 activeRoute = "canvas"
  ↓
展示项目画布页面
```

不需要先弹窗，不需要让用户先输入项目名。

### 3.2 新画布页面默认状态

进入画布后：

- 顶部标题显示默认项目名，例如 `未命名项目` 或 `新项目`。
- 标题可继续沿用已有项目名编辑功能。
- 中间无边画布为空，不展示占位图片。
- 右侧生成对话栏可输入 prompt。
- 右侧对话栏发送按钮按现有规则处理：
  - prompt 为空不可发送。
  - 没有有效模型 key 时弹 key 配置。
  - 有有效模型 key 时调用生成。

## 四、数据结构要求

### 4.1 新项目数据

新建项目时创建真实项目对象，而不是只创建临时页面状态。

建议项目类型：

```ts
export type GeneratedProject = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  canvasId: string;
  generatedImages: GeneratedProjectImage[];
};
```

新建项目示例：

```ts
const now = new Date().toISOString();
const projectId = `project-${crypto.randomUUID()}`;
const canvasId = `canvas-${crypto.randomUUID()}`;

const project: GeneratedProject = {
  id: projectId,
  name: "未命名项目",
  createdAt: now,
  updatedAt: now,
  canvasId,
  generatedImages: []
};
```

如果项目已有 id 生成工具，优先复用。

### 4.2 空画布数据

新建项目时同时创建空 `CanvasDocument`：

```ts
const canvasDocument: CanvasDocument = {
  id: canvasId,
  projectId,
  name: project.name,
  nodes: [],
  assets: [],
  selectedNodeId: null,
  viewport: {
    panX: 0,
    panY: 0,
    zoom: 1
  },
  createdAt: now,
  updatedAt: now
};
```

注意：

- `nodes` 为空数组。
- `assets` 为空数组。
- 不要塞 mock 图片。
- 不要随机从灵感采集里取图。

## 五、App 层状态更新

### 5.1 推荐入口函数

在 `App.tsx` 中统一实现：

```ts
function handleCreateBlankProject() {
  const now = new Date().toISOString();
  const projectId = createId("project");
  const canvasId = createId("canvas");

  const project = createBlankGeneratedProject({
    projectId,
    canvasId,
    now
  });

  const document = createBlankCanvasDocument({
    project,
    now
  });

  setProjects((currentProjects) => [project, ...currentProjects]);
  setCanvasDocument(document);
  setActiveRoute("canvas");
}
```

如果 route 切换比较重，可以使用 `startTransition`：

```ts
startTransition(() => {
  setCanvasDocument(document);
  setActiveRoute("canvas");
});
```

但创建项目状态本身不要异步绕来绕去。

### 5.2 不要只改 canvasDocument

必须同时更新：

- `projects`
- `canvasDocument`
- `activeRoute`

不要只设置 `canvasDocument`，否则返回首页后最近项目/所有项目找不到这个新项目。

## 六、RecentProjectsSection 改造

首页最近项目区域的 `+ 新建项目` 卡片需要绑定新逻辑。

建议 props：

```ts
type RecentProjectsSectionProps = {
  projects: GeneratedProject[];
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
  onOpenAllProjects: () => void;
};
```

点击新建卡片：

```tsx
<button type="button" onClick={onCreateProject}>
  ...
</button>
```

要求：

- 点击整个卡片都可触发，不只是 `+` 图标。
- 有明确 `aria-label="新建项目"`。
- 不要阻止默认路由切换。
- 不要只把焦点移到首页输入框。

## 七、进入画布后的右侧对话生成

### 7.1 右侧对话栏必须可用

进入空画布后，右侧 `CanvasGenerationSidebar` 应正常展示：

- 标题：`生成对话`
- 说明：`继续输入新需求，结果会追加到当前画布。`
- 输入框。
- 添加图片按钮。
- 模型选择。
- 思考模式。
- 发送按钮。

### 7.2 空画布生成结果落点

因为新画布没有选中图片，生成成功后的图片应放在当前可视区域中心，或一个稳定默认位置。

推荐：

```ts
const centerWorldPoint = screenToWorld(
  {
    x: viewportWidth / 2,
    y: viewportHeight / 2
  },
  canvasDocument.viewport
);

const node = {
  x: centerWorldPoint.x - imageWidth / 2,
  y: centerWorldPoint.y - imageHeight / 2,
  width: imageWidth,
  height: imageHeight
};
```

如果当前实现还拿不到 viewport 尺寸，可以先放在：

```ts
{ x: 120, y: 120 }
```

但后续建议改成视口中心。

### 7.3 生成成功后更新项目

生成成功后必须更新：

- `canvasDocument.assets`
- `canvasDocument.nodes`
- `projects[].generatedImages`
- `projects[].updatedAt`

这样返回首页后：

- 最近项目中能看到该项目。
- 项目封面能展示这次生成的图片。
- 所有项目页也能展示同一项目和同一图片。

## 八、空项目是否保留

本阶段默认：点击新建项目后即创建项目，哪怕用户没有生成图片，也保留该项目。

原因：

- 用户明确点击了新建项目。
- 画布顶部可以改名。
- 空项目也可能作为待创作画布存在。

空项目在首页最近项目中的展示：

- 封面显示空占位或虚线占位。
- 项目名显示 `未命名项目`。
- 更新时间显示创建时间。

不要把空项目伪造成已有图片项目。

## 九、项目名同步

因为新项目会直接进入画布，画布顶部项目名编辑必须继续同步外部项目列表。

要求：

- 在画布顶部改名后，`projects` 中对应项目 `name` 更新。
- 返回首页后，最近项目卡片显示新名称。
- 进入所有项目后，也显示新名称。
- `canvasDocument.name` 与项目名保持一致。

如果 v13 中已有项目名同步逻辑，本阶段要确保新建空项目也走同一套逻辑。

## 十、Tauri/数据库持久化建议

如果当前项目已有本地数据库或 Tauri command：

点击新建项目时应调用：

```ts
export type CreateProjectRequest = {
  name: string;
};

export type CreateProjectResponse = {
  project: GeneratedProject;
  canvasDocument: CanvasDocument;
};
```

推荐 wrapper：

```ts
export async function createBlankProject(): Promise<CreateProjectResponse>;
```

流程：

1. React 调用 wrapper。
2. Tauri/Rust 创建项目和 canvas document。
3. 返回完整数据。
4. React 写入状态并跳转。

如果后端暂未实现，可以先在前端内存创建，但要保持类型和调用边界清晰，后续方便替换。

## 十一、错误处理

新建项目失败时：

- 不跳转画布。
- 不创建半截项目卡片。
- 展示 toast 或错误提示：`新建项目失败，请稍后重试`。

生成失败时：

- 留在当前空画布。
- 不随机插入图片。
- 右侧对话栏显示失败状态。
- 用户可继续修改 prompt 后重试。

## 十二、React 性能和实现约束

按 `vercel-react-best-practices` 执行：

- 点击新建项目是用户事件，逻辑放在事件 handler，不要用 effect 监听某个 state 再创建。
- 创建项目和创建 canvas document 是同步派生，直接在 handler 中完成。
- 状态更新使用函数式 setState：

```ts
setProjects((currentProjects) => [project, ...currentProjects]);
```

- 不要在父组件函数体内部定义新的子组件。
- 不要为了空项目额外复制一份 recent projects 数据。
- 最近项目和所有项目继续从同一份 `projects` 派生。
- 如果使用 Tauri command，新建项目请求和其他独立请求可以并发，但不要制造异步瀑布。

## 十三、验收标准

必须全部通过：

1. 首页最近项目区域显示 `+ 新建项目` 卡片。
2. 点击新建项目卡片后，立即跳转到无边画布页面。
3. 跳转后画布属于一个新的项目。
4. 新画布初始为空，不展示随机图片。
5. 右侧生成对话栏可正常输入 prompt。
6. 在右侧对话栏发送后，按当前模型/key 规则进行生成。
7. 生成成功后，图片直接出现在当前新项目画布中。
8. 生成成功后，项目 `generatedImages` 更新。
9. 返回首页后，最近项目里能看到这个新项目。
10. 如果已生成图片，首页项目封面展示生成图片。
11. 如果未生成图片，首页项目封面展示空占位，不伪造图片。
12. 所有项目页和最近项目使用同一份项目数据。
13. 在画布顶部修改项目名后，首页和所有项目都同步显示新名称。
14. 新建项目失败时不跳转，并显示错误。
15. 生成失败时不插入假图。

## 十四、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉和交互验证：

- 启动本地开发服务。
- 打开首页。
- 点击最近项目中的 `+ 新建项目` 卡片。
- 确认进入空画布页面。
- 在右侧对话栏输入 prompt 并发送。
- 确认生成图进入画布。
- 返回首页，确认项目出现在最近项目。
- 进入所有项目，确认同一个项目也存在。

## 十五、实现注意事项

- 不要让首页新建卡片只聚焦首页输入框。
- 不要在新画布中塞 mock 图片。
- 不要生成成功后只展示聊天消息，必须创建 canvas node。
- 不要让空项目和真实项目使用两套数据源。
- 不要让画布项目名和首页项目卡片名称不同步。
- 不要因为项目没有图片就隐藏它，用户已经明确创建了项目。
