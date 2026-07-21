import {
  getChromeApi,
  getChromeRuntime,
  type ChromeMessageSender
} from "../shared/chrome-types";
import type {
  Image2FetchImageDataResponse,
  Image2CaptureVisibleRegionResponse,
  Image2CaptureResponse,
  Image2RuntimeMessage
} from "../shared/capture-types";

const NATIVE_HOST_NAME = "com.image2.capture";
const CONTENT_SCRIPT_FILE = "content/capture-listener.js";
const FETCH_TIMEOUT_MS = 8000;

const runtime = getChromeRuntime();

runtime?.onInstalled?.addListener(() => {
  void reinjectContentScriptIntoOpenTabs();
});

runtime?.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "IMAGE2_FETCH_IMAGE_DATA") {
    void fetchImageDataForContentScript(message.payload).then(sendResponse);
    return true;
  }

  if (message.type === "IMAGE2_CAPTURE_VISIBLE_REGION") {
    void captureVisibleRegion(message.payload, sender).then(sendResponse);
    return true;
  }

  if (message.type !== "IMAGE2_CAPTURE_IMAGE") {
    return false;
  }

  runtime.sendNativeMessage(
    NATIVE_HOST_NAME,
    message.payload,
    (response) => {
      if (runtime.lastError) {
        sendResponse(getNativeHostErrorResponse(runtime.lastError.message));
        return;
      }

      sendResponse(
        isCaptureResponse(response) ? response : getInvalidHostResponse(message)
      );
    }
  );

  return true;
});

async function reinjectContentScriptIntoOpenTabs() {
  const chromeApi = getChromeApi();
  if (!chromeApi?.tabs?.query || !chromeApi.scripting?.executeScript) {
    return;
  }

  const tabs = await chromeApi.tabs.query({});
  await Promise.allSettled(
    tabs.map(async (tab) => {
      if (typeof tab.id !== "number" || !isInjectableTabUrl(tab.url)) {
        return;
      }

      await chromeApi.scripting!.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: [CONTENT_SCRIPT_FILE]
      });
    })
  );
}

function isInjectableTabUrl(url?: string) {
  return Boolean(url?.startsWith("http://") || url?.startsWith("https://"));
}

async function fetchImageDataForContentScript({
  url,
  urls,
  pageUrl,
  mimeType,
  maxBytes
}: Extract<
  Image2RuntimeMessage,
  { type: "IMAGE2_FETCH_IMAGE_DATA" }
>["payload"]): Promise<Image2FetchImageDataResponse> {
  const candidateUrls = getFetchCandidateUrls(urls, url);
  if (candidateUrls.length === 0) {
    return {
      ok: false,
      errorCode: "FETCH_FAILED",
      message: "没有可读取的图片地址"
    };
  }

  let lastMessage = "图片读取失败";
  for (const candidateUrl of candidateUrls.slice(0, 3)) {
    const result = await fetchSingleImageUrl({
      url: candidateUrl,
      pageUrl,
      mimeType,
      maxBytes
    });
    if (result.ok) {
      return result;
    }
    lastMessage = result.message;
  }

  return {
    ok: false,
    errorCode: "FETCH_FAILED",
    message: lastMessage
  };
}

async function fetchSingleImageUrl({
  url,
  pageUrl,
  mimeType,
  maxBytes
}: {
  url: string;
  pageUrl: string;
  mimeType?: string;
  maxBytes: number;
}): Promise<Image2FetchImageDataResponse> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const response = await fetch(url, {
      credentials: "include",
      cache: "force-cache",
      referrer: pageUrl,
      referrerPolicy: "no-referrer-when-downgrade",
      signal: controller.signal
    }).finally(() => clearTimeout(timeoutId));
    if (!response.ok) {
      return {
        ok: false,
        errorCode: "FETCH_FAILED",
        message: `图片读取失败：HTTP ${response.status}`
      };
    }

    const blob = await response.blob();
    if (blob.size > maxBytes) {
      return {
        ok: false,
        errorCode: "IMAGE_TOO_LARGE",
        message: "图片过大，无法保存"
      };
    }

    const resolvedMimeType =
      blob.type || mimeType || response.headers.get("content-type") || "";
    if (!resolvedMimeType.startsWith("image/")) {
      return {
        ok: false,
        errorCode: "UNSUPPORTED_IMAGE",
        message: "读取到的资源不是图片"
      };
    }

    return {
      ok: true,
      dataUrl: await blobToDataUrl(blob),
      source: "fetch",
      mimeType: resolvedMimeType.split(";", 1)[0],
      byteSize: blob.size
    };
  } catch (error) {
    return {
      ok: false,
      errorCode: "FETCH_FAILED",
      message: error instanceof Error ? error.message : "图片读取失败"
    };
  }
}

