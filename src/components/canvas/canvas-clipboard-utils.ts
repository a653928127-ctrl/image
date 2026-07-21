import {
  createCanvasNodeId,
  getNextCanvasMarkerIndex,
  isCanvasMarkerNode
} from "@/components/canvas/canvas-node-utils";
import { normalizeClipboardText } from "@/components/canvas/canvas-paste-utils";
import type {
  CanvasDocument,
  CanvasImageNode,
  CanvasMarkerNode,
  CanvasNode,
  GeneratedImageAsset
} from "@/features/generation/types";

export type CanvasClipboardPayload = {
  schemaVersion: 1;
  copiedAt: string;
  sourceCanvasDocumentId: string;
  nodes: Array<CanvasImageNode | CanvasMarkerNode>;
  assets: GeneratedImageAsset[];
};

const CANVAS_CLIPBOARD_STORAGE_KEY = "image2.canvasClipboard.v1";
const CANVAS_CLIPBOARD_OFFSET = 32;
let inMemoryCanvasClipboardPayload: CanvasClipboardPayload | null = null;

export function createCanvasClipboardPayload({
  document,
  node,
  asset
}: {
  document: CanvasDocument;
  node: CanvasImageNode;
  asset: GeneratedImageAsset;
}): CanvasClipboardPayload {
  return {
    schemaVersion: 1,
    copiedAt: new Date().toISOString(),
    sourceCanvasDocumentId: document.id,
    nodes: [{ ...node }],
    assets: [{ ...asset }]
  };
}

export function createCanvasClipboardPayloadFromSelection({
  document,
  nodeIds
}: {
  document: CanvasDocument;
  nodeIds: string[];
}): CanvasClipboardPayload | null {
  const selectedIdSet = new Set(nodeIds);
  const assetsById = new Map(document.assets.map((asset) => [asset.id, asset]));
  const nodes: Array<CanvasImageNode | CanvasMarkerNode> = [];
  const assetsByPayloadId = new Map<string, GeneratedImageAsset>();

  for (const node of document.nodes) {
    if (!selectedIdSet.has(node.id)) {
      continue;
    }

    if (node.type === "image") {
      const asset = assetsById.get(node.assetId);
      if (!asset) {
        continue;
      }

      nodes.push({ ...node });
      assetsByPayloadId.set(asset.id, { ...asset });
      continue;
    }

    if (isCanvasMarkerNode(node)) {
      nodes.push({ ...node });
    }
  }

  if (nodes.length === 0) {
    return null;
  }

  return {
    schemaVersion: 1,
    copiedAt: new Date().toISOString(),
    sourceCanvasDocumentId: document.id,
    nodes,
    assets: Array.from(assetsByPayloadId.values())
  };
}

export function saveCanvasClipboardPayload(payload: CanvasClipboardPayload) {
  inMemoryCanvasClipboardPayload = payload;

  try {
    window.sessionStorage.setItem(
      CANVAS_CLIPBOARD_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Internal clipboard is best-effort across reloads; in-memory callers still proceed.
  }
}

export function loadCanvasClipboardPayload() {
  if (inMemoryCanvasClipboardPayload) {
    return inMemoryCanvasClipboardPayload;
  }

  try {
    const rawPayload = window.sessionStorage.getItem(CANVAS_CLIPBOARD_STORAGE_KEY);
    if (!rawPayload) {
      return null;
    }

    const parsedPayload = JSON.parse(rawPayload) as unknown;
    if (!isCanvasClipboardPayload(parsedPayload)) {
      return null;
    }

    inMemoryCanvasClipboardPayload = parsedPayload;
    return parsedPayload;
  } catch {
    return null;
  }
}

export function hasCanvasClipboardPayload() {
  return loadCanvasClipboardPayload() !== null;
}

export function pasteCanvasClipboardPayload({
  document,
  payload,
  anchorNodeId,
  insertionPoint
}: {
  document: CanvasDocument;
  payload: CanvasClipboardPayload;
  anchorNodeId?: string | null;
  insertionPoint?: { x: number; y: number } | null;
}): { document: CanvasDocument; selectedNodeId: string | null } {
  const existingAssetsById = new Map(document.assets.map((asset) => [asset.id, asset]));
  for (const asset of payload.assets) {
    existingAssetsById.set(asset.id, asset);
  }

  const sourceAnchor =
    anchorNodeId && payload.nodes.length === 1
      ? document.nodes.find((node) => node.id === anchorNodeId)
      : undefined;
  const fallbackPoint =
    insertionPoint ??
    (sourceAnchor
      ? {
          x: sourceAnchor.x + CANVAS_CLIPBOARD_OFFSET,
          y: sourceAnchor.y + CANVAS_CLIPBOARD_OFFSET
        }
      : null);
  const firstCopiedNode = payload.nodes[0] ?? null;
  const deltaX = fallbackPoint && firstCopiedNode
    ? Math.round(fallbackPoint.x - firstCopiedNode.x)
    : CANVAS_CLIPBOARD_OFFSET;
  const deltaY = fallbackPoint && firstCopiedNode
    ? Math.round(fallbackPoint.y - firstCopiedNode.y)
    : CANVAS_CLIPBOARD_OFFSET;
  const copiedImageIds = new Set(
    payload.nodes.flatMap((node) => (node.type === "image" ? [node.id] : []))
  );
  const pastedImageIdBySourceId = new Map<string, string>();
  const nextMarkerIndexStart = getNextCanvasMarkerIndex(document.nodes);
  let markerOffset = 0;
  const pastedNodes = payload.nodes.map((node) => {
    if (node.type === "image") {
      const id = createCanvasNodeId("image");
      pastedImageIdBySourceId.set(node.id, id);
      return {
        ...node,
        id,
        x: Math.round(node.x + deltaX),
        y: Math.round(node.y + deltaY)
      };
    }

    const markerIndex = nextMarkerIndexStart + markerOffset;
    markerOffset += 1;
    const linkedImageNodeId =
      node.linkedImageNodeId && copiedImageIds.has(node.linkedImageNodeId)
        ? pastedImageIdBySourceId.get(node.linkedImageNodeId)
        : undefined;
    return {
      ...node,
      id: createCanvasNodeId("marker"),
      x: Math.round(node.x + deltaX),
      y: Math.round(node.y + deltaY),
      label: `记号 ${markerIndex}`,
      markerIndex,
      linkedImageNodeId,
      imageRelativePoint: linkedImageNodeId ? node.imageRelativePoint : undefined
    };
  });

  const now = new Date().toISOString();
  return {
    document: {
      ...document,
      assets: Array.from(existingAssetsById.values()),
      nodes: [...document.nodes, ...pastedNodes],
      selectedNodeId: pastedNodes[0]?.id ?? document.selectedNodeId ?? null,
      selectedNodeIds: pastedNodes.map((node) => node.id),
      updatedAt: now
    },
    selectedNodeId: pastedNodes[0]?.id ?? null
  };
}

export async function writeCanvasAssetToSystemClipboard(asset: GeneratedImageAsset) {
  if (
    asset.mediaType === "video" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    return;
  }

  try {
    const response = await fetch(asset.url);
    if (!response.ok) {
      return;
    }

    const blob = await response.blob();
    const mimeType = normalizeClipboardImageMimeType(blob.type);
    if (!mimeType) {
      return;
    }

    await navigator.clipboard.write([
      new ClipboardItem({
        [mimeType]: blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType)
      })
    ]);
  } catch {
    // System clipboard access can fail without user permission; internal copy remains valid.
  }
}

