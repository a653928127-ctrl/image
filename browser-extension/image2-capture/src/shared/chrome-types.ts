import type {
  Image2CaptureRequest,
  Image2CaptureResponse,
  Image2RuntimeMessage,
  Image2FetchImageDataResponse,
  Image2CaptureVisibleRegionResponse
} from "./capture-types";

export type Image2RuntimeResponse =
  | Image2CaptureResponse
  | Image2FetchImageDataResponse
  | Image2CaptureVisibleRegionResponse;

type RuntimePortResponse = (
  response: Image2RuntimeResponse
) => void;

export type Image2ChromeApi = {
  runtime: {
    id: string;
    getManifest: () => { version: string };
    sendMessage: (
      message: Image2RuntimeMessage,
      response?: RuntimePortResponse
    ) => void;
    sendNativeMessage: (
      hostName: string,
      message: Image2CaptureRequest,
      response: RuntimePortResponse
    ) => void;
    lastError?: { message?: string };
    onMessage: {
      addListener: (
        callback: (
          message: Image2RuntimeMessage,
          sender: ChromeMessageSender,
          sendResponse: RuntimePortResponse
        ) => boolean | void
      ) => void;
    };
    onInstalled?: {
      addListener: (callback: () => void) => void;
    };
  };
  tabs?: {
    captureVisibleTab: (
      windowId: number,
      options: { format: "png" },
      callback: (dataUrl?: string) => void
    ) => void;
    query: (queryInfo: Record<string, unknown>) => Promise<ChromeTab[]>;
  };
  scripting?: {
    executeScript: (details: {
      target: { tabId: number; allFrames?: boolean };
      files: string[];
    }) => Promise<unknown>;
  };
};

declare const chrome: Image2ChromeApi | undefined;

export type ChromeMessageSender = {
  tab?: {
    id?: number;
    windowId?: number;
  };
};

export type ChromeTab = {
  id?: number;
  url?: string;
};

export function getChromeRuntime() {
  return typeof chrome === "undefined" ? null : chrome.runtime;
}

export function getChromeApi() {
  return typeof chrome === "undefined" ? null : chrome;
}
