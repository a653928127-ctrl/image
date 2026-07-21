import type { CanvasViewportState } from "@/features/generation/types";

export type CanvasScreenRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type CanvasScreenSize = {
  width: number;
  height: number;
};

export type FloatingPlacement = "top" | "right" | "bottom" | "left";

export function worldRectToScreenRect(
  rect: { x: number; y: number; width: number; height: number },
  viewport: CanvasViewportState
): CanvasScreenRect {
  return {
    left: viewport.panX + rect.x * viewport.zoom,
    top: viewport.panY + rect.y * viewport.zoom,
    width: rect.width * viewport.zoom,
    height: rect.height * viewport.zoom
  };
}

export function screenDeltaToWorldDelta(delta: number, zoom: number) {
  return delta / Math.max(zoom, 0.001);
}

export function rectIntersectsViewport(
  rect: CanvasScreenRect,
  viewportSize: CanvasScreenSize,
  margin = 0
) {
  if (viewportSize.width <= 0 || viewportSize.height <= 0) {
    return true;
  }

  return (
    rect.left + rect.width >= -margin &&
    rect.top + rect.height >= -margin &&
    rect.left <= viewportSize.width + margin &&
    rect.top <= viewportSize.height + margin
  );
}

export function isImageLabelAnchorVisible({
  imageRect,
  labelRect,
  labelTop,
  viewportSize,
  safeMargin = 6
}: {
  imageRect: CanvasScreenRect;
  labelRect?: CanvasScreenRect;
  labelTop: number;
  viewportSize: CanvasScreenSize;
  safeMargin?: number;
}) {
  if (!rectIntersectsViewport(imageRect, viewportSize)) {
    return false;
  }

  if (viewportSize.width <= 0 || viewportSize.height <= 0) {
    return true;
  }

  const resolvedLabelRect =
    labelRect ?? {
      height: 1,
      left: imageRect.left,
      top: labelTop,
      width: imageRect.width
    };

  return (
    labelTop >= safeMargin &&
    rectIntersectsViewport(resolvedLabelRect, viewportSize) &&
    imageRect.left + imageRect.width > safeMargin &&
    imageRect.left < viewportSize.width - safeMargin
  );
}

export function placeFloatingPanel({
  anchorRect,
  panelSize,
  viewportSize,
  preferredPlacement,
  gap = 12,
  safeMargin = 12
}: {
  anchorRect: CanvasScreenRect;
  panelSize: CanvasScreenSize;
  viewportSize: CanvasScreenSize;
  preferredPlacement: FloatingPlacement;
  gap?: number;
  safeMargin?: number;
}): { left: number; top: number; placement: FloatingPlacement } {
  const placements = getPlacementOrder(preferredPlacement);
  for (const placement of placements) {
    const candidate = getPanelPosition(anchorRect, panelSize, placement, gap);
    if (fitsViewport(candidate, panelSize, viewportSize, safeMargin)) {
      return {
        ...candidate,
        placement
      };
    }
  }

  const fallbackPlacement = placements[0];
  const fallback = getPanelPosition(
    anchorRect,
    panelSize,
    fallbackPlacement,
    gap
  );
  return {
    left: clampToViewport(
      fallback.left,
      panelSize.width,
      viewportSize.width,
      safeMargin
    ),
    top: clampToViewport(
      fallback.top,
      panelSize.height,
      viewportSize.height,
      safeMargin
    ),
    placement: fallbackPlacement
  };
}

function getPlacementOrder(
  preferredPlacement: FloatingPlacement
): FloatingPlacement[] {
  if (preferredPlacement === "top") {
    return ["top", "bottom", "right", "left"];
  }
  if (preferredPlacement === "right") {
    return ["right", "left", "bottom", "top"];
  }
  if (preferredPlacement === "left") {
    return ["left", "right", "bottom", "top"];
  }
  return ["bottom", "top", "right", "left"];
}

function getPanelPosition(
  anchorRect: CanvasScreenRect,
  panelSize: CanvasScreenSize,
  placement: FloatingPlacement,
  gap: number
) {
  if (placement === "top") {
    return {
      left: anchorRect.left + anchorRect.width / 2 - panelSize.width / 2,
      top: anchorRect.top - panelSize.height - gap
    };
  }
  if (placement === "right") {
    return {
      left: anchorRect.left + anchorRect.width + gap,
      top: anchorRect.top
    };
  }
  if (placement === "left") {
    return {
      left: anchorRect.left - panelSize.width - gap,
      top: anchorRect.top
    };
  }
  return {
    left: anchorRect.left + anchorRect.width / 2 - panelSize.width / 2,
    top: anchorRect.top + anchorRect.height + gap
  };
}

function fitsViewport(
  position: { left: number; top: number },
  panelSize: CanvasScreenSize,
  viewportSize: CanvasScreenSize,
  safeMargin: number
) {
  if (viewportSize.width <= 0 || viewportSize.height <= 0) {
    return true;
  }

  return (
    position.left >= safeMargin &&
    position.top >= safeMargin &&
    position.left + panelSize.width <= viewportSize.width - safeMargin &&
    position.top + panelSize.height <= viewportSize.height - safeMargin
  );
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
