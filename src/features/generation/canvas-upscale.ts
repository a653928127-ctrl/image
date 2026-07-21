import type {
  CanvasUpscaleRequest,
  CanvasUpscaleTarget
} from "@/features/generation/types";

export const UPSCALE_TARGET_LONG_EDGE: Record<CanvasUpscaleTarget, number> = {
  "2k": 2048,
  "3k": 3072,
  "4k": 4096,
  "5k": 5120,
  "6k": 6144,
  "7k": 7168,
  "8k": 8192
};

export const UPSCALE_TARGETS = Object.keys(
  UPSCALE_TARGET_LONG_EDGE
) as CanvasUpscaleTarget[];

export function getUpscaleTargetSize(
  width: number,
  height: number,
  longEdge: number
) {
  if (width >= height) {
    return {
      width: longEdge,
      height: Math.max(1, Math.round((height / width) * longEdge))
    };
  }

  return {
    width: Math.max(1, Math.round((width / height) * longEdge)),
    height: longEdge
  };
}

export function createCanvasUpscaleRequest({
  sourceWidth,
  sourceHeight,
  target
}: {
  sourceWidth: number;
  sourceHeight: number;
  target: CanvasUpscaleTarget;
}): CanvasUpscaleRequest {
  const targetLongEdge = UPSCALE_TARGET_LONG_EDGE[target];
  const size = getUpscaleTargetSize(sourceWidth, sourceHeight, targetLongEdge);

  return {
    target,
    targetLongEdge,
    targetWidth: size.width,
    targetHeight: size.height
  };
}

export function getCanvasUpscaleLabel(target: CanvasUpscaleTarget) {
  return target.toUpperCase();
}

export function isUpscaleTargetLargerThanSource(
  request: CanvasUpscaleRequest,
  sourceWidth: number,
  sourceHeight: number
) {
  return request.targetWidth > sourceWidth && request.targetHeight > sourceHeight;
}

export function getRecommendedUpscaleTarget(
  sourceWidth: number,
  sourceHeight: number
): CanvasUpscaleTarget {
  const sourceLongEdge = Math.max(sourceWidth, sourceHeight);
  const doubledLongEdge = sourceLongEdge * 2;

  return (
    UPSCALE_TARGETS.find(
      (target) => UPSCALE_TARGET_LONG_EDGE[target] >= doubledLongEdge
    ) ?? "8k"
  );
}
