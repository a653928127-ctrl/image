# Image2 首页品牌、收起侧边栏、Composer 阴影与最近项目描边修正开发文档 v43

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮只处理用户最新两张截图中标注的 5 个首页 / 收起侧边栏细节，不要顺手重做画布工具栏、灵感采集瀑布流或生成逻辑。

## 一、用户最新截图输入

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-b792221b-9b47-44a2-8468-9a0d300df58a.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-ce747383-3f8c-45b0-8f82-00e46ee4515a.png
```

截图一标注含义：

| 标注 | 区域 | 要求 |
| --- | --- | --- |
| 圈 1 | 首页标题前 image2 logo | 改成深色底 + 白色 logo |
| 圈 2 | 首页 composer 下方模型快捷选择模块 | 整块去掉 |
| 圈 3 | 侧边栏收起态顶部 Mac 红黄绿按钮 | 三个按钮不属于侧边栏范围；收起态侧边栏上方区域要向下缩短，不能和三色按钮重叠；展开态保持原样 |
| 箭头 4 | 首页输入对话框 / composer | 增加阴影，阴影参考截图二 |
| 圈 5 | 首页最近项目卡片外圈描边 | 描边颜色改为 `#E4E4E4` |

截图二是阴影参考，不要求复刻截图二页面，只参考输入框阴影的质感：白色大卡片、轻边框、柔和下投影。

## 二、必须保持不变的范围

1. 不要改变首页整体工作流：输入 prompt、上传图片、思考模式、选择模型、发送生成仍然可用。
2. 不要删除 composer 右侧内部的模型选择器。用户说去掉的是截图圈 2 的 composer 下方模型快捷模块，不是输入框内部当前模型下拉。
3. 不要改变侧边栏展开态。展开态的 Mac 三色按钮、logo、收起按钮位置保持当前设计。
4. 不要改画布页右侧对话栏、底部工具条、画框工具、抓手工具等 v42 范围。
5. 不要新增依赖。样式使用 Tailwind / 现有组件 / 项目已有 icon。

## 三、优先检查文件

```text
src/components/generation/NewProjectPage.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/ComposerToolPanel.tsx
src/components/generation/ModelPicker.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/icons/figma/index.tsx
src/app/App.tsx
```

当前代码定位提示：

1. 首页标题区域在 `NewProjectPage.tsx`，当前使用：

```tsx
<FigmaImage2Logo variant="home" />
<h1>一站收藏 一键生成</h1>
```

2. `FigmaImage2Logo variant="home"` 在 `src/components/icons/figma/index.tsx` 中会使用 `FigmaHomeBrandMarkIcon`，当前是绿色底黑色标志。
3. 首页 composer 下方模型快捷模块来自 `NewProjectPage.tsx` 中的：

```tsx
<ComposerToolPanel
  mode={activeComposerTool}
  providers={providers}
  selectedProviderId={selectedProviderId}
  onSelectProvider={onSelectProvider}
/>
```

并且 `activeComposerTool` 初始值当前是 `"model"`，所以首页默认展示模型快捷按钮。
4. 首页输入框卡片在 `GenerationComposer.tsx` 根节点，当前 class 类似：

```tsx
className="... rounded-[24px] border border-[#e5e5e2] bg-white ... shadow-none"
```

5. 最近项目卡片外圈在 `ProjectPreviewCard.tsx` 中，项目卡片封面当前使用：

```tsx
border border-white
```

创建卡片当前使用：

```tsx
border border-dashed border-zinc-300
```

6. 收起侧边栏在 `Sidebar.tsx`，当前 `<aside>` 仍然 `h-screen p-3`，内部容器也 `min-h-0 w-full flex-col rounded-[20px]...`，导致收起态容器可能顶到 Mac 三色按钮区域。

## 四、问题 1：首页标题前 logo 改成深色底 + 白色 logo

### 当前问题

截图圈 1 中首页标题前的 logo 现在是绿色底黑色标志。用户要求改为深色底 + 白色 logo。

### 目标

首页标题行：

```text
[深色圆形底 + 白色 image2 标志] image 一站收藏 一键生成
```

