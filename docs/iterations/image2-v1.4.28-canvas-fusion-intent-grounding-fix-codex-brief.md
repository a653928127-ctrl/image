# Image2 v1.4.28 融图标注意图识别与 Grounding 修复开发文档

> 本文档给 Codex 直接执行使用。开发前必须先阅读项目根目录 `AGENTS.md`，并按要求参考 `.codex/skills/vercel-react-best-practices/SKILL.md`。本次不是新增一个按钮，而是修复融图最核心的竞争力：用户用画笔圈主体、用画笔或箭头指向目标图、再用自然语言下指令时，系统必须准确理解“谁是素材、谁是背景、放到哪里、怎么融合”，然后再调用模型。

## 一、问题背景

用户实际操作：

```text
左侧有一张去背景后的狗图
用户用画笔圈住狗
用户用画笔画了一条箭头指向右侧草地背景图中间
用户输入：我要把这个狗狗放进箭头所指的图片中间
```

当前错误结果：

```text
AI 没有理解狗图、箭头和目标背景之间的关系。
生成结果变成了完全无关的新图，或者只是普通文生图。
```

这说明当前流程没有把用户标注转成足够明确的结构化任务。不能把“画布截图 + prompt”直接丢给模型碰运气，必须先在前端 / 后端做 grounding。

## 二、根因定位

结合现有代码，当前至少有以下风险点：

### 2.1 多图上下文仍然被单图 primary image 思路限制

文件：

```text
src/features/generation/canvas-instruction-context.ts
```

当前 `collectCanvasSelectionContext()` 虽然收集了多张 `imageNodes`，但 `arrows` 和 `brushMarks` 的 `imageBounds` / `imageRelativeBounds` 仍然主要围绕 `primaryImageNode` 计算。

问题：

- 用户选中狗图 + 背景图时，primary image 可能是狗图。
- 箭头终点落在背景图，但 `toArrowContext()` 可能只按 primary image 去算。
- 画笔圈住狗可能被识别为 primary image 的局部编辑，而不是素材主体 mask。

### 2.2 手绘箭头没有被识别成箭头

用户经常不会切换到标准 arrow 工具，而是直接用画笔画箭头。

当前代码只对：

```ts
node.type === "shape" && node.shape === "arrow"
```

做箭头识别。画笔箭头只是 `brushMarks`，会被当作普通涂抹区域。

结果：

```text
“从狗指向草地中间”的空间关系丢失。
```

### 2.3 融图计划不够强

文件：

```text
src/features/generation/canvas-fusion-plan.ts
```

当前已有 `buildCanvasFusionPlan()`，但还需要增强：

- 不能只用 `arrows`，还要从 brush path 中识别手绘箭头。
- 不能只输出 `targetRelativePoint`，还要输出 source subject、target placement、rough composite、subject mask、annotated crop。
- 不能只给模型一段笼统 prompt，必须给模型结构化任务和图像级参考。

### 2.4 模型调用可能仍在做普通生成

如果最终请求没有携带清晰的 `canvasFusionPlan`、多图 asset、mask、rough composite，后端很可能退化成普通文生图或普通图生图。

必须保证：

```text
multi_image_fusion 模式下，后端拿到的不是一句 prompt，而是一份可执行的融合计划。
```

## 三、本次目标

本次修复目标只有一个：

```text
让截图场景稳定生成正确结果：把被画笔圈住的狗自然放入箭头指向的背景图中间。
```

必须达到：

1. 系统能识别画笔圈住的是“狗这个主体”。
2. 系统能识别手绘箭头从狗图指向背景图。
3. 系统能识别箭头落点是背景图中的目标位置。
4. 系统能把用户 prompt 解析为 `insert_subject_into_scene`。
5. 生成前确认弹窗能展示：

```text
素材：狗图
目标：草地背景图
位置：箭头所指位置 / 图片中间
动作：把狗融合进背景
```

