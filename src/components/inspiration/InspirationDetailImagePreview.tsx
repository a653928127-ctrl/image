import { InspirationMediaPreview } from "@/components/inspiration/InspirationMediaPreview";
import type { InspirationAsset } from "@/features/inspiration/types";

type InspirationDetailImagePreviewProps = {
  asset: InspirationAsset;
  onPlayVideo?: (asset: InspirationAsset) => void;
};

export function InspirationDetailImagePreview({
  asset,
  onPlayVideo
}: InspirationDetailImagePreviewProps) {
  const imageAspectRatio = getImageAspectRatio(asset);

  return (
    <div
      className="w-full overflow-hidden rounded-xl bg-white"
      style={{ aspectRatio: imageAspectRatio }}
    >
      <InspirationMediaPreview
        asset={asset}
        mode="detail"
        generateVideoPoster
        onClickPlay={() => onPlayVideo?.(asset)}
      />
    </div>
  );
}

function getImageAspectRatio(asset: InspirationAsset) {
  if (asset.width > 0 && asset.height > 0) {
    return asset.width / asset.height;
  }

  const metadataWidth = asset.capturedMetadata?.image.naturalWidth;
  const metadataHeight = asset.capturedMetadata?.image.naturalHeight;
  if (
    metadataWidth &&
    metadataHeight &&
    metadataWidth > 0 &&
    metadataHeight > 0
  ) {
    return metadataWidth / metadataHeight;
  }

  return 1;
}
