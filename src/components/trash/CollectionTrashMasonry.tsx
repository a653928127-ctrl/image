import type { InspirationAsset } from "@/features/inspiration/types";
import { CollectionTrashImageCard } from "@/components/trash/CollectionTrashImageCard";

type CollectionTrashMasonryProps = {
  assets: InspirationAsset[];
  onRestore: (assetId: string) => void;
};

export function CollectionTrashMasonry({
  assets,
  onRestore
}: CollectionTrashMasonryProps) {
  return (
    <div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
      {assets.map((asset) => (
        <div key={asset.id} className="mb-4 break-inside-avoid">
          <CollectionTrashImageCard asset={asset} onRestore={onRestore} />
        </div>
      ))}
    </div>
  );
}
