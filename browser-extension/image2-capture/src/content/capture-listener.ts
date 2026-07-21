import type {
  Image2CaptureRequest,
  Image2FetchImageDataResponse,
  Image2CaptureVisibleRegionResponse,
  Image2CaptureResponse
} from "../shared/capture-types";
import {
  findCapturedImageTarget,
  getCapturedPageInfo,
  type CapturedImageTarget
} from "../shared/image-target";
import { showCaptureOverlay } from "./page-overlay";
import {
  getExtensionVersion,
  getLiveRuntime,
  sendRuntimeMessage
} from "./runtime-bridge";

const CAPTURE_MESSAGE_TYPE = "IMAGE2_CAPTURE_IMAGE";
const FETCH_IMAGE_DATA_MESSAGE_TYPE = "IMAGE2_FETCH_IMAGE_DATA";
const CAPTURE_VISIBLE_REGION_MESSAGE_TYPE = "IMAGE2_CAPTURE_VISIBLE_REGION";
const DROP_TARGET_HOST_ID = "image2-capture-drop-target-host";
const CAPTURE_OVERLAY_HOST_ID = "image2-capture-overlay-host";
const SCREENSHOT_SELECTION_HOST_ID = "image2-screenshot-selection-host";
const ACTIVE_INSTANCE_ATTR = "data-image2-capture-instance-id";
const CONTENT_INSTANCE_ID = crypto.randomUUID();
const MAX_EMBEDDED_IMAGE_BYTES = 30 * 1024 * 1024;
const MAX_EMBEDDED_VIDEO_BYTES = 80 * 1024 * 1024;
const POINTER_DRAG_THRESHOLD_PX = 8;
const POINTER_DRAG_BLOCKED_TARGET_SELECTOR = [
  "canvas",
  "svg",
  "input",
  "textarea",
  "select",
  "[contenteditable='true']",
  "[role='application']",
  "[role='textbox']",
  "[aria-multiline='true']"
].join(",");
const DOUBLE_COMMAND_INTERVAL_MS = 420;
const MIN_SCREENSHOT_SIZE = 12;
let activeDragTarget: CapturedImageTarget | null = null;
let pointerDragSession: {
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  target: CapturedImageTarget;
  activated: boolean;
} | null = null;
let dropTabController: DropTabController | null = null;
let screenshotSelectionActive = false;
let lastMetaKeyDownAt = 0;
let metaKeyWasDown = false;

claimActiveCaptureInstance();
removeInjectedHosts();

window.addEventListener(
  "contextmenu",
  (event) => {
    void handleCaptureContextMenu(event);
  },
  { capture: true }
);

installCaptureDropTab();
installNativeDragCapture();
installPointerDragCapture();
if (window.self === window.top) {
  installScreenshotSelectionCapture();
}

function claimActiveCaptureInstance() {
  appendDocumentElementMutation((element) => {
    element.setAttribute(ACTIVE_INSTANCE_ATTR, CONTENT_INSTANCE_ID);
  });
}

function isActiveCaptureInstance() {
  return (
    document.documentElement?.getAttribute(ACTIVE_INSTANCE_ATTR) ===
    CONTENT_INSTANCE_ID
  );
}

function removeInjectedHosts() {
  for (const id of [
    DROP_TARGET_HOST_ID,
    CAPTURE_OVERLAY_HOST_ID,
    SCREENSHOT_SELECTION_HOST_ID
  ]) {
    document.getElementById(id)?.remove();
  }
}

function appendDocumentElementMutation(
  callback: (element: HTMLElement) => void
) {
  const root = document.documentElement || document.body;
  if (root) {
    callback(root);
    return;
  }

  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const element = document.documentElement || document.body;
      if (element) {
        callback(element);
      }
    },
    { once: true }
  );
}

async function handleCaptureContextMenu(event: MouseEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  const modifier = event.metaKey ? "meta" : event.altKey ? "alt" : null;
  if (!modifier) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  const target = findCapturedImageTarget({
    eventTarget: event.target,
    clientX: event.clientX,
    clientY: event.clientY
  });
  if (!target || !target.image.url) {
    showCaptureOverlay("未识别到可采集素材", "error");
    return;
  }

  await captureImageTarget(target, {
    modifier,
    mouseButton: "right",
    clientX: Math.round(event.clientX),
    clientY: Math.round(event.clientY)
  });
}

type DropTabState = "idle" | "armed" | "over" | "saving" | "success" | "error";

type DropTabController = {
  setState: (state: DropTabState, label?: string) => void;
  isPointInsideDropTarget: (x: number, y: number) => boolean;
  reset: () => void;
};

