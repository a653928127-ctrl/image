import type {
  CanvasAnnotationContext,
  CanvasAiMaskPayload,
  CanvasImageNode,
  CanvasMarkerContext,
  CanvasMarkerNode,
  CanvasInstructionMode,
  CanvasNode,
  CanvasSelectedImageInput,
  CanvasSelectionContext,
  CanvasShapeNode,
  GeneratedImageAsset
} from "@/features/generation/types";
import {
  getCanvasMarkerWorldPoint,
  getImageRelativePoint,
  getLineLikeWorldPoints,
  isCanvasBrushNode,
  isCanvasMarkerNode,
  isCanvasShapeNode,
  isCanvasTextNode
} from "@/components/canvas/canvas-node-utils";

const ANNOTATION_CONTEXT_PADDING = 160;
const ERASE_INTENT_PATTERNS = [/去掉/, /删掉/, /擦掉/, /移除/, /不要/, /清除/];
const EXPLICIT_MASK_ERASE_PATTERNS = [
  /橡皮擦/,
  /擦除涂抹/,
  /涂抹(?:的)?区域/,
  /涂掉/,
  /抹掉/,
  /\bmask\b/i
];
const ADD_INTENT_PATTERNS = [/加上/, /放上/, /添加/];
const FUSION_INTENT_PATTERNS = [
  /融图/,
  /融合/,
  /合成/,
  /合到/,
  /合并/,
  /放进/,
  /放入/,
  /放到/,
  /放在/,
  /加入/,
  /加到/,
  /移到/,
  /移入/,
  /置入/,
  /把.+(?:放|加|移|合).+(?:图|里面|中间|上|下|左|右)/,
  /combine|blend|merge|compose|composite|put .+ into/i
];
const EDIT_INTENT_PATTERNS = [/换成/, /改成/, /变成/, /替换/];
const STYLE_INTENT_PATTERNS = [/风格/, /颜色/, /红色/, /蓝色/, /绿色/, /变亮/, /变暗/];
const REMOVE_BACKGROUND_PATTERNS = [/去背景/, /去除背景/, /抠图/, /透明背景/];
const UPSCALE_PATTERNS = [/无损放大/, /高清/, /变清晰/, /超分/];
const TEXT_TO_IMAGE_PATTERNS = [
  /重新生成/,
  /另外生成/,
  /重新做/,
  /新生成/,
  /不要用这张/,
  /不要参考这张/,
  /不参考这张/,
  /不用这张/
];
const REPLACE_SELECTED_IMAGE_PATTERNS = [
  /替换当前/,
  /替换这张/,
  /覆盖原图/,
  /直接覆盖/,
  /直接改这张/,
  /用新图替换/
];
const SELECTED_IMAGE_REQUIRED_PATTERNS = [
  /这个/,
  /这张/,
  /这里/,
  /它/,
  /去背景/,
  /去除背景/,
  /抠图/,
  /透明背景/,
  /背景去掉/,
  /不要背景/,
  /移除背景/,
  /换成白底/,
  /白底/,
  /变清晰/,
  /高清/,
  /无损放大/,
  /修复画质/,
  /超分/,
  /删掉/,
  /去掉这里/,
  /移除这个/,
  /擦掉/,
  /不要这个/
];
const TEXT_NODE_PLACEHOLDER = "输入文字";
const MARKER_REFERENCE_PATTERN =
  /(?:记号|标记|marker)\s*([A-Za-z0-9一二三四五六七八九十]+)/gi;
const CHINESE_MARKER_NUMERALS: Record<string, string> = {
  一: "1",
  二: "2",
  三: "3",
  四: "4",
  五: "5",
  六: "6",
  七: "7",
  八: "8",
  九: "9",
  十: "10"
};

export function createCanvasSelectedImageInput(
  node: CanvasImageNode,
  asset: GeneratedImageAsset,
  sourcePathOrUrl: string
): CanvasSelectedImageInput {
  return {
    nodeId: node.id,
    assetId: asset.id,
    sourcePathOrUrl,
    width: asset.width,
    height: asset.height,
    canvasX: node.x,
    canvasY: node.y,
    canvasWidth: node.width,
    canvasHeight: node.height
  };
}

export function resolveCanvasInstructionMode({
  prompt,
  selectedImage,
  annotationContext,
  requestedMode
}: {
  prompt: string;
  selectedImage?: CanvasSelectedImageInput;
  annotationContext?: CanvasAnnotationContext;
  requestedMode?: CanvasInstructionMode;
}): CanvasInstructionMode {
  if (requestedMode && requestedMode !== "auto") {
    return requestedMode;
  }

  if (!selectedImage || shouldForceTextToImage(prompt)) {
    return "text_to_image";
  }

  if (hasAnnotationContext(annotationContext)) {
    return "canvas_annotated_edit";
  }

  return "selected_image_edit";
}