6. 后端必须使用真实多图编辑或可靠分步 pipeline，不能普通文生图。
7. 生成结果不能出现画笔、箭头、文字标注。

## 四、数据结构增强

### 4.1 增强画布标注类型

文件：

```text
src/features/generation/types.ts
```

新增：

```ts
export type CanvasAnnotationGestureKind =
  | "lasso"
  | "brush_arrow"
  | "underline"
  | "scribble"
  | "unknown";

export type CanvasImageLink = {
  imageNodeId: string;
  role: "source_subject" | "target_scene" | "reference" | "unknown";
  relativeBounds?: { x: number; y: number; width: number; height: number };
  relativePoint?: { x: number; y: number };
  confidence: number;
};
```

扩展 `brushMarks`：

```ts
brushMarks: Array<{
  nodeId: string;
  bounds: { x: number; y: number; width: number; height: number };
  imageBounds?: { x: number; y: number; width: number; height: number };
  imageRelativeBounds?: { x: number; y: number; width: number; height: number };
  color?: string;
  gestureKind?: CanvasAnnotationGestureKind;
  linkedImages?: CanvasImageLink[];
  arrowLike?: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    confidence: number;
  };
}>;
```

### 4.2 增强融图计划

扩展 `CanvasFusionPlan`：

```ts
export type CanvasFusionPlan = {
  mode: "multi_image_fusion";
  intent: "image_fusion";
  operation: "insert_subject_into_scene" | "replace_region" | "style_blend" | "unknown";
  prompt: string;
  normalizedInstruction: string;
  targetImageNodeId?: string;
  sourceImageNodeIds: string[];
  images: CanvasFusionImageInput[];
  placements: CanvasFusionPlacement[];
  textDirectives: CanvasAnnotationContext["textNotes"];
  arrows: CanvasAnnotationContext["arrows"];
  brushMarks: CanvasAnnotationContext["brushMarks"];
  sourceSubjectMasks?: Record<string, CanvasAiMaskPayload>;
  targetPlacementMasks?: Record<string, CanvasAiMaskPayload>;
  annotatedSelectionScreenshotPathOrUrl?: string;
  annotatedTargetScreenshotPathOrUrl?: string;
  roughCompositePathOrUrl?: string;
  promptForModel: string;
  negativePromptForModel: string;
  requiresUserConfirmation: boolean;
  confidence: number;
  warnings: string[];
};
```

## 五、多图标注 grounding 算法

新增或重构文件：

```text
src/features/generation/canvas-fusion-grounding.ts
```

导出：

```ts
export async function buildGroundedCanvasFusionPlan(args): Promise<CanvasFusionPlan | null>
```

### 5.1 第一步：收集所有图片和标注关系

不要只围绕 primary image 计算。要对每张选中图片建立索引：

```ts
const imagesById = new Map(imageNodes.map(...));
const imageBoundsById = new Map(...);
const annotationsByImageId = new Map<string, AnnotationRelation[]>();
```

对每个标注节点，判断它与所有图片的关系：

- 是否相交。
- 是否包含。
- 是否靠近。
- 画笔 path 的起点 / 终点分别落在哪张图。
- 箭头起点 / 终点分别落在哪张图。

输出关系示例：

```json
{
  "brush_lasso_1": {
    "gestureKind": "lasso",
    "linkedImages": [
      { "imageNodeId": "dog", "role": "source_subject", "confidence": 0.92 }
    ]
  },
  "brush_arrow_1": {
    "gestureKind": "brush_arrow",
    "arrowLike": {
      "from": { "x": 240, "y": 510 },
      "to": { "x": 520, "y": 390 },
      "confidence": 0.86
    },
    "linkedImages": [
      { "imageNodeId": "dog", "role": "source_subject", "confidence": 0.82 },
      { "imageNodeId": "grass", "role": "target_scene", "relativePoint": { "x": 0.45, "y": 0.48 }, "confidence": 0.9 }
    ]
  }
}
```

### 5.2 第二步：识别手绘箭头

画笔 path 需要判断是不是箭头。

