import { cn } from "@/lib/utils/cn";

type CanvasGenerationPreviewShimmerProps = {
  className?: string;
  label?: string;
  compact?: boolean;
  showLabel?: boolean;
};

export function CanvasGenerationPreviewShimmer({
  className,
  label = "生成中",
  showLabel = false
}: CanvasGenerationPreviewShimmerProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100",
        className
      )}
    >
      <div className="absolute inset-0 bg-[linear-gradient(110deg,transparent_0%,rgba(255,255,255,0.72)_42%,transparent_78%)] animate-[image2-shimmer_1.5s_ease-in-out_infinite]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.8),transparent_26%),radial-gradient(circle_at_72%_68%,rgba(228,228,231,0.9),transparent_30%)] blur-xl" />
      {showLabel ? (
        <div className="absolute bottom-2 left-2 rounded-md bg-white/70 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-zinc-500">
          {label}
        </div>
      ) : null}
    </div>
  );
}
