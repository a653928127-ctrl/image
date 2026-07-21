# Image2 最近项目、所有项目与右上角状态开发文档 v10

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本阶段只处理首页最近项目、所有项目数据统一，以及右上角 AI 标识/通知状态展示，不要顺手改灵感采集瀑布流、模型 key、无边画布或回收站逻辑。

## 一、本阶段目标

根据原型图箭头说明，本阶段需要完成三件事：

1. 首页「最近项目」展示用户真实生成项目，每个项目封面从该项目生成图片中选最多 4 张展示。
2. 左侧「所有项目」页面与首页「最近项目」使用同一份用户生成项目数据，但所有项目页不展示「新建项目」卡片。
3. 右上角隐藏「AI 生成标识已开启」胶囊；通知小铃铛在没有新消息时默认置灰。

## 二、相关入口与现有文件

开发前优先查看这些文件，按项目现有结构改：

- `src/app/App.tsx`
- `src/app/routes.ts`
- `src/app/mock-data.ts`
- `src/components/generation/NewProjectPage.tsx`
- `src/components/projects/RecentProjectsSection.tsx`
- `src/components/projects/ProjectCard.tsx`
- `src/components/projects/AllProjectsPage.tsx`
- `src/components/app-shell/*`

如果文件名和当前项目略有差异，以实际组件名为准，但不要重新创建一套平行的项目卡片系统。

## 三、项目数据统一

### 3.1 数据来源

首页「最近项目」和「所有项目」必须来自同一份项目数据。

不要出现：

- 首页一份 mock 数据。
- 所有项目页另一份 mock 数据。
- 首页展示假占位图片，所有项目展示另一组图片。

建议统一为：

```ts
export type GeneratedProject = {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  generatedImages: GeneratedProjectImage[];
};

export type GeneratedProjectImage = {
  id: string;
  url: string;
  width: number;
  height: number;
  prompt?: string;
  providerId?: string;
  createdAt: string;
  aiGenerated: true;
};
```

如果项目已有类似类型，优先复用已有类型，只补齐缺失字段。

### 3.2 最近项目排序

首页最近项目按 `updatedAt` 倒序展示。

默认展示数量按现有 UI 保持，例如 3 个或 4 个；不要因为本阶段需求扩展大列表。

点击「查看全部」或「全部记录」时，进入「所有项目」页面，并展示同一份项目数据。

## 四、最近项目封面展示规则

箭头 1 指向首页「最近项目」。

每个项目卡片展示该项目中的生成图片：

- 如果项目有 0 张图：展示空占位或默认占位，但不要伪造成真实生成图。
- 如果项目有 1 张图：只展示 1 张，铺满项目封面区域。
- 如果项目有 2 张图：展示 2 张。
- 如果项目有 3 张图：展示 3 张。
- 如果项目有 4 张或更多：只取 4 张展示。

推荐取图规则：

```ts
const previewImages = project.generatedImages
  .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  .slice(0, 4);
```

如果项目环境不支持 `toSorted`，用不可变 copy：

```ts
const previewImages = [...project.generatedImages]
  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  .slice(0, 4);
```

### 4.1 封面布局

封面区域最多 4 张图。

布局建议：

- 1 张：单图铺满，保持 `object-cover`。
- 2 张：左右两列或上下两行，保持视觉均衡。
- 3 张：左侧大图 + 右侧两张小图，或三等分，优先按现有视觉实现。
- 4 张：2 x 2 网格。

不要固定永远显示 4 个灰色格子。项目只有几张图，就展示几张图。

### 4.2 项目文字

项目卡片下方保留：

- 项目名称。
- 最后更新时间。

更新时间用同一套格式化方法，首页和所有项目保持一致。

## 五、所有项目页面规则

箭头 2 指向左侧「所有项目」入口。

点击「所有项目」后：

- 展示所有用户自己的生成项目。
- 数据与首页「最近项目」同源。
- 排序默认与最近项目一致：`updatedAt` 倒序。
- 不展示首页中的「新建项目」卡片。

也就是说：

- 首页最近项目区域可以有「新建项目」卡片。
- 所有项目页面不需要「新建项目」功能卡片，只展示已有项目。

如果所有项目为空：

- 展示简单空状态：`还没有生成项目`
- 可选说明：`完成一次生成后，项目会显示在这里。`
- 不需要营销式引导。

