import { ShieldCheck, ShieldQuestion } from "lucide-react";
import type { InspirationCapture } from "@/features/inspiration/types";

type InspirationGridProps = {
  captures: InspirationCapture[];
};

export function InspirationGrid({ captures }: InspirationGridProps) {
  return (
    <div className="grid grid-cols-4 gap-4">
      {captures.map((capture) => {
        const Icon =
          capture.status === "review_pending" ? ShieldQuestion : ShieldCheck;

        return (
          <button
            key={capture.id}
            type="button"
            className="min-w-0 rounded-lg border border-zinc-200 bg-white p-3 text-left transition-colors hover:bg-zinc-50"
          >
            <div
              className="aspect-[4/3] rounded-md"
              style={{ backgroundColor: capture.swatch }}
            />
            <div className="mt-3 flex items-center gap-2">
              <Icon
                className="h-4 w-4 shrink-0 text-zinc-500"
                aria-hidden="true"
              />
              <span className="truncate text-sm font-semibold text-zinc-950">
                {capture.title}
              </span>
            </div>
            <div className="mt-1 truncate text-xs text-zinc-500">
              {capture.source} · {capture.capturedAtLabel}
            </div>
          </button>
        );
      })}
    </div>
  );
}