启发式规则：

1. path 总长度明显大于 bounds 短边。
2. path 整体有主方向，而不是闭合圈。
3. 最后一段附近存在折返或分叉，形似箭头头部。
4. path 起点靠近素材图，终点靠近或落入目标图。
5. 如果用户 prompt 包含“箭头所指”，即使箭头形状不标准，也要更积极地识别 brush arrow。

新增函数：

```ts
export function inferBrushGestureKind(brushNode: CanvasBrushNode): {
  kind: CanvasAnnotationGestureKind;
  arrowLike?: { from: Point; to: Point; confidence: number };
  lassoLike?: { bounds: Bounds; confidence: number };
}
```

注意：

- 用户手画箭头不一定有标准箭头头。
- 如果 path 是从狗图附近画到背景图附近，且 prompt 说“箭头所指”，应按 `brush_arrow` 处理。
- 不要要求用户必须使用标准箭头工具。

### 5.3 第三步：识别画笔圈选主体

画笔圈可能不闭合，系统也要尽量理解。

规则：

- 画笔 bounds 与某张小图高度重叠。
- 圈选区域包住图片主体。
- 该图片不是最大背景图。
- prompt 中出现“这个狗狗 / 这个人 / 这个物体 / 把这个...”。

则：

```text
该图片 = source_subject
画笔 = source subject lasso
```

mask 生成：

- 如果素材图已经透明背景，优先直接使用 alpha mask。
- 如果画笔圈住素材，生成 lasso mask。
- 如果圈不闭合，按 bounds + path 扩张生成近似 mask。
- 如果 mask 失败，仍将整张素材图作为 source image，但在 plan warnings 中提示。

### 5.4 第四步：识别目标背景和放置位置

优先级：

1. 标准箭头或手绘箭头终点落入的图片 = target_scene。
2. prompt 中“箭头所指的图片”绑定到箭头终点图片。
3. prompt 中“图片中间 / 中间 / 中央”绑定到 target_scene 的中心点。
4. 如果箭头终点落点和“中间”冲突：
   - 箭头确定 target image。
   - “中间”确定 placement point 为 `{ x: 0.5, y: 0.5 }`。

截图场景应解析为：

```json
{
  "operation": "insert_subject_into_scene",
  "sourceImageNodeIds": ["dog-image"],
  "targetImageNodeId": "grass-image",
  "placements": [
    {
      "sourceImageNodeId": "dog-image",
      "targetImageNodeId": "grass-image",
      "targetRelativePoint": { "x": 0.5, "y": 0.5 },
      "description": "把狗放到箭头指向的背景图中间",
      "confidence": 0.9
    }
  ]
}
```

## 六、生成前必须展示“AI 已理解你的意思”

当前确认弹窗需要加强。用户必须看到系统理解结果。

文件：

```text
src/components/canvas/CanvasFusionConfirmDialog.tsx
```

弹窗必须展示：

```text
AI 已理解：
把【狗图】里的狗，放到【草地背景图】的中间位置。

素材主体：狗图，来自红色画笔圈选
目标背景：草地背景图，来自箭头终点
放置位置：图片中间
融合要求：自然光影、透视、阴影，不保留画笔和箭头
```

要求：

- 显示素材缩略图和目标缩略图。
- 在目标缩略图上叠加一个小圆点或十字，标出放置位置。
- 如果使用了画笔圈选，素材缩略图上显示圈选区域预览。
- 如果识别了手绘箭头，显示“已识别手绘箭头”。
- 如果识别置信度低，确认按钮默认不可点，提示用户补画箭头或重新框选。

按钮：

```text
取消
理解错了，重新选择
确认并开始融图
```

禁止：

- 不展示理解结果就直接生成。
- 只显示“箭头 0 个，画笔 2 个”这种技术统计。
- 明明没识别箭头，却允许用户以为系统识别了。

## 七、模型调用必须带强约束 prompt 和图像参考

多图融合请求不能只传用户原始 prompt。

