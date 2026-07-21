import type {
  CanvasBrushNode,
  CanvasBrushPoint,
  CanvasFrameNode,
  CanvasImageNode,
  CanvasMarkerNode,
  CanvasNode,
  CanvasNodePatch,
  CanvasShapeKind,
  CanvasShapeNode,
  CanvasTextNode
} from "@/features/generation/types";

export const LINE_DRAW_THRESHOLD = 4;
export const SHAPE_DRAW_THRESHOLD = 4;
export const LINE_HIT_PADDING = 12;

export function isCanvasImageNode(node: CanvasNode): node is CanvasImageNode {
  return node.type === "image";
}

export function isCanvasTextNode(node: CanvasNode): node is CanvasTextNode {
  return node.type === "text";
}

export function isCanvasShapeNode(node: CanvasNode): node is CanvasShapeNode {
  return node.type === "shape";
}

export function isCanvasBrushNode(node: CanvasNode): node is CanvasBrushNode {
  return node.type === "brush";
}

export function isCanvasMarkerNode(node: CanvasNode): node is CanvasMarkerNode {
  return node.type === "marker";
}

export function isCanvasFrameNode(node: CanvasNode): node is CanvasFrameNode {
  return node.type === "frame";
}

export function isCanvasNodeLike(node: unknown): node is CanvasNode {
  if (!node || typeof node !== "object") {
    return false;
  }

  const candidate = node as Partial<CanvasNode>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.x !== "number" ||
    typeof candidate.y !== "number" ||
    typeof candidate.width !== "number" ||
    typeof candidate.height !== "number"
  ) {
    return false;
  }

  if (candidate.type === "frame") {
    return typeof candidate.fill === "string";
  }

  if (candidate.type === "image") {
    return typeof candidate.assetId === "string";
  }

  if (candidate.type === "text") {
    return typeof candidate.text === "string";
  }

  if (candidate.type === "shape") {
    return isCanvasShapeKind(candidate.shape);
  }

  if (candidate.type === "brush") {
    return Array.isArray(candidate.points);
  }

  if (candidate.type === "marker") {
    return (
      typeof candidate.label === "string" &&
      typeof candidate.markerIndex === "number" &&
      typeof candidate.color === "string"
    );
  }

  return false;
}

export function createCanvasNodeId(prefix: string) {
  const randomId =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `node-${prefix}-${randomId}`;
}

export function createCanvasTextNode(x: number, y: number): CanvasTextNode {
  return {
    id: createCanvasNodeId("text"),
    type: "text",
    x: Math.round(x),
    y: Math.round(y),
    width: 260,
    height: 72,
    text: "",
    fontSize: 24,
    fontWeight: 500,
    color: "#18181b",
    align: "left"
  };
}

export function createCanvasFrameNode({
  startX,
  startY,
  endX,
  endY
}: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}): CanvasFrameNode | null {
  const x = Math.round(Math.min(startX, endX));
  const y = Math.round(Math.min(startY, endY));
  const width = Math.round(Math.abs(endX - startX));
  const height = Math.round(Math.abs(endY - startY));
  if (width < 80 || height < 80) {
    return null;
  }

  return {
    id: createCanvasNodeId("frame"),
    type: "frame",
    x,
    y,
    width,
    height,
    rotation: 0,
    locked: false,
    fill: "#ffffff",
    stroke: "#d9d9d9",
    strokeWidth: 1
  };
}

export function createCanvasShapeNode({
  shape,
  startX,
  startY,
  endX,
  endY,
  shiftKey = false,
  altKey = false
}: {
  shape: CanvasShapeKind;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  shiftKey?: boolean;
  altKey?: boolean;
}): CanvasShapeNode | null {
  if (isLineLikeShape(shape)) {
    return createLineLikeShapeNode({
      shape,
      startX,
      startY,
      endX,
      endY,
      shiftKey
    });
  }

  const geometry = getShapeGeometry({
    startX,
    startY,
    endX,
    endY,
    shiftKey,
    altKey
  });
  return {
    id: createCanvasNodeId(shape),
    type: "shape",
    shape,
    x: geometry.x,
    y: geometry.y,
    width: geometry.width,
    height: geometry.height,
    points: geometry.points,
    fill: "transparent",
    stroke: "#18181b",
    strokeWidth: 2
  };
}

export function isLineLikeShape(
  shape: CanvasShapeKind
): shape is "line" | "arrow" {
  return shape === "line" || shape === "arrow";
}

