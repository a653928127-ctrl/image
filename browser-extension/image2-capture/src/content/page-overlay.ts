const OVERLAY_ID = "image2-capture-overlay-host";
let overlayTimeoutId: number | undefined;

export type CaptureOverlayState = "loading" | "success" | "error";

export type CaptureOverlayAction = {
  label: string;
  onClick: () => void;
};

export function showCaptureOverlay(
  message: string,
  state: CaptureOverlayState,
  action?: CaptureOverlayAction
) {
  const root = getOverlayRoot();
  const toneClass = getToneClass(state);
  root.innerHTML = `
    <style>
      .image2-capture-toast {
        align-items: center;
        background: ${toneClass.background};
        border: 1px solid ${toneClass.border};
        border-radius: 18px;
        box-shadow: 0 16px 40px rgba(15, 23, 42, 0.18);
        color: ${toneClass.color};
        display: inline-flex;
        font: 500 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        gap: 8px;
        min-width: 0;
        max-width: min(520px, calc(100vw - 36px));
        padding: 10px 14px;
        position: fixed;
        right: 18px;
        top: 18px;
        z-index: 2147483647;
      }
      .image2-capture-dot {
        background: ${toneClass.dot};
        border-radius: 999px;
        flex: 0 0 auto;
        height: 8px;
        width: 8px;
      }
      .image2-capture-text {
        overflow-wrap: anywhere;
        white-space: normal;
      }
      .image2-capture-action {
        background: ${toneClass.actionBackground};
        border: 0;
        border-radius: 999px;
        color: ${toneClass.actionColor};
        cursor: pointer;
        flex: 0 0 auto;
        font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        height: 28px;
        padding: 0 10px;
      }
    </style>
    <div class="image2-capture-toast" role="status" aria-live="polite">
      <span class="image2-capture-dot"></span>
      <span class="image2-capture-text">${escapeHtml(message)}</span>
      ${
        action
          ? `<button class="image2-capture-action" type="button">${escapeHtml(
              action.label
            )}</button>`
          : ""
      }
    </div>
  `;
  root
    .querySelector(".image2-capture-action")
    ?.addEventListener("click", () => action?.onClick());

  if (overlayTimeoutId) {
    window.clearTimeout(overlayTimeoutId);
  }

  if (!action) {
    overlayTimeoutId = window.setTimeout(() => {
      root.innerHTML = "";
    }, state === "loading" ? 8000 : 2200);
  }
}

function getOverlayRoot() {
  const existing = document.getElementById(OVERLAY_ID);
  if (existing?.shadowRoot) {
    return existing.shadowRoot;
  }

  const host = document.createElement("div");
  host.id = OVERLAY_ID;
  const root = host.attachShadow({ mode: "open" });
  appendInjectedHost(host);
  return root;
}

function appendInjectedHost(host: HTMLElement) {
  const root = document.documentElement || document.body;
  if (root) {
    root.append(host);
    return;
  }

  document.addEventListener(
    "DOMContentLoaded",
    () => (document.documentElement || document.body)?.append(host),
    { once: true }
  );
}

function getToneClass(state: CaptureOverlayState) {
  if (state === "success") {
    return {
      background: "#f0fdf4",
      border: "#bbf7d0",
      color: "#166534",
      dot: "#22c55e",
      actionBackground: "#166534",
      actionColor: "#ffffff"
    };
  }

  if (state === "error") {
    return {
      background: "#fff1f2",
      border: "#fecdd3",
      color: "#9f1239",
      dot: "#f43f5e",
      actionBackground: "#9f1239",
      actionColor: "#ffffff"
    };
  }

  return {
    background: "#18181b",
    border: "#27272a",
    color: "#fafafa",
    dot: "#60a5fa",
    actionBackground: "#fafafa",
    actionColor: "#18181b"
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