export async function collectCanvasSelectionContext({
  nodes,
  assets,
  selectedNodeIds,
  getSourcePathOrUrl,
  prompt
}: {
  nodes: CanvasNode[];
  assets: GeneratedImageAsset[];
  selectedNodeIds: string[];
  getSourcePathOrUrl: (asset: GeneratedImageAsset) => string;
  prompt?: string;
}): Promise<CanvasSelectionContext | null> {
  const selectedIdSet = new Set(selectedNodeIds);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const selectedNodes = selectedNodeIds.flatMap((nodeId) => {
    const node = nodesById.get(nodeId);
    return node ? [node] : [];
  });
  if (selectedNodes.length === 0) {
    return null;
  }

  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const selectedFrameIds = new Set(
    selectedNodes.flatMap((node) => (node.type === "frame" ? [node.id] : []))
  );
  const frameChildNodes = selectedFrameIds.size
    ? nodes.filter((node) => node.frameId && selectedFrameIds.has(node.frameId))
    : [];
  const effectiveSelectedNodes = dedupeCanvasNodes([
    ...selectedNodes,
    ...frameChildNodes
  ]);
  const selectedImageNodes = effectiveSelectedNodes.filter(
    (node): node is CanvasImageNode => node.type === "image"
  );
  const primaryImageNode = selectedImageNodes[0];
  const primaryImageAsset = primaryImageNode
    ? assetsById.get(primaryImageNode.assetId)
    : undefined;
  const nearbyNodes =
    selectedImageNodes.length > 0
      ? collectNearbyAnnotationNodesForImages(nodes, selectedIdSet, selectedImageNodes)
      : [];
  const promptReferencedMarkers = collectPromptReferencedMarkers(nodes, prompt ?? "");
  const contextNodes = dedupeCanvasNodes([
    ...effectiveSelectedNodes,
    ...nearbyNodes,
    ...promptReferencedMarkers
  ]);
  const contextIdSet = new Set(contextNodes.map((node) => node.id));
  const textNotes: CanvasSelectionContext["textNotes"] = [];
  const arrows: CanvasSelectionContext["arrows"] = [];
  const brushMarks: CanvasSelectionContext["brushMarks"] = [];
  const markers: CanvasSelectionContext["markers"] = [];
  const imageNodes = selectedImageNodes.flatMap((node) => {
    const asset = assetsById.get(node.assetId);
    return asset
      ? [
          createCanvasSelectedImageInput(
            node,
            asset,
            getSourcePathOrUrl(asset)
          )
        ]
      : [];
  });

  for (const node of nodes) {
    if (!contextIdSet.has(node.id) || node.type === "image") {
      continue;
    }

    if (isCanvasTextNode(node)) {
      const text = getCanvasTextNoteText(node);
      if (!text) {
        continue;
      }

      textNotes.push({
        nodeId: node.id,
        text,
        x: node.x,
        y: node.y
      });
      continue;
    }

    if (isCanvasShapeNode(node) && node.shape === "arrow") {
      const arrow = primaryImageNode
        ? toArrowContext(
            node,
            primaryImageNode,
            expandBounds(primaryImageNode, 0),
            primaryImageAsset
          )
        : toLooseArrowContext(node);
      if (arrow) {
        arrows.push(arrow);
      }
      continue;
    }

    if (isCanvasBrushNode(node)) {
      brushMarks.push({
        nodeId: node.id,
        bounds: {
          x: node.x,
          y: node.y,
          width: node.width,
          height: node.height
        },
        pathPoints: toBrushWorldPoints(node),
        imageBounds: primaryImageNode
          ? toImagePixelBounds(node, primaryImageNode, primaryImageAsset)
          : undefined,
        imageRelativeBounds: primaryImageNode
          ? toImageRelativeBounds(node, primaryImageNode)
          : undefined,
        color: node.stroke
      });
      continue;
    }

    if (isCanvasMarkerNode(node)) {
      const marker = primaryImageNode
        ? toMarkerContext(node, primaryImageNode, primaryImageAsset, nodesById)
        : toLooseMarkerContext(node, nodesById);
      markers.push(marker);
    }
  }

  const intent = resolveCanvasAnnotationIntent(prompt ?? "", {
    textNotes,
    arrows,
    brushMarks,
    markers
  });

  const context: CanvasSelectionContext = {
    primaryImageNodeId: primaryImageNode?.id,
    selectedNodeIds: effectiveSelectedNodes.map((node) => node.id),
    imageNodes,
    textNotes,
    arrows,
    brushMarks,
    markers,
    intent,
    summary: summarizeCanvasSelection(effectiveSelectedNodes)
  };

  if (selectedFrameIds.size > 0) {
    const frameCount = selectedFrameIds.size;
    const frameSummary = `用户选中了 ${frameCount} 个画框，画框内包含 ${summarizeCanvasSelection(frameChildNodes).replace(/^已框选\s*/, "")}。用户指令应优先作用于这些画框内的图片集合。`;
    context.summary = `${frameSummary} ${context.summary ?? ""}`.trim();
  }

  context.screenshotPathOrUrl =
    primaryImageNode &&
    (textNotes.length > 0 ||
      arrows.length > 0 ||
      brushMarks.length > 0 ||
      markers.length > 0)
      ? await createAnnotatedImageReferenceDataUrl({
          imageNode: primaryImageNode,
          asset: primaryImageAsset,
          nodes: contextNodes
        })
      : undefined;

  return context;
}

