# Image2 标记语义识别、失败记录清理、最近项目菜单与 Composer 细节修正开发文档 v45

> 本文档给下一轮 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求读取 `.codex/skills/vercel-react-best-practices/SKILL.md`。本轮是 v44 后的修正：标记信息必须是“识别到用户标记的是什么”，不是坐标；失败记录不展示图片和多余图标；首页最近项目三点菜单、输入光标和 composer 阴影继续按用户截图修正。

## 一、用户最新截图输入

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-0f175ee9-ad22-4384-a19f-cfbc0975de9a.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-831db8d9-46f6-4af4-86da-3682b9dc454b.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-8c7e0964-5814-42cd-9ba9-3eb9a24c67c4.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-b53695be-5fd2-4fa8-983d-f79831c92b5c.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-f4a19345-d63a-4985-be6f-2a780003c543.png
```

问题映射：

| 编号 | 区域 | 要求 |
| --- | --- | --- |
| 1 | 画布记号信息 | 标记信息不是坐标位置，而是自动识别用户标记的是什么，例如狗、猫、沙发、人物、背景等 |
| 2 | 右侧生成失败记录 | 如果生成失败，就不展示图片 |
| 3 | 右侧对话失败记录 | 截图二画圈的绿色星标 icon 和黑色 AI 头像都去掉 |
| 4 | 首页最近项目三点菜单 | 三点 icon 只在 hover 对应项目时展示；hover 项目时是深色反馈，不是高亮反馈 |
| 5 | 首页 composer 输入框 | 对话框内要有一闪一闪的竖线光标 |
| 6 | 首页 composer 阴影 | 阴影参考截图五，尽量做到一致 |

## 二、当前代码定位

重点文件：

```text
src/features/generation/canvas-marker-target-summary.ts
src/components/canvas/SelectedMarkerContextChip.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/features/generation/canvas-instruction-context.ts
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasGenerationPreviewOverlay.tsx
src/components/canvas/CanvasInlineAiTaskProgressCard.tsx
src/app/App.tsx
src/components/projects/ProjectPreviewCard.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/NewProjectPage.tsx
src/lib/tauri/commands.ts
src/features/generation/types.ts
```

当前已知问题：

1. `canvas-marker-target-summary.ts` 当前 `describeMarkerTarget()` 输出类似：

```text
已标记图片位置 79%, 75%
```

这不符合用户要求。

2. `SelectedMarkerContextChip.tsx` 当前还会展示：

```text
targetSummary · 像素 811, 765
```

用户不希望把坐标当成标记信息。

3. `CanvasGenerationConversationList.tsx` 当前失败记录仍可能展示：

```ts
const previewUrl = firstResult?.imageUrl ?? record.progress?.previewUrl;
const shouldShowPreviewArea = record.status === "running" || Boolean(previewUrl);
```

如果 failed 记录保留了 `progress.previewUrl`，仍会显示图片。

4. `CanvasGenerationConversationList.tsx` 当前生成消息中显示：

```tsx
<FigmaModelStarIcon ... />
<FigmaImage2AssistantAvatarIcon ... />
```

截图二圈出的正是这些 icon。

5. `ProjectPreviewCard.tsx` 当前三点菜单按钮常驻可见。

6. `GenerationComposer.tsx` 当前首页 shadow 为：

```text
shadow-[0_18px_55px_rgba(15,23,42,0.10)]
```

用户要求参考截图五做到更一致。

## 三、问题 1：标记信息必须识别“标记的是什么”，不是坐标

### 当前错误状态

当前 chip 文案类似：

```text
标记信息
记号 5
已标记图片位置 79%, 75% · 像素 811, 765
```

用户明确否定这种方案。标记信息不是位置在哪，而是要自动识别用户标记的对象或区域是什么。

### 目标状态

如果用户把 marker 放在狗身上，右侧 chip 应显示：

```text
标记信息
记号 5
已标记：狗
```

或：

```text
已识别：狗
```

如果放在猫、沙发、人物、植物、背景、衣服上，分别显示对应对象：

```text
已标记：猫
已标记：沙发
已标记：人物
已标记：绿植
已标记：背景墙
已标记：毛衣
```

坐标可以继续作为隐藏定位数据传给 AI，但不要作为用户看到的主信息。

### 必须实现的识别流程

仅靠 `imageRelativePoint` 无法知道“狗”这种语义对象。必须加入视觉识别步骤。

推荐实现：

1. 根据 marker 绑定图片和相对坐标，裁剪 marker 周围局部图。
2. 把局部图交给后端 / Tauri command 调用视觉模型识别。
3. 返回短中文对象名和置信度。
4. 前端缓存识别结果。
5. chip 展示识别结果。
6. AI 生成请求使用识别结果 + 坐标一起作为上下文。

### 新增类型

建议在 `src/features/generation/types.ts` 新增：

```ts
export type CanvasMarkerTargetRecognitionStatus =
  | "idle"
  | "recognizing"
  | "recognized"
  | "failed";

