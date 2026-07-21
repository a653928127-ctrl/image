import { CanvasGenerationPreviewShimmer } from "@/components/canvas/CanvasGenerationPreviewShimmer";
import type { CanvasGenerationPreview } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasGenerationPreviewOverlayProps = {
  previews: CanvasGenerationPreview[];
};

export function CanvasGenerationPreviewOverlay({
  previews
}: CanvasGenerationPreviewOverlayProps) {
  if (previews.length === 0) {
    return null;
  }

  return (
    <>
      {previews.map((preview) => (
        <div
          key={preview.recordId}
          className="pointer-events-none absolute z-10"
          style={{
            transform: `translate(${preview.x}px, ${preview.y}px)`,
            width: preview.width,
            height: preview.height
          }}
        >
          <div
            className={cn(
              "h-full w-full overflow-hidden rounded-lg border bg-zinc-100",
              preview.status === "failed"
                ? "border-red-200 bg-red-50"
                : "border-zinc-200"
            )}
          >
            {preview.status === "failed" ? (
              <div className="flex h-full w-full items-center justify-center bg-red-50 px-3 text-center text-[11px] font-medium leading-4 text-red-500">
                {preview.errorMessage ?? "生成失败"}
              </div>
            ) : preview.status === "success" && preview.previewUrl ? (
              <img
                src={preview.previewUrl}
                alt={preview.prompt}
                className="h-full w-full object-cover"
              />
            ) : (
              <CanvasGenerationPreviewShimmer className="h-full w-full" />
            )}
          </div>
        </div>
      ))}
    </>
  );
}
