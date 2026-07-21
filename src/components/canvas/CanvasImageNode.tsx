import {
  ContextMenu,
  ContextMenuTrigger
} from "@/components/ui/context-menu";
import type {
  CanvasImageNode as CanvasImageNodeType,
  GeneratedImageAsset
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";
import { Film } from "lucide-react";
import type { ReactNode } from "react";

type CanvasImageNodeProps = {
  node: CanvasImageNodeType;
  asset?: GeneratedImageAsset;
  selected: boolean;
  disabled: boolean;
  stackIndex: number;
  onPointerDown: (
    node: CanvasImageNodeType,
    event: React.PointerEvent<HTMLButtonElement>
  ) => void;
  onMouseDown: (
    node: CanvasImageNodeType,
    event: React.MouseEvent<HTMLButtonElement>
  ) => void;
  onContextMenu?: (
    node: CanvasImageNodeType,
    event: React.MouseEvent<HTMLButtonElement>
  ) => void;
  contextMenu?: ReactNode;
};

export function CanvasImageNode({
  node,
  asset,
  selected,
  disabled,
  stackIndex,
  onPointerDown,
  onMouseDown,
  onContextMenu,
  contextMenu
}: CanvasImageNodeProps) {
  if (!asset) {
    return null;
  }

  const isVideo = asset.mediaType === "video";

  const imageButton = (
    <button
      type="button"
      className={cn(
        "block h-full w-full overflow-hidden border bg-white text-left outline-none",
        selected
          ? "border-transparent"
          : "border-zinc-200 hover:border-zinc-300",
        disabled ? "cursor-grab" : "cursor-move"
      )}
      aria-label={`选择画布${isVideo ? "视频" : "图片"}：${asset.prompt}`}
      draggable={false}
      onContextMenu={(event) => onContextMenu?.(node, event)}
      onPointerDownCapture={(event) => onPointerDown(node, event)}
      onMouseDownCapture={(event) => onMouseDown(node, event)}
    >
      {isVideo ? (
        <div className="relative h-full w-full bg-zinc-950">
          <video
            src={asset.url}
            poster={asset.thumbnailUrl}
            className="h-full w-full select-none object-cover"
            controls={selected}
            muted
            playsInline
            preload="metadata"
            draggable={false}
          />
          <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
            <Film className="h-3.5 w-3.5" />
            视频
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 text-xs font-medium text-white/90">
            {asset.prompt}
          </div>
        </div>
      ) : (
        <img
          src={asset.url}
          alt={asset.prompt}
          className="h-full w-full select-none object-cover"
          draggable={false}
        />
      )}
    </button>
  );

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
      <div className="absolute inset-0">
        {contextMenu ? (
          <ContextMenu>
            <ContextMenuTrigger asChild>{imageButton}</ContextMenuTrigger>
            {contextMenu}
          </ContextMenu>
        ) : (
          imageButton
        )}
      </div>
    </div>
  );
}