export type CanvasMarkerTargetRecognition = {
  markerId: string;
  imageNodeId: string;
  assetId: string;
  relativePoint: { x: number; y: number };
  targetLabel: string;
  targetDescription?: string;
  confidence?: number;
  updatedAt: string;
};
```

如果不想写入 `CanvasMarkerNode`，可以先只存在 React state/cache 中：

```ts
type MarkerRecognitionCache = Map<string, CanvasMarkerTargetRecognition>;
```

cache key 推荐：

```text
markerId + imageNodeId + assetId + rounded(relativeX, 2) + rounded(relativeY, 2)
```

### 新增图像裁剪工具

建议新增：

```text
src/features/generation/canvas-marker-crop.ts
```

功能：

```ts
export async function createMarkerTargetCropDataUrl({
  imageUrl,
  relativePoint,
  cropRatio = 0.28
}): Promise<string>
```

要求：

1. 以 marker 为中心裁剪图片局部。
2. 裁剪区域不要太小，否则无法识别完整狗/猫；建议短边 24%-32%。
3. 边缘处要自动 clamp，避免超出图片。
4. 输出 JPEG 或 PNG data URL。
5. 不能在 render 期间调用；只能在 effect / event / debounced worker 中调用。

### 新增后端识别 command

不要在 React 层暴露模型 key。通过 Tauri command 或现有安全 API 层识别。

建议新增 wrapper：

```text
src/lib/tauri/commands.ts
```

```ts
export type RecognizeCanvasMarkerTargetRequest = {
  providerId: string;
  modelId: string;
  imageDataUrl: string;
  markerLabel: string;
};

export type RecognizeCanvasMarkerTargetResponse = {
  targetLabel: string;
  targetDescription?: string;
  confidence?: number;
};

