import { useMemo } from "react";
import { CanvasInlineAiTaskProgressCard } from "@/components/canvas/CanvasInlineAiTaskProgressCard";
import {
  placeFloatingPanel,
  worldRectToScreenRect,
  type CanvasScreenSize
} from "@/components/canvas/canvas-screen-geometry";
import type {
  CanvasGenerationPreview,
  CanvasNode,
  CanvasViewportState
} from "@/features/generation/types";

type CanvasInlineAiTaskProgressOverlayProps = {
  previews: CanvasGenerationPreview[];
  nodes: CanvasNode[];
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
};

type PositionedProgress = {
  progress: CanvasGenerationPreview;
  left: number;
  top: number;
  width: number;
  height: number;
};

const VIEWPORT_SAFE_MARGIN = 12;
const BOTTOM_TOOLBAR_SAFE_SPACE = 92;
const STACK_OFFSET = 12;

export function CanvasInlineAiTaskProgressOverlay({
  previews,
  nodes,
  viewport,
  viewportSize
}: CanvasInlineAiTaskProgressOverlayProps) {
  const nodesById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );
  const positionedPreviews = getPositionedPreviews({
    previews,
    nodesById,
    viewport,
    viewportSize
  });

  if (positionedPreviews.length === 0) {
    return null;
  }

  return (
    <>
      {positionedPreviews.map(({ progress, left, top, width, height }) => (
        <div
          key={progress.recordId}
          className="pointer-events-none absolute z-10"
          data-canvas-inline-ai-progress={progress.recordId}
          style={{
            height,
            left,
            top,
            width
          }}
        >
          <CanvasInlineAiTaskProgressCard progress={progress} />
        </div>
      ))}
    </>
  );
}

function getPositionedPreviews({
  previews,
  nodesById,
  viewport,
  viewportSize
}: {
  previews: CanvasGenerationPreview[];
  nodesById: Map<string, CanvasNode>;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
}): PositionedProgress[] {
  const stackIndexesByAnchor = new Map<string, number>();

  return previews.map((preview) => {
    const size = getProgressCardSize(preview);
    const anchorNode = preview.anchorNodeId
      ? nodesById.get(preview.anchorNodeId)
      : undefined;
    const anchorMissing = Boolean(preview.anchorNodeId && !anchorNode);
    const anchorRect = anchorNode
      ? worldRectToScreenRect(anchorNode, viewport)
      : worldRectToScreenRect(
          {
            x: preview.x,
            y: preview.y,
            width: preview.width,
            height: preview.height
          },
          viewport
        );
    const anchorKey = preview.anchorNodeId ?? `${preview.x}:${preview.y}`;
    const stackIndex = stackIndexesByAnchor.get(anchorKey) ?? 0;
    stackIndexesByAnchor.set(anchorKey, stackIndex + 1);
    const placement =
      anchorMissing || preview.placement === "center"
        ? "center"
        : preview.placement ?? "right";
    const position =
      placement === "center"
        ? placeCenteredCard(anchorRect, size, viewportSize)
        : placeFloatingPanel({
            anchorRect,
            panelSize: size,
            viewportSize,
            preferredPlacement: placement,
            gap: 32,
            safeMargin: VIEWPORT_SAFE_MARGIN
          });
    const stackedTop = position.top + stackIndex * STACK_OFFSET;
    const progress = anchorMissing
      ? {
          ...preview,
          description: preview.description ?? "源图已删除"
        }
      : preview;

    return {
      progress,
      left: clampToViewport(
        position.left,
        size.width,
        viewportSize.width,
        VIEWPORT_SAFE_MARGIN
      ),
      top: clampToViewport(
        stackedTop,
        size.height,
        getSafeViewportHeight(viewportSize),
        VIEWPORT_SAFE_MARGIN
      ),
      width: size.width,
      height: size.height
    };
  });
}

function getProgressCardSize(preview: CanvasGenerationPreview) {
  if (preview.previewSize) {
    return preview.previewSize;
  }

  if (
    preview.action === "remove_background" ||
    preview.action === "upscale" ||
    preview.action === "expand" ||
    preview.action === "erase"
  ) {
    return { width: 160, height: 120 };
  }

  const ratio = preview.width / Math.max(preview.height, 1);
  if (ratio > 1.25) {
    return { width: 220, height: 150 };
  }
  if (ratio < 0.8) {
    return { width: 150, height: 220 };
  }

  return { width: 180, height: 180 };
}

function placeCenteredCard(
  anchorRect: { left: number; top: number; width: number; height: number },
  size: CanvasScreenSize,
  viewportSize: CanvasScreenSize
) {
  const rawLeft = anchorRect.left + anchorRect.width / 2 - size.width / 2;
  const rawTop = anchorRect.top + anchorRect.height / 2 - size.height / 2;
  return {
    left: clampToViewport(
      rawLeft,
      size.width,
      viewportSize.width,
      VIEWPORT_SAFE_MARGIN
    ),
    top: clampToViewport(
      rawTop,
      size.height,
      getSafeViewportHeight(viewportSize),
      VIEWPORT_SAFE_MARGIN
    )
  };
}

function getSafeViewportHeight(viewportSize: CanvasScreenSize) {
  if (viewportSize.height <= 0) {
    return 0;
  }

  return Math.max(0, viewportSize.height - BOTTOM_TOOLBAR_SAFE_SPACE);
}

function clampToViewport(
  value: number,
  size: number,
  viewportSize: number,
  safeMargin: number
) {
  if (viewportSize <= 0) {
    return value;
  }

  const max = Math.max(safeMargin, viewportSize - safeMargin - size);
  return Math.min(Math.max(value, safeMargin), max);
}
