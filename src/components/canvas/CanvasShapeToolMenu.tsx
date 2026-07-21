import { shapeToolItems } from "@/components/canvas/canvas-tool-items";
import {
  FigmaCheckIcon,
  FigmaImageAddIcon
} from "@/components/icons/figma";
import type { CanvasShapeKind } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasShapeToolMenuProps = {
  activeShape: CanvasShapeKind;
  onShapeChange: (shape: CanvasShapeKind) => void;
  onImageVideoClick?: () => void;
};

export function CanvasShapeToolMenu({
  activeShape,
  onShapeChange,
  onImageVideoClick
}: CanvasShapeToolMenuProps) {
  return (
    <div className="absolute bottom-[56px] left-1/2 w-56 -translate-x-1/2 rounded-xl bg-zinc-950 p-1.5 text-white shadow-[0_20px_55px_rgba(15,23,42,0.28)]">
      {shapeToolItems.map((item) => {
        const Icon = item.icon;
        const active = item.shape === activeShape;
        return (
          <button
            key={item.shape}
            type="button"
            className={cn(
            "font-latin flex h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-zinc-200 hover:bg-white/10",
              active && "bg-white/12 text-white"
            )}
            onClick={() => onShapeChange(item.shape)}
          >
            <span className="flex h-4 w-4 items-center justify-center">
              {active ? <FigmaCheckIcon className="h-4 w-4" aria-hidden="true" /> : null}
            </span>
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.shortcut ? (
              <span className="text-xs text-zinc-500">{item.shortcut}</span>
            ) : null}
          </button>
        );
      })}
      <div className="my-1 h-px bg-white/10" />
      <button
        type="button"
        className="flex h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-zinc-200 hover:bg-white/10"
        onClick={onImageVideoClick}
      >
        <span className="h-4 w-4" />
        <FigmaImageAddIcon className="h-4 w-4" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Image/video...</span>
        <span className="text-xs text-zinc-500">⇧⌘K</span>
      </button>
    </div>
  );
}
