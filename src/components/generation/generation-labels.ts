import type { ModelKeyStatus } from "@/features/generation/types";

export const modelKeyStatusLabels: Record<ModelKeyStatus, string> = {
  missing: "未配置",
  validating: "验证中",
  valid: "已启用",
  invalid: "Key 无效",
  model_not_available: "模型不可用",
  quota_exceeded: "额度不足",
  rate_limited: "请求频繁",
  network_error: "网络异常"
};

export function getGenerationErrorMessage(code?: string) {
  if (code === "INVALID_PROVIDER_KEY" || code === "invalid") {
    return "Key 无效，请检查后重试。";
  }

  if (code === "MODEL_NOT_AVAILABLE" || code === "model_not_available") {
    return "该 key 无法使用当前模型。";
  }

  if (code === "QUOTA_EXCEEDED" || code === "quota_exceeded") {
    return "当前 key 额度不足。";
  }

  if (code === "RATE_LIMITED" || code === "rate_limited") {
    return "请求过于频繁，请稍后再试。";
  }

  if (code === "UPSTREAM_TIMEOUT") {
    return "上游超时：模型服务没有在规定时间内返回结果。";
  }

  if (code === "UPSTREAM_BAD_GATEWAY") {
    return "上游模型服务网关异常，请稍后重试或切换模型。";
  }

  if (code === "UPSTREAM_UNAVAILABLE") {
    return "上游模型服务暂不可用，请稍后重试或切换模型。";
  }

  if (code === "UPSTREAM_FORBIDDEN") {
    return "上游边缘服务拒绝了请求，请稍后重试或检查代理访问策略。";
  }

  if (code === "NETWORK_ERROR" || code === "network_error") {
    return "网络异常，请稍后重试。";
  }

  if (code === "GENERATION_CANCELLED") {
    return "已停止生成。";
  }

  if (code === "PROVIDER_NOT_IMPLEMENTED") {
    return "该模型暂未接入真实生成接口。";
  }

  if (code === "PROVIDER_DISABLED") {
    return "该模型已禁用，请在设置中启用。";
  }

  if (code === "MISSING_PROVIDER_KEY") {
    return "配置模型 key 后可使用 AI 图片工具。";
  }

  if (code === "CANVAS_IMAGE_ACTION_NOT_SUPPORTED") {
    return "当前模型配置未开放该图片编辑功能，请检查模型协议或功能开关。";
  }

  if (code === "CANVAS_IMAGE_EDIT_NOT_SUPPORTED") {
    return "当前模型协议暂未接入编辑选中图片，请检查模型配置。";
  }

  if (code === "CANVAS_IMAGE_EDIT_REQUEST_REJECTED") {
    return "当前图片编辑请求未被上游接受，请检查该模型/代理的图片编辑协议适配。";
  }

  if (code === "MODEL_ID_UNSUPPORTED") {
    return "当前模型 ID 未被上游接受，请检查模型配置或代理适配。";
  }

  if (code === "CANVAS_IMAGE_SOURCE_MISSING") {
    return "选中图片文件不可读取，请重新插入图片后再试。";
  }

  if (code === "CANVAS_IMAGE_INPUT_TOO_LARGE") {
    return "输入图片过大，当前模型无法处理。";
  }

  if (code === "UPSCALE_TARGET_UNSUPPORTED") {
    return "当前模型不支持该无损放大尺寸，请选择较低尺寸或切换模型。";
  }

  if (code === "UPSCALE_TARGET_NOT_REACHED") {
    return "当前模型没有生成目标尺寸，请选择较低档位或切换模型。";
  }

  if (code === "CANVAS_IMAGE_FORMAT_UNSUPPORTED") {
    return "输入图片格式暂不支持。";
  }

  if (code === "CANVAS_AI_MASK_REQUIRED") {
    return "请先涂抹要清除的区域。";
  }

  if (code === "CANVAS_AI_MASK_EMPTY") {
    return "请先涂抹要清除的区域。";
  }

  if (code === "CANVAS_AI_MASK_SIZE_MISMATCH") {
    return "涂抹区域和图片尺寸不匹配，请重新涂抹。";
  }

  if (code === "CANVAS_IMAGE_RESULT_INVALID") {
    return "AI 图片处理结果无效，请稍后重试。";
  }

  if (code === "CANVAS_IMAGE_ACTION_FAILED") {
    return "图片处理失败，请检查 key、额度或稍后重试。";
  }

  if (code === "ASSET_WRITE_FAILED") {
    return "生成结果保存失败，请稍后重试。";
  }

  if (code === "CUSTOM_MODEL_RESPONSE_INVALID") {
    return "自定义模型返回格式不兼容，请检查协议类型或 Base URL。";
  }

  return "生成失败，请检查模型 key、额度或稍后重试。";
}

export function getGenerationFailureMessage(code?: string, message?: string) {
  const fallbackMessage = getGenerationErrorMessage(code);
  const normalizedMessage = message?.trim();
  if (!normalizedMessage) {
    return fallbackMessage;
  }

  if (shouldPreferStableErrorMessage(code, normalizedMessage)) {
    return fallbackMessage;
  }

  return normalizedMessage;
}

function shouldPreferStableErrorMessage(code?: string, message?: string) {
  if (!message) {
    return true;
  }

  if (
    code &&
    [
      "CANVAS_IMAGE_EDIT_REQUEST_REJECTED",
      "CANVAS_IMAGE_RESULT_INVALID",
      "CUSTOM_MODEL_RESPONSE_INVALID"
    ].includes(code)
  ) {
    return false;
  }

  const normalized = message.toLowerCase();
  if (
    normalized.includes("error code:") ||
    normalized.includes("cloudflare") ||
    normalized.includes("gateway timeout") ||
    normalized.includes("a timeout occurred") ||
    normalized.includes("upstream connect error") ||
    normalized.includes("connection reset") ||
    normalized.includes("unexpected eof")
  ) {
    return true;
  }

  return Boolean(
    code &&
      [
        "UPSTREAM_TIMEOUT",
        "UPSTREAM_BAD_GATEWAY",
        "UPSTREAM_UNAVAILABLE",
        "NETWORK_ERROR",
        "CANVAS_IMAGE_EDIT_REQUEST_REJECTED",
        "CANVAS_IMAGE_ACTION_FAILED",
        "GENERATION_FAILED"
      ].includes(code)
  );
}