export function createLineLikeShapeNode({
  shape,
  startX,
  startY,
  endX,
  endY,
  shiftKey = false
}: {
  shape: "line" | "arrow";
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  shiftKey?: boolean;
}): CanvasShapeNode | null {
  const endPoint = shiftKey
    ? getAngleConstrainedPoint(startX, startY, endX, endY)
    : { x: endX, y: endY };

  if (Math.hypot(endPoint.x - startX, endPoint.y - startY) < LINE_DRAW_THRESHOLD) {
    return null;
  }

  const geometry = getLineLikeGeometry(startX, startY, endPoint.x, endPoint.y);
  return {
    id: createCanvasNodeId(shape),
    type: "shape",
    shape,
    x: geometry.x,
    y: geometry.y,
    width: geometry.width,
    height: geometry.height,
    points: geometry.points,
    fill: "transparent",
    stroke: "#18181b",
    strokeWidth: 2
  };
}

export function updateLineLikeEndpoint({
  node,
  endpoint,
  worldX,
  worldY,
  shiftKey = false
}: {
  node: CanvasShapeNode;
  endpoint: "start" | "end";
  worldX: number;
  worldY: number;
  shiftKey?: boolean;
}): CanvasNodePatch {
  const line = getLineLikeWorldPoints(node);
  const opposite = endpoint === "start" ? line.end : line.start;
  const nextPoint = shiftKey
    ? getAngleConstrainedPoint(opposite.x, opposite.y, worldX, worldY)
    : { x: worldX, y: worldY };
  const nextStart = endpoint === "start" ? nextPoint : line.start;
  const nextEnd = endpoint === "end" ? nextPoint : line.end;
  const geometry = getLineLikeGeometry(nextStart.x, nextStart.y, nextEnd.x, nextEnd.y);

  return {
    x: geometry.x,
    y: geometry.y,
    width: geometry.width,
    height: geometry.height,
    points: geometry.points
  };
}

export function getLineLikeWorldPoints(node: CanvasShapeNode) {
  const fallbackStart = { x: 0, y: node.height / 2 };
  const fallbackEnd = { x: node.width, y: node.height / 2 };
  const start = node.points?.[0] ?? fallbackStart;
  const end = node.points?.[1] ?? fallbackEnd;

  return {
    start: {
      x: node.x + start.x,
      y: node.y + start.y
    },
    end: {
      x: node.x + end.x,
      y: node.y + end.y
    }
  };
}

export function createCanvasBrushNode(
  points: CanvasBrushPoint[]
): CanvasBrushNode | null {
  if (points.length < 2) {
    return null;
  }

  const strokeWidth = 3;
  const bounds = getBrushBounds(points, strokeWidth);
  return {
    id: createCanvasNodeId("brush"),
    type: "brush",
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    points: points.map((point) => ({
      x: Math.round(point.x - bounds.x),
      y: Math.round(point.y - bounds.y)
    })),
    stroke: "#18181b",
    strokeWidth
  };
}

export function createCanvasMarkerNode({
  x,
  y,
  markerIndex,
  linkedImageNodeId,
  imageRelativePoint
}: {
  x: number;
  y: number;
  markerIndex: number;
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number };
}): CanvasMarkerNode {
  return {
    id: createCanvasNodeId("marker"),
    type: "marker",
    x: Math.round(x),
    y: Math.round(y),
    width: 0,
    height: 0,
    label: `记号 ${markerIndex}`,
    markerIndex,
    color: "#f97316",
    linkedImageNodeId,
    imageRelativePoint
  };
}

export function getNextCanvasMarkerIndex(nodes: CanvasNode[]) {
  let maxIndex = 0;
  for (const node of nodes) {
    if (isCanvasMarkerNode(node)) {
      maxIndex = Math.max(maxIndex, node.markerIndex);
    }
  }
  return maxIndex + 1;
}

export function getCanvasMarkerWorldPoint(
  marker: CanvasMarkerNode,
  nodesById: Map<string, CanvasNode>
) {
  const linkedImage = marker.linkedImageNodeId
    ? nodesById.get(marker.linkedImageNodeId)
    : undefined;
  if (linkedImage?.type === "image" && marker.imageRelativePoint) {
    return {
      x: linkedImage.x + linkedImage.width * marker.imageRelativePoint.x,
      y: linkedImage.y + linkedImage.height * marker.imageRelativePoint.y
    };
  }

  return { x: marker.x, y: marker.y };
}

export function findTopImageAtWorldPoint(
  nodes: CanvasNode[],
  point: { x: number; y: number },
  excludeNodeIds?: Set<string>
): CanvasImageNode | null {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    if (
      node.type === "image" &&
      !excludeNodeIds?.has(node.id) &&
      pointInNodeBounds(point, node)
    ) {
      return node;
    }
  }

  return null;
}

export function getImageRelativePoint(
  imageNode: CanvasImageNode,
  point: { x: number; y: number }
) {
  return {
    x: clamp01((point.x - imageNode.x) / Math.max(imageNode.width, 1)),
    y: clamp01((point.y - imageNode.y) / Math.max(imageNode.height, 1))
  };
}

