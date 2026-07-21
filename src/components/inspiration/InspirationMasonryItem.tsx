import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { InspirationMediaPreview } from "@/components/inspiration/InspirationMediaPreview";
import { cn } from "@/lib/utils/cn";
import type { InspirationAsset } from "@/features/inspiration/types";

type InspirationMasonryItemProps = {
  asset: InspirationAsset;
  selected: boolean;
  onSelect: (assetId: string) => void;
  onDelete: (assetId: string) => void;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};

type MenuPosition = {
  x: number;
  y: number;
};

export function InspirationMasonryItem({
  asset,
  selected,
  onSelect,
  onDelete,
  onDragStartAsset,
  onDragEndAsset
}: InspirationMasonryItemProps) {
  const aspectRatio =
    asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1;
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const deletingRef = useRef(false);
  const dragStartedRef = useRef(false);
  const ignoreClickUntilRef = useRef(0);

  function handleContextMenu(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    setMenuPosition({
      x: Math.min(Math.max(8, event.clientX), window.innerWidth - 140),
      y: Math.min(Math.max(8, event.clientY), window.innerHeight - 52)
    });
  }

  function handleDelete() {
    if (deletingRef.current) {
      return;
    }

    deletingRef.current = true;
    setMenuPosition(null);
    onDelete(asset.id);
  }

  function handleClick() {
    if (Date.now() < ignoreClickUntilRef.current) {
      return;
    }

    onSelect(asset.id);
  }

  function handleDragStart(event: React.DragEvent<HTMLButtonElement>) {
    dragStartedRef.current = true;
    setMenuPosition(null);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-image2-asset-id", asset.id);
    event.dataTransfer.setData("text/plain", asset.id);
    onDragStartAsset?.(asset.id);
  }

  function handleDragEnd() {
    if (dragStartedRef.current) {
      ignoreClickUntilRef.current = Date.now() + 250;
    }

    dragStartedRef.current = false;
    onDragEndAsset?.();
  }

  return (
    <div className="relative" data-inspiration-asset-id={asset.id}>
      <button
        type="button"
        className={cn(
          "block w-full break-inside-avoid overflow-hidden rounded-2xl bg-zinc-200 text-left transition",
          "hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950",
          selected ? "ring-2 ring-zinc-950 ring-offset-2" : undefined
        )}
        style={{ aspectRatio }}
        draggable
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        title={asset.title}
      >
        <div
          className="relative flex h-full w-full items-center justify-center"
          style={{
            background: `linear-gradient(135deg, ${asset.dominantColors[0]}, ${asset.dominantColors[1] ?? "#e5e7eb"})`
          }}
        >
          <InspirationMediaPreview asset={asset} mode="card" />
          <div className="absolute inset-0 bg-black/0 transition-colors hover:bg-black/5" />
          <div className="absolute bottom-3 left-3 right-3 truncate rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-zinc-700 opacity-0 shadow-sm transition-opacity hover:opacity-100">
            {asset.title}
          </div>
        </div>
      </button>

      {menuPosition ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="关闭右键菜单"
            onClick={() => setMenuPosition(null)}
          />
          <div
            className="fixed z-50 w-32 rounded-xl border border-zinc-200 bg-white p-1 shadow-[0_16px_50px_rgba(15,23,42,0.16)]"
            style={{
              left: menuPosition.x,
              top: menuPosition.y
            }}
            role="menu"
            onMouseDown={(event) => {
              event.preventDefault();
              handleDelete();
            }}
          >
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-delete-asset-id={asset.id}
              onClick={handleDelete}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleDelete();
                }
              }}
              role="menuitem"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              删除
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
