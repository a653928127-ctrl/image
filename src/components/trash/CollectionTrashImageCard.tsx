import { Image, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from "@/components/ui/context-menu";
import type { InspirationAsset } from "@/features/inspiration/types";

type CollectionTrashImageCardProps = {
  asset: InspirationAsset;
  onRestore: (assetId: string) => void;
};

export function CollectionTrashImageCard({
  asset,
  onRestore
}: CollectionTrashImageCardProps) {
  const aspectRatio =
    asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1;
  const [mediaFailed, setMediaFailed] = useState(false);

  return (
    <div className="relative">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            className="group block w-full cursor-default overflow-hidden rounded-[18px] bg-zinc-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
            title={asset.title}
            aria-label="打开采集图片操作菜单"
          >
            <div
              className="relative w-full overflow-hidden rounded-[18px]"
              style={{ aspectRatio }}
            >
              {mediaFailed ? (
                <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 text-zinc-400">
                  <Image className="h-6 w-6" aria-hidden="true" />
                </div>
              ) : asset.mediaType === "video" ? (
                <>
                  <video
                    src={asset.imageUrl}
                    className="absolute inset-0 h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                    draggable={false}
                    onError={() => setMediaFailed(true)}
                  />
                  <div className="absolute left-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white shadow-sm">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  </div>
                </>
              ) : (
                <img
                  src={asset.thumbnailUrl ?? asset.imageUrl}
                  alt={asset.title}
                  className="absolute inset-0 h-full w-full object-cover"
                  width={asset.width > 0 ? asset.width : undefined}
                  height={asset.height > 0 ? asset.height : undefined}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={() => setMediaFailed(true)}
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-150 group-hover:bg-black/[0.06]" />
            </div>
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-32">
          <ContextMenuItem
            data-restore-asset-id={asset.id}
            onSelect={() => onRestore(asset.id)}
          >
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
            恢复
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
}
