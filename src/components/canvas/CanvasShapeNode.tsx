import type {
  CanvasShapeKind,
  CanvasShapeNode as CanvasShapeNodeType
} from "@/features/generation/types";
import { isLineLikeShape } from "@/components/canvas/canvas-node-utils";
import { cn } from "@/lib/utils/cn";

type CanvasShapeNodeProps = {
  node: CanvasShapeNodeType;
  selected: boolean;
  disabled: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasShapeNodeType,
    event: React.PointerEvent<Element>
  ) => void;
  onLineEndpointPointerDown?: (
    node: CanvasShapeNodeType,
    endpoint: "start" | "end",
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
};

export function CanvasShapeNode({
  node,
  selected,
  disabled,
  stackIndex,
  onPointerDown,
  onLineEndpointPointerDown
}: CanvasShapeNodeProps) {
  const lineLike = isLineLikeShape(node.shape);
  const start = node.points?.[0] ?? { x: 0, y: node.height / 2 };
  const end = node.points?.[1] ?? { x: node.width, y: node.height / 2 };

  return (
    <div
      className={cn("absolute", lineLike && "pointer-events-none", disabled && "pointer-events-none")}
      data-canvas-node-id={node.id}
      style={{
        height: node.height,
        left: node.x,
        top: node.y,
        width: node.width,
        zIndex: stackIndex
      }}
    >
      <button
        type="button"
        className={cn(
          "block h-full w-full bg-transparent outline-none",
          lineLike && "pointer-events-none",
          !lineLike && selected && "rounded-md ring-1 ring-blue-500 ring-offset-2",
          disabled ? "cursor-grab" : "cursor-move"
        )}
        aria-label={`选择形状：${node.shape}`}
        onPointerDown={lineLike ? undefined : (event) => onPointerDown(node, event)}
      >
        <ShapeSvg
          node={node}
          selected={selected}
          markerKey={node.id}
          onLinePointerDown={
            !disabled && lineLike
              ? (event) => onPointerDown(node, event)
              : undefined
          }
        />
      </button>
      {selected && lineLike && !disabled ? (
        <>
          <LineEndpointHandle
            endpoint="start"
            point={start}
            onPointerDown={(event) =>
              onLineEndpointPointerDown?.(node, "start", event)
            }
          />
          <LineEndpointHandle
            endpoint="end"
            point={end}
            onPointerDown={(event) =>
              onLineEndpointPointerDown?.(node, "end", event)
            }
          />
        </>
      ) : null}
    </div>
  );
}

function LineEndpointHandle({
  endpoint,
  point,
  onPointerDown
}: {
  endpoint: "start" | "end";
  point: { x: number; y: number };
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className="pointer-events-auto absolute z-10 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-blue-600 ring-2 ring-white shadow-sm outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
      style={{ left: point.x, top: point.y }}
      aria-label={endpoint === "start" ? "调整线条起点" : "调整线条终点"}
      onPointerDown={onPointerDown}
    />
  );
}

export function ShapeSvg({
  node,
  selected,
  markerKey = "preview",
  onLinePointerDown
}: {
  node: Pick<
    CanvasShapeNodeType,
    "shape" | "width" | "height" | "fill" | "stroke" | "strokeWidth" | "points"
  >;
  selected?: boolean;
  markerKey?: string;
  onLinePointerDown?: (event: React.PointerEvent<SVGPathElement>) => void;
}) {
  const strokeWidth = node.strokeWidth;
  const width = Math.max(1, node.width);
  const height = Math.max(1, node.height);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("block overflow-visible", selected && "drop-shadow-sm")}
    >
      {renderShape(node.shape, {
        width,
        height,
        fill: node.fill,
        stroke: selected ? "#2563eb" : node.stroke,
        strokeWidth,
        points: node.points,
        markerKey,
        onLinePointerDown
      })}
    </svg>
  );
}

function renderShape(
  shape: CanvasShapeKind,
  options: {
    width: number;
    height: number;
    fill: string;
    stroke: string;
    strokeWidth: number;
    points?: { x: number; y: number }[];
    markerKey?: string;
    onLinePointerDown?: (event: React.PointerEvent<SVGPathElement>) => void;
  }
) {
  const { width, height, fill, stroke, strokeWidth } = options;
  const inset = strokeWidth / 2;

  if (shape === "rectangle") {
    return (
      <rect
        x={inset}
        y={inset}
        width={Math.max(0, width - strokeWidth)}
        height={Math.max(0, height - strokeWidth)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        rx={6}
      />
    );
  }

  if (shape === "line" || shape === "arrow") {
    const start = options.points?.[0] ?? { x: 0, y: height / 2 };
    const end = options.points?.[1] ?? { x: width, y: height / 2 };
    const markerId = `canvas-arrow-${options.markerKey ?? "preview"}`;
    const linePath = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
    return (
      <>
        {shape === "arrow" ? (
          <defs>
            <marker
              id={markerId}
              markerWidth="12"
              markerHeight="12"
              refX="10"
              refY="6"
              orient="auto"
              markerUnits="strokeWidth"
            >
              <path
                d="M 2 2 L 10 6 L 2 10"
                fill="none"
                stroke={stroke}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </marker>
          </defs>
        ) : null}
        <path
          d={linePath}
          fill="none"
          stroke="transparent"
          strokeWidth={Math.max(12, strokeWidth + 10)}
          strokeLinecap="round"
          style={{
            cursor: options.onLinePointerDown ? "move" : undefined,
            pointerEvents: "stroke"
          }}
          onPointerDown={options.onLinePointerDown}
        />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          markerEnd={shape === "arrow" ? `url(#${markerId})` : undefined}
        />
      </>
    );
  }

  if (shape === "ellipse") {
    return (
      <ellipse
        cx={width / 2}
        cy={height / 2}
        rx={Math.max(0, width / 2 - strokeWidth)}
        ry={Math.max(0, height / 2 - strokeWidth)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  }

  const points =
    shape === "star"
      ? getStarPoints(width, height)
      : getPolygonPoints(width, height);
  return (
    <polygon
      points={points}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  );
}

function getPolygonPoints(width: number, height: number) {
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(1, Math.min(width, height) / 2 - 3);
  return Array.from({ length: 6 }, (_, index) => {
    const angle = -Math.PI / 2 + (index / 6) * Math.PI * 2;
    return `${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`;
  }).join(" ");
}

function getStarPoints(width: number, height: number) {
  const cx = width / 2;
  const cy = height / 2;
  const outer = Math.max(1, Math.min(width, height) / 2 - 3);
  const inner = outer * 0.45;
  return Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (index / 10) * Math.PI * 2;
    return `${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`;
  }).join(" ");
}