export function getCanvasMarkerImageBinding(
  nodes: CanvasNode[],
  point: { x: number; y: number },
  excludeNodeIds?: Set<string>
) {
  const imageNode = findTopImageAtWorldPoint(nodes, point, excludeNodeIds);
  if (!imageNode) {
    return {};
  }

  return {
    linkedImageNodeId: imageNode.id,
    imageRelativePoint: getImageRelativePoint(imageNode, point)
  };
}

export function pointsToSvgPath(points: CanvasBrushPoint[]) {
  if (points.length === 0) {
    return "";
  }

  const [firstPoint, ...restPoints] = points;
  return [
    `M ${firstPoint.x} ${firstPoint.y}`,
    ...restPoints.map((point) => `L ${point.x} ${point.y}`)
  ].join(" ");
}

export function getAddShapeHistoryLabel(shape: CanvasShapeKind) {
  return SHAPE_HISTORY_LABELS[shape];
}

function getShapeGeometry({
  startX,
  startY,
  endX,
  endY,
  shiftKey,
  altKey
}: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  shiftKey: boolean;
  altKey: boolean;
}) {
  const dx = endX - startX;
  const dy = endY - startY;
  const dragged = Math.hypot(dx, dy) >= SHAPE_DRAW_THRESHOLD;
  if (!dragged) {
    return { x: Math.round(startX), y: Math.round(startY), width: 0, height: 0 };
  }

  const rect = altKey
    ? getCenterShapeRect(startX, startY, endX, endY, shiftKey)
    : getCornerShapeRect(startX, startY, endX, endY, shiftKey);
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.max(24, Math.round(rect.width)),
    height: Math.max(24, Math.round(rect.height)),
    points: undefined
  };
}

function getLineLikeGeometry(
  startX: number,
  startY: number,
  endX: number,
  endY: number
) {
  const padding = LINE_HIT_PADDING;
  const x = Math.min(startX, endX) - padding;
  const y = Math.min(startY, endY) - padding;
  const width = Math.max(1, Math.abs(endX - startX) + padding * 2);
  const height = Math.max(1, Math.abs(endY - startY) + padding * 2);

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    points: [
      { x: startX - x, y: startY - y },
      { x: endX - x, y: endY - y }
    ]
  };
}

function getAngleConstrainedPoint(startX: number, startY: number, endX: number, endY: number) {
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { x: endX, y: endY };
  }

  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const constrainedAngle = Math.round(angle / step) * step;
  return {
    x: startX + Math.cos(constrainedAngle) * length,
    y: startY + Math.sin(constrainedAngle) * length
  };
}

function getCornerShapeRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  shiftKey: boolean
) {
  let nextEndX = endX;
  let nextEndY = endY;
  if (shiftKey) {
    const size = Math.max(Math.abs(endX - startX), Math.abs(endY - startY));
    nextEndX = startX + Math.sign(endX - startX || 1) * size;
    nextEndY = startY + Math.sign(endY - startY || 1) * size;
  }

  return {
    x: Math.min(startX, nextEndX),
    y: Math.min(startY, nextEndY),
    width: Math.abs(nextEndX - startX),
    height: Math.abs(nextEndY - startY)
  };
}

function getCenterShapeRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  shiftKey: boolean
) {
  let halfWidth = Math.abs(endX - startX);
  let halfHeight = Math.abs(endY - startY);
  if (shiftKey) {
    const radius = Math.max(halfWidth, halfHeight);
    halfWidth = radius;
    halfHeight = radius;
  }

  return {
    x: startX - halfWidth,
    y: startY - halfHeight,
    width: halfWidth * 2,
    height: halfHeight * 2
  };
}

function getBrushBounds(points: CanvasBrushPoint[], strokeWidth: number) {
  const padding = strokeWidth * 2;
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
    x: Math.round(bounds.minX - padding),
    y: Math.round(bounds.minY - padding),
    width: Math.max(8, Math.round(bounds.maxX - bounds.minX + padding * 2)),
    height: Math.max(8, Math.round(bounds.maxY - bounds.minY + padding * 2))
  };
}

function pointInNodeBounds(
  point: { x: number; y: number },
  node: CanvasNode
) {
  return (
    point.x >= node.x &&
    point.x <= node.x + node.width &&
    point.y >= node.y &&
    point.y <= node.y + node.height
  );
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function isCanvasShapeKind(value: unknown): value is CanvasShapeKind {
  return (
    value === "rectangle" ||
    value === "line" ||
    value === "arrow" ||
    value === "ellipse" ||
    value === "polygon" ||
    value === "star"
  );
}

const SHAPE_HISTORY_LABELS: Record<CanvasShapeKind, string> = {
  rectangle: "添加矩形",
  line: "添加线条",
  arrow: "添加箭头",
  ellipse: "添加椭圆",
  polygon: "添加多边形",
  star: "添加星形"
};