export async function readSystemClipboardMediaFiles() {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
    return [];
  }

  try {
    const clipboardItems = await navigator.clipboard.read();
    const files: File[] = [];
    for (const item of clipboardItems) {
      const mediaType = item.types.find(
        (type) => type.startsWith("image/") || type.startsWith("video/")
      );
      if (!mediaType) {
        continue;
      }

      const blob = await item.getType(mediaType);
      files.push(
        new File([blob], getClipboardReadFileName(mediaType, files.length), {
          type: mediaType,
          lastModified: Date.now()
        })
      );
    }

    return files;
  } catch {
    return [];
  }
}

export async function readSystemClipboardText() {
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    return {
      text: "",
      truncated: false
    };
  }

  try {
    return normalizeClipboardText(await navigator.clipboard.readText());
  } catch {
    return {
      text: "",
      truncated: false
    };
  }
}

function isCanvasClipboardPayload(
  payload: unknown
): payload is CanvasClipboardPayload {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const candidate = payload as Partial<CanvasClipboardPayload>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.sourceCanvasDocumentId === "string" &&
    typeof candidate.copiedAt === "string" &&
    Array.isArray(candidate.nodes) &&
    candidate.nodes.every(isClipboardCanvasNode) &&
    Array.isArray(candidate.assets) &&
    candidate.assets.every(isClipboardAsset)
  );
}

function isClipboardCanvasNode(
  node: unknown
): node is CanvasImageNode | CanvasMarkerNode {
  return isClipboardImageNode(node) || isClipboardMarkerNode(node);
}

function isClipboardImageNode(node: unknown): node is CanvasImageNode {
  if (!node || typeof node !== "object") {
    return false;
  }

  const candidate = node as Partial<CanvasNode>;
  return (
    candidate.type === "image" &&
    typeof candidate.id === "string" &&
    typeof candidate.assetId === "string" &&
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.width === "number" &&
    typeof candidate.height === "number"
  );
}

function isClipboardMarkerNode(node: unknown): node is CanvasMarkerNode {
  if (!node || typeof node !== "object") {
    return false;
  }

  const candidate = node as Partial<CanvasNode>;
  return (
    candidate.type === "marker" &&
    typeof candidate.id === "string" &&
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.width === "number" &&
    typeof candidate.height === "number" &&
    typeof candidate.label === "string" &&
    typeof candidate.markerIndex === "number" &&
    typeof candidate.color === "string"
  );
}

function isClipboardAsset(asset: unknown): asset is GeneratedImageAsset {
  if (!asset || typeof asset !== "object") {
    return false;
  }

  const candidate = asset as Partial<GeneratedImageAsset>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.url === "string" &&
    typeof candidate.width === "number" &&
    typeof candidate.height === "number" &&
    typeof candidate.prompt === "string" &&
    typeof candidate.providerId === "string" &&
    typeof candidate.createdAt === "string" &&
    candidate.aiGenerated === true
  );
}

function normalizeClipboardImageMimeType(mimeType: string) {
  const normalized = mimeType.toLowerCase();
  if (
    normalized === "image/png" ||
    normalized === "image/jpeg" ||
    normalized === "image/webp" ||
    normalized === "image/gif"
  ) {
    return normalized;
  }

  return normalized.startsWith("image/") ? normalized : null;
}

function getClipboardReadFileName(mimeType: string, index: number) {
  const extension = mimeType === "image/jpeg"
    ? "jpg"
    : mimeType.split("/")[1]?.split(";")[0] || "png";
  const prefix = mimeType.startsWith("video/") ? "video" : "image";
  return `clipboard-${prefix}-${index + 1}.${extension}`;
}