export function recognizeCanvasMarkerTarget(
  request: RecognizeCanvasMarkerTargetRequest
) {
  return invokeCommand<RecognizeCanvasMarkerTargetResponse>(
    "recognize_canvas_marker_target",
    { request }
  );
}
```

后端 prompt 要极简：

```text
请识别图片中心标记附近最主要的对象或区域，只返回一个简短中文名词。
例如：狗、猫、沙发、人物、绿植、背景墙、衣服、杯子。
不要返回坐标，不要解释。
```

如果暂时没有独立视觉模型 command，可先复用已有支持视觉的 provider，但仍必须走 Tauri/后端边界。

### 前端识别触发

在 `CanvasGenerationSidebar.tsx` 或专用 hook 中新增：

```text
src/components/canvas/useMarkerTargetRecognition.ts
```

触发条件：

1. marker 被选中。
2. marker 有 `linkedImageNodeId` 和 `imageRelativePoint`。
3. chip 没被用户 dismiss。
4. cache 中没有当前 marker+位置的结果。

拖动 marker 时：

1. 不要每一帧请求识别。
2. marker 位置变化后 debounce 400-700ms。
3. 识别中 chip 显示：

```text
正在识别标记对象...
```

识别成功：

```text
已标记：狗
```

识别失败：

```text
暂未识别到具体对象
```

不要回退显示坐标。

### 修改 `describeMarkerTarget()`

`src/features/generation/canvas-marker-target-summary.ts` 中：

1. 不要再把坐标作为主 summary。
2. 改成接收 recognition：

```ts
export function describeMarkerTarget({
  recognition,
  linkedImageNodeId
}: {
  recognition?: CanvasMarkerTargetRecognition | null;
  linkedImageNodeId?: string;
}) {
  if (recognition?.targetLabel) {
    return `已标记：${recognition.targetLabel}`;
  }
  if (linkedImageNodeId) {
    return "正在识别标记对象...";
  }
  return "请把记号放到要编辑的图片对象上";
}
```

3. 坐标 formatting 可以保留给 prompt，不给 UI 主文案。

### 修改 chip UI

`SelectedMarkerContextChip.tsx`：

1. 删除用户可见的 `像素 x,y`。
2. 不显示百分比坐标。
3. 显示 target label / target description。
4. 可选在 tooltip/title 中保留调试坐标，但不要在主界面展示。

### AI prompt 上下文

`createMarkerPromptContext()` 仍必须包含坐标，但要把对象语义放在前面：

```text
[画布标记上下文]
用户选中了记号 5。
系统识别该记号标记的是：狗。
该记号位于当前图片内 x=79%, y=75%，像素约 811,765。
用户提到“这里 / 这个 / 这只狗 / 标记的位置 / 记号 5”时，均指向这只狗附近区域。
请优先围绕该标记对象执行编辑，不要泛泛处理整张图片。
```

### 验收

- marker 放到狗身上，chip 显示「已标记：狗」，不显示坐标。
- marker 移到沙发，等待 debounce 后 chip 更新为「已标记：沙发」或相近语义。
- marker 移到图片外，chip 提示把记号放到图片对象上。
- 发送 AI 请求时，prompt/context 同时包含识别对象和隐藏坐标。

## 四、问题 2：生成失败后不展示图片

### 当前问题

失败记录仍可能展示图片，因为 `previewUrl` 取自：

```ts
firstResult?.imageUrl ?? record.progress?.previewUrl
```

如果失败记录里 `progress.previewUrl` 是参考图或 mask preview，就会继续显示图片。用户要求失败就不展示图片。

### 实现要求

#### 4.1 UI 层硬限制

修改 `CanvasGenerationConversationList.tsx`：

```ts
const isFailed = record.status === "failed";
const previewUrl = isFailed ? undefined : firstResult?.imageUrl ?? record.progress?.previewUrl;
const shouldShowPreviewArea =
  record.status === "running" || (!isFailed && Boolean(previewUrl));
```

更明确：

```tsx
{record.status === "failed" ? null : record.status === "running" ? (
  <CanvasGenerationPreviewShimmer ... />
) : previewUrl ? (
  <img ... />
) : null}
```

#### 4.2 数据层清理

在 `App.tsx` 中，更新 failed record 时不要保留 previewUrl：

普通生成失败处：

```ts
updateAiGenerationRecord(recordId, {
  status: "failed",
  progress: {
    phase: "failed",
    previewKind: "skeleton",
    previewUrl: undefined,
    ...
  },
  results: [],
  resultAssetIds: []
});
```

Canvas action 失败处也同样清理：

```ts
progress.previewUrl = undefined
results = []
resultAssetIds = []
```

#### 4.3 画布浮层失败也不展示图片

检查：

```text
src/components/canvas/CanvasGenerationPreviewOverlay.tsx
src/components/canvas/CanvasInlineAiTaskProgressCard.tsx
```

失败状态只显示错误文字 / 状态，不显示预览图或灰色图片占位。

### 验收

- 生成失败记录不显示任何图片，包括参考图、源图、mask 预览、灰色占位。
- 成功记录仍显示结果图。
- running 记录仍可显示 shimmer 或生成中预览。
- 失败后右侧记录高度更紧凑。

## 五、问题 3：去掉截图二圈出的绿色星标和黑色 AI 头像

### 当前问题

截图二圈出的两个元素：

1. 模型/日期行前面的绿色星标。
2. 失败状态行前面的黑色 image2 AI 头像。

当前代码位置：

```text
src/components/canvas/CanvasGenerationConversationList.tsx
```

```tsx
<FigmaModelStarIcon ... />
...
<FigmaImage2AssistantAvatarIcon ... />
```

### 实现要求

1. 从 `CanvasGenerationMessageCard` 中移除 `FigmaModelStarIcon` 渲染。
2. 从 footer/status 行中移除 `FigmaImage2AssistantAvatarIcon` 渲染。
3. 清理不再使用的 import：

```ts
FigmaImage2AssistantAvatarIcon,
FigmaModelStarIcon
```

4. 移除后保持文字对齐：

```text
model/date 行：providerName + date
footer 行：生成失败 / 生成完成 / 努力生成中... + 耗时
```

5. 如果只想影响 failed 记录，也必须至少在 failed 状态隐藏；但用户说“画圈的都去掉”，推荐对所有状态统一移除，界面更干净。

### 验收

- 右侧对话记录不再出现绿色星标。
- 失败状态前不再出现黑色 AI 头像。
- 文案没有因为 icon 移除而错位。

## 六、问题 4：首页最近项目三点菜单只在 hover 对应项目时展示，hover 是深色反馈

### 当前问题

截图三箭头指向最近项目卡片右下角三点 icon。当前三点常驻显示。用户要求：

1. 鼠标未 hover 对应项目时，不展示三点 icon。
2. 鼠标 hover 到对应项目时，才展示该项目的三点 icon。
3. hover 项目时应增加深色反馈，不是高亮反馈。

### 代码位置

```text
src/components/projects/ProjectPreviewCard.tsx
```

### 实现要求

#### 6.1 三点 icon 显示规则

当前按钮类似：

```tsx
<button className="... text-zinc-400 ...">
  <MoreHorizontal />
