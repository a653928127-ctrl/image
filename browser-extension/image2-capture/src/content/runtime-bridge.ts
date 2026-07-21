import type { Image2RuntimeMessage } from "../shared/capture-types";
import type {
  Image2ChromeApi,
  Image2RuntimeResponse
} from "../shared/chrome-types";

declare const chrome: Image2ChromeApi | undefined;

export type ContentRuntimeErrorCode =
  | "EXTENSION_CONTEXT_INVALIDATED"
  | "EXTENSION_RUNTIME_UNAVAILABLE"
  | "EXTENSION_MESSAGE_FAILED";

export type ContentRuntimeError = {
  ok: false;
  errorCode: ContentRuntimeErrorCode;
  message: string;
};

export function isExtensionContextInvalidated(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  return (
    message.includes("Extension context invalidated") ||
    message.includes("Extension context was invalidated") ||
    message.includes("context invalidated")
  );
}

export function getLiveRuntime() {
  try {
    if (typeof chrome === "undefined" || !chrome.runtime) {
      return {
        ok: false as const,
        errorCode: "EXTENSION_RUNTIME_UNAVAILABLE" as const,
        message: "Image2 插件运行环境不可用，请重载插件。"
      };
    }

    const extensionId = chrome.runtime.id;
    return {
      ok: true as const,
      runtime: chrome.runtime,
      extensionId
    };
  } catch (error) {
    return {
      ok: false as const,
      errorCode: isExtensionContextInvalidated(error)
        ? ("EXTENSION_CONTEXT_INVALIDATED" as const)
        : ("EXTENSION_RUNTIME_UNAVAILABLE" as const),
      message: getContentRuntimeErrorMessage(error)
    };
  }
}

export function getExtensionVersion() {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    return runtimeResult;
  }

  try {
    return {
      ok: true as const,
      version: runtimeResult.runtime.getManifest().version
    };
  } catch (error) {
    return {
      ok: false as const,
      errorCode: "EXTENSION_CONTEXT_INVALIDATED" as const,
      message: getContentRuntimeErrorMessage(error)
    };
  }
}

export function sendRuntimeMessage<TResponse extends Image2RuntimeResponse>(
  message: Image2RuntimeMessage
): Promise<
  | { ok: true; response: TResponse }
  | { ok: false; errorCode: ContentRuntimeErrorCode; message: string }
> {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    return Promise.resolve(toRuntimeError(runtimeResult));
  }

  return new Promise((resolve) => {
    try {
      runtimeResult.runtime.sendMessage(message, (response?: Image2RuntimeResponse) => {
        const lastError = runtimeResult.runtime.lastError;
        if (lastError?.message) {
          resolve({
            ok: false,
            errorCode: isExtensionContextInvalidated(lastError.message)
              ? "EXTENSION_CONTEXT_INVALIDATED"
              : "EXTENSION_MESSAGE_FAILED",
            message: getContentRuntimeErrorMessage(lastError.message)
          });
          return;
        }

        if (!response) {
          resolve({
            ok: false,
            errorCode: "EXTENSION_MESSAGE_FAILED",
            message: "Image2 插件后台没有返回响应，请重载插件后重试。"
          });
          return;
        }

        resolve({ ok: true, response: response as TResponse });
      });
    } catch (error) {
      resolve({
        ok: false,
        errorCode: isExtensionContextInvalidated(error)
          ? "EXTENSION_CONTEXT_INVALIDATED"
          : "EXTENSION_MESSAGE_FAILED",
        message: getContentRuntimeErrorMessage(error)
      });
    }
  });
}

export function getContentRuntimeErrorMessage(error: unknown) {
  if (isExtensionContextInvalidated(error)) {
    return "插件刚刚更新或重载过，请刷新当前网页后再采集。";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return "Image2 插件通信失败，请重载插件后重试。";
}

function toRuntimeError(error: {
  errorCode: ContentRuntimeErrorCode;
  message: string;
}): ContentRuntimeError {
  return {
    ok: false,
    errorCode: error.errorCode,
    message: error.message
  };
}
