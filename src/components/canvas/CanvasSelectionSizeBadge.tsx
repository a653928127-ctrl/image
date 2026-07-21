import type {
  CanvasScreenRect,
  CanvasScreenSize
} from "@/components/canvas/canvas-screen-geometry";

type CanvasSelectionSizeBadgeProps = {
  nodeWidth: number;
  nodeHeight: number;
  assetWidth?: number;
  assetHeight?: number;
  screenRect: CanvasScreenRect;
  viewportSize: CanvasScreenSize;
  avoidBelow?: boolean;
};

export function CanvasSelectionSizeBadge({
  nodeWidth,
  nodeHeight,
  assetWidth,
  assetHeight,
  screenRect,
  viewportSize,
  avoidBelow = false
}: CanvasSelectionSizeBadgeProps) {
  const displayWidth = Math.round(nodeWidth);
  const displayHeight = Math.round(nodeHeight);
  const top = getSizeBadgeTop(screenRect, viewportSize, avoidBelow);

  return (
    <div
      className="pointer-events-none absolute z-40 flex h-7 items-center rounded-md bg-[#0d99ff] px-2.5 text-sm font-semibold leading-5 text-white"
      style={{
        left: screenRect.left + screenRect.width / 2,
        top,
        transform: "translateX(-50%)"
      }}
      title={
        assetWidth && assetHeight
          ? `原图 ${Math.round(assetWidth)} × ${Math.round(assetHeight)}，画布显示 ${displayWidth} × ${displayHeight}`
          : `画布显示 ${displayWidth} × ${displayHeight}`
      }
    >
      {displayWidth} × {displayHeight}
    </div>
  );
}

function getSizeBadgeTop(
  screenRect: CanvasScreenRect,
  viewportSize: CanvasScreenSize,
  avoidBelow: boolean
) {
  const badgeHeight = 28;
  const gap = 10;
  const safeBottom = viewportSize.height > 0 ? viewportSize.height - 92 : Infinity;
  const belowTop = screenRect.top + screenRect.height + gap;
  const shouldFlipAbove =
    avoidBelow || belowTop + badgeHeight > safeBottom;

  if (shouldFlipAbove) {
    return Math.max(6, screenRect.top - gap - badgeHeight);
  }

  return belowTop;
}