后端必须收到：

```text
target image: 草地背景图
source image: 狗图
source subject mask: 狗的圈选或 alpha mask
target placement point/mask: 背景图中间或箭头落点
annotated selection screenshot: 用户原始画布标注截图
rough composite: 粗略把狗摆到背景图中间的参考图
promptForModel: 结构化融合指令
negativePromptForModel: 禁止项
```

### 7.1 promptForModel 模板

```text
Task: Insert the source subject into the target scene.

Target scene:
- Use the target image as the base scene.
- Preserve the target scene outside the insertion area.

Source subject:
- Use only the subject selected from the source image.
- Do not include the source image background.

Placement:
- Place the subject at the specified target point or region.
- Match the user's annotation: the source subject should be placed where the arrow points.
- If the user says "middle/center", place it in the center of the target scene.

Realism:
- Match scale, lighting, perspective, focus, color temperature, contact shadow, and occlusion.
- The final result must look like one natural photo.

Important:
- User brush strokes, arrows, labels, UI frames, and selection outlines are instructions only.
- They must NOT appear in the final image.

Original user instruction:
{userPrompt}
```

### 7.2 negativePromptForModel

```text
Do not generate a new unrelated scene.
Do not ignore the source subject.
Do not ignore the target scene.
Do not create a collage or sticker.
Do not include arrows, brush marks, red circles, text labels, UI, borders, or watermarks.
Do not replace the dog with another animal or object.
```

### 7.3 rough composite

必须生成 rough composite 作为强视觉 grounding。

流程：

1. 从 source image 抠出主体。
2. 按 targetRelativePoint 放到目标图上。
3. 按目标图宽度的 20%-35% 估算大小，或根据圈选区域 / prompt 调整。
4. 生成一张粗糙合成图，只给模型参考。

注意：

- rough composite 不是最终图。
- 最终仍由 AI 做自然融合。
- rough composite 不能包含用户画笔和箭头。

## 八、后端执行路径

后端 `multi_image_fusion` 必须独立处理，不能退化到普通文生图。

建议新增 command 或分支：

```text
run_generation(request.instructionMode === "multi_image_fusion")
```

必须校验：

- `canvasFusionPlan` 存在。
- `targetImageNodeId` 存在。
- 至少 1 个 `sourceImageNodeIds`。
- target image asset 可读。
- source image asset 可读。
- 当前模型支持多图参考或后端分步 pipeline。

如果任一条件失败：

```text
直接返回可读错误，不调用模型。
```

后端模型输入优先级：

1. `target image`
2. `source images`
3. `subject masks`
4. `target placement masks`
5. `rough composite`
6. `annotated screenshot`
7. `promptForModel`
8. `negativePromptForModel`

禁止：

- `multi_image_fusion` 没有 plan 时按 text-to-image 处理。
- 只把 annotated screenshot 当参考图，忽略原始 source / target image。
- 只把用户原始 prompt 传给模型。

## 九、结果校验

生成完成后要做基本自检，减少离谱结果进入画布。

至少检查：

- 输出图片可解码。
- 不是空白图、纯色图、错误占位图。
- 宽高符合目标。
- 不等于任一输入图。
- 不包含明显红圈、红箭头、UI 边框。

如可用视觉模型自检，增加：

```text
1. 狗是否出现在草地背景图中？
2. 背景是否仍然是用户选择的草地图？
3. 是否残留画笔圈或箭头？
4. 是否明显变成无关新图？
```

自检失败：

- 不覆盖画布。
- 右侧任务显示“结果未通过校验，未放入画布”。
- 如果用户在确认弹窗中勾选“允许失败自动重试 1 次”，才允许额外重试。
- 默认禁止偷偷重试消耗模型。

## 十、UI 和用户反馈

### 10.1 右侧输入区提示

当框选中包含多图和标注时，输入区提示：

```text
当前对话会理解框选图片、画笔圈选和箭头指向。
```

如果检测到手绘箭头：