function installCaptureDropTab() {
  if (document.getElementById(DROP_TARGET_HOST_ID)) {
    return;
  }

  const host = document.createElement("div");
  host.id = DROP_TARGET_HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host {
        all: initial;
        color-scheme: light;
      }

      .image2-drop-hit-area {
        bottom: calc(48% - 72px);
        pointer-events: none;
        position: fixed;
        right: 0;
        top: calc(52% - 72px);
        width: 96px;
        z-index: 2147483646;
      }

      .image2-drop-target {
        align-items: center;
        background: #ff3b6b;
        border: 1px solid rgba(255, 255, 255, 0.72);
        border-radius: 999px 0 0 999px;
        box-shadow: 0 14px 36px rgba(244, 63, 94, 0.34);
        color: #fff;
        display: flex;
        font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        gap: 6px;
        height: 40px;
        justify-content: center;
        padding: 0 10px 0 12px;
        pointer-events: auto;
        position: fixed;
        right: 0;
        top: 52%;
        transform: translateY(-50%);
        transition: width 160ms ease, background 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
        width: 42px;
        z-index: 2147483646;
      }

      .image2-drop-target.is-armed {
        width: 104px;
      }

      .image2-drop-target:hover,
      .image2-drop-target.is-over {
        background: #f43f5e;
        box-shadow: 0 18px 46px rgba(244, 63, 94, 0.44);
        width: 118px;
      }

      .image2-drop-target.is-over {
        outline: 3px solid rgba(244, 63, 94, 0.2);
      }

      .image2-drop-target.is-saving {
        background: #18181b;
        box-shadow: 0 18px 46px rgba(24, 24, 27, 0.28);
        width: 142px;
      }

      .image2-drop-target.is-success {
        background: #16a34a;
        box-shadow: 0 18px 46px rgba(22, 163, 74, 0.28);
        width: 122px;
      }

      .image2-drop-target.is-error {
        background: #be123c;
        box-shadow: 0 18px 46px rgba(190, 18, 60, 0.28);
        width: 132px;
      }

      .image2-drop-target svg {
        flex: 0 0 auto;
        height: 18px;
        width: 18px;
      }

      .image2-drop-target span {
        opacity: 0;
        overflow: hidden;
        transition: opacity 120ms ease;
        white-space: nowrap;
        width: 0;
      }

      .image2-drop-target:hover span,
      .image2-drop-target.is-armed span,
      .image2-drop-target.is-over span,
      .image2-drop-target.is-saving span,
      .image2-drop-target.is-success span,
      .image2-drop-target.is-error span {
        opacity: 1;
        width: auto;
      }
    </style>
    <div class="image2-drop-hit-area" aria-hidden="true"></div>
    <div class="image2-drop-target" title="拖拽图片或视频到这里保存到 Image2" aria-label="拖拽图片或视频到这里保存到 Image2">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M5.5 7.5a2 2 0 0 1 2-2h1.2a1.6 1.6 0 0 1 1.28.64l.44.58a1.6 1.6 0 0 0 1.28.64h4.8a2 2 0 0 1 2 2v8.14a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-10Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>
      <span>采集</span>
    </div>
  `;

  const target = root.querySelector<HTMLElement>(".image2-drop-target");
  const label = target?.querySelector("span");
  if (!target) {
    return;
  }

  const setState = (state: DropTabState, nextLabel?: string) => {
    target.classList.remove(
      "is-armed",
      "is-over",
      "is-saving",
      "is-success",
      "is-error"
    );
    if (state !== "idle") {
      target.classList.add(`is-${state}`);
    }
    if (label) {
      label.textContent = nextLabel ?? getDropTabLabel(state);
    }
  };

  dropTabController = {
    setState,
    isPointInsideDropTarget: (x, y) => {
      const rect = target.getBoundingClientRect();
      const paddingX = pointerDragSession?.activated ? 76 : 0;
      const paddingY = pointerDragSession?.activated ? 52 : 0;
      return (
        x >= rect.left - paddingX &&
        x <= rect.right + paddingX &&
        y >= rect.top - paddingY &&
        y <= rect.bottom + paddingY
      );
    },
    reset: () => setState("idle")
  };

  target.addEventListener("dragenter", (event) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    event.preventDefault();
    dropTabController?.setState("over");
  });
  target.addEventListener("dragover", (event) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    event.preventDefault();
    event.dataTransfer!.dropEffect = "copy";
    dropTabController?.setState("over");
  });
  target.addEventListener("dragleave", () => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    dropTabController?.setState(activeDragTarget ? "armed" : "idle");
  });
  target.addEventListener("drop", (event) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    event.preventDefault();
    void handleDropCapture(event);
  });

  appendInjectedHost(host);
}

function getDropTabLabel(state: DropTabState) {
  if (state === "armed") {
    return "拖到这里采集";
  }
  if (state === "over") {
    return "松开保存";
  }
  if (state === "saving") {
    return "保存中";
  }
  if (state === "success") {
    return "已保存";
  }
  if (state === "error") {
    return "保存失败";
  }
  return "采集";
}

function installNativeDragCapture() {
  window.addEventListener(
    "dragstart",
    (event) => {
      if (!isActiveCaptureInstance()) {
        return;
      }

      activeDragTarget = findCapturedImageTarget({
        eventTarget: event.target,
        clientX: event.clientX,
        clientY: event.clientY
      });
      if (activeDragTarget) {
        dropTabController?.setState("armed");
      }
    },
    { capture: true }
  );

  window.addEventListener(
    "dragend",
    () => {
      if (!isActiveCaptureInstance()) {
        return;
      }

      activeDragTarget = null;
      dropTabController?.reset();
    },
    { capture: true }
  );
}

function installPointerDragCapture() {
  window.addEventListener("pointerdown", handlePointerDown, { capture: true });
  window.addEventListener("pointermove", handlePointerMove, { capture: true });
  window.addEventListener("pointerup", handlePointerUp, { capture: true });
  window.addEventListener("pointercancel", resetPointerDrag, { capture: true });
}

type ScreenshotRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ScreenshotSelectionState =
  | { type: "idle" }
  | {
      type: "selecting";
      pointerId: number;
      startX: number;
      startY: number;
      currentX: number;
      currentY: number;
    }
  | { type: "saving"; rect: ScreenshotRect };

function installScreenshotSelectionCapture() {
  window.addEventListener("keydown", handleScreenshotHotkey, { capture: true });
  window.addEventListener(
    "keyup",
    (event) => {
      if (isMetaKeyEvent(event)) {
        metaKeyWasDown = false;
      }
    },
    { capture: true }
  );
}

function handleScreenshotHotkey(event: KeyboardEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  if (!isMetaKeyEvent(event) || isEditableTarget(event.target)) {
    return;
  }

  if (metaKeyWasDown && event.repeat) {
    return;
  }

  const now = performance.now();
  const isDoublePress = now - lastMetaKeyDownAt <= DOUBLE_COMMAND_INTERVAL_MS;
  lastMetaKeyDownAt = now;
  metaKeyWasDown = true;

  if (!isDoublePress) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  enterScreenshotSelectionMode();
}

function enterScreenshotSelectionMode() {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    showCaptureRuntimeError(runtimeResult);
    return;
  }

  if (screenshotSelectionActive || document.getElementById(SCREENSHOT_SELECTION_HOST_ID)) {
    return;
  }

  screenshotSelectionActive = true;
  dropTabController?.reset();

  const host = document.createElement("div");
  host.id = SCREENSHOT_SELECTION_HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host {
        all: initial;
        color-scheme: light;
      }

      :host(.is-hidden-for-capture) {
        opacity: 0 !important;
      }

      .image2-screenshot-surface {
        cursor: crosshair;
        inset: 0;
        position: fixed;
        z-index: 2147483647;
      }

      .image2-screenshot-selection {
        background: rgba(255, 255, 255, 0.08);
        border: 2px solid #ff3b6b;
        border-radius: 7px;
        box-shadow: 0 0 0 9999px rgba(2, 6, 23, 0.24);
        box-sizing: border-box;
        display: none;
        pointer-events: none;
        position: fixed;
      }

      .image2-screenshot-selection.is-visible {
        display: block;
      }

      .image2-screenshot-label,
      .image2-screenshot-hint {
        background: rgba(24, 24, 27, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 7px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.24);
        color: #fff;
        font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        pointer-events: none;
        position: fixed;
        white-space: nowrap;
      }

      .image2-screenshot-label {
        display: none;
        padding: 6px 8px;
      }

      .image2-screenshot-label.is-visible {
        display: block;
      }

      .image2-screenshot-hint {
        left: 50%;
        padding: 8px 11px;
        top: 18px;
        transform: translateX(-50%);
      }
    </style>
    <div class="image2-screenshot-surface">
      <div class="image2-screenshot-hint">拖拽选择截图区域，Esc 取消</div>
      <div class="image2-screenshot-selection"></div>
      <div class="image2-screenshot-label"></div>
    </div>
  `;

  const surface = root.querySelector<HTMLElement>(".image2-screenshot-surface");
  const selection = root.querySelector<HTMLElement>(".image2-screenshot-selection");
  const label = root.querySelector<HTMLElement>(".image2-screenshot-label");
  if (!surface || !selection || !label) {
    screenshotSelectionActive = false;
    return;
  }

  let state: ScreenshotSelectionState = { type: "idle" };

  const cleanup = (message?: string, overlayState: "success" | "error" = "error") => {
    window.removeEventListener("keydown", handleScreenshotCancel, true);
    screenshotSelectionActive = false;
    host.remove();
    if (message) {
      showCaptureOverlay(message, overlayState);
    }
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    surface.setPointerCapture(event.pointerId);
    state = {
      type: "selecting",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY
    };
    updateScreenshotSelection(state, selection, label);
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    if (state.type !== "selecting" || state.pointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    state = {
      ...state,
      currentX: event.clientX,
      currentY: event.clientY
    };
    updateScreenshotSelection(state, selection, label);
  };

  const handlePointerUp = (event: PointerEvent) => {
    if (!isActiveCaptureInstance()) {
      return;
    }

    if (state.type !== "selecting" || state.pointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    surface.releasePointerCapture(event.pointerId);
    const rect = normalizeSelectionRect(
      state.startX,
      state.startY,
      event.clientX,
      event.clientY
    );
    if (rect.width < MIN_SCREENSHOT_SIZE || rect.height < MIN_SCREENSHOT_SIZE) {
      cleanup("截图区域太小", "error");
      return;
    }

    state = { type: "saving", rect };
    updateScreenshotSelection(state, selection, label);
    void captureScreenshotSelection(rect, host).finally(() => {
      if (document.getElementById(SCREENSHOT_SELECTION_HOST_ID) === host) {
        cleanup();
      }
    });
  };

  function handleScreenshotCancel(event: KeyboardEvent) {
    if (!isActiveCaptureInstance()) {
      return;
    }

    if (event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    cleanup("已取消截图", "error");
  }

  surface.addEventListener("pointerdown", handlePointerDown);
  surface.addEventListener("pointermove", handlePointerMove);
  surface.addEventListener("pointerup", handlePointerUp);
  surface.addEventListener("pointercancel", () => cleanup("已取消截图", "error"));
  window.addEventListener("keydown", handleScreenshotCancel, { capture: true });
  appendInjectedHost(host);
}

async function captureScreenshotSelection(rect: ScreenshotRect, host: HTMLElement) {
  const versionResult = getExtensionVersion();
  if (!versionResult.ok) {
    showCaptureRuntimeError(versionResult);
    return;
  }

  const devicePixelRatio = Math.max(1, window.devicePixelRatio || 1);
  const hiddenUi = hideExtensionUiForCapture(host);
  await nextAnimationFrame();

  let visibleRegionResponse: Image2CaptureVisibleRegionResponse;
  try {
    visibleRegionResponse = await requestVisibleRegionCapture(
      rect,
      devicePixelRatio
    );
  } finally {
    restoreExtensionUi(hiddenUi);
  }

  if (!visibleRegionResponse.ok) {
    showCaptureOverlay(visibleRegionResponse.message || "截图失败", "error");
    return;
  }

  const image: Image2CaptureRequest["image"] = {
    url: visibleRegionResponse.dataUrl,
    originalSrc: window.location.href,
    fileName: `image2-screenshot-${Date.now()}.png`,
    mimeType: "image/png",
    byteSize: visibleRegionResponse.byteSize,
    naturalWidth: Math.round(rect.width * devicePixelRatio),
    naturalHeight: Math.round(rect.height * devicePixelRatio),
    renderedWidth: Math.round(rect.width),
    renderedHeight: Math.round(rect.height),
    dataUrl: visibleRegionResponse.dataUrl,
    renderedRect: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      devicePixelRatio
    },
    captureFallback: "visible-region"
  };

  await submitCaptureRequest(
    {
      requestId: crypto.randomUUID(),
      source: "browser-extension",
      capturedAt: new Date().toISOString(),
      extensionVersion: versionResult.version,
      page: getCapturedPageInfo(),
      image,
      domContext: {
        elementTagName: "screenshot-selection",
        elementClasses: [],
        surroundingText: document.title,
        metaDescription: getMetaContent("description"),
        openGraphTitle: getMetaContent("og:title"),
        openGraphDescription: getMetaContent("og:description"),
        openGraphImage: getMetaContent("og:image")
      },
      userAction: {
        modifier: "double-meta",
        mouseButton: "screenshot",
        clientX: Math.round(rect.x + rect.width / 2),
        clientY: Math.round(rect.y + rect.height / 2),
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height
        }
      }
    },
    {
      loadingMessage: "正在保存截图到 Image2...",
      successMessage: "已保存截图到 Image2 灵感采集"
    }
  );
}

async function requestVisibleRegionCapture(
  rect: ScreenshotRect,
  devicePixelRatio: number
): Promise<Image2CaptureVisibleRegionResponse> {
  const result = await sendRuntimeMessage<Image2CaptureVisibleRegionResponse>({
    type: CAPTURE_VISIBLE_REGION_MESSAGE_TYPE,
    payload: {
      rect,
      devicePixelRatio,
      maxBytes: MAX_EMBEDDED_IMAGE_BYTES
    }
  });

  if (!result.ok) {
    return {
      ok: false,
      errorCode: "VISIBLE_CAPTURE_FAILED",
      message: result.message
    };
  }

  return isVisibleRegionResponse(result.response)
    ? result.response
    : {
        ok: false,
        errorCode: "VISIBLE_CAPTURE_FAILED",
        message: "截图响应无效"
      };
}

function hideExtensionUiForCapture(host: HTMLElement) {
  host.classList.add("is-hidden-for-capture");
  const entries = [DROP_TARGET_HOST_ID, CAPTURE_OVERLAY_HOST_ID]
    .map((id) => document.getElementById(id))
    .filter((element): element is HTMLElement => Boolean(element))
    .map((element) => ({
      element,
      visibility: element.style.visibility
    }));

  for (const { element } of entries) {
    element.style.visibility = "hidden";
  }

  return entries;
}

function restoreExtensionUi(
  entries: Array<{ element: HTMLElement; visibility: string }>
) {
  for (const { element, visibility } of entries) {
    element.style.visibility = visibility;
  }
}

function updateScreenshotSelection(
  state: ScreenshotSelectionState,
  selection: HTMLElement,
  label: HTMLElement
) {
  if (state.type === "idle") {
    selection.classList.remove("is-visible");
    label.classList.remove("is-visible");
    return;
  }

  const rect =
    state.type === "saving"
      ? state.rect
      : normalizeSelectionRect(
          state.startX,
          state.startY,
          state.currentX,
          state.currentY
        );

  selection.classList.add("is-visible");
  selection.style.left = `${rect.x}px`;
  selection.style.top = `${rect.y}px`;
  selection.style.width = `${rect.width}px`;
  selection.style.height = `${rect.height}px`;

  label.classList.add("is-visible");
  label.textContent = `${Math.round(rect.width)} x ${Math.round(rect.height)}`;
  label.style.left = `${Math.min(rect.x + 8, window.innerWidth - 110)}px`;
  label.style.top = `${Math.max(8, rect.y - 32)}px`;
}

function handlePointerDown(event: PointerEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  if (event.button !== 0 || event.pointerType === "touch") {
    return;
  }

  const target = findDirectPointerDragMediaTarget(event);
  if (!target || !target.image.url) {
    return;
  }

  pointerDragSession = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    currentX: event.clientX,
    currentY: event.clientY,
    target,
    activated: false
  };
}

