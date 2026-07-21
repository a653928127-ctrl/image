import type { CanvasDocument } from "@/features/generation/types";
import {
  isCanvasImageNode,
  isCanvasNodeLike
} from "@/components/canvas/canvas-node-utils";
import {
  CANVAS_HISTORY_LIMIT,
  type CanvasHistoryEntry,
  type CanvasHistoryState,
  type PersistedCanvasHistoryState
} from "@/features/canvas-history/types";
import { getImageSourcePathOrUrl } from "@/features/generation/asset-source";
import type { GeneratedImageAsset } from "@/features/generation/types";
import type {
  GeneratedProject,
  GeneratedProjectImage,
  ProjectCanvasSnapshot
} from "@/features/projects/types";

export function toProjectCanvasSnapshot(
  document: CanvasDocument,
  history?: CanvasHistoryState
): ProjectCanvasSnapshot {
  return {
    schemaVersion: 1,
    id: document.id,
    name: document.name,
    projectId: document.projectId,
    nodes: document.nodes,
    assets: document.assets,
    selectedNodeId: document.selectedNodeId ?? null,
    selectedNodeIds: document.selectedNodeIds ?? [],
    viewport: document.viewport,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    ...(history ? { history: serializeCanvasHistory(history) } : {})
  };
}

export function fromProjectCanvasSnapshot(
  snapshot: ProjectCanvasSnapshot,
  project: GeneratedProject
): CanvasDocument {
  const projectImagesById = new Map(
    project.generatedImages.map((image) => [image.id, image])
  );

  return {
    id: snapshot.id,
    name: snapshot.name || project.name,
    projectId: snapshot.projectId || project.id,
    nodes: snapshot.nodes,
    assets: snapshot.assets.map((asset) =>
      normalizeCanvasAssetSource(asset, projectImagesById.get(asset.id))
    ),
    selectedNodeId: null,
    selectedNodeIds: [],
    viewport: snapshot.viewport,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt
  };
}

export function syncProjectFromCanvasDocument(
  project: GeneratedProject,
  document: CanvasDocument,
  history?: CanvasHistoryState
): GeneratedProject {
  return {
    ...project,
    name: document.name,
    canvasId: document.id,
    canvasDocument: toProjectCanvasSnapshot(document, history),
    coverAssetIds: getCoverAssetIdsFromCanvas(document, project.coverAssetIds),
    generatedImages: mergeGeneratedProjectImages(
      project.generatedImages,
      document.assets
    ),
    updatedAt: document.updatedAt
  };
}

export function createEmptyCanvasHistory(): CanvasHistoryState {
  return {
    past: [],
    future: [],
    limit: CANVAS_HISTORY_LIMIT
  };
}

export function serializeCanvasHistory(
  history: CanvasHistoryState
): PersistedCanvasHistoryState {
  const limit = getSafeHistoryLimit(history.limit);
  return {
    schemaVersion: 1,
    past: history.past
      .slice(-limit)
      .map((entry) => sanitizeHistoryEntry(entry)),
    future: history.future
      .slice(0, limit)
      .map((entry) => sanitizeHistoryEntry(entry)),
    limit
  };
}

export function restoreCanvasHistory(
  snapshot?: PersistedCanvasHistoryState
): CanvasHistoryState {
  if (
    !snapshot ||
    snapshot.schemaVersion !== 1 ||
    !Array.isArray(snapshot.past) ||
    !Array.isArray(snapshot.future)
  ) {
    return createEmptyCanvasHistory();
  }

  const limit = getSafeHistoryLimit(snapshot.limit);
  return {
    past: snapshot.past
      .filter(isCanvasHistoryEntryLike)
      .map((entry) => sanitizeHistoryEntry(entry))
      .slice(-limit),
    future: snapshot.future
      .filter(isCanvasHistoryEntryLike)
      .map((entry) => sanitizeHistoryEntry(entry))
      .slice(0, limit),
    limit
  };
}

function sanitizeHistoryEntry(entry: CanvasHistoryEntry): CanvasHistoryEntry {
  return {
    id: entry.id,
    label: entry.label,
    before: sanitizeHistoryDocument(entry.before),
    after: sanitizeHistoryDocument(entry.after),
    createdAt: entry.createdAt
  };
}