这里的圆形品牌 mark 应和侧边栏深色版本一致：

```text
圆形底: #1E1E1E / #18181B / 近黑
标志: #FFFFFF
```

### 实现要求

1. 优先修改 `NewProjectPage.tsx`，不要为了首页全局改坏所有 logo。
2. 推荐把：

```tsx
<FigmaImage2Logo variant="home" />
```

改成：

```tsx
<FigmaImage2Logo variant="sidebar" />
```

或给 `FigmaImage2Logo` 增加更明确的 variant：

```ts
variant?: "sidebar" | "home" | "homeDark"
```

然后首页使用 `homeDark`。

3. 如果使用 `variant="sidebar"`，确认 wordmark 仍是黑色可见，圆形 mark 是深色底白色标志。
4. 不要把侧边栏 logo 改成绿色。
5. 不要把右侧对话 AI avatar 或其他绿色五角星 / 绿色状态点误改。

### 验收

- 首页标题前 logo 是深色圆底白色标志。
- `image` 字样仍清晰可见。
- 侧边栏展开态 logo 不回退。
- 画布对话中的 AI 头像不受影响。

## 五、问题 2：去掉首页 composer 下方模型快捷选择模块

### 当前问题

截图圈 2 指向一排模型快捷项：

```text
GPT image2 / Nano Banana Pro / 1 / 2 / 3
```

用户要求去掉这一模块。

### 目标

首页只保留 composer 内部右侧的当前模型下拉，不再在 composer 下方显示整排快捷模型按钮。

保留：

```text
输入框内部右下角：GPT image2 + 下拉箭头
```

移除：

```text
输入框下方独立一排模型快捷 pills
```

### 实现要求

1. 修改 `NewProjectPage.tsx`。
2. 首页 generation screen 中不要渲染 `ComposerToolPanel` 的 `mode="model"` 模块。
3. 最简单安全方式：

```tsx
{activeComposerTool !== "model" ? (
  <ComposerToolPanel ... />
) : null}
```

但本轮截图只要求移除模型快捷模块。考虑到 v42 也要求取消上传后不要残留参考图面板，建议更保守：

```tsx
{activeComposerTool === "reference" && hasRealAttachments ? (
  <ComposerToolPanel mode="reference" ... />
) : null}
```

如果当前 `ComposerToolPanel` 只用于展示模型快捷项和参考图空面板，首页可以直接删除这段渲染。

4. 同时把首页 `activeComposerTool` 初始值从 `"model"` 改为不会触发可见面板的状态。可选方案：

```ts
const [activeComposerTool, setActiveComposerTool] =
  useState<ComposerToolMode | null>(null);
```

如果类型影响较多，也可以保留 state，但不渲染 `mode="model"` 的面板。

5. `GenerationComposer` 内部的 `ModelPicker` 仍然保留，点击下拉仍能打开模型选择。
6. `onSelectProvider`、`modelPickerOpen`、`onModelPickerOpenChange` 逻辑不要删除。

### 验收

- 首页 composer 下方不再出现模型快捷 pills。
- 输入框右下仍显示当前模型名称和下拉箭头。
- 点击输入框内模型选择器仍能打开模型弹窗并切换模型。
- 最近项目区域上移后布局不拥挤，和 Figma 视觉保持舒服间距。

## 六、问题 3：收起侧边栏时，Mac 三色按钮不能和侧边栏重叠

### 当前问题

截图圈 3 中，侧边栏收起态上方区域和 Mac 红黄绿窗口按钮重叠。用户说明：三色按钮不包含在侧边栏范围内。因此侧边栏缩小时，上面区域要向下缩短 / 避让三色按钮；展开侧边栏后保持原样不变。

### 目标

展开态：

```text
保持当前设计，不变化。
```

收起态：

```text
Mac 红黄绿按钮位于窗口左上角，独立于侧边栏。
收起侧边栏的圆角容器从三色按钮下方开始，或至少不会覆盖/包住三色按钮。
收起 icon、logo、导航 icon 列表整体向下避让。
```

### 实现要求