export function summarizeCanvasSelection(nodes: CanvasNode[]) {
  const frameCount = nodes.filter((node) => node.type === "frame").length;
  const imageCount = nodes.filter((node) => node.type === "image").length;
  const brushCount = nodes.filter((node) => node.type === "brush").length;
  const arrowCount = nodes.filter(
    (node) => node.type === "shape" && node.shape === "arrow"
  ).length;
  const textCount = nodes.filter((node) => node.type === "text").length;
  const markerCount = nodes.filter((node) => node.type === "marker").length;
  const otherCount =
    nodes.length -
    frameCount -
    imageCount -
    brushCount -
    arrowCount -
    textCount -
    markerCount;
  const parts = [
    frameCount > 0 ? `${frameCount} 个画框` : "",
    imageCount > 0 ? `${imageCount} 张图片` : "",
    brushCount > 0 ? `${brushCount} 个画笔标注` : "",
    arrowCount > 0 ? `${arrowCount} 个箭头` : "",
    markerCount > 0 ? `${markerCount} 个记号` : "",
    textCount > 0 ? `${textCount} 段文字` : "",
    otherCount > 0 ? `${otherCount} 个形状` : ""
  ].filter(Boolean);

  return parts.length > 0 ? `已框选 ${parts.join("、")}` : "已框选内容";
}

export function toCanvasAnnotationContextFromSelection(
  context: CanvasSelectionContext
): CanvasAnnotationContext | undefined {
  const imageNodeId = context.primaryImageNodeId ?? context.imageNodes[0]?.nodeId;
  if (!imageNodeId) {
    return undefined;
  }

  return {
    imageNodeId,
    screenshotPathOrUrl: context.screenshotPathOrUrl,
    textNotes: context.textNotes,
    arrows: context.arrows,
    brushMarks: context.brushMarks,
    markers: context.markers
  };
}

export function resolveCanvasAnnotationIntent(
  prompt: string,
  context: Pick<
    CanvasSelectionContext,
    "textNotes" | "arrows" | "brushMarks" | "markers"
  >
): CanvasSelectionContext["intent"] {
  if (REMOVE_BACKGROUND_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "remove_background";
  }
  if (UPSCALE_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "upscale";
  }
  if (FUSION_INTENT_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "image_fusion";
  }
  if (
    ERASE_INTENT_PATTERNS.some((pattern) => pattern.test(prompt)) &&
    (context.brushMarks.length > 0 ||
      context.arrows.length > 0 ||
      context.markers.length > 0)
  ) {
    return "erase_marked_area";
  }
  if (ADD_INTENT_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "add_object_to_marked_area";
  }
  if (EDIT_INTENT_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "edit_marked_area";
  }
  if (STYLE_INTENT_PATTERNS.some((pattern) => pattern.test(prompt))) {
    return "change_style";
  }
  return "unknown";
}

export function shouldUseCanvasAnnotationEraseMask(prompt: string) {
  return EXPLICIT_MASK_ERASE_PATTERNS.some((pattern) => pattern.test(prompt));
}

export async function createCanvasSelectionEraseMask({
  imageNode,
  asset,
  nodes,
  selectedNodeIds
}: {
  imageNode: CanvasImageNode;
  asset: GeneratedImageAsset;
  nodes: CanvasNode[];
  selectedNodeIds: string[];
}): Promise<{ payload: CanvasAiMaskPayload; previewUrl: string } | null> {
  const selectedIdSet = new Set(selectedNodeIds);
  const maskNodes = nodes.filter(
    (node) =>
      selectedIdSet.has(node.id) &&
      (node.type === "brush" ||
        node.type === "marker" ||
        (node.type === "shape" && node.shape === "arrow"))
  );

  return createCanvasEraseMask({ imageNode, asset, maskNodes });
}

export async function createCanvasAnnotationEraseMask({
  imageNode,
  asset,
  nodes,
  annotationContext
}: {
  imageNode: CanvasImageNode;
  asset: GeneratedImageAsset;
  nodes: CanvasNode[];
  annotationContext: CanvasAnnotationContext;
}): Promise<{ payload: CanvasAiMaskPayload; previewUrl: string } | null> {
  const annotationNodeIds = new Set([
    ...annotationContext.brushMarks.map((mark) => mark.nodeId),
    ...annotationContext.arrows.map((arrow) => arrow.nodeId),
    ...annotationContext.markers.map((marker) => marker.nodeId)
  ]);
  const maskNodes = nodes.filter(
    (node) =>
      annotationNodeIds.has(node.id) &&
      (node.type === "brush" ||
        node.type === "marker" ||
        (node.type === "shape" && node.shape === "arrow"))
  );

  return createCanvasEraseMask({ imageNode, asset, maskNodes });
}

async function createCanvasEraseMask({
  imageNode,
  asset,
  maskNodes
}: {
  imageNode: CanvasImageNode;
  asset: GeneratedImageAsset;
  maskNodes: CanvasNode[];
}): Promise<{ payload: CanvasAiMaskPayload; previewUrl: string } | null> {
  if (maskNodes.length === 0) {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(asset.width));
  canvas.height = Math.max(1, Math.round(asset.height));
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }

  context.fillStyle = "rgba(255, 255, 255, 1)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-out";
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(0, 0, 0, 1)";
  context.fillStyle = "rgba(0, 0, 0, 1)";

  for (const node of maskNodes) {
    if (isCanvasBrushNode(node)) {
      drawBrushMask(context, canvas, imageNode, node);
      continue;
    }

    if (isCanvasMarkerNode(node)) {
      drawMarkerMask(context, canvas, imageNode, node, maskNodes);
      continue;
    }

    if (isCanvasShapeNode(node) && node.shape === "arrow") {
      drawArrowTargetMask(context, canvas, imageNode, node);
    }
  }

  const dataUrl = canvas.toDataURL("image/png");
  if (!hasTransparentPixels(context, canvas.width, canvas.height)) {
    return null;
  }

  return {
    payload: {
      dataBase64: dataUrl.split(",")[1] ?? "",
      width: canvas.width,
      height: canvas.height,
      mimeType: "image/png"
    },
    previewUrl: dataUrl
  };
}