function handlePointerMove(event: PointerEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  const session = pointerDragSession;
  if (!session || session.pointerId !== event.pointerId) {
    return;
  }

  if (event.buttons === 0) {
    resetPointerDrag();
    return;
  }

  session.currentX = event.clientX;
  session.currentY = event.clientY;
  if (!session.activated && shouldActivatePointerDrag(session)) {
    session.activated = true;
    dropTabController?.setState("armed");
  }

  if (!session.activated) {
    return;
  }

  dropTabController?.setState(
    dropTabController.isPointInsideDropTarget(event.clientX, event.clientY)
      ? "over"
      : "armed"
  );
}

function handlePointerUp(event: PointerEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  const session = pointerDragSession;
  if (!session || session.pointerId !== event.pointerId) {
    return;
  }

  pointerDragSession = null;
  if (
    !session.activated ||
    !dropTabController?.isPointInsideDropTarget(event.clientX, event.clientY)
  ) {
    dropTabController?.reset();
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  void captureImageTarget(session.target, {
    modifier: "none",
    mouseButton: "drag",
    clientX: Math.round(event.clientX),
    clientY: Math.round(event.clientY)
  });
}

function resetPointerDrag() {
  if (!isActiveCaptureInstance()) {
    return;
  }

  pointerDragSession = null;
  dropTabController?.reset();
}

function shouldActivatePointerDrag(session: NonNullable<typeof pointerDragSession>) {
  const dx = session.currentX - session.startX;
  const dy = session.currentY - session.startY;
  const moved = Math.hypot(dx, dy) > POINTER_DRAG_THRESHOLD_PX;
  const movingTowardTab = dx > 4 && Math.abs(dx) > Math.abs(dy) * 0.45;
  return moved && movingTowardTab;
}

function findDirectPointerDragMediaTarget(event: PointerEvent) {
  if (isPointerDragBlockedTarget(event.target)) {
    return null;
  }

  const targetElement = event.target instanceof Element ? event.target : null;
  if (!targetElement) {
    return null;
  }

  const mediaElement = getDirectPointerDragMediaElement(targetElement);
  if (!mediaElement) {
    return null;
  }

  const rect = mediaElement.getBoundingClientRect();
  if (!isPointInsideClientRect(rect, event.clientX, event.clientY)) {
    return null;
  }

  return findCapturedImageTarget({
    eventTarget: mediaElement,
    clientX: event.clientX,
    clientY: event.clientY
  });
}

function isPointerDragBlockedTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return true;
  }

  return Boolean(target.closest(POINTER_DRAG_BLOCKED_TARGET_SELECTOR));
}

