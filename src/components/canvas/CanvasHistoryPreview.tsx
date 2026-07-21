import { useMemo } from "react";
import type {
  CanvasDocument,
  CanvasImageNode,
  CanvasMarkerNode,
  GeneratedImageAsset
} from "@/features/generation/types";
import {
  getCanvasMarkerWorldPoint,
  isCanvasImageNode,
  isCanvasMarkerNode
} from "@/components/canvas/canvas-node-utils";
import { Film } from "lucide-react";

type CanvasHistoryPreviewProps = {
  document: CanvasDocument;
};

type HistoryPreviewSourceNode =
  | { kind: "image"; node: CanvasImageNode; asset: GeneratedImageAsset }
  | { kind: "marker"; node: CanvasMarkerNode };

const PREVIEW_WIDTH = 112;
const PREVIEW_HEIGHT = 72;
const PREVIEW_PADDING = 8;
const MAX_PREVIEW_NODES = 24;

export function CanvasHistoryPreview({ document }: CanvasHistoryPreviewProps) {
  const preview = useMemo(() => getHistoryPreviewModel(document), [document]);

  if (preview.nodes.length === 0) {
    return (
      <div className="relative h-[72px] w-28 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
        <div
          className="absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(113,113,122,0.28) 1px, transparent 1px)",
            backgroundSize: "12px 12px"
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center text-[11px] font-medium text-zinc-400">
          空画布
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[72px] w-28 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
      {preview.nodes.map((node) => (
        <CanvasHistoryPreviewNode key={node.node.id} node={node} />
      ))}
    </div>
  );
}

type CanvasHistoryPreviewNodeProps = {
  node: ReturnType<typeof getHistoryPreviewModel>["nodes"][number];
};

function CanvasHistoryPreviewNode({ node }: CanvasHistoryPreviewNodeProps) {
  const style = {
    height: node.height,
    left: node.left,
    top: node.top,
    width: node.width
  };

  if (node.kind === "marker") {
    return (
      <div
        className="absolute rounded-full border border-white bg-orange-500 shadow-sm"
        style={style}
        title={node.node.label}
      />
    );
  }

  if (node.asset.mediaType === "video" && !node.asset.thumbnailUrl) {
    return (
      <div
        className="absolute flex items-center justify-center rounded-sm border border-white/80 bg-zinc-900 text-white shadow-sm"
        style={style}
      >
        <Film className="h-3 w-3" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={node.asset.thumbnailUrl ?? node.asset.url}
      alt=""
      className="absolute rounded-sm border border-white/80 object-cover shadow-sm"
      draggable={false}
      style={style}
    />
  );
}

function getHistoryPreviewModel(document: CanvasDocument) {
  const assetsById = new Map(document.assets.map((asset) => [asset.id, asset]));
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const nodes: HistoryPreviewSourceNode[] = document.nodes
    .flatMap<HistoryPreviewSourceNode>((node) => {
      if (isCanvasImageNode(node)) {
        const asset = assetsById.get(node.assetId);
        return asset ? [{ kind: "image" as const, node, asset }] : [];
      }

      if (isCanvasMarkerNode(node)) {
        return [{ kind: "marker" as const, node }];
      }

      return [];
    })
    .slice(0, MAX_PREVIEW_NODES);

  if (nodes.length === 0) {
    return { nodes: [] };
  }

  const bounds = nodes.reduce(
    (current, item) => {
      const nodeBounds =
        item.kind === "image"
          ? {
              x: item.node.x,
              y: item.node.y,
              width: item.node.width,
              height: item.node.height
            }
          : getMarkerPreviewBounds(item.node, nodesById);
      return {
        minX: Math.min(current.minX, nodeBounds.x),
        minY: Math.min(current.minY, nodeBounds.y),
        maxX: Math.max(current.maxX, nodeBounds.x + nodeBounds.width),
        maxY: Math.max(current.maxY, nodeBounds.y + nodeBounds.height)
      };
    },
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    }
  );
  const boundsWidth = Math.max(1, bounds.maxX - bounds.minX);
  const boundsHeight = Math.max(1, bounds.maxY - bounds.minY);
  const availableWidth = PREVIEW_WIDTH - PREVIEW_PADDING * 2;
  const availableHeight = PREVIEW_HEIGHT - PREVIEW_PADDING * 2;
  const scale = Math.min(
    availableWidth / boundsWidth,
    availableHeight / boundsHeight
  );
  const contentWidth = boundsWidth * scale;
  const contentHeight = boundsHeight * scale;
  const offsetX = (PREVIEW_WIDTH - contentWidth) / 2;
  const offsetY = (PREVIEW_HEIGHT - contentHeight) / 2;

  return {
    nodes: nodes.map((item) => {
      const nodeBounds =
        item.kind === "image"
          ? {
              x: item.node.x,
              y: item.node.y,
              width: item.node.width,
              height: item.node.height
            }
          : getMarkerPreviewBounds(item.node, nodesById);
      return {
        ...item,
        height: Math.max(item.kind === "marker" ? 6 : 4, nodeBounds.height * scale),
        left: offsetX + (nodeBounds.x - bounds.minX) * scale,
        top: offsetY + (nodeBounds.y - bounds.minY) * scale,
        width: Math.max(item.kind === "marker" ? 6 : 4, nodeBounds.width * scale)
      };
    })
  };
}

function getMarkerPreviewBounds(
  node: CanvasMarkerNode,
  nodesById: Map<string, CanvasDocument["nodes"][number]>
) {
  const point = getCanvasMarkerWorldPoint(node, nodesById);
  return {
    x: point.x - 8,
    y: point.y - 8,
    width: 16,
    height: 16
  };
}
