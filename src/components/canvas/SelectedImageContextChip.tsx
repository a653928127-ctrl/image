import { FigmaXIcon } from "@/components/icons/figma";

type SelectedImageContextChipProps = {
  imageUrl: string;
  title?: string;
  onClear: () => void;
};

export type SelectedImageContextChipImage = {
  id: string;
  imageUrl: string;
  title?: string;
};

export function SelectedImageContextChip({
  imageUrl,
  title,
  onClear
}: SelectedImageContextChipProps) {
  return (
    <div className="mb-3 flex justify-start">
      <div className="relative h-20 w-20 overflow-visible">
        <img
          src={imageUrl}
          alt={title ? `选中图片：${title}` : "选中图片"}
          className="h-full w-full rounded-xl border border-zinc-200 object-cover"
          draggable={false}
        />
        <button
          type="button"
          aria-label="取消选择图片"
          className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-white shadow-sm hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
          onClick={onClear}
        >
          <FigmaXIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function SelectedImagesContextChip({
  images,
  onClear
}: {
  images: SelectedImageContextChipImage[];
  onClear: () => void;
}) {
  if (images.length === 0) {
    return null;
  }

  return (
    <div className="mb-3 flex justify-start">
      <div className="relative max-w-full rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm">
        <div className="flex max-w-full gap-2 overflow-x-auto pr-8">
          {images.map((image, index) => (
            <img
              key={image.id}
              src={image.imageUrl}
              alt={
                image.title
                  ? `选中图片 ${index + 1}：${image.title}`
                  : `选中图片 ${index + 1}`
              }
              className="h-20 w-20 shrink-0 rounded-xl border border-zinc-200 object-cover"
              draggable={false}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="取消选择图片"
          className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-white shadow-sm hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
          onClick={onClear}
        >
          <FigmaXIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