function getDirectPointerDragMediaElement(element: Element) {
  if (element instanceof HTMLImageElement || element instanceof HTMLVideoElement) {
    return element;
  }

  const mediaElement = element.closest("img, video");
  if (
    mediaElement instanceof HTMLImageElement ||
    mediaElement instanceof HTMLVideoElement
  ) {
    return mediaElement;
  }

  const pictureElement = element.closest("picture");
  if (pictureElement instanceof HTMLPictureElement) {
    return pictureElement.querySelector("img") ?? pictureElement;
  }

  return null;
}

function isPointInsideClientRect(rect: DOMRect, clientX: number, clientY: number) {
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

async function handleDropCapture(event: DragEvent) {
  if (!isActiveCaptureInstance()) {
    return;
  }

  let dropDataTarget: CapturedImageTarget | null = null;
  if (!activeDragTarget) {
    try {
      dropDataTarget = await findTargetFromDropData(event);
    } catch (error) {
      dropTabController?.setState("error");
      showCaptureOverlay(error instanceof Error ? error.message : "无法读取拖拽素材", "error");
      window.setTimeout(() => dropTabController?.reset(), 1600);
      return;
    }
  }

  const target =
    activeDragTarget ?? dropDataTarget ??
    findCapturedImageTarget({
      eventTarget: event.target,
      clientX: event.clientX,
      clientY: event.clientY
    });

  if (!target || !target.image.url) {
    showCaptureOverlay("未识别到可采集素材", "error");
    return;
  }

  await captureImageTarget(target, {
    modifier: "none",
    mouseButton: "drag",
    clientX: Math.round(event.clientX),
    clientY: Math.round(event.clientY)
  });
  activeDragTarget = null;
}

async function findTargetFromDropData(event: DragEvent): Promise<CapturedImageTarget | null> {
  const fileTarget = await getMediaFileDropTarget(event.dataTransfer);
  if (fileTarget) {
    return fileTarget;
  }

  const htmlUrl = getImageUrlFromDroppedHtml(event.dataTransfer?.getData("text/html"));
  const uriList = getLikelyImageUrlFromText(event.dataTransfer?.getData("text/uri-list"));
  const plainText = getLikelyImageUrlFromText(event.dataTransfer?.getData("text/plain"));
  const url = [htmlUrl, uriList, plainText]
    .filter((value): value is string => Boolean(value))
    .find((value) => isLikelyMediaUrl(value));
  if (!url) {
    return null;
  }

  return {
    image: {
      mediaType: isLikelyVideoUrl(url) ? "video" : "image",
      url,
      originalSrc: url,
      fileName: getFileNameFromUrl(url),
      mimeType: getMimeTypeFromUrl(url)
    },
    domContext: getDropDomContext("drag-data")
  };
}

async function getMediaFileDropTarget(
  dataTransfer: DataTransfer | null | undefined
): Promise<CapturedImageTarget | null> {
  const file = Array.from(dataTransfer?.files ?? []).find((item) =>
    item.type.startsWith("image/") || item.type.startsWith("video/")
  );
  if (!file) {
    return null;
  }

  const isVideo = file.type.startsWith("video/");
  const maxBytes = isVideo ? MAX_EMBEDDED_VIDEO_BYTES : MAX_EMBEDDED_IMAGE_BYTES;
  if (file.size > maxBytes) {
    throw new Error(isVideo ? "视频过大，无法保存" : "图片过大，无法保存");
  }

  const dataUrl = await blobToDataUrl(file);
  return {
    image: {
      mediaType: isVideo ? "video" : "image",
      url: dataUrl,
      originalSrc: file.name,
      fileName: file.name || undefined,
      mimeType: file.type || getMimeTypeFromUrl(file.name),
      byteSize: file.size,
      dataUrl,
      captureFallback: "original-bytes"
    },
    domContext: getDropDomContext("drag-file")
  };
}

function getImageUrlFromDroppedHtml(html: string | undefined) {
  if (!html) {
    return undefined;
  }

  try {
    const documentFragment = new DOMParser().parseFromString(html, "text/html");
    const image = documentFragment.querySelector("img");
    const video = documentFragment.querySelector("video");
    const pictureSource = documentFragment.querySelector("picture source[srcset]");
    const videoSources = Array.from(
      documentFragment.querySelectorAll<HTMLSourceElement>("video source[src]")
    ).map((source) => source.getAttribute("src"));
    const candidates = [
      image?.getAttribute("currentSrc"),
      image?.getAttribute("src"),
      getBestSrcsetUrl(image?.getAttribute("srcset") ?? null),
      getBestSrcsetUrl(pictureSource?.getAttribute("srcset") ?? null),
      video?.getAttribute("currentSrc"),
      video?.getAttribute("src"),
      ...videoSources,
      getLinkUrlFromDroppedHtml(documentFragment)
    ];
    return candidates
      .filter((value): value is string => Boolean(value))
      .find((value) => isLikelyMediaUrl(value));
  } catch {
    return undefined;
  }
}

function getLinkUrlFromDroppedHtml(documentFragment: Document) {
  const linkedImage = Array.from(documentFragment.querySelectorAll("a[href]"))
    .map((link) => link.getAttribute("href") ?? undefined)
    .find((href) => isLikelyMediaUrl(href));
  return linkedImage;
}

function getLikelyImageUrlFromText(text: string | undefined) {
  if (!text) {
    return undefined;
  }

  return text
    .split(/\s+/)
    .map((value) => value.trim())
    .find((value) => isLikelyMediaUrl(value));
}

function getDropDomContext(elementTagName: string) {
  return {
    elementTagName,
    elementClasses: [],
    surroundingText: document.title,
    metaDescription: getMetaContent("description"),
    openGraphTitle: getMetaContent("og:title"),
    openGraphDescription: getMetaContent("og:description"),
    openGraphImage: getMetaContent("og:image")
  };
}

async function captureImageTarget(
  target: CapturedImageTarget,
  userAction: Image2CaptureRequest["userAction"]
) {
  const versionResult = getExtensionVersion();
  if (!versionResult.ok) {
    showCaptureRuntimeError(versionResult);
    return;
  }

  let image: Image2CaptureRequest["image"];
  try {
    image = await embedImageDataForNativeHost(target.image);
  } catch (error) {
    dropTabController?.setState("error");
    showCaptureOverlay(
      error instanceof Error ? error.message : "无法读取素材数据",
      "error"
    );
    return;
  }

  const request: Image2CaptureRequest = {
    requestId: crypto.randomUUID(),
    source: "browser-extension",
    capturedAt: new Date().toISOString(),
    extensionVersion: versionResult.version,
    page: getCapturedPageInfo(),
    image,
    domContext: target.domContext,
    userAction
  };

  await submitCaptureRequest(request, {
    loadingMessage: "正在保存到 Image2...",
    successMessage: "已保存到 Image2 灵感采集",
    updateDropTab: true
  });
}

async function submitCaptureRequest(
  request: Image2CaptureRequest,
  {
    loadingMessage,
    successMessage,
    updateDropTab = false
  }: {
    loadingMessage: string;
    successMessage: string;
    updateDropTab?: boolean;
  }
) {
  const runtimeResult = getLiveRuntime();
  if (!runtimeResult.ok) {
    showCaptureRuntimeError(runtimeResult);
    return;
  }

  if (updateDropTab) {
    dropTabController?.setState("saving");
  }
  showCaptureOverlay(loadingMessage, "loading");

  const result = await sendRuntimeMessage<Image2CaptureResponse>({
    type: CAPTURE_MESSAGE_TYPE,
    payload: request
  });
  if (!result.ok) {
    if (updateDropTab) {
      dropTabController?.setState("error");
    }
    showCaptureRuntimeError(result);
    return;
  }

  const captureResponse = isCaptureResponse(result.response)
    ? result.response
    : undefined;
  if (captureResponse?.ok) {
    if (updateDropTab) {
      dropTabController?.setState("success");
      window.setTimeout(() => dropTabController?.reset(), 1600);
    }
    showCaptureOverlay(successMessage, "success");
    return;
  }

  if (updateDropTab) {
    dropTabController?.setState("error");
  }
  showCaptureOverlay(getCaptureErrorMessage(captureResponse), "error");
}

function getCaptureErrorMessage(response?: Image2CaptureResponse) {
  if (response?.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
    return "插件刚刚更新或重载过，请刷新当前网页后再采集。";
  }

  if (response?.errorCode === "EXTENSION_RUNTIME_UNAVAILABLE") {
    return "Image2 插件运行环境不可用，请重载插件。";
  }

  if (response?.errorCode === "EXTENSION_MESSAGE_FAILED") {
    return response.message ?? "Image2 插件通信失败，请重载插件后重试。";
  }

  if (response?.errorCode === "NATIVE_HOST_ACCESS_FORBIDDEN") {
    const runtimeResult = getLiveRuntime();
    const extensionId = runtimeResult.ok ? runtimeResult.extensionId : "无法读取";
    return `插件未授权连接 Image2。扩展 ID：${extensionId}。请打开插件弹窗复制修复命令。`;
  }

  if (response?.errorCode === "NATIVE_HOST_NOT_FOUND") {
    return "未安装 Image2 本机桥接，请先完成插件连接";
  }

  if (response?.errorCode === "NATIVE_HOST_EXITED") {
    return "Image2 本机桥接启动失败，请重新安装客户端";
  }

  if (response?.errorCode === "NATIVE_HOST_INVALID_RESPONSE") {
    return "Image2 本机桥接响应异常，请重载插件后重试";
  }

  if (response?.errorCode === "NATIVE_HOST_COMMUNICATION_FAILED") {
    return response.message ?? "Image2 本机桥接通信失败，请重试";
  }

  if (response?.errorCode === "IMAGE_TOO_LARGE") {
    return "素材过大，无法保存";
  }

  if (response?.errorCode === "UNSUPPORTED_IMAGE") {
    return "暂不支持该素材格式";
  }

  return response?.message ?? "保存失败，请稍后重试";
}

function showCaptureRuntimeError(error: {
  errorCode: string;
  message: string;
}) {
  if (error.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
    showCaptureOverlay(error.message, "error", {
      label: "刷新页面",
      onClick: () => window.location.reload()
    });
    return;
  }

  showCaptureOverlay(error.message, "error");
}

function appendInjectedHost(host: HTMLElement) {
  appendDocumentElementMutation((element) => element.append(host));
}

async function embedImageDataForNativeHost(image: Image2CaptureRequest["image"]) {
  if (image.mediaType === "video") {
    return image.url.startsWith("data:") ? normalizeEmbeddedDataUrl(image) : image;
  }

  if (image.url.startsWith("data:")) {
    return normalizeEmbeddedDataUrl(image);
  }

  const embeddedImage = await tryEmbedImageData(image);
  if (embeddedImage) {
    return embeddedImage;
  }

  const visibleRegionImage = await captureVisibleRegionFallback(image);
  if (visibleRegionImage) {
    showCaptureOverlay("原图读取失败，已保存可见画面", "loading");
    return visibleRegionImage;
  }

  if (!image.url.startsWith("blob:")) {
    return image;
  }

  throw new Error("无法读取素材数据，请刷新页面后重试");
}

function normalizeEmbeddedDataUrl(image: Image2CaptureRequest["image"]) {
  return {
    ...image,
    dataUrl: image.url,
    captureFallback: "original-bytes" as const,
    byteSize: image.byteSize ?? estimateDataUrlBytes(image.url)
  };
}

async function tryEmbedImageData(image: Image2CaptureRequest["image"]) {
  if (image.mediaType === "video") {
    return null;
  }

  if (image.url.startsWith("blob:")) {
    return embedBlobImage(image);
  }

  if (image.url.startsWith("http://") || image.url.startsWith("https://")) {
    return (await embedImageViaCanvas(image)) ?? (await embedImageViaBackgroundFetch(image));
  }

  return null;
}

async function embedBlobImage(image: Image2CaptureRequest["image"]) {
  const response = await fetch(image.url);
  const blob = await response.blob();
  const isVideo = image.mediaType === "video" || blob.type.startsWith("video/");
  const maxBytes = isVideo ? MAX_EMBEDDED_VIDEO_BYTES : MAX_EMBEDDED_IMAGE_BYTES;
  if (blob.size > maxBytes) {
    throw new Error(isVideo ? "视频过大，无法保存" : "图片过大，无法保存");
  }

  return {
    ...image,
    mediaType: isVideo ? "video" : image.mediaType,
    dataUrl: await blobToDataUrl(blob),
    mimeType: blob.type || image.mimeType,
    byteSize: blob.size,
    captureFallback: "original-bytes" as const
  };
}

async function embedImageViaCanvas(image: Image2CaptureRequest["image"]) {
  const imageElement = findLoadedImageElement(image);
  if (!imageElement || imageElement.naturalWidth <= 0 || imageElement.naturalHeight <= 0) {
    return null;
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = imageElement.naturalWidth;
    canvas.height = imageElement.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }

    context.drawImage(imageElement, 0, 0);
    const mimeType = image.mimeType || "image/png";
    const dataUrl = canvas.toDataURL(mimeType);
    const byteSize = estimateDataUrlBytes(dataUrl);
    if (byteSize && byteSize > MAX_EMBEDDED_IMAGE_BYTES) {
      throw new Error("图片过大，无法保存");
    }

    return {
      ...image,
      dataUrl,
      mimeType,
      byteSize,
      captureFallback: "original-bytes" as const
    };
  } catch {
    return null;
  }
}

