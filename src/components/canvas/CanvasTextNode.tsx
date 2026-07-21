import type { CanvasTextNode as CanvasTextNodeType } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";
import { useEffect, useRef } from "react";

type CanvasTextNodeProps = {
  node: CanvasTextNodeType;
  selected: boolean;
  editing: boolean;
  disabled: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasTextNodeType,
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onEditStart: (node: CanvasTextNodeType) => void;
  onTextChange: (node: CanvasTextNodeType, text: string) => void;
  onEditCommit: (node: CanvasTextNodeType) => void;
  onEditCancel: (node: CanvasTextNodeType) => void;
};

export function CanvasTextNode({
  node,
  selected,
  editing,
  disabled,
  stackIndex,
  onPointerDown,
  onEditStart,
  onTextChange,
  onEditCommit,
  onEditCancel
}: CanvasTextNodeProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editing) {
      return;
    }

    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.focus();
    textarea.select();
  }, [editing]);

  function stopCanvasEvent(event: React.SyntheticEvent) {
    event.stopPropagation();
  }

  if (editing) {
    return (
      <div
        className={cn("absolute", disabled && "pointer-events-none")}
        data-canvas-node-id={node.id}
        style={{
          height: node.height,
          left: node.x,
          top: node.y,
          width: node.width,
          zIndex: stackIndex
        }}
      >
        <textarea
          ref={textareaRef}
          className="block h-full w-full resize-none rounded-md border border-[#0d99ff] bg-white/80 px-3 py-2 text-left leading-tight outline-none ring-2 ring-[#0d99ff]/20 placeholder:text-zinc-950"
          style={{
            color: node.color,
            fontSize: node.fontSize,
            fontWeight: node.fontWeight,
            textAlign: node.align
          }}
          value={node.text}
          placeholder="输入文字"
          aria-label="编辑画布文案"
          onChange={(event) => onTextChange(node, event.currentTarget.value)}
          onBlur={() => onEditCommit(node)}
          onPointerDownCapture={stopCanvasEvent}
          onMouseDownCapture={stopCanvasEvent}
          onDoubleClick={stopCanvasEvent}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onEditCancel(node);
              return;
            }

            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              onEditCommit(node);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={cn("absolute", disabled && "pointer-events-none")}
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
          "block h-full w-full rounded-md border bg-white/70 px-3 py-2 text-left outline-none",
          selected
            ? "border-[#0d99ff] ring-2 ring-[#0d99ff]/20"
            : "border-transparent hover:border-zinc-300",
          disabled ? "cursor-grab" : "cursor-move"
        )}
        aria-label={`选择文案：${node.text || "输入文字"}`}
        onPointerDown={(event) => onPointerDown(node, event)}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onEditStart(node);
        }}
      >
        <div
          className={cn(
            "h-full w-full whitespace-pre-wrap leading-tight",
            !node.text && "text-zinc-950"
          )}
          style={{
            color: node.color,
            fontSize: node.fontSize,
            fontWeight: node.fontWeight,
            textAlign: node.align
          }}
        >
          {node.text || "输入文字"}
        </div>
      </button>
    </div>
  );
}
