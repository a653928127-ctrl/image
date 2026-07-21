import type {
  CanvasMarkerNode as CanvasMarkerNodeType,
  CanvasViewportState
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasMarkerNodeProps = {
  node: CanvasMarkerNodeType;
  worldPoint: { x: number; y: number };
  viewport: CanvasViewportState;
  selected: boolean;
  disabled: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasMarkerNodeType,
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
};

export function CanvasMarkerNode({
  node,
  worldPoint,
  viewport,
  selected,
  disabled,
  stackIndex,
  onPointerDown
}: CanvasMarkerNodeProps) {
  const scale = 1 / Math.max(viewport.zoom, 0.001);

  return (
    <div
      className={cn("absolute", disabled && "pointer-events-none")}
      data-canvas-node-id={node.id}
      style={{
        left: worldPoint.x,
        top: worldPoint.y,
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformOrigin: "center",
        zIndex: stackIndex
      }}
    >
      <button
        type="button"
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-full outline-none",
          disabled ? "cursor-grab" : "cursor-move"
        )}
        aria-label={`选择${node.label}`}
        title={node.label}
        onPointerDown={(event) => onPointerDown(node, event)}
      >
        <span
          className={cn(
            "absolute h-6 w-6 rounded-full border-2 bg-white/25 shadow-sm",
            selected ? "border-blue-500" : "border-white"
          )}
          style={{ boxShadow: selected ? "0 0 0 3px rgba(37, 99, 235, 0.2)" : undefined }}
          aria-hidden="true"
        />
        <span
          className="relative h-2.5 w-2.5 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,0.95)]"
          style={{ backgroundColor: node.color }}
          aria-hidden="true"
        />
        <span className="pointer-events-none absolute left-1/2 top-[32px] -translate-x-1/2 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-xs font-medium leading-4 text-zinc-900 shadow-sm">
          {node.label}
        </span>
      </button>
    </div>
  );
}
