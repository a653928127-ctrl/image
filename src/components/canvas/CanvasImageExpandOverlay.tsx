import { Minus, Plus, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  placeFloatingPanel,
  screenDeltaToWorldDelta,
  worldRectToScreenRect,
  type CanvasScreenSize
} from "@/components/canvas/canvas-screen-geometry";
import type {
  CanvasImageExpandRequest,
  CanvasImageNode,
  CanvasViewportState,
  GeneratedImageAsset
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

export type CanvasImageExpandMargins = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

type ExpandHandle =
  | "top"
  | "right"
  | "bottom"
  | "left"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

type CanvasImageExpandOverlayProps = {
  node: CanvasImageNode;
  asset: GeneratedImageAsset;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
  providerName?: string;
  maxWidth?: number;
  maxHeight?: number;
  running: boolean;
  onCancel: () => void;
  onConfirm: (request: CanvasImageExpandRequest) => void;
};

const EXPAND_STEP = 64;
const EXPAND_HANDLES: Array<{
  id: ExpandHandle;
  className: string;
  cursor: string;
}> = [
  {
    id: "top-left",
    className: "left-0 top-0 -translate-x-1/2 -translate-y-1/2",
    cursor: "nwse-resize"
  },
  {
    id: "top",
    className: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2",
    cursor: "ns-resize"
  },
  {
    id: "top-right",
    className: "right-0 top-0 translate-x-1/2 -translate-y-1/2",
    cursor: "nesw-resize"
  },
  {
    id: "right",
    className: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2",
    cursor: "ew-resize"
  },
  {
    id: "bottom-right",
    className: "bottom-0 right-0 translate-x-1/2 translate-y-1/2",
    cursor: "nwse-resize"
  },
  {
    id: "bottom",
    className: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2",
    cursor: "ns-resize"
  },
  {
    id: "bottom-left",
    className: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2",
    cursor: "nesw-resize"
  },
  {
    id: "left",
    className: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2",
    cursor: "ew-resize"
  }
];

export function CanvasImageExpandOverlay({
  node,
  asset,
  viewport,
  viewportSize,
  providerName,
  maxWidth = 4096,
  maxHeight = 4096,
  running,
  onCancel,
  onConfirm
}: CanvasImageExpandOverlayProps) {
  const [margins, setMargins] = useState<CanvasImageExpandMargins>({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dragRef = useRef<{
    handle: ExpandHandle;
    startClientX: number;
    startClientY: number;
    startMargins: CanvasImageExpandMargins;
  } | null>(null);
  const zoom = Math.max(viewport.zoom, 0.001);
  const pxPerWorldX = asset.width / Math.max(node.width, 1);
  const pxPerWorldY = asset.height / Math.max(node.height, 1);
  const pixelMargins = useMemo(
    () => toPixelMargins(margins, pxPerWorldX, pxPerWorldY),
    [margins, pxPerWorldX, pxPerWorldY]
  );
  const targetWidth = asset.width + pixelMargins.left + pixelMargins.right;
  const targetHeight = asset.height + pixelMargins.top + pixelMargins.bottom;
  const hasExpansion =
    pixelMargins.top > 0 ||
    pixelMargins.right > 0 ||
    pixelMargins.bottom > 0 ||
    pixelMargins.left > 0;
  const exceedsLimit = targetWidth > maxWidth || targetHeight > maxHeight;
  const bounds = {
    x: node.x - margins.left,
    y: node.y - margins.top,
    width: node.width + margins.left + margins.right,
    height: node.height + margins.top + margins.bottom
  };
  const screenBounds = worldRectToScreenRect(bounds, viewport);
  const originalScreenRect = worldRectToScreenRect(node, viewport);
  const originalLocalRect = {
    left: margins.left * zoom,
    top: margins.top * zoom,
    width: originalScreenRect.width,
    height: originalScreenRect.height
  };
  const screenMargins = {
    top: margins.top * zoom,
    right: margins.right * zoom,
    bottom: margins.bottom * zoom,
    left: margins.left * zoom
  };
  const panelPosition = placeFloatingPanel({
    anchorRect: screenBounds,
    panelSize: { width: 280, height: 322 },
    viewportSize,
    preferredPlacement: "right",
    gap: 12
  });
  const expandRequest = {
    topPx: pixelMargins.top,
    rightPx: pixelMargins.right,
    bottomPx: pixelMargins.bottom,
    leftPx: pixelMargins.left,
    targetWidth,
    targetHeight,
    originalOffsetX: pixelMargins.left,
    originalOffsetY: pixelMargins.top
  };

  function updateMargin(side: keyof CanvasImageExpandMargins, nextValue: number) {
    setMargins((current) => ({
      ...current,
      [side]: Math.max(0, Math.round(nextValue))
    }));
  }

  function handlePointerDown(
    handle: ExpandHandle,
    event: React.PointerEvent<HTMLButtonElement>
  ) {
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startMargins: margins
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }

    event.preventDefault();
    const dx = screenDeltaToWorldDelta(event.clientX - drag.startClientX, zoom);
    const dy = screenDeltaToWorldDelta(event.clientY - drag.startClientY, zoom);
    setMargins(getDraggedMargins(drag.handle, drag.startMargins, dx, dy));
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) {
      return;
    }

    dragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
    <>
      <div
        className="pointer-events-none absolute z-50"
        style={{
          height: screenBounds.height,
          left: screenBounds.left,
          top: screenBounds.top,
          width: screenBounds.width
        }}
      >
        <div className="absolute inset-0 rounded-xl border-2 border-blue-500 bg-blue-500/[0.03]" />
        <ExpandRegion
          className="left-0 top-0"
          height={screenMargins.top}
          width={screenBounds.width}
        />
        <ExpandRegion
          className="bottom-0 left-0"
          height={screenMargins.bottom}
          width={screenBounds.width}
        />
        <ExpandRegion
          className="left-0"
          height={originalLocalRect.height}
          top={screenMargins.top}
          width={screenMargins.left}
        />
        <ExpandRegion
          className="right-0"
          height={originalLocalRect.height}
          top={screenMargins.top}
          width={screenMargins.right}
        />
        <div
          className="absolute rounded-[10px] border border-blue-600"
          style={{
            height: originalLocalRect.height,
            left: originalLocalRect.left,
            top: originalLocalRect.top,
            width: originalLocalRect.width
          }}
        />
        {EXPAND_HANDLES.map((handle) => (
          <ExpandHandleButton
            key={handle.id}
            handle={handle}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerEnd={handlePointerEnd}
          />
        ))}
      </div>
      <CanvasImageExpandPanel
        left={panelPosition.left}
        top={panelPosition.top}
        pixelMargins={pixelMargins}
        sourceWidth={asset.width}
        sourceHeight={asset.height}
        targetWidth={targetWidth}
        targetHeight={targetHeight}
        maxWidth={maxWidth}
        maxHeight={maxHeight}
        running={running}
        hasExpansion={hasExpansion}
        exceedsLimit={exceedsLimit}
        onUpdatePixelMargin={(side, value) => {
          const pxPerWorld =
            side === "left" || side === "right" ? pxPerWorldX : pxPerWorldY;
          updateMargin(side, value / Math.max(pxPerWorld, 0.001));
        }}
        onCancel={onCancel}
        onRequestConfirm={() => setConfirmOpen(true)}
      />
      {confirmOpen
        ? createPortal(
            <CanvasImageExpandConfirmDialog
              providerName={providerName}
              request={expandRequest}
              running={running}
              onCancel={() => setConfirmOpen(false)}
              onConfirm={() => {
                setConfirmOpen(false);
                onConfirm(expandRequest);
              }}
            />,
            document.body
          )
        : null}
    </>
  );
}

function ExpandHandleButton({
  handle,
  onPointerDown,
  onPointerMove,
  onPointerEnd
}: {
  handle: {
    id: ExpandHandle;
    className: string;
    cursor: string;
  };
  onPointerDown: (
    handle: ExpandHandle,
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerEnd: (event: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "pointer-events-auto absolute flex h-7 w-7 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        handle.className
      )}
      style={{ cursor: handle.cursor }}
      aria-label={`拖拽扩展图片：${handle.id}`}
      onPointerDown={(event) => onPointerDown(handle.id, event)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <span className="h-3.5 w-3.5 rounded-full border-2 border-blue-600 bg-white shadow-sm" />
    </button>
  );
}

function ExpandRegion({
  className,
  height,
  top,
  width
}: {
  className?: string;
  height: number;
  top?: number;
  width: number;
}) {
  if (height <= 0 || width <= 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "absolute rounded-md border border-blue-400/40 bg-blue-500/10",
        className
      )}
      style={{
        height,
        top,
        width,
        backgroundImage:
          "linear-gradient(45deg, rgba(37, 99, 235, 0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(37, 99, 235, 0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(37, 99, 235, 0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(37, 99, 235, 0.14) 75%)",
        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
        backgroundSize: "16px 16px"
      }}
    />
  );
}

