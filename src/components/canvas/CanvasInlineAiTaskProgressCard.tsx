import { CanvasGenerationPreviewShimmer } from "@/components/canvas/CanvasGenerationPreviewShimmer";
import type { CanvasGenerationPreview } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasInlineAiTaskProgressCardProps = {
  progress: CanvasGenerationPreview;
};

export function CanvasInlineAiTaskProgressCard({
  progress
}: CanvasInlineAiTaskProgressCardProps) {
  const isSuccess = progress.status === "success";
  const isFailed = progress.status === "failed";
  const isCancelled = progress.status === "cancelled";

  return (
    <div
      className={cn(
        "pointer-events-none relative h-full w-full overflow-hidden rounded-lg border bg-zinc-100",
        isFailed ? "border-red-200 bg-red-50" : "border-zinc-200"
      )}
    >
      {isSuccess && progress.previewUrl ? (
        <img
          src={progress.previewUrl}
          alt={progress.prompt}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : isFailed ? (
        <div className="flex h-full w-full items-center justify-center bg-red-50 px-3 text-center text-[11px] font-medium leading-4 text-red-500">
          {progress.errorMessage ?? "生成失败"}
        </div>
      ) : isCancelled ? (
        <div className="h-full w-full bg-zinc-100">
          <div className="absolute inset-0 bg-[linear-gradient(110deg,transparent_0%,rgba(255,255,255,0.62)_42%,transparent_78%)] animate-[image2-shimmer_1.7s_ease-in-out_infinite]" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-100/95 to-transparent px-2 py-1.5">
            <div className="text-[11px] font-medium leading-4 text-zinc-500">
              已取消
            </div>
          </div>
        </div>
      ) : (
        <CanvasGenerationPreviewShimmer className="h-full w-full" />
      )}
    </div>
  );
}
