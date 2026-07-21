import type { CanvasFrameNode as CanvasFrameNodeType } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasFrameNodeProps = {
  node: CanvasFrameNodeType;
  selected: boolean;
  disabled?: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasFrameNodeType,
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onMouseDown: (
    node: CanvasFrameNodeType,
    event: React.MouseEvent<HTMLButtonElement>
  ) => void;
};

export function CanvasFrameNode({
  node,
  selected,
  disabled = false,
  stackIndex,
  onPointerDown,
  onMouseDown
}: CanvasFrameNodeProps) {
  return (
    <button
      type="button"
      className={cn(
        "absolute block rounded-[10px] text-left outline-none transition-shadow",
        selected && "shadow-[0_0_0_2px_#0d99ff]",
        disabled ? "pointer-events-none" : "pointer-events-auto"
      )}
      style={{
        backgroundColor: node.fill,
        border: `${node.strokeWidth ?? 1}px solid ${node.stroke ?? "#d9d9d9"}`,
        height: node.height,
        left: node.x,
        top: node.y,
        width: node.width,
        zIndex: stackIndex
      }}
      data-canvas-node-id={node.id}
      data-canvas-node-type="frame"
      aria-label={node.name ?? "画框"}
      onPointerDown={(event) => onPointerDown(node, event)}
      onMouseDown={(event) => onMouseDown(node, event)}
    />
  );
}