function sanitizeHistoryDocument(document: CanvasDocument): CanvasDocument {
  return {
    id: document.id,
    name: document.name,
    projectId: document.projectId,
    nodes: Array.isArray(document.nodes)
      ? document.nodes.filter(isCanvasNodeLike)
      : [],
    assets: Array.isArray(document.assets) ? document.assets : [],
    selectedNodeId: null,
    selectedNodeIds: [],
    viewport: document.viewport ?? { panX: 0, panY: 0, zoom: 1 },
    createdAt: document.createdAt,
    updatedAt: document.updatedAt
  };
}

function getSafeHistoryLimit(limit: number) {
  if (!Number.isFinite(limit) || limit <= 0) {
    return CANVAS_HISTORY_LIMIT;
  }

  return Math.min(Math.floor(limit), CANVAS_HISTORY_LIMIT);
}

function isCanvasHistoryEntryLike(entry: unknown): entry is CanvasHistoryEntry {
  if (!entry || typeof entry !== "object") {
    return false;
  }

  const candidate = entry as Partial<CanvasHistoryEntry>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.label === "string" &&
    typeof candidate.createdAt === "string" &&
    isCanvasDocumentLike(candidate.before) &&
    isCanvasDocumentLike(candidate.after)
  );
}

function isCanvasDocumentLike(document: unknown): document is CanvasDocument {
  if (!document || typeof document !== "object") {
    return false;
  }

  const candidate = document as Partial<CanvasDocument>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.projectId === "string" &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.assets) &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

export function getCoverAssetIdsFromCanvas(
  document: CanvasDocument,
  fallbackAssetIds: string[]
) {
  const coverAssetIds = document.nodes
    .filter(isCanvasImageNode)
    .slice(0, 4)
    .map((node) => node.assetId);
  return coverAssetIds.length > 0 ? coverAssetIds : fallbackAssetIds;
}

export function hasMeaningfulCanvasChange(
  before: CanvasDocument,
  after: CanvasDocument
) {
  if (before.name !== after.name) {
    return true;
  }

  if (before.assets.length !== after.assets.length) {
    return true;
  }

  if (before.nodes.length !== after.nodes.length) {
    return true;
  }

  const beforeNodes = new Map(before.nodes.map((node) => [node.id, node]));
  for (const afterNode of after.nodes) {
    const beforeNode = beforeNodes.get(afterNode.id);
    if (!beforeNode) {
      return true;
    }

    if (
      beforeNode.x !== afterNode.x ||
      beforeNode.y !== afterNode.y ||
      beforeNode.width !== afterNode.width ||
      beforeNode.height !== afterNode.height ||
      beforeNode.rotation !== afterNode.rotation ||
      beforeNode.locked !== afterNode.locked ||
      beforeNode.type !== afterNode.type ||
      JSON.stringify(beforeNode) !== JSON.stringify(afterNode)
    ) {
      return true;
    }
  }

  return false;
}

function mergeGeneratedProjectImages(
  currentImages: GeneratedProjectImage[],
  assets: CanvasDocument["assets"]
) {
  const imageMap = new Map(currentImages.map((image) => [image.id, image]));

  for (const asset of assets) {
    const currentImage = imageMap.get(asset.id);
    imageMap.set(asset.id, {
      id: asset.id,
      url: asset.url,
      sourcePathOrUrl:
        asset.sourcePathOrUrl ??
        currentImage?.sourcePathOrUrl ??
        getImageSourcePathOrUrl(asset),
      mediaType: asset.mediaType,
      thumbnailUrl: asset.thumbnailUrl,
      width: asset.width,
      height: asset.height,
      prompt: asset.prompt,
      providerId: asset.providerId,
      modelId: asset.modelId,
      createdAt: asset.createdAt,
      aiGenerated: asset.aiGenerated
    });
  }

  return Array.from(imageMap.values());
}

function normalizeCanvasAssetSource(
  asset: GeneratedImageAsset,
  fallback?: GeneratedProjectImage
): GeneratedImageAsset {
  return {
    ...asset,
    sourcePathOrUrl:
      asset.sourcePathOrUrl ??
      fallback?.sourcePathOrUrl ??
      getImageSourcePathOrUrl(asset)
  };
}