async function captureVisibleRegion(
  { rect, devicePixelRatio, maxBytes }: Extract<
    Image2RuntimeMessage,
    { type: "IMAGE2_CAPTURE_VISIBLE_REGION" }
  >["payload"],
  sender: ChromeMessageSender
): Promise<Image2CaptureVisibleRegionResponse> {
  const chromeApi = getChromeApi();
  const windowId = sender?.tab?.windowId;
  if (!chromeApi?.tabs?.captureVisibleTab || typeof windowId !== "number") {
    return {
      ok: false,
      errorCode: "VISIBLE_CAPTURE_FAILED",
      message: "当前浏览器不支持可见区域截图"
    };
  }

  try {
    const visibleDataUrl = await new Promise<string>((resolve, reject) => {
      chromeApi.tabs!.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
        if (runtime?.lastError) {
          reject(new Error(runtime.lastError.message));
          return;
        }

        if (!dataUrl) {
          reject(new Error("截图为空"));
          return;
        }

        resolve(dataUrl);
      });
    });
    const croppedDataUrl = await cropVisibleDataUrl({
      dataUrl: visibleDataUrl,
      rect,
      devicePixelRatio
    });
    const byteSize = estimateDataUrlBytes(croppedDataUrl) ?? 0;
    if (byteSize > maxBytes) {
      return {
        ok: false,
        errorCode: "IMAGE_TOO_LARGE",
        message: "截图过大，无法保存"
      };
    }

    return {
      ok: true,
      dataUrl: croppedDataUrl,
      source: "visible-region",
      mimeType: "image/png",
      byteSize
    };
  } catch (error) {
    return {
      ok: false,
      errorCode: "VISIBLE_CAPTURE_FAILED",
      message: error instanceof Error ? error.message : "截图失败"
    };
  }
}

async function cropVisibleDataUrl({
  dataUrl,
  rect,
  devicePixelRatio
}: {
  dataUrl: string;
  rect: { x: number; y: number; width: number; height: number };
  devicePixelRatio: number;
}) {
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error("当前浏览器不支持截图裁剪");
  }

  const response = await fetch(dataUrl);
  const sourceBlob = await response.blob();
  const sourceImage = await createImageBitmap(sourceBlob);
  const sx = clamp(Math.round(rect.x * devicePixelRatio), 0, sourceImage.width - 1);
  const sy = clamp(Math.round(rect.y * devicePixelRatio), 0, sourceImage.height - 1);
  const requestedWidth = Math.max(1, Math.round(rect.width * devicePixelRatio));
  const requestedHeight = Math.max(1, Math.round(rect.height * devicePixelRatio));
  const sw = Math.max(1, Math.min(requestedWidth, sourceImage.width - sx));
  const sh = Math.max(1, Math.min(requestedHeight, sourceImage.height - sy));
  const canvas = new OffscreenCanvas(Math.max(1, sw), Math.max(1, sh));
  const context = canvas.getContext("2d");
  if (!context) {
    sourceImage.close();
    throw new Error("无法裁剪截图");
  }

  context.drawImage(sourceImage, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  sourceImage.close();
  const croppedBlob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(croppedBlob);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getFetchCandidateUrls(urls: string[] | undefined, url: string | undefined) {
  const candidates = [...(urls ?? []), url]
    .filter((value): value is string => Boolean(value))
    .filter((value) => isFetchableImageProtocol(value));
  return Array.from(new Set(candidates));
}

function isFetchableImageProtocol(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("无法读取图片数据"));
    });
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });
}

function estimateDataUrlBytes(dataUrl: string) {
  const payload = dataUrl.split(",", 2)[1];
  if (!payload) {
    return undefined;
  }

  return Math.floor((payload.length * 3) / 4);
}

function isCaptureResponse(
  response: unknown
): response is Image2CaptureResponse {
  if (!isRecord(response) || typeof response.ok !== "boolean") {
    return false;
  }

  return (
    "assetId" in response ||
    "folderId" in response ||
    "errorCode" in response ||
    "message" in response ||
    !("dataUrl" in response)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getNativeHostErrorResponse(message?: string): Image2CaptureResponse {
  const normalizedMessage = message ?? "Image2 客户端未连接";

  if (
    normalizedMessage.includes(
      "Access to the specified native messaging host"
    )
  ) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_ACCESS_FORBIDDEN",
      message: `Image2 插件未被授权连接本机桥接。当前扩展 ID：${runtime?.id ?? "无法读取"}。请打开插件弹窗复制修复命令。`
    };
  }

  if (
    normalizedMessage.includes("Specified native messaging host not found")
  ) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_NOT_FOUND",
      message: "未找到 Image2 本机桥接，请先安装 Native Messaging Host。"
    };
  }

  if (normalizedMessage.includes("Native host has exited")) {
    return {
      ok: false,
      errorCode: "NATIVE_HOST_EXITED",
      message: "Image2 本机桥接启动后异常退出，请检查 host 路径和权限。"
    };
  }

  return {
    ok: false,
    errorCode: "NATIVE_HOST_COMMUNICATION_FAILED",
    message: normalizedMessage
  };
}

function getInvalidHostResponse(
  message: Extract<Image2RuntimeMessage, { type: "IMAGE2_CAPTURE_IMAGE" }>
): Image2CaptureResponse {
  return {
    ok: false,
    assetId: message.payload.requestId,
    errorCode: "NATIVE_HOST_INVALID_RESPONSE",
    message: "Image2 bridge 未返回有效响应"
  };
}