</button>
```

改为：

```tsx
className={cn(
  "mt-0.5 flex h-[18px] w-[18px] ... transition-opacity",
  menuOpen
    ? "opacity-100"
    : "opacity-0 pointer-events-none group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
)}
```

要求：

1. 未 hover 时不可见。
2. hover 当前卡片时显示当前卡片的三点，其他卡片不显示。
3. 菜单打开时保持可见。
4. keyboard focus 时也显示，保证可访问性。

#### 6.2 hover 深色反馈

当前项目封面 hover 可能是：

```text
group-hover:opacity-90
```

需要做成“深色反馈”，不是高亮、发白、蓝色边框。

推荐：

```tsx
<div className="relative h-[172px] overflow-hidden rounded-xl border border-[#E4E4E4] bg-zinc-100">
  <ProjectPreviewGrid ... />
  <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/[0.06]" />
</div>
```

或：

```text
group-hover:brightness-[0.92]
```

但 overlay 更稳定。

不要用：

```text
hover:bg-white
hover:border-blue
高亮蓝色 ring
```

创建卡片 hover 也应偏深色反馈：

```text
border 保持 #E4E4E4
hover 背景可略微变深 #F2F2F2
```

### 验收

- 默认状态项目卡片没有三点 icon。
- hover 某个项目，只显示该项目三点 icon。
- 三点菜单打开后，按钮保持可见。
- hover 反馈是轻微变暗，不是变亮/高亮。

## 七、问题 5：Composer 内显示一闪一闪的竖线光标

### 当前问题

截图四标出输入框左侧应有一个闪烁竖线，像真实输入光标。当前 placeholder 静态显示，用户认为缺少闪烁光标。

### 目标

首页 composer 空输入状态下，输入区域左侧有 blinking caret。用户点击/进入页面后可以直接输入。

### 实现要求

1. 修改 `GenerationComposer.tsx`。
2. 给 Textarea 加 ref：

```ts
const textareaRef = useRef<HTMLTextAreaElement | null>(null);
```

3. 支持可选 prop：

```ts
autoFocus?: boolean;
showIdleCaret?: boolean;
```

首页 `NewProjectPage.tsx` 传：

```tsx
<GenerationComposer surface="home" autoFocus showIdleCaret ... />
```

画布右侧 composer 不强制 autoFocus，避免抢输入焦点。

4. mount 后 focus：

```ts
useEffect(() => {
  if (!autoFocus) return;
  const id = window.requestAnimationFrame(() => textareaRef.current?.focus());
  return () => window.cancelAnimationFrame(id);
}, [autoFocus]);
```

5. 设置 caret 颜色：

```tsx
className="... caret-[#1E1E1E]"
```

6. 如果 native caret 在 placeholder 下仍不明显，可以做 custom idle caret：

```tsx
{showIdleCaret && prompt.length === 0 && document.activeElement !== textarea ? (
  <span className="pointer-events-none absolute left-0 top-[...px] h-6 w-[2px] animate-[image2-caret-blink_1s_steps(1)_infinite] bg-[#1e1e1e]" />
) : null}
```

但优先用 native textarea caret，避免光标和输入文字不同步。

7. 如需自定义动画，在全局 CSS 加：

```css
@keyframes image2-caret-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}
```

### 验收

- 首页打开后 composer 内能看到闪烁竖线。
- 用户可直接输入。
- 输入文字后光标跟随文字位置。
- 画布右侧 composer 不会被无故抢焦点。

## 八、问题 6：Composer 阴影按截图五做一致

### 当前问题

截图五中的 Lovart composer 阴影更柔和、更宽、更贴近卡片下方。当前阴影还不够一致。

### 目标样式

参考截图五：

```text
白色大圆角输入卡片
浅灰边框
底部和周围有宽而柔的阴影
阴影不是黑硬边，也不是蓝光
```

### 实现要求

1. 修改 `GenerationComposer.tsx` 的 `surface === "home"` 样式。
2. 推荐 shadow：

```text
shadow-[0_30px_90px_rgba(15,23,42,0.14),0_8px_24px_rgba(15,23,42,0.06)]
```

如果视觉过重，可调为：

```text
shadow-[0_28px_80px_rgba(15,23,42,0.12),0_6px_18px_rgba(15,23,42,0.05)]
```

3. 边框建议更接近截图五：

```text
border-[#DDE2EA] 或 #E1E4EA
```

4. 首页 composer 高度 / 圆角不要因为阴影改变：

```text
rounded-[24px]
bg-white
```

5. 父容器不能裁剪 shadow。检查 `NewProjectPage.tsx` 父级是否 `overflow-hidden`：

```text
h-full overflow-hidden bg-[#f7f7f7]
```

页面整体可以 overflow hidden，但 composer 所在 section 不要把阴影裁掉。必要时给 composer 外层足够 margin / padding。

6. 只对首页 surface 使用该阴影。画布右侧 composer 保持轻量：

```text
surface="sidebar" => shadow-none 或 Figma 右侧栏样式
```

### 验收

- 首页 composer 阴影视觉接近截图五。
- 阴影底部明显、边缘柔和。
- 阴影不被裁切。
- 画布右侧 composer 不被误加大阴影。

## 九、建议执行顺序

1. 修失败记录：先隐藏 failed 图片，再移除星标和 AI 头像。
2. 修最近项目卡片三点菜单和 hover 深色反馈。
3. 修 composer 光标和首页阴影。
4. 最后做 marker 语义识别：
   - 先改 UI 不显示坐标。
   - 再加识别状态和缓存。
   - 再接后端视觉识别 command。
   - 最后把识别对象写入 AI prompt/context。

## 十、验证清单

先看 `package.json`，使用项目已有脚本。通常至少运行：

```bash
npm run typecheck
npm run lint
```

手动验证：

1. marker 放到狗身上，chip 显示「已标记：狗」，不显示百分比和像素。
2. marker 移到其他对象，chip 重新识别。
3. marker 识别失败时显示「暂未识别到具体对象」，不显示坐标。
4. 生成失败记录不显示任何图片。
5. 失败记录没有绿色星标和黑色 AI 头像。
6. 首页最近项目默认不显示三点；hover 对应项目才显示。
7. 最近项目 hover 是变暗反馈。
8. 首页 composer 有闪烁竖线。
9. 首页 composer 阴影接近截图五，画布 composer 不被误伤。

## 十一、最终回复用户时说明

完成后逐项说明：

1. 标记信息已改为识别对象，而不是位置坐标。
2. 失败记录已不展示图片。
3. 失败记录中圈出的星标和 AI 头像已去掉。
4. 最近项目三点菜单只在 hover 对应项目时展示，hover 反馈改为变暗。
5. Composer 已有闪烁输入光标。
6. Composer 阴影已按截图五调整。
7. 运行了哪些检查。