function findLoadedImageElement(image: Image2CaptureRequest["image"]) {
  const candidates = Array.from(document.images);
  const expectedUrls = new Set(
    [
      image.url,
      image.currentSrc,
      image.originalSrc,
      ...(image.candidateUrls ?? []),
      getBestSrcsetUrl(image.srcset ?? null)
    ]
      .filter(Boolean)
      .map((value) => normalizeUrl(value!))
  );

  return candidates.find((candidate) => {
    if (!candidate.complete || candidate.naturalWidth <= 0 || candidate.naturalHeight <= 0) {
      return false;
    }

    const candidateUrls = [
      candidate.currentSrc,
      candidate.src,
      getBestSrcsetUrl(candidate.getAttribute("srcset"))
    ]
      .filter(Boolean)
      .map((value) => normalizeUrl(value!));

    return candidateUrls.some((url) => expectedUrls.has(url));
  });
}

async function embedImageViaBackgroundFetch(image: Image2CaptureRequest["image"]) {
  const result = await sendRuntimeMessage<Image2FetchImageDataResponse>({
    type: FETCH_IMAGE_DATA_MESSAGE_TYPE,
    payload: {
      urls: getCandidateUrlsForFetch(image),
      url: image.url,
      pageUrl: window.location.href,
      origin: window.location.origin,
      mimeType: image.mimeType,
      maxBytes: MAX_EMBEDDED_IMAGE_BYTES
    }
  });
  if (!result.ok || !isFetchImageDataResponse(result.response) || !result.response.ok) {
    return null;
  }

  return {
    ...image,
    dataUrl: result.response.dataUrl,
    mimeType: result.response.mimeType,
    byteSize: result.response.byteSize,
    captureFallback: "original-bytes" as const
  };
}