export function shouldForceTextToImage(prompt: string) {
  return TEXT_TO_IMAGE_PATTERNS.some((pattern) => pattern.test(prompt));
}

export function shouldReplaceSelectedImage(prompt: string) {
  return REPLACE_SELECTED_IMAGE_PATTERNS.some((pattern) => pattern.test(prompt));
}

export function shouldRequireSelectedImage(prompt: string) {
  return SELECTED_IMAGE_REQUIRED_PATTERNS.some((pattern) => pattern.test(prompt));
}

export function hasAnnotationContext(context?: CanvasAnnotationContext) {
  return Boolean(
    context &&
      (context.textNotes.length > 0 ||
        context.arrows.length > 0 ||
        context.brushMarks.length > 0 ||
        context.markers.length > 0 ||
        context.screenshotPathOrUrl)
  );
}

export async function collectCanvasAnnotationContext({
  nodes,
  imageNode,
  asset,
  prompt
}: {
  nodes: CanvasNode[];
  imageNode: CanvasImageNode;
  asset?: GeneratedImageAsset;
  prompt?: string;
}): Promise<CanvasAnnotationContext> {
  const expandedBounds = expandBounds(imageNode, ANNOTATION_CONTEXT_PADDING);
  const textNotes: CanvasAnnotationContext["textNotes"] = [];
  const arrows: CanvasAnnotationContext["arrows"] = [];
  const brushMarks: CanvasAnnotationContext["brushMarks"] = [];
  const markers: CanvasAnnotationContext["markers"] = [];
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const promptReferencedMarkerIds = new Set(
    collectPromptReferencedMarkers(nodes, prompt ?? "").map((node) => node.id)
  );

  for (const node of nodes) {
    if (node.id === imageNode.id) {
      continue;
    }

    if (isCanvasTextNode(node) && boundsIntersect(node, expandedBounds)) {
      const text = getCanvasTextNoteText(node);
      if (!text) {
        continue;
      }

      textNotes.push({
        nodeId: node.id,
        text,
        x: node.x,
        y: node.y
      });
      continue;
    }

    if (isCanvasShapeNode(node) && node.shape === "arrow") {
      const arrow = toArrowContext(node, imageNode, expandedBounds, asset);
      if (arrow) {
        arrows.push(arrow);
      }
      continue;
    }

    if (isCanvasBrushNode(node) && boundsIntersect(node, expandedBounds)) {
      brushMarks.push({
        nodeId: node.id,
        bounds: {
          x: node.x,
          y: node.y,
          width: node.width,
          height: node.height
        },
        pathPoints: toBrushWorldPoints(node),
        imageBounds: toImagePixelBounds(node, imageNode, asset),
        imageRelativeBounds: toImageRelativeBounds(node, imageNode),
        color: node.stroke
      });
      continue;
    }

    if (isCanvasMarkerNode(node)) {
      const markerContext = toMarkerContext(node, imageNode, asset, nodesById);
      if (
        markerContext.linkedImageNodeId === imageNode.id ||
        markerContext.imageRelativeTarget ||
        promptReferencedMarkerIds.has(node.id)
      ) {
        markers.push(markerContext);
      }
    }
  }

  return {
    imageNodeId: imageNode.id,
    screenshotPathOrUrl:
      textNotes.length > 0 ||
      arrows.length > 0 ||
      brushMarks.length > 0 ||
      markers.length > 0
        ? await createAnnotatedImageReferenceDataUrl({ imageNode, asset, nodes })
        : undefined,
    textNotes,
    arrows,
    brushMarks,
    markers
  };
}

function collectNearbyAnnotationNodes(
  nodes: CanvasNode[],
  selectedIdSet: Set<string>,
  imageNode: CanvasImageNode
) {
  const expandedBounds = expandBounds(imageNode, ANNOTATION_CONTEXT_PADDING);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  return nodes.filter((node) => {
    if (selectedIdSet.has(node.id) || node.type === "image") {
      return false;
    }

    if (isCanvasTextNode(node) || isCanvasBrushNode(node)) {
      return boundsIntersect(node, expandedBounds);
    }

    if (isCanvasMarkerNode(node)) {
      return pointInBounds(getCanvasMarkerWorldPoint(node, nodesById), expandedBounds);
    }

    if (isCanvasShapeNode(node) && node.shape === "arrow") {
      const line = getLineLikeWorldPoints(node);
      return (
        pointInBounds(line.end, expandedBounds) ||
        pointInBounds(line.start, expandedBounds) ||
        boundsIntersect(node, expandedBounds)
      );
    }

    return false;
  });
}

