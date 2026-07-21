import type { CanvasBrushNode as CanvasBrushNodeType } from "@/features/generation/types";
import { pointsToSvgPath } from "@/components/canvas/canvas-node-utils";
import { cn } from "@/lib/utils/cn";

type CanvasBrushNodeProps = {
  node: CanvasBrushNodeType;
  selected: boolean;
  disabled: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasBrushNodeType,
    event: React.PointerEvent<Element>
  ) => void;
};

export function CanvasBrushNode({
  node,
  selected,
  disabled,
  stackIndex,
  onPointerDown
}: CanvasBrushNodeProps) {
  return (
    <div
      className="pointer-events-none absolute"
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
          "pointer-events-none block h-full w-full bg-transparent outline-none",
          disabled ? "cursor-grab" : "cursor-move"
        )}
        aria-label="选择画笔标注"
      >
        <svg
          width={Math.max(1, node.width)}
          height={Math.max(1, node.height)}
          viewBox={`0 0 ${Math.max(1, node.width)} ${Math.max(1, node.height)}`}
          className="pointer-events-none block overflow-visible"
        >
          <path
            d={pointsToSvgPath(node.points)}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(12, node.strokeWidth + 10)}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              cursor: disabled ? "grab" : "move",
              pointerEvents: "stroke"
            }}
            onPointerDown={(event) => onPointerDown(node, event)}
          />
          <path
            d={pointsToSvgPath(node.points)}
            fill="none"
            stroke={selected ? "#2563eb" : node.stroke}
            strokeWidth={node.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        </svg>
      </button>
    </div>
  );
}