## 六、右上角状态区域

箭头 3 指向右上角状态区。

### 6.1 隐藏 AI 标识胶囊

当前右上角的 `AI 生成标识已开启` 胶囊可以隐藏起来。

要求：

- 默认不展示这个胶囊。
- 不要删除 AI 标识相关底层状态，生成图片仍然要保留 `aiGenerated: true` 或项目已有合规字段。
- 如果未来需要在设置里展示 AI 标识开关，可以保留类型和状态，但首页顶部不要显示。

### 6.2 通知铃铛默认置灰

通知小铃铛在没有新消息时默认为置灰状态。

建议状态：

```ts
export type NotificationState = {
  unreadCount: number;
};
```

展示规则：

- `unreadCount === 0`：
  - 铃铛置灰。
  - 不显示红点。
  - 不显示蓝色高亮圆形背景。
- `unreadCount > 0`：
  - 可以显示蓝色或项目主色高亮。
  - 显示红点或数字角标。

本阶段只要求无消息置灰。如果项目暂时没有消息系统，可以先用 `unreadCount = 0` 的静态状态，但不要把铃铛做成高亮有消息状态。

## 七、组件实现建议

### 7.1 项目封面组件

建议抽出或改造一个小组件：

```tsx
type ProjectPreviewGridProps = {
  images: GeneratedProjectImage[];
};
```

职责：

- 接收项目图片。
- 内部只取最多 4 张或由父级传入最多 4 张。
- 根据数量渲染不同布局。

不要在父组件里写大量重复 JSX。

### 7.2 最近项目组件

`RecentProjectsSection` 建议接收：

```ts
type RecentProjectsSectionProps = {
  projects: GeneratedProject[];
  onOpenAllProjects: () => void;
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
};
```

首页可以保留「新建项目」卡片。

### 7.3 所有项目组件

`AllProjectsPage` 建议接收：

```ts
type AllProjectsPageProps = {
  projects: GeneratedProject[];
  onOpenProject: (projectId: string) => void;
};
```

所有项目页不要接收或渲染 `onCreateProject` 卡片，除非后续用户明确要求。

## 八、React 性能要求

按 `vercel-react-best-practices` 执行：

- 最近项目和所有项目从同一份 `projects` 状态派生，不要在 effect 中同步复制。
- 排序后的列表如果被多个组件使用，可以在父层用 `useMemo`，依赖只放 `projects`。
- 项目 id 到项目对象的高频查找可用 `Map`，但本阶段如果只是列表渲染，不要过度抽象。
- 点击「查看全部」这类路由切换可直接事件处理；如果页面较重，可以用 `startTransition`。
- 项目封面组件不要在父组件函数体内定义。
- 不要引入新图片网格依赖；Tailwind grid 足够。

## 九、验收标准

完成后逐项检查：

1. 首页「最近项目」展示的是用户生成项目，不是随意占位项目。
2. 项目封面来自该项目内部的生成图片。
3. 1 张图的项目只展示 1 张图。
4. 2 张图的项目只展示 2 张图。
5. 3 张图的项目只展示 3 张图。
6. 4 张及以上的项目最多展示 4 张图。
7. 首页「最近项目」和「所有项目」使用同一份项目数据。
8. 点击左侧「所有项目」后，只展示用户已有项目，不展示「新建项目」卡片。
9. 首页顶部不再显示 `AI 生成标识已开启` 胶囊。
10. 生成图片数据仍保留 AI 标识字段，不因隐藏胶囊而丢失合规信息。
11. 没有新消息时，通知铃铛是置灰状态。
12. 没有新消息时，通知铃铛不显示红点、不显示蓝色高亮背景。
13. 有新消息状态预留清晰，未来可通过 `unreadCount > 0` 高亮。

## 十、建议验证命令

先查看 `package.json` 中实际脚本和包管理器，再运行已有检查。常见命令示例：

```bash
npm run typecheck
npm run lint
npm run build
```

如果项目没有对应脚本，不要编造命令，在最终回复中说明缺失。

视觉验证：

- 启动本地开发服务。
- 查看首页最近项目。
- 点击「查看全部」或左侧「所有项目」。
- 对比两处项目数据是否一致。
- 检查右上角 AI 标识胶囊是否隐藏。
- 检查无消息时小铃铛是否为置灰状态。