function collectNearbyAnnotationNodesForImages(
  nodes: CanvasNode[],
  selectedIdSet: Set<string>,
  imageNodes: CanvasImageNode[]
) {
  const nearbyById = new Map<string, CanvasNode>();
  for (const imageNode of imageNodes) {
    for (const node of collectNearbyAnnotationNodes(nodes, selectedIdSet, imageNode)) {
      nearbyById.set(node.id, node);
    }
  }

  return Array.from(nearbyById.values());
}

function collectPromptReferencedMarkers(nodes: CanvasNode[], prompt: string) {
  const references = parseMarkerReferences(prompt);
  if (references.size === 0) {
    return [];
  }

  return nodes.filter(
    (node): node is CanvasMarkerNode =>
      isCanvasMarkerNode(node) && markerMatchesReferences(node, references)
  );
}

function parseMarkerReferences(prompt: string) {
  const references = new Set<string>();
  MARKER_REFERENCE_PATTERN.lastIndex = 0;
  let match = MARKER_REFERENCE_PATTERN.exec(prompt);
  while (match) {
    const value = normalizeMarkerReference(match[1] ?? "");
    if (value) {
      references.add(value);
    }
    match = MARKER_REFERENCE_PATTERN.exec(prompt);
  }
  return references;
}

function markerMatchesReferences(
  marker: CanvasMarkerNode,
  references: Set<string>
) {
  return (
    references.has(normalizeMarkerReference(String(marker.markerIndex))) ||
    references.has(normalizeMarkerReference(marker.label.replace(/^记号\s*/, ""))) ||
    references.has(normalizeMarkerReference(marker.label))
  );
}

function normalizeMarkerReference(value: string) {
  const normalized = value
    .trim()
    .replace(/\s+/g, "")
    .replace(/^记号|^标记|^marker/i, "");
  return CHINESE_MARKER_NUMERALS[normalized] ?? normalized.toLowerCase();
}

function dedupeCanvasNodes(nodes: CanvasNode[]) {
  const seen = new Set<string>();
  const result: CanvasNode[] = [];
  for (const node of nodes) {
    if (seen.has(node.id)) {
      continue;
    }

    seen.add(node.id);
    result.push(node);
  }
  return result;
}

function getCanvasTextNoteText(node: Extract<CanvasNode, { type: "text" }>) {
  const text = node.text.trim();
  return text === TEXT_NODE_PLACEHOLDER ? "" : text;
}

function toArrowContext(
  node: CanvasShapeNode,
  imageNode: CanvasImageNode,
  expandedBounds: Bounds,
  asset?: GeneratedImageAsset
): CanvasAnnotationContext["arrows"][number] | null {
  const start = node.points?.[0] ?? { x: 0, y: node.height / 2 };
  const end = node.points?.[1] ?? { x: node.width, y: node.height / 2 };
  const from = {
    x: node.x + start.x,
    y: node.y + start.y
  };
  const to = {
    x: node.x + end.x,
    y: node.y + end.y
  };

  if (!pointInBounds(to, expandedBounds) && !boundsIntersect(node, expandedBounds)) {
    return null;
  }

  return {
    nodeId: node.id,
    from,
    to,
    targetNodeId: pointInBounds(to, imageNode) ? imageNode.id : undefined,
    imageTarget: toImagePixelPoint(to, imageNode, asset),
    imageRelativeTarget: toImageRelativePoint(to, imageNode)
  };
}

function toLooseArrowContext(
  node: CanvasShapeNode
): CanvasAnnotationContext["arrows"][number] | null {
  const line = getLineLikeWorldPoints(node);
  return {
    nodeId: node.id,
    from: line.start,
    to: line.end
  };
}

export function toMarkerContext(
  marker: CanvasMarkerNode,
  imageNode?: CanvasImageNode,
  asset?: GeneratedImageAsset,
  nodesById?: Map<string, CanvasNode>
): CanvasMarkerContext {
  const point = nodesById
    ? getCanvasMarkerWorldPoint(marker, nodesById)
    : { x: marker.x, y: marker.y };
  const linkedImage = marker.linkedImageNodeId
    ? nodesById?.get(marker.linkedImageNodeId)
    : undefined;
  const linkedImageNode = linkedImage?.type === "image" ? linkedImage : undefined;
  const targetImage = imageNode ?? linkedImageNode;
  const relativePoint =
    targetImage && marker.linkedImageNodeId === targetImage.id && marker.imageRelativePoint
      ? {
          x: roundUnit(marker.imageRelativePoint.x),
          y: roundUnit(marker.imageRelativePoint.y)
        }
      : targetImage && pointInBounds(point, targetImage)
        ? getImageRelativePoint(targetImage, point)
        : undefined;
  const imageTarget =
    targetImage && relativePoint
      ? {
          x: Math.round(relativePoint.x * getImagePixelSize(targetImage, asset).width),
          y: Math.round(relativePoint.y * getImagePixelSize(targetImage, asset).height)
        }
      : undefined;

  return {
    nodeId: marker.id,
    label: marker.label,
    markerIndex: marker.markerIndex,
    x: Math.round(point.x),
    y: Math.round(point.y),
    linkedImageNodeId:
      marker.linkedImageNodeId ?? (relativePoint && targetImage ? targetImage.id : undefined),
    imageTarget,
    imageRelativeTarget: relativePoint
      ? { x: roundUnit(relativePoint.x), y: roundUnit(relativePoint.y) }
      : undefined
  };
}