async function captureVisibleRegionFallback(image: Image2CaptureRequest["image"]) {
  if (!image.renderedRect) {
    return null;
  }

  const result = await sendRuntimeMessage<Image2CaptureVisibleRegionResponse>({
    type: CAPTURE_VISIBLE_REGION_MESSAGE_TYPE,
    payload: {
      rect: {
        x: image.renderedRect.x,
        y: image.renderedRect.y,
        width: image.renderedRect.width,
        height: image.renderedRect.height
      },
      devicePixelRatio: image.renderedRect.devicePixelRatio,
      maxBytes: MAX_EMBEDDED_IMAGE_BYTES
    }
  });

  if (!result.ok || !isVisibleRegionResponse(result.response) || !result.response.ok) {
    return null;
  }

  return {
    ...image,
    dataUrl: result.response.dataUrl,
    mimeType: result.response.mimeType,
    byteSize: result.response.byteSize,
    captureFallback: "visible-region" as const
  };
}

function getCandidateUrlsForFetch(image: Image2CaptureRequest["image"]) {
  return Array.from(
    new Set(
      [
        ...(image.candidateUrls ?? []),
        image.url,
        image.currentSrc,
        image.originalSrc,
        getBestSrcsetUrl(image.srcset ?? null)
      ]
        .filter(Boolean)
        .map((value) => normalizeUrl(value!))
    )
  );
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

function isFetchImageDataResponse(
  response: unknown
): response is Image2FetchImageDataResponse {
  if (!isRecord(response) || typeof response.ok !== "boolean") {
    return false;
  }

  return (
    ("dataUrl" in response && response.ok && response.source === "fetch") ||
    (!response.ok &&
      (response.errorCode === "FETCH_FAILED" ||
        response.errorCode === "UNSUPPORTED_IMAGE" ||
        response.errorCode === "IMAGE_TOO_LARGE"))
  );
}

function isVisibleRegionResponse(
  response: unknown
): response is Image2CaptureVisibleRegionResponse {
  if (!isRecord(response) || typeof response.ok !== "boolean") {
    return false;
  }

  return (
    ("dataUrl" in response && response.ok && response.source === "visible-region") ||
    (!response.ok &&
      (response.errorCode === "VISIBLE_CAPTURE_FAILED" ||
        response.errorCode === "IMAGE_TOO_LARGE"))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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

function isLikelyImageUrl(value: string | undefined) {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value, window.location.href);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "data:" ||
      parsed.protocol === "blob:"
    );
  } catch {
    return false;
  }
}

