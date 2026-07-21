import type { CanvasUpscaleRequest } from "@/features/generation/types";
import {
  createCanvasUpscaleRequest,
  getCanvasUpscaleLabel,
  getRecommendedUpscaleTarget,
  isUpscaleTargetLargerThanSource,
  UPSCALE_TARGETS
} from "@/features/generation/canvas-upscale";
import { cn } from "@/lib/utils/cn";

type CanvasUpscaleResolutionMenuProps = {
  sourceWidth: number;
  sourceHeight: number;
  onSelect: (request: CanvasUpscaleRequest) => void;
};

export function CanvasUpscaleResolutionMenu({
  sourceWidth,
  sourceHeight,
  onSelect
}: CanvasUpscaleResolutionMenuProps) {
  const recommendedTarget = getRecommendedUpscaleTarget(sourceWidth, sourceHeight);

  return (
    <div
      className="pointer-events-auto absolute left-1/2 top-full z-50 mt-2 w-[220px] -translate-x-1/2 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-[0_18px_45px_rgba(15,23,42,0.18)]"
      role="menu"
      aria-label="选择无损放大分辨率"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {UPSCALE_TARGETS.map((target) => {
        const request = createCanvasUpscaleRequest({
          sourceWidth,
          sourceHeight,
          target
        });
        const enabled = isUpscaleTargetLargerThanSource(
          request,
          sourceWidth,
          sourceHeight
        );
        const label = getCanvasUpscaleLabel(target);
        const isRecommended = target === recommendedTarget;

        return (
          <button
            key={target}
            type="button"
            className={cn(
              "flex h-10 w-full items-center justify-between rounded-md px-2.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
              enabled
                ? "text-zinc-900 hover:bg-zinc-100"
                : "cursor-not-allowed text-zinc-400",
              isRecommended && enabled && "bg-blue-50 text-blue-700"
            )}
            disabled={!enabled}
            title={
              enabled
                ? `${label} ${request.targetWidth}x${request.targetHeight}`
                : "目标尺寸不高于原图"
            }
            role="menuitem"
            onClick={() => onSelect(request)}
          >
            <span className="font-semibold">{label}</span>
            <span className="text-xs tabular-nums text-zinc-500">
              {request.targetWidth}x{request.targetHeight}
            </span>
          </button>
        );
      })}
    </div>
  );
}