1. 只改 `sidebarCollapsed === true` 的布局。
2. 不要移动展开态的三色按钮和展开态侧边栏。
3. 修改 `Sidebar.tsx` 中 `<aside>` 和内部容器 class。
4. 当前结构类似：

```tsx
<aside className="... h-screen ... p-3 ...">
  <div className="flex min-h-0 w-full flex-col rounded-[20px] ...">
```

收起态可改为：

```tsx
<aside
  className={cn(
    "font-cjk relative flex h-screen shrink-0 bg-[#f7f7f7] transition-[width] duration-300 ease-out",
    sidebarCollapsed ? "w-[76px] px-3 pb-3 pt-[52px]" : "w-[278px] p-3"
  )}
>
  <div
    className={cn(
      "flex min-h-0 w-full flex-col rounded-[20px] border border-white bg-[#fbfbfb] px-3 py-3",
      sidebarCollapsed ? "h-[calc(100vh-64px)]" : "h-full"
    )}
  >
```

具体数值以截图为准，原则是：

```text
收起态顶部留白足够容纳三色按钮。
收起态白色侧边栏容器不包住三色按钮。
展开态不改。
```

5. 收起态内部 drag region 不应再使用过高的 `h-[64px]` 造成二次下推或重叠。需要重新设置：

```tsx
sidebarCollapsed ? "h-0" : "h-4"
```

或更小高度。

6. 如果 Mac 三色按钮是 Tauri 原生窗口按钮 / 全局 overlay，不要尝试在 React 里重新画一套按钮。这里只调整侧边栏避让。
7. 收起态的收起 / 展开 icon 仍在 logo 上方，保留 v42 要求。
8. 收起态 hover tooltip 仍能显示，不被顶部留白裁切。

### 验收

- 收起侧边栏时，三色按钮不在侧边栏白色圆角容器内。
- 三色按钮和侧边栏容器没有视觉重叠。
- 展开侧边栏后页面和之前完全一致。
- 收起 / 展开切换动画不跳动、不把内容挤出窗口。

## 七、问题 4：首页 composer 增加参考截图二的柔和阴影

### 当前问题

截图箭头 4 指向首页输入对话框。当前 composer 阴影很弱或没有阴影，用户要求加上阴影，参考截图二中的大输入框卡片。

### 目标

首页 composer 是白色圆角输入卡片：

```text
白色背景
浅边框
柔和、扩散、下方可见的阴影
不要过重，不要像 modal
```

参考截图二视觉：卡片边缘轻微灰线，底部有柔和阴影。

### 实现要求

1. 修改 `GenerationComposer.tsx` 根节点样式。
2. 当前根节点有 `shadow-none`，需要去掉。
3. 加入柔和阴影，例如：

```tsx
shadow-[0_18px_45px_rgba(15,23,42,0.08)]
```

或更接近截图二：

```tsx
shadow-[0_18px_55px_rgba(15,23,42,0.10)]
```

4. 边框保持浅色：

```text
border-[#E5E5E2] 或 Figma 实际值
```

5. 如果 `GenerationComposer` 同时用于画布右侧对话栏，需要确认阴影是否也会影响画布右侧底部 composer。用户本轮只指出首页 composer：
   - 推荐给 `GenerationComposer` 新增可选 prop：

```ts
surface?: "home" | "sidebar" | "default";
```

   - 首页传 `surface="home"`，只给首页加截图二阴影。
   - 画布右侧栏保持原有紧凑样式，避免变重。

6. 如果不新增 prop，直接全局加阴影也要手动检查画布右侧 composer 是否还符合 Figma。更推荐新增 prop，范围更稳。

建议代码方向：

```tsx
type GenerationComposerProps = {
  ...
  surface?: "home" | "sidebar";
};

export function GenerationComposer({ surface = "home", ... }) {
  const isHomeSurface = surface === "home";

  return (
    <div
      className={cn(
        "font-cjk mx-auto mt-6 w-full max-w-[731px] rounded-[24px] border border-[#e5e5e2] bg-white px-4 py-3",
        isHomeSurface
          ? "shadow-[0_18px_55px_rgba(15,23,42,0.10)]"
          : "shadow-none"
      )}
    >
```