function isLikelyMediaUrl(value: string | undefined) {
  return isLikelyImageUrl(value) || isLikelyVideoUrl(value);
}

function isLikelyVideoUrl(value: string | undefined) {
  if (!value) {
    return false;
  }

  if (getMimeTypeFromUrl(value)?.startsWith("video/")) {
    return true;
  }

  try {
    const parsed = new URL(value, window.location.href);
    return (
      (parsed.protocol === "http:" ||
        parsed.protocol === "https:" ||
        parsed.protocol === "data:" ||
        parsed.protocol === "blob:") &&
      /(^|[/?&=._-])(mp4|webm|mov|m4v|ogv)([/?&=._-]|$)/i.test(parsed.href)
    );
  } catch {
    return false;
  }
}

function normalizeUrl(url: string) {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
}

function normalizeSelectionRect(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): ScreenshotRect {
  const left = Math.max(0, Math.min(startX, currentX));
  const top = Math.max(0, Math.min(startY, currentY));
  const right = Math.min(window.innerWidth, Math.max(startX, currentX));
  const bottom = Math.min(window.innerHeight, Math.max(startY, currentY));

  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function nextAnimationFrame() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function isMetaKeyEvent(event: KeyboardEvent) {
  return (
    event.key === "Meta" ||
    event.code === "MetaLeft" ||
    event.code === "MetaRight"
  );
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return false;
  }

  const editable = target.closest("input, textarea, select, [contenteditable]");
  if (!editable) {
    return false;
  }

  if (!(editable instanceof HTMLElement)) {
    return true;
  }

  return editable.contentEditable !== "false";
}