function toLooseMarkerContext(
  marker: CanvasMarkerNode,
  nodesById: Map<string, CanvasNode>
) {
  return toMarkerContext(marker, undefined, undefined, nodesById);
}

function toBrushWorldPoints(node: CanvasNode) {
  if (!isCanvasBrushNode(node)) {
    return [];
  }

  return node.points.map((point) => ({
    x: node.x + point.x,
    y: node.y + point.y
  }));
}

async function createAnnotatedImageReferenceDataUrl({
  imageNode,
  asset,
  nodes
}: {
  imageNode: CanvasImageNode;
  asset?: GeneratedImageAsset;
  nodes: CanvasNode[];
}) {
  if (!asset?.url) {
    return undefined;
  }

  const image = await loadCanvasImage(asset.url);
  if (!image) {
    return undefined;
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(asset.width || image.naturalWidth || image.width));
  canvas.height = Math.max(1, Math.round(asset.height || image.naturalHeight || image.height));
  const context = canvas.getContext("2d");
  if (!context) {
    return undefined;
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  for (const node of nodes) {
    if (node.id === imageNode.id || node.type === "image") {
      continue;
    }

    if (isCanvasBrushNode(node)) {
      drawAnnotatedBrush(context, canvas, imageNode, node);
      continue;
    }

    if (isCanvasShapeNode(node) && node.shape === "arrow") {
      drawAnnotatedArrow(context, canvas, imageNode, node);
      continue;
    }

    if (isCanvasTextNode(node)) {
      drawAnnotatedText(context, canvas, imageNode, node);
      continue;
    }

    if (isCanvasMarkerNode(node)) {
      drawAnnotatedMarker(context, canvas, imageNode, node, nodesById);
    }
  }

  try {
    return canvas.toDataURL("image/png");
  } catch {
    return undefined;
  }
}

function loadCanvasImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function drawAnnotatedBrush(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  brushNode: Extract<CanvasNode, { type: "brush" }>
) {
  const imagePoints = brushNode.points
    .map((point) =>
      worldPointToImagePixel(
        {
          x: brushNode.x + point.x,
          y: brushNode.y + point.y
        },
        imageNode,
        canvas
      )
    )
    .filter((point): point is { x: number; y: number } => Boolean(point));
  if (imagePoints.length === 0) {
    return;
  }

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = brushNode.stroke || "#18181b";
  context.lineWidth = Math.max(
    2,
    (brushNode.strokeWidth / Math.max(imageNode.width, 1)) * canvas.width
  );
  context.beginPath();
  imagePoints.forEach((point, index) => {
    if (index === 0) {
      context.moveTo(point.x, point.y);
    } else {
      context.lineTo(point.x, point.y);
    }
  });
  context.stroke();
  context.restore();
}

function drawAnnotatedArrow(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  arrowNode: CanvasShapeNode
) {
  const line = getLineLikeWorldPoints(arrowNode);
  const start = worldPointToImagePixel(line.start, imageNode, canvas);
  const end = worldPointToImagePixel(line.end, imageNode, canvas);
  if (!end) {
    return;
  }

  const visibleStart =
    start ??
    clampPointToCanvas(
      {
        x: ((line.start.x - imageNode.x) / Math.max(imageNode.width, 1)) * canvas.width,
        y: ((line.start.y - imageNode.y) / Math.max(imageNode.height, 1)) * canvas.height
      },
      canvas
    );
  const angle = Math.atan2(end.y - visibleStart.y, end.x - visibleStart.x);
  const headLength = Math.max(14, Math.min(canvas.width, canvas.height) * 0.035);

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = arrowNode.stroke || "#ef4444";
  context.fillStyle = arrowNode.stroke || "#ef4444";
  context.lineWidth = Math.max(
    3,
    (arrowNode.strokeWidth / Math.max(imageNode.width, 1)) * canvas.width
  );
  context.beginPath();
  context.moveTo(visibleStart.x, visibleStart.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.beginPath();
  context.moveTo(end.x, end.y);
  context.lineTo(
    end.x - headLength * Math.cos(angle - Math.PI / 6),
    end.y - headLength * Math.sin(angle - Math.PI / 6)
  );
  context.lineTo(
    end.x - headLength * Math.cos(angle + Math.PI / 6),
    end.y - headLength * Math.sin(angle + Math.PI / 6)
  );
  context.closePath();
  context.fill();
  context.restore();
}

function drawAnnotatedText(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  textNode: Extract<CanvasNode, { type: "text" }>
) {
  const origin = worldPointToImagePixel({ x: textNode.x, y: textNode.y }, imageNode, canvas);
  const text = getCanvasTextNoteText(textNode);
  if (!origin || !text) {
    return;
  }

  const fontSize = Math.max(
    12,
    (textNode.fontSize / Math.max(imageNode.width, 1)) * canvas.width
  );
  context.save();
  context.font = `${textNode.fontWeight} ${fontSize}px sans-serif`;
  context.textAlign = textNode.align;
  context.textBaseline = "top";
  context.lineWidth = Math.max(3, fontSize * 0.16);
  context.strokeStyle = "rgba(255, 255, 255, 0.9)";
  context.fillStyle = textNode.color || "#18181b";
  context.strokeText(text, origin.x, origin.y);
  context.fillText(text, origin.x, origin.y);
  context.restore();
}

function drawAnnotatedMarker(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  markerNode: CanvasMarkerNode,
  nodesById: Map<string, CanvasNode>
) {
  const point = getCanvasMarkerWorldPoint(markerNode, nodesById);
  const target = worldPointToImagePixel(point, imageNode, canvas);
  if (!target) {
    return;
  }

  const minDimension = Math.min(canvas.width, canvas.height);
  const dotRadius = Math.max(5, minDimension * 0.008);
  const ringRadius = Math.max(12, minDimension * 0.02);
  const fontSize = Math.max(14, minDimension * 0.025);

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(255, 255, 255, 0.95)";
  context.fillStyle = markerNode.color || "#f97316";
  context.lineWidth = Math.max(3, dotRadius * 0.6);
  context.beginPath();
  context.arc(target.x, target.y, ringRadius, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = markerNode.color || "#f97316";
  context.lineWidth = Math.max(2, dotRadius * 0.35);
  context.beginPath();
  context.arc(target.x, target.y, ringRadius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(target.x, target.y, dotRadius, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "rgba(255, 255, 255, 0.95)";
  context.lineWidth = Math.max(3, dotRadius * 0.45);
  context.beginPath();
  context.moveTo(target.x - ringRadius, target.y);
  context.lineTo(target.x + ringRadius, target.y);
  context.moveTo(target.x, target.y - ringRadius);
  context.lineTo(target.x, target.y + ringRadius);
  context.stroke();
  context.font = `700 ${fontSize}px sans-serif`;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.lineWidth = Math.max(4, fontSize * 0.18);
  context.strokeStyle = "rgba(255, 255, 255, 0.95)";
  context.fillStyle = markerNode.color || "#f97316";
  const labelX = Math.min(target.x + ringRadius + 6, canvas.width - fontSize * 4);
  const labelY = Math.max(fontSize, Math.min(canvas.height - fontSize, target.y));
  context.strokeText(markerNode.label, labelX, labelY);
  context.fillText(markerNode.label, labelX, labelY);
  context.restore();
}

function clampPointToCanvas(
  point: { x: number; y: number },
  canvas: HTMLCanvasElement
) {
  return {
    x: Math.min(Math.max(point.x, 0), canvas.width),
    y: Math.min(Math.max(point.y, 0), canvas.height)
  };
}

function drawBrushMask(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  brushNode: Extract<CanvasNode, { type: "brush" }>
) {
  const imagePoints = brushNode.points
    .map((point) =>
      worldPointToImagePixel(
        {
          x: brushNode.x + point.x,
          y: brushNode.y + point.y
        },
        imageNode,
        canvas
      )
    )
    .filter((point): point is { x: number; y: number } => Boolean(point));
  if (imagePoints.length === 0) {
    return;
  }

  const strokeWidth =
    (brushNode.strokeWidth / Math.max(imageNode.width, 1)) * canvas.width;
  if (isLikelyLassoPath(imagePoints, strokeWidth)) {
    context.beginPath();
    imagePoints.forEach((point, index) => {
      if (index === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    });
    context.closePath();
    context.fill();
  }

  context.beginPath();
  imagePoints.forEach((point, index) => {
    if (index === 0) {
      context.moveTo(point.x, point.y);
    } else {
      context.lineTo(point.x, point.y);
    }
  });
  context.lineWidth = Math.max(1, strokeWidth);
  context.stroke();
}

function drawArrowTargetMask(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  arrowNode: CanvasShapeNode
) {
  const line = getLineLikeWorldPoints(arrowNode);
  const target = worldPointToImagePixel(line.end, imageNode, canvas);
  if (!target) {
    return;
  }

  const radius = Math.max(28, Math.min(canvas.width, canvas.height) * 0.06);
  context.beginPath();
  context.arc(target.x, target.y, radius, 0, Math.PI * 2);
  context.fill();
}

function drawMarkerMask(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  imageNode: CanvasImageNode,
  markerNode: CanvasMarkerNode,
  maskNodes: CanvasNode[]
) {
  const nodesById = new Map(maskNodes.map((node) => [node.id, node]));
  nodesById.set(imageNode.id, imageNode);
  const target = worldPointToImagePixel(
    getCanvasMarkerWorldPoint(markerNode, nodesById),
    imageNode,
    canvas
  );
  if (!target) {
    return;
  }

  const radius = clampNumber(Math.min(canvas.width, canvas.height) * 0.06, 24, 96);
  context.beginPath();
  context.arc(target.x, target.y, radius, 0, Math.PI * 2);
  context.fill();
}

function worldPointToImagePixel(
  point: { x: number; y: number },
  imageNode: CanvasImageNode,
  canvas: HTMLCanvasElement
) {
  if (!pointInBounds(point, imageNode)) {
    return null;
  }

  return {
    x: ((point.x - imageNode.x) / Math.max(imageNode.width, 1)) * canvas.width,
    y: ((point.y - imageNode.y) / Math.max(imageNode.height, 1)) * canvas.height
  };
}

function toImagePixelPoint(
  point: { x: number; y: number },
  imageNode: CanvasImageNode,
  asset?: GeneratedImageAsset
) {
  if (!pointInBounds(point, imageNode)) {
    return undefined;
  }

  const imageSize = getImagePixelSize(imageNode, asset);
  return {
    x: Math.round(
      ((point.x - imageNode.x) / Math.max(imageNode.width, 1)) * imageSize.width
    ),
    y: Math.round(
      ((point.y - imageNode.y) / Math.max(imageNode.height, 1)) * imageSize.height
    )
  };
}

function toImageRelativePoint(
  point: { x: number; y: number },
  imageNode: CanvasImageNode
) {
  if (!pointInBounds(point, imageNode)) {
    return undefined;
  }

  return {
    x: roundUnit((point.x - imageNode.x) / Math.max(imageNode.width, 1)),
    y: roundUnit((point.y - imageNode.y) / Math.max(imageNode.height, 1))
  };
}

function toImagePixelBounds(
  node: CanvasNode,
  imageNode: CanvasImageNode,
  asset?: GeneratedImageAsset
) {
  const intersection = intersectBounds(node, imageNode);
  if (!intersection) {
    return undefined;
  }

  const imageSize = getImagePixelSize(imageNode, asset);
  return {
    x: Math.round(
      ((intersection.x - imageNode.x) / Math.max(imageNode.width, 1)) *
        imageSize.width
    ),
    y: Math.round(
      ((intersection.y - imageNode.y) / Math.max(imageNode.height, 1)) *
        imageSize.height
    ),
    width: Math.round((intersection.width / Math.max(imageNode.width, 1)) * imageSize.width),
    height: Math.round(
      (intersection.height / Math.max(imageNode.height, 1)) * imageSize.height
    )
  };
}

function getImagePixelSize(imageNode: CanvasImageNode, asset?: GeneratedImageAsset) {
  return {
    width: Math.max(1, Math.round(asset?.width ?? imageNode.width)),
    height: Math.max(1, Math.round(asset?.height ?? imageNode.height))
  };
}

function toImageRelativeBounds(node: CanvasNode, imageNode: CanvasImageNode) {
  const intersection = intersectBounds(node, imageNode);
  if (!intersection) {
    return undefined;
  }

  return {
    x: roundUnit((intersection.x - imageNode.x) / Math.max(imageNode.width, 1)),
    y: roundUnit((intersection.y - imageNode.y) / Math.max(imageNode.height, 1)),
    width: roundUnit(intersection.width / Math.max(imageNode.width, 1)),
    height: roundUnit(intersection.height / Math.max(imageNode.height, 1))
  };
}

function intersectBounds(a: Bounds, b: Bounds): Bounds | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const maxX = Math.min(a.x + a.width, b.x + b.width);
  const maxY = Math.min(a.y + a.height, b.y + b.height);
  if (maxX <= x || maxY <= y) {
    return null;
  }

  return {
    x,
    y,
    width: maxX - x,
    height: maxY - y
  };
}

function roundUnit(value: number) {
  return Math.round(value * 1000) / 1000;
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isLikelyLassoPath(
  points: Array<{ x: number; y: number }>,
  strokeWidth: number
) {
  if (points.length < 8) {
    return false;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const bounds = getPointBounds(points);
  const minDimension = Math.min(bounds.width, bounds.height);
  const maxDimension = Math.max(bounds.width, bounds.height);
  if (
    minDimension < Math.max(20, strokeWidth * 5) ||
    maxDimension < Math.max(32, strokeWidth * 8)
  ) {
    return false;
  }

  const endpointGap = Math.hypot(first.x - last.x, first.y - last.y);
  const pathLength = getPointPathLength(points);
  const perimeter = 2 * (bounds.width + bounds.height);
  const closureThreshold = Math.max(24, strokeWidth * 12, minDimension * 0.5);

  return endpointGap <= closureThreshold && pathLength >= perimeter * 0.45;
}

function getPointBounds(points: Array<{ x: number; y: number }>) {
  const bounds = points.reduce(
    (current, point) => ({
      minX: Math.min(current.minX, point.x),
      minY: Math.min(current.minY, point.y),
      maxX: Math.max(current.maxX, point.x),
      maxY: Math.max(current.maxY, point.y)
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    }
  );

  return {
    width: Math.max(0, bounds.maxX - bounds.minX),
    height: Math.max(0, bounds.maxY - bounds.minY)
  };
}

function getPointPathLength(points: Array<{ x: number; y: number }>) {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    length += Math.hypot(current.x - previous.x, current.y - previous.y);
  }
  return length;
}

function hasTransparentPixels(
  context: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const sample = context.getImageData(0, 0, width, height).data;
  for (let index = 3; index < sample.length; index += 4) {
    if (sample[index] < 255) {
      return true;
    }
  }
  return false;
}

type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function expandBounds(bounds: Bounds, padding: number): Bounds {
  return {
    x: bounds.x - padding,
    y: bounds.y - padding,
    width: bounds.width + padding * 2,
    height: bounds.height + padding * 2
  };
}

function boundsIntersect(first: Bounds, second: Bounds) {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

function pointInBounds(point: { x: number; y: number }, bounds: Bounds) {
  return (
    point.x >= bounds.x &&
    point.x <= bounds.x + bounds.width &&
    point.y >= bounds.y &&
    point.y <= bounds.y + bounds.height
  );
}