画布侧边栏调用处传：

```tsx
<GenerationComposer surface="sidebar" ... />
```

首页调用处传：

```tsx
<GenerationComposer surface="home" ... />
```

### 验收

- 首页 composer 有明显但柔和的阴影。
- 阴影不影响输入框内部按钮点击。
- 画布右侧 composer 不被错误加重，除非视觉确认仍符合 Figma。
- 阴影不会被父容器 overflow 裁掉。

## 八、问题 5：最近项目卡片外圈描边颜色改为 `#E4E4E4`

### 当前问题

截图圈 5 中，最近项目卡片外圈描边颜色不对。用户要求外圈描边颜色为：

```text
#E4E4E4
```

### 目标

首页最近项目区域中，每个项目封面卡片外圈都使用 `#E4E4E4` 描边。

包括：

```text
已有项目封面卡片
空封面占位项目
新建项目 + 卡片
```

如果 Figma 中新建项目卡片仍是虚线，可保留虚线样式，但颜色必须是 `#E4E4E4`。

### 实现要求

1. 修改 `ProjectPreviewCard.tsx`。
2. 项目封面容器当前可能是：

```tsx
className="h-[172px] overflow-hidden rounded-xl border border-white bg-zinc-100 ..."
```

改为：

```tsx
className="h-[172px] overflow-hidden rounded-xl border border-[#E4E4E4] bg-zinc-100 ..."
```

3. 创建卡片当前可能是：

```tsx
border border-dashed border-zinc-300
```

改为：

```tsx
border border-dashed border-[#E4E4E4]
```

4. 内部拼图图片之间的分隔线可以继续用 `border-white/40`，用户说的是「外圈描边」，不要把内部分隔线也全部改灰，避免拼图变脏。
5. hover 时可以略微加深，但默认态必须是 `#E4E4E4`。

### 验收

- 最近项目所有卡片外圈默认描边是 `#E4E4E4`。
- 新建项目卡片外圈颜色也是 `#E4E4E4`。
- 图片拼图内部白色分割线保留。
- 卡片标题、时间、操作菜单不受影响。

## 九、建议执行顺序

1. 改首页 logo：`NewProjectPage.tsx` / `FigmaImage2Logo` variant。
2. 移除首页 composer 下方模型快捷模块：`NewProjectPage.tsx`。
3. 给首页 composer 加阴影：优先给 `GenerationComposer` 增加 `surface` prop，首页传 `home`，画布侧栏传 `sidebar`。
4. 改最近项目卡片描边：`ProjectPreviewCard.tsx`。
5. 最后改收起侧边栏顶部避让：`Sidebar.tsx`，单独检查展开态不变化。

## 十、验证要求

先检查 `package.json`，使用项目现有脚本。通常至少运行：

```bash
npm run typecheck
npm run lint
```

如果 lint 暂时有既有问题，至少运行 `npm run typecheck` 并说明。

视觉验证：

1. 打开首页展开侧边栏：
   - 展开态保持原样。
   - 首页标题 logo 是深色底白色标志。
   - composer 下方没有模型快捷 pills。
   - composer 有柔和阴影。
   - 最近项目外圈描边为 `#E4E4E4`。
2. 点击收起侧边栏：
   - 三色按钮和侧边栏容器不重叠。
   - 收起态侧边栏从三色按钮下方开始或明显避让。
   - 收起 icon 仍在 logo 上方。
   - hover tooltip 仍正常。
3. 画布页：
   - 右侧 composer 没有被首页阴影误伤成过重卡片。
   - 模型下拉仍能使用。

## 十一、最终回复用户时说明

完成后按这 5 点逐项说明：

1. 首页 logo 已改为深色底白色标志。
2. 首页 composer 下方模型快捷模块已移除，输入框内模型下拉保留。
3. 收起侧边栏已避让 Mac 三色按钮，展开态不变。
4. 首页 composer 已加参考图二风格柔和阴影。
5. 最近项目外圈描边已改为 `#E4E4E4`。

并说明运行了哪些检查。