function getBestSrcsetUrl(srcset: string | null) {
  if (!srcset) {
    return undefined;
  }

  const urls = srcset
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0])
    .filter(Boolean);
  return urls.at(-1);
}

function getFileNameFromUrl(url: string | null | undefined) {
  if (!url || url.startsWith("data:")) {
    return undefined;
  }

  try {
    const parsed = new URL(url, window.location.href);
    const fileName = parsed.pathname.split("/").filter(Boolean).at(-1);
    return fileName || undefined;
  } catch {
    return undefined;
  }
}

function getMimeTypeFromUrl(url: string | null | undefined) {
  if (!url) {
    return undefined;
  }

  if (url.startsWith("data:")) {
    return /^data:([^;,]+)/.exec(url)?.[1];
  }

  const lowerUrl = url.toLowerCase();
  if (lowerUrl.endsWith(".jpg") || lowerUrl.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lowerUrl.endsWith(".png")) {
    return "image/png";
  }
  if (lowerUrl.endsWith(".webp")) {
    return "image/webp";
  }
  if (lowerUrl.endsWith(".gif")) {
    return "image/gif";
  }
  if (lowerUrl.endsWith(".avif")) {
    return "image/avif";
  }
  if (lowerUrl.endsWith(".mp4") || lowerUrl.endsWith(".m4v")) {
    return "video/mp4";
  }
  if (lowerUrl.endsWith(".webm")) {
    return "video/webm";
  }
  if (lowerUrl.endsWith(".mov")) {
    return "video/quicktime";
  }
  if (lowerUrl.endsWith(".ogv") || lowerUrl.endsWith(".ogg")) {
    return "video/ogg";
  }

  return undefined;
}

function getMetaContent(name: string) {
  const selector =
    name.startsWith("og:")
      ? `meta[property="${CSS.escape(name)}"]`
      : `meta[name="${CSS.escape(name)}"]`;
  return document.querySelector(selector)?.getAttribute("content") ?? undefined;
}
