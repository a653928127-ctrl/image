import { Image, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComposerAttachment } from "@/features/generation/types";

type AttachmentStripProps = {
  attachments: ComposerAttachment[];
  onRemove: (id: string) => void;
};

export function AttachmentStrip({
  attachments,
  onRemove
}: AttachmentStripProps) {
  if (attachments.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 flex flex-wrap gap-3">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="group relative h-16 w-16 overflow-hidden rounded-md border border-zinc-200 bg-white"
        >
          <img
            src={attachment.previewUrl}
            alt={attachment.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/15">
            <Image className="h-4 w-4 text-white opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="absolute right-1 top-1 h-5 w-5 rounded-full opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
            onClick={() => onRemove(attachment.id)}
            aria-label={`移除 ${attachment.name}`}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        </div>
      ))}
    </div>
  );
}
