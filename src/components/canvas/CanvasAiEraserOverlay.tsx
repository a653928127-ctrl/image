import { useEffect, useMemo, useRef, useState } from "react";
import { Eraser, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import {
  placeFloatingPanel,
  worldRectToScreenRect,
  type CanvasScreenSize
} from "@/components/canvas/canvas-screen-geometry";
import type {
  CanvasAiMaskPayload,
  CanvasImageNode,
  CanvasViewportState,
  GeneratedImageAsset
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasAiEraserOverlayProps = {
  node: CanvasImageNode;
  asset: GeneratedImageAsset;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
  applying: boolean;
  onCancel: () => void;
  onApply: (mask: CanvasAiMaskPayload, maskPreviewUrl: string) => Promise<void>;
};

type EraserPoint = {
  x: number;
  y: number;
  radius: number;
};

type EraserStroke = {
  id: string;
  points: EraserPoint[];
};

const DEFAULT_BRUSH_SIZE = 48;
const MIN_BRUSH_SIZE = 8;
const MAX_BRUSH_SIZE = 160;
const MIN_POINT_DISTANCE = 0.006;

export function CanvasAiEraserOverlay({
  node,
  asset,
  viewport,
  viewportSize,
  applying,
  onCancel,
  onApply
}: CanvasAiEraserOverlayProps) {
  const [brushSize, setBrushSize] = useState(DEFAULT_BRUSH_SIZE);
  const [strokes, setStrokes] = useState<EraserStroke[]>([]);
  const [cursorPoint, setCursorPoint] = useState<{ x: number; y: number } | null>(
    null
  );
  const [drawingStrokeId, setDrawingStrokeId] = useState<string | null>(null);
  const [preparingMask, setPreparingMask] = useState(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const screenRect = worldRectToScreenRect(node, viewport);
  const hasMask = strokes.some((stroke) => stroke.points.length > 0);
  const isBusy = applying || preparingMask;
  const imageBounds = useMemo(
    () =>
      getContainedImageBounds(
        { width: screenRect.width, height: screenRect.height },
        asset
      ),
    [asset, screenRect.height, screenRect.width]
  );
  const panelPosition = placeFloatingPanel({
    anchorRect: screenRect,
    panelSize: { width: 300, height: 188 },
    viewportSize,
    preferredPlacement: "right",
    gap: 12
  });

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        event.preventDefault();
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isBusy, onCancel]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (isBusy || event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = getImagePointFromPointer(event, imageBounds, brushSize);
    if (!point) {
      return;
    }

    const strokeId = createStrokeId();
    setDrawingStrokeId(strokeId);
    setCursorPoint({ x: point.displayX, y: point.displayY });
    setStrokes((current) => [
      ...current,
      {
        id: strokeId,
        points: [point.imagePoint]
      }
    ]);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const point = getImagePointFromPointer(event, imageBounds, brushSize);
    if (!point) {
      setCursorPoint(null);
      return;
    }

    setCursorPoint({ x: point.displayX, y: point.displayY });
    if (!drawingStrokeId || isBusy) {
      return;
    }

    event.preventDefault();
    setStrokes((current) =>
      current.map((stroke) =>
        stroke.id === drawingStrokeId
          ? {
              ...stroke,
              points: appendPointIfFarEnough(stroke.points, point.imagePoint)
            }
          : stroke
      )
    );
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    setDrawingStrokeId(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function handleApply() {
    if (!hasMask || isBusy) {
      return;
    }

    setPreparingMask(true);
    try {
      const mask = await createEraserMaskPayload({
        strokes,
        width: asset.width,
        height: asset.height
      });
      await onApply(mask.payload, mask.previewUrl);
    } finally {
      if (mountedRef.current) {
        setPreparingMask(false);
      }
    }
  }

  function undoLastStroke() {
    setStrokes((current) => current.slice(0, -1));
  }

  function clearStrokes() {
    setStrokes([]);
  }

  return (
    <>
      <div
        className="pointer-events-auto absolute z-[60] w-[300px] rounded-lg border border-zinc-200 bg-white/95 p-3 text-sm shadow-[0_18px_45px_rgba(15,23,42,0.18)] backdrop-blur"
        style={{
          left: panelPosition.left,
          top: panelPosition.top
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-zinc-950">橡皮工具</div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:text-zinc-300"
              onClick={undoLastStroke}
              disabled={isBusy || !hasMask}
              title="撤销上一笔"
              aria-label="撤销上一笔涂抹"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:text-zinc-300"
              onClick={clearStrokes}
              disabled={isBusy || !hasMask}
              title="清空涂抹"
              aria-label="清空全部涂抹"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <label className="mt-3 grid gap-2 text-xs font-medium text-zinc-600">
          <span className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              画笔大小
            </span>
            <span className="tabular-nums">{brushSize}px</span>
          </span>
          <input
            type="range"
            min={MIN_BRUSH_SIZE}
            max={MAX_BRUSH_SIZE}
            value={brushSize}
            disabled={isBusy}
            className="h-1 w-full accent-zinc-950"
            onChange={(event) => setBrushSize(Number(event.target.value))}
          />
        </label>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400"
            onClick={onCancel}
            disabled={isBusy}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            取消
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex h-9 min-w-[92px] items-center justify-center gap-1.5 rounded-md px-3 text-sm font-semibold",
              hasMask && !isBusy
                ? "bg-zinc-950 text-white hover:bg-zinc-800"
                : "bg-zinc-100 text-zinc-400"
            )}
            onClick={handleApply}
            disabled={!hasMask || isBusy}
            title={hasMask ? "立即生成 AI 橡皮擦结果" : "请先涂抹要清除的区域"}
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Eraser className="h-4 w-4" aria-hidden="true" />
            )}
            {isBusy ? "处理中" : "立即生成"}
          </button>
        </div>
      </div>

      <div
        className="pointer-events-none absolute z-50"
        data-canvas-ai-eraser="true"
        style={{
          height: screenRect.height,
          left: screenRect.left,
          top: screenRect.top,
          width: screenRect.width
        }}
      >
        <div
          ref={overlayRef}
          className="pointer-events-auto absolute inset-0 overflow-hidden"
          style={{ cursor: isBusy ? "wait" : "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={() => setCursorPoint(null)}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {strokes.map((stroke) =>
              stroke.points.length === 1 ? (
                <circle
                  key={stroke.id}
                  cx={imagePointToDisplayPoint(stroke.points[0], imageBounds).x}
                  cy={imagePointToDisplayPoint(stroke.points[0], imageBounds).y}
                  r={(stroke.points[0].radius ?? 0.03) * imageBounds.width}
                  fill="rgba(79, 70, 229, 0.42)"
                />
              ) : (
                <path
                  key={stroke.id}
                  d={strokeToDisplayPath(stroke, imageBounds)}
                  fill="none"
                  stroke="rgba(79, 70, 229, 0.42)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={getDisplayStrokeWidth(stroke, imageBounds)}
                />
              )
            )}
          </svg>
          {cursorPoint ? (
            <div
              className="pointer-events-none absolute rounded-full border bg-red-500/10"
              style={{
                borderColor: "rgba(239, 68, 68, 0.9)",
                height: brushSize,
                left: cursorPoint.x - brushSize / 2,
                top: cursorPoint.y - brushSize / 2,
                width: brushSize
              }}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}

function getContainedImageBounds(
  frame: { width: number; height: number },
  asset: GeneratedImageAsset
) {
  const nodeRatio = frame.width / Math.max(frame.height, 1);
  const assetRatio = asset.width / Math.max(asset.height, 1);
  if (assetRatio > nodeRatio) {
    const width = frame.width;
    const height = width / assetRatio;
    return {
      x: 0,
      y: (frame.height - height) / 2,
      width,
      height
    };
  }

  const height = frame.height;
  const width = height * assetRatio;
  return {
    x: (frame.width - width) / 2,
    y: 0,
    width,
    height
  };
}

function getImagePointFromPointer(
  event: React.PointerEvent<HTMLDivElement>,
  bounds: { x: number; y: number; width: number; height: number },
  brushSize: number
) {
  const rect = event.currentTarget.getBoundingClientRect();
  const localWidth = event.currentTarget.offsetWidth || rect.width;
  const localHeight = event.currentTarget.offsetHeight || rect.height;
  const displayX =
    rect.width > 0
      ? ((event.clientX - rect.left) / rect.width) * localWidth
      : event.clientX - rect.left;
  const displayY =
    rect.height > 0
      ? ((event.clientY - rect.top) / rect.height) * localHeight
      : event.clientY - rect.top;
  if (
    displayX < bounds.x ||
    displayY < bounds.y ||
    displayX > bounds.x + bounds.width ||
    displayY > bounds.y + bounds.height
  ) {
    return null;
  }

  const normalizedX = (displayX - bounds.x) / bounds.width;
  const normalizedY = (displayY - bounds.y) / bounds.height;
  return {
    displayX,
    displayY,
    imagePoint: {
      x: normalizedX,
      y: normalizedY,
      radius: brushSize / 2 / bounds.width
    }
  };
}

function appendPointIfFarEnough(points: EraserPoint[], nextPoint: EraserPoint) {
  const lastPoint = points[points.length - 1];
  if (!lastPoint) {
    return [nextPoint];
  }

  const distance = Math.hypot(nextPoint.x - lastPoint.x, nextPoint.y - lastPoint.y);
  if (distance < MIN_POINT_DISTANCE) {
    return points;
  }

  return [...points, nextPoint];
}

function strokeToDisplayPath(
  stroke: EraserStroke,
  bounds: { x: number; y: number; width: number; height: number }
) {
  if (stroke.points.length === 0) {
    return "";
  }

  return stroke.points
    .map((point, index) => {
      const displayPoint = imagePointToDisplayPoint(point, bounds);
      return `${index === 0 ? "M" : "L"} ${displayPoint.x} ${displayPoint.y}`;
    })
    .join(" ");
}

function getDisplayStrokeWidth(
  stroke: EraserStroke,
  bounds: { width: number }
) {
  const radius = stroke.points[0]?.radius ?? 0.03;
  return Math.max(2, radius * 2 * bounds.width);
}

function imagePointToDisplayPoint(
  point: EraserPoint,
  bounds: { x: number; y: number; width: number; height: number }
) {
  return {
    x: bounds.x + point.x * bounds.width,
    y: bounds.y + point.y * bounds.height
  };
}

async function createEraserMaskPayload({
  strokes,
  width,
  height
}: {
  strokes: EraserStroke[];
  width: number;
  height: number;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("无法创建橡皮擦 mask。");
  }

  context.fillStyle = "rgba(255, 255, 255, 1)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-out";
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(0, 0, 0, 1)";
  context.fillStyle = "rgba(0, 0, 0, 1)";

  for (const stroke of strokes) {
    if (stroke.points.length === 0) {
      continue;
    }

    if (stroke.points.length === 1) {
      const point = stroke.points[0];
      context.beginPath();
      context.arc(
        point.x * canvas.width,
        point.y * canvas.height,
        point.radius * canvas.width,
        0,
        Math.PI * 2
      );
      context.fill();
      continue;
    }

    const pixelPoints = stroke.points.map((point) => ({
      x: point.x * canvas.width,
      y: point.y * canvas.height
    }));
    const strokeWidth = Math.max(1, stroke.points[0].radius * 2 * canvas.width);
    if (isLikelyLassoPath(pixelPoints, strokeWidth)) {
      context.beginPath();
      pixelPoints.forEach((point, index) => {
        if (index === 0) {
          context.moveTo(point.x, point.y);
        } else {
          context.lineTo(point.x, point.y);
        }
      });
      context.closePath();
      context.fill();
    }

    context.beginPath();
    pixelPoints.forEach((point, index) => {
      if (index === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    });
    context.lineWidth = strokeWidth;
    context.stroke();
  }

  const dataUrl = canvas.toDataURL("image/png");
  return {
    payload: {
      dataBase64: dataUrl.split(",")[1] ?? "",
      width: canvas.width,
      height: canvas.height,
      mimeType: "image/png" as const
    },
    previewUrl: dataUrl
  };
}

function createStrokeId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `erase-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
}

function isLikelyLassoPath(
  points: Array<{ x: number; y: number }>,
  strokeWidth: number
) {
  if (points.length < 8) {
    return false;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const bounds = getPointBounds(points);
  const minDimension = Math.min(bounds.width, bounds.height);
  const maxDimension = Math.max(bounds.width, bounds.height);
  if (
    minDimension < Math.max(20, strokeWidth * 2) ||
    maxDimension < Math.max(32, strokeWidth * 3)
  ) {
    return false;
  }

  const endpointGap = Math.hypot(first.x - last.x, first.y - last.y);
  const pathLength = getPointPathLength(points);
  const perimeter = 2 * (bounds.width + bounds.height);
  const closureThreshold = Math.max(24, strokeWidth * 2.5, minDimension * 0.5);

  return endpointGap <= closureThreshold && pathLength >= perimeter * 0.45;
}

function getPointBounds(points: Array<{ x: number; y: number }>) {
  const bounds = points.reduce(
    (current, point) => ({
      minX: Math.min(current.minX, point.x),
      minY: Math.min(current.minY, point.y),
      maxX: Math.max(current.maxX, point.x),
      maxY: Math.max(current.maxY, point.y)
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    }
  );

  return {
    width: Math.max(0, bounds.maxX - bounds.minX),
    height: Math.max(0, bounds.maxY - bounds.minY)
  };
}

function getPointPathLength(points: Array<{ x: number; y: number }>) {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    length += Math.hypot(current.x - previous.x, current.y - previous.y);
  }
  return length;
}
