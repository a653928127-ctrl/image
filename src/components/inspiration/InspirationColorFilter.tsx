import type { RefObject } from "react";
import { FigmaPaletteIcon } from "@/components/icons/figma";
import { cn } from "@/lib/utils/cn";

type InspirationColorFilterProps = {
  colors: string[];
  selectedColor?: string;
  open: boolean;
  rootRef?: RefObject<HTMLDivElement | null>;
  onToggleOpen: () => void;
  onSelectColor: (color?: string) => void;
};

export function InspirationColorFilter({
  colors,
  selectedColor,
  open,
  rootRef,
  onToggleOpen,
  onSelectColor
}: InspirationColorFilterProps) {
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900",
          selectedColor ? "bg-zinc-100 text-zinc-950" : undefined
        )}
        onClick={onToggleOpen}
        aria-label="颜色搜索"
        title="颜色搜索"
      >
        <FigmaPaletteIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-20 w-64 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_18px_50px_rgba(15,23,42,0.12)]">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="font-medium text-zinc-950">选择主色</span>
            <button
              type="button"
              className="text-zinc-400 hover:text-zinc-900"
              onClick={() => onSelectColor(undefined)}
            >
              清除
            </button>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {colors.map((color) => (
              <button
                key={color}
                type="button"
                className={cn(
                  "h-8 w-8 rounded-full border border-white shadow ring-1 ring-zinc-200",
                  selectedColor === color ? "ring-2 ring-zinc-950" : undefined
                )}
                style={{ backgroundColor: color }}
                onClick={() => onSelectColor(color)}
                aria-label={`筛选颜色 ${color}`}
              />
            ))}
          </div>
          <input
            className="mt-4 h-9 w-full rounded-full border border-zinc-200 px-3 text-sm outline-none focus:ring-2 focus:ring-zinc-900"
            placeholder="#7ea0c8"
            value={selectedColor ?? ""}
            onChange={(event) => onSelectColor(event.target.value || undefined)}
          />
        </div>
      ) : null}
    </div>
  );
}
