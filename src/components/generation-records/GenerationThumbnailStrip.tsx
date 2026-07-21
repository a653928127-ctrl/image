import type {
  AiGenerationReferenceSnapshot,
  AiGenerationResultSnapshot
} from "@/features/generation/types";

type GenerationThumbnailItem =
  | AiGenerationReferenceSnapshot
  | AiGenerationResultSnapshot;

type GenerationThumbnailStripProps = {
  label: string;
  items: GenerationThumbnailItem[];
};

export function GenerationThumbnailStrip({
  label,
  items
}: GenerationThumbnailStripProps) {
  if (items.length === 0) {
    return (
      <div className="text-xs leading-5 text-zinc-400">
        {label}：暂无
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 text-xs font-medium text-zinc-500">{label}</div>
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
        {items.map((item, index) => (
          <div
            key={`${"assetId" in item ? item.assetId : item.id}-${index}`}
            className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-zinc-100"
          >
            <img
              src={item.imageUrl}
              alt={label}
              className="h-full w-full object-cover"
              draggable={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
