import type { RefObject } from "react";
import { FigmaTimeIcon } from "@/components/icons/figma";
import { cn } from "@/lib/utils/cn";
import type { InspirationSortMode } from "@/features/inspiration/types";

type InspirationTimeSortProps = {
  sortMode: InspirationSortMode;
  open: boolean;
  rootRef?: RefObject<HTMLDivElement | null>;
  onToggleOpen: () => void;
  onSortModeChange: (sortMode: InspirationSortMode) => void;
  onRangeChange: (range: "today" | "7d" | "30d" | "all") => void;
};

const ranges = [
  { id: "today", label: "今天" },
  { id: "7d", label: "最近 7 天" },
  { id: "30d", label: "最近 30 天" },
  { id: "all", label: "全部时间" }
] as const;

export function InspirationTimeSort({
  sortMode,
  open,
  rootRef,
  onToggleOpen,
  onSortModeChange,
  onRangeChange
}: InspirationTimeSortProps) {
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
        onClick={onToggleOpen}
        aria-label="时间排序"
        title="时间排序"
      >
        <FigmaTimeIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-20 w-56 rounded-2xl border border-zinc-200 bg-white p-3 shadow-[0_18px_50px_rgba(15,23,42,0.12)]">
          <button
            type="button"
            className={cn(
              "mb-2 h-9 w-full rounded-full text-sm",
              sortMode === "created_desc" ? "bg-zinc-950 text-white" : "bg-zinc-50"
            )}
            onClick={() => onSortModeChange("created_desc")}
          >
            最新加入优先
          </button>
          <button
            type="button"
            className={cn(
              "mb-3 h-9 w-full rounded-full text-sm",
              sortMode === "created_asc" ? "bg-zinc-950 text-white" : "bg-zinc-50"
            )}
            onClick={() => onSortModeChange("created_asc")}
          >
            最早加入优先
          </button>
          <div className="grid gap-2">
            {ranges.map((range) => (
              <button
                key={range.id}
                type="button"
                className="h-9 rounded-full bg-zinc-50 text-sm text-zinc-700 hover:bg-zinc-100"
                onClick={() => onRangeChange(range.id)}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
