export type Image2CaptureSource = "browser-extension";

export type Image2CaptureRequest = {
  requestId: string;
  source: Image2CaptureSource;
  capturedAt: string;
  extensionVersion: string;
  page: CapturedPageInfo;
  image: CapturedImageInfo;
  domContext: CapturedDomContext;
  userAction: CaptureUserAction;
};

export type CapturedPageInfo = {
  url: string;
  title: string;
  origin: string;
  referrer?: string;
  language?: string;
};

export type CapturedImageInfo = {
  mediaType?: "image" | "video";
  url: string;
  originalSrc?: string;
  currentSrc?: string;
  srcset?: string;
  alt?: string;
  title?: string;
  fileName?: string;
  mimeType?: string;
  byteSize?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  renderedWidth?: number;
  renderedHeight?: number;
  dataUrl?: string;
  sha256?: string;
  candidateUrls?: string[];
  renderedRect?: CapturedImageRect;
  captureFallback?: "original-bytes" | "visible-region";
};

export type CapturedImageRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio: number;
};

export type CapturedDomContext = {
  elementTagName: string;
  elementClasses: string[];
  elementId?: string;
  ariaLabel?: string;
  nearestLinkUrl?: string;
  nearestFigcaption?: string;
  surroundingText?: string;
  selectedText?: string;
  metaDescription?: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  openGraphImage?: string;
};

export type CaptureUserAction =
  | {
      modifier: "meta" | "alt";
      mouseButton: "right";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "none";
      mouseButton: "drag";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "double-meta";
      mouseButton: "screenshot";
      clientX: number;
      clientY: number;
      rect: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
    };

export type Image2CaptureResponse = {
  ok: boolean;
  assetId?: string;
  folderId?: string;
  message?: string;
  errorCode?:
    | "APP_NOT_READY"
    | "NATIVE_HOST_NOT_FOUND"
    | "NATIVE_HOST_ACCESS_FORBIDDEN"
    | "NATIVE_HOST_EXITED"
    | "NATIVE_HOST_COMMUNICATION_FAILED"
    | "NATIVE_HOST_INVALID_RESPONSE"
    | "EXTENSION_CONTEXT_INVALIDATED"
    | "EXTENSION_RUNTIME_UNAVAILABLE"
    | "EXTENSION_MESSAGE_FAILED"
    | "INVALID_PAYLOAD"
    | "UNSUPPORTED_IMAGE"
    | "IMAGE_TOO_LARGE"
    | "DOWNLOAD_FAILED"
    | "SAVE_FAILED";
};

export type Image2FetchImageDataRequest = {
  url?: string;
  urls?: string[];
  pageUrl: string;
  origin: string;
  mimeType?: string;
  maxBytes: number;
};

export type Image2FetchImageDataResponse =
	  | {
	      ok: true;
	      dataUrl: string;
	      source: "fetch";
	      mimeType: string;
	      byteSize: number;
	    }
  | {
      ok: false;
      errorCode: "FETCH_FAILED" | "IMAGE_TOO_LARGE" | "UNSUPPORTED_IMAGE";
      message: string;
    };

export type Image2CaptureVisibleRegionRequest = {
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  devicePixelRatio: number;
  maxBytes: number;
};

export type Image2CaptureVisibleRegionResponse =
	  | {
	      ok: true;
	      dataUrl: string;
	      source: "visible-region";
	      mimeType: "image/png";
	      byteSize: number;
	    }
  | {
      ok: false;
      errorCode: "VISIBLE_CAPTURE_FAILED" | "IMAGE_TOO_LARGE";
      message: string;
    };

export type Image2RuntimeMessage =
  | {
      type: "IMAGE2_CAPTURE_IMAGE";
      payload: Image2CaptureRequest;
    }
  | {
      type: "IMAGE2_FETCH_IMAGE_DATA";
      payload: Image2FetchImageDataRequest;
    }
  | {
      type: "IMAGE2_CAPTURE_VISIBLE_REGION";
      payload: Image2CaptureVisibleRegionRequest;
    }
  | {
      type: "IMAGE2_CAPTURE_RESULT";
      requestId: string;
      response: Image2CaptureResponse;
    };
