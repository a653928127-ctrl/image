import type {
  CanvasMarkerContext,
  CanvasMarkerTargetRecognition,
  CanvasMarkerTargetRecognitionStatus
} from "@/features/generation/types";

export function formatMarkerRelativePercent(point?: { x: number; y: number }) {
  if (!point) {
    return null;
  }

  return {
    x: Math.round(point.x * 100),
    y: Math.round(point.y * 100)
  };
}

export function describeMarkerTarget({
  linkedImageNodeId,
  recognition,
  recognitionStatus
}: {
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number };
  canvasPoint?: { x: number; y: number };
  recognition?: CanvasMarkerTargetRecognition;
  recognitionStatus?: CanvasMarkerTargetRecognitionStatus;
}) {
  if (recognition?.targetLabel && recognition.targetLabel !== "未识别") {
    return `已标记：${recognition.targetLabel}`;
  }

  if (linkedImageNodeId) {
    if (recognitionStatus === "failed" || recognition?.targetLabel === "未识别") {
      return "暂未识别到具体对象";
    }

    return "正在识别标记对象...";
  }

  return "请把记号放到要编辑的图片对象上";
}

export function createMarkerPromptContext(
  markerContext: CanvasMarkerContext,
  targetSummary: string
) {
  const percent = formatMarkerRelativePercent(markerContext.imageRelativeTarget);
  const locationLine = percent
    ? `${markerContext.label} 位于当前图片内 x=${percent.x}%, y=${percent.y}% 的位置。`
    : `${markerContext.label} 当前未绑定到图片内的明确位置。`;
  const recognizedTarget = targetSummary.startsWith("已标记：")
    ? targetSummary.replace(/^已标记：/, "").trim()
    : "";
  const semanticLine = recognizedTarget
    ? `系统识别该记号标记的是：${recognizedTarget}。`
    : `系统暂未识别该记号附近的具体对象，需结合标记位置和用户需求判断。`;

  return [
    "[画布标记上下文]",
    `用户选中了${markerContext.label}。${locationLine}`,
    semanticLine,
    `标记信息：${targetSummary}。`,
    `用户提到“这里 / 这个 / 标记的位置 / ${markerContext.label}”时，均指向该位置附近的主体或区域。`,
    "请优先根据该标记位置理解编辑目标，而不是泛泛处理整张图片。"
  ].join("\n");
}
