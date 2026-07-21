import { forwardRef } from "react";
import { Check } from "lucide-react";
import { CanvasHistoryPreview } from "@/components/canvas/CanvasHistoryPreview";
import type { CanvasHistoryStep } from "@/features/canvas-history/types";
import { cn } from "@/lib/utils/cn";

type CanvasHistoryPanelProps = {
  steps: CanvasHistoryStep[];
  position: {
    left: number;
    top: number;
  };
  onJumpToStep: (stepIndex: number) => void;
};

export const CanvasHistoryPanel = forwardRef<HTMLElement, CanvasHistoryPanelProps>(
  function CanvasHistoryPanel({ steps, position, onJumpToStep }, ref) {
    return (
      <section
        ref={ref}
        className="absolute z-50 flex max-h-[min(640px,calc(100vh-88px))] w-[332px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.16)]"
        style={{ left: position.left, top: position.top }}
        aria-label="历史步骤"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-zinc-950">历史步骤</div>
            <div className="mt-0.5 text-xs text-zinc-500">
              {steps.length > 1 ? `${steps.length} 个状态` : "当前没有可回退步骤"}
            </div>
          </div>
        </div>
        <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto p-2">
          {steps.length === 0 ? (
            <div className="px-3 py-10 text-center text-sm text-zinc-500">
              暂无历史步骤
            </div>
          ) : (
            steps.map((step, index) => (
              <button
                key={step.id}
                type="button"
                className={cn(
                  "flex w-full gap-3 rounded-xl border px-2 py-2 text-left transition-colors",
                  step.status === "current"
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-transparent hover:border-zinc-200 hover:bg-zinc-50",
                  step.status === "future" && "opacity-70"
                )}
                onClick={() => onJumpToStep(index)}
                aria-current={step.status === "current" ? "step" : undefined}
              >
                <CanvasHistoryPreview document={step.document} />
                <div className="min-w-0 flex-1 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {step.label}
                    </span>
                    {step.status === "current" ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div
                    className={cn(
                      "mt-1 text-xs",
                      step.status === "current" ? "text-zinc-300" : "text-zinc-500"
                    )}
                  >
                    {step.status === "current"
                      ? "当前"
                      : formatStepTime(step.createdAt)}
                  </div>
                  {step.kind === "initial" ? (
                    <div
                      className={cn(
                        "mt-2 text-[11px]",
                        step.status === "current" ? "text-zinc-300" : "text-zinc-400"
                      )}
                    >
                      初始状态
                    </div>
                  ) : null}
                </div>
              </button>
            ))
          )}
        </div>
      </section>
    );
  }
);

function formatStepTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(date);
}