```text
已识别手绘箭头：从狗图指向草地背景图。
```

如果没检测到箭头但 prompt 说“箭头所指”：

```text
没有识别到箭头，请重新画箭头或使用箭头工具。
```

### 10.2 对话列表任务卡

任务卡显示：

```text
AI 融图
素材：狗图
目标：草地背景图
位置：中间
状态：生成中
```

失败时不能只显示：

```text
error code: 524
```

要显示：

```text
融图失败：模型网络超时，请稍后重试。原图未被覆盖。
```

## 十一、验收标准

### 11.1 截图场景必须通过

用用户截图同类场景验收：

1. 放一张狗图。
2. 放一张草地背景图。
3. 用画笔圈住狗。
4. 用画笔画箭头，从狗指向草地背景。
5. 框选狗图、背景图、画笔圈和手绘箭头。
6. 输入：

```text
我要把这个狗狗放进箭头所指的图片中间
```

必须看到确认弹窗理解为：

```text
素材：狗
目标：草地背景
位置：中间
动作：插入并自然融合
```

生成结果必须：

- [ ] 狗出现在草地背景图中。
- [ ] 背景仍然是用户选中的草地背景，不是另一张随机图。
- [ ] 狗主体来自用户选中的狗图。
- [ ] 狗位置在图片中间或箭头所指区域。
- [ ] 没有红圈、箭头、文字或 UI 标记。
- [ ] 整体光影、透视、阴影尽量自然。

### 11.2 标准箭头工具也必须通过

- [ ] 用标准 arrow 工具从素材图指向目标图，能识别。
- [ ] 用画笔手绘箭头，也能识别。
- [ ] prompt 里写“箭头所指”，但没箭头时，必须提示用户补箭头。

### 11.3 多图角色识别

- [ ] 面积最大且被箭头指向的图识别为 target_scene。
- [ ] 被圈住的小图识别为 source_subject。
- [ ] 多张素材图时，确认弹窗列出每张素材对应关系。
- [ ] 低置信度时不直接生成。

### 11.4 模型调用

- [ ] `multi_image_fusion` 请求必须带 `canvasFusionPlan`。
- [ ] 后端必须收到 target image 和 source image。
- [ ] 后端必须收到 rough composite 或 placement grounding。
- [ ] 不允许退化为 text-to-image。
- [ ] 结果失败时不覆盖原图。

## 十二、建议实现步骤

1. 增强 `CanvasSelectionContext`，让 brush / arrow 与所有选中图片建立关系，而不是只绑定 primary image。
2. 新增 `inferBrushGestureKind()`，识别 lasso 和手绘箭头。
3. 重构 `buildCanvasFusionPlan()` 为 `buildGroundedCanvasFusionPlan()`。
4. 生成 source subject mask、target placement point/mask 和 rough composite。
5. 加强 `CanvasFusionConfirmDialog`，展示“AI 已理解”的自然语言结果和缩略图定位。
6. 后端为 `multi_image_fusion` 建独立执行分支。
7. 增加结果校验和可读错误。
8. 用截图场景做端到端验收。

## 十三、建议验证命令

先查看 `package.json`，使用项目已有脚本。通常需要运行：

```bash
npm run typecheck
npm run lint
npm run build
```

涉及 Tauri 后端和真实 AI 调用，还需要：

```bash
npm run tauri:dev
```

真实验收必须填入可用模型 key 后进行。只跑前端构建不算完成。

## 十四、交付说明要求

Codex 完成后必须说明：

- 手绘箭头如何从 brush path 中识别。
- 画笔圈选如何识别为 source subject。
- 多张图片如何判定 source / target。
- “箭头所指的图片中间”如何解析成 target image + center placement。
- 确认弹窗如何展示 AI 理解结果。
- 后端如何防止请求退化成普通文生图。
- rough composite / mask / structured prompt 如何传给模型。
- 结果校验如何避免无关图进入画布。
- 实际运行了哪些验证命令，哪些需要人工填 key 验收。
