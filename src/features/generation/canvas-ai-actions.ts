import type {
  CanvasAiActionKind,
  ModelProvider
} from "@/features/generation/types";

export const CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE =
  "当前模型配置未开放图片编辑，请检查模型协议、Key 状态或功能开关。";

export function canAttemptCanvasAiAction(
  provider: ModelProvider,
  action: CanvasAiActionKind
) {
  if (!provider.enabled || provider.keyStatus !== "valid") {
    return false;
  }

  if (provider.protocol === "openai_images") {
    return true;
  }

  const actions = provider.capabilities?.canvasAiActions;
  if (!actions) {
    return false;
  }

  if (action === "remove_background") {
    return actions.removeBackground;
  }

  if (action === "upscale") {
    return actions.upscale;
  }

  if (action === "expand") {
    return actions.expand;
  }

  return actions.erase;
}

export function getCanvasAiActionName(action: CanvasAiActionKind) {
  if (action === "remove_background") {
    return "去除背景";
  }

  if (action === "upscale") {
    return "无损放大";
  }

  if (action === "expand") {
    return "图片扩展";
  }

  return "AI 橡皮擦";
}