function CanvasImageExpandPanel({
  left,
  top,
  pixelMargins,
  sourceWidth,
  sourceHeight,
  targetWidth,
  targetHeight,
  maxWidth,
  maxHeight,
  running,
  hasExpansion,
  exceedsLimit,
  onUpdatePixelMargin,
  onCancel,
  onRequestConfirm
}: {
  left: number;
  top: number;
  pixelMargins: CanvasImageExpandMargins;
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  maxWidth: number;
  maxHeight: number;
  running: boolean;
  hasExpansion: boolean;
  exceedsLimit: boolean;
  onUpdatePixelMargin: (
    side: keyof CanvasImageExpandMargins,
    value: number
  ) => void;
  onCancel: () => void;
  onRequestConfirm: () => void;
}) {
  return (
    <div
      className="pointer-events-auto absolute z-[60] w-[280px] rounded-lg border border-zinc-200 bg-white p-3 text-sm shadow-[0_18px_50px_rgba(15,23,42,0.18)]"
      style={{
        left,
        top
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-zinc-950">图片扩展</div>
          <div className="mt-0.5 text-xs text-zinc-500">
            {sourceWidth} × {sourceHeight} → {targetWidth} × {targetHeight}
          </div>
        </div>
        <button
          type="button"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label="取消图片扩展"
          disabled={running}
          onClick={onCancel}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 space-y-2">
        <MarginControl
          label="上"
          value={pixelMargins.top}
          disabled={running}
          onChange={(value) => onUpdatePixelMargin("top", value)}
        />
        <MarginControl
          label="右"
          value={pixelMargins.right}
          disabled={running}
          onChange={(value) => onUpdatePixelMargin("right", value)}
        />
        <MarginControl
          label="下"
          value={pixelMargins.bottom}
          disabled={running}
          onChange={(value) => onUpdatePixelMargin("bottom", value)}
        />
        <MarginControl
          label="左"
          value={pixelMargins.left}
          disabled={running}
          onChange={(value) => onUpdatePixelMargin("left", value)}
        />
      </div>
      {exceedsLimit ? (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700">
          当前模型最多支持扩展到 {maxWidth} × {maxHeight}，请缩小扩展范围。
        </div>
      ) : null}
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          disabled={running}
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="button"
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
          disabled={running || !hasExpansion || exceedsLimit}
          onClick={onRequestConfirm}
        >
          确认扩展
        </button>
      </div>
    </div>
  );
}

function MarginControl({
  label,
  value,
  disabled,
  onChange
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid grid-cols-[1.5rem_2rem_1fr_2rem] items-center gap-2">
      <div className="text-xs font-medium text-zinc-600">{label}</div>
      <button
        type="button"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
        disabled={disabled || value <= 0}
        onClick={() => onChange(value - EXPAND_STEP)}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <label className="relative block">
        <input
          type="number"
          min={0}
          step={EXPAND_STEP}
          className="h-8 w-full rounded-lg border border-zinc-200 bg-white px-2 pr-8 text-right text-sm font-medium text-zinc-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          value={Math.round(value)}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.currentTarget.value) || 0)}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
          px
        </span>
      </label>
      <button
        type="button"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
        disabled={disabled}
        onClick={() => onChange(value + EXPAND_STEP)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function CanvasImageExpandConfirmDialog({
  providerName,
  request,
  running,
  onCancel,
  onConfirm
}: {
  providerName?: string;
  request: CanvasImageExpandRequest;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80000] flex items-center justify-center bg-zinc-950/35 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_22px_70px_rgba(15,23,42,0.24)]">
        <div className="text-base font-semibold text-zinc-950">
          确认使用 AI 图片扩展？
        </div>
        <div className="mt-2 text-sm leading-6 text-zinc-600">
          本次会调用当前选中的模型并消耗模型额度。
        </div>
        <div className="mt-4 space-y-2 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-700">
          <div>模型：{providerName ?? "当前模型"}</div>
          <div>
            扩展后尺寸：{request.targetWidth} × {request.targetHeight}
          </div>
          <div>扩展方向：{formatExpandDirections(request)}</div>
          <div>预计消耗：以模型服务商实际计费为准</div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            disabled={running}
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            disabled={running}
            onClick={onConfirm}
          >
            确认并开始扩展
          </button>
        </div>
      </div>
    </div>
  );
}

function getDraggedMargins(
  handle: ExpandHandle,
  startMargins: CanvasImageExpandMargins,
  dx: number,
  dy: number
): CanvasImageExpandMargins {
  const next = { ...startMargins };
  if (handle.includes("left")) {
    next.left = Math.max(0, Math.round(startMargins.left - dx));
  }
  if (handle.includes("right")) {
    next.right = Math.max(0, Math.round(startMargins.right + dx));
  }
  if (handle.includes("top")) {
    next.top = Math.max(0, Math.round(startMargins.top - dy));
  }
  if (handle.includes("bottom")) {
    next.bottom = Math.max(0, Math.round(startMargins.bottom + dy));
  }

  if (handle === "left") {
    next.left = Math.max(0, Math.round(startMargins.left - dx));
  }
  if (handle === "right") {
    next.right = Math.max(0, Math.round(startMargins.right + dx));
  }
  if (handle === "top") {
    next.top = Math.max(0, Math.round(startMargins.top - dy));
  }
  if (handle === "bottom") {
    next.bottom = Math.max(0, Math.round(startMargins.bottom + dy));
  }

  return next;
}

function toPixelMargins(
  margins: CanvasImageExpandMargins,
  pxPerWorldX: number,
  pxPerWorldY: number
): CanvasImageExpandMargins {
  return {
    top: Math.max(0, Math.round(margins.top * pxPerWorldY)),
    right: Math.max(0, Math.round(margins.right * pxPerWorldX)),
    bottom: Math.max(0, Math.round(margins.bottom * pxPerWorldY)),
    left: Math.max(0, Math.round(margins.left * pxPerWorldX))
  };
}

function formatExpandDirections(request: CanvasImageExpandRequest) {
  const directions = [
    request.topPx > 0 ? `上 +${request.topPx}px` : "",
    request.rightPx > 0 ? `右 +${request.rightPx}px` : "",
    request.bottomPx > 0 ? `下 +${request.bottomPx}px` : "",
    request.leftPx > 0 ? `左 +${request.leftPx}px` : ""
  ].filter(Boolean);

  return directions.length > 0 ? directions.join("，") : "无";
}
