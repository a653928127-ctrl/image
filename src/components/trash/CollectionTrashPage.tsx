import type { InspirationAsset } from "@/features/inspiration/types";
import { CollectionTrashMasonry } from "@/components/trash/CollectionTrashMasonry";

type CollectionTrashPageProps = {
  assets: InspirationAsset[];
  onRestore: (assetId: string) => void;
};

export function CollectionTrashPage({
  assets,
  onRestore
}: CollectionTrashPageProps) {
  return (
    <div className="scrollbar-subtle h-full overflow-y-auto bg-white px-8 py-7">
      <div className="mx-auto w-full max-w-[1480px]">
        <header className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-[30px] font-semibold tracking-normal text-zinc-950">
            采集回收站
          </h1>
          <div className="rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-500">
            共 {assets.length} 个
          </div>
        </header>

        {assets.length > 0 ? (
          <CollectionTrashMasonry assets={assets} onRestore={onRestore} />
        ) : (
          <div className="flex h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 text-center">
            <h2 className="text-lg font-semibold text-zinc-950">
              采集回收站为空
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              删除的采集素材会暂存在这里。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
