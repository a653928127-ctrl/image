import type { InspirationAsset } from "@/features/inspiration/types";

export function findDuplicateInspirationAssetIds(assets: InspirationAsset[]) {
  const groups = new Map<string, InspirationAsset[]>();

  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }

    const keys = getDuplicateKeys(asset);
    for (const key of keys) {
      const group = groups.get(key);
      if (group) {
        group.push(asset);
      } else {
        groups.set(key, [asset]);
      }
    }
  }

  const duplicateIds = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }

    for (const asset of group) {
      duplicateIds.add(asset.id);
    }
  }

  return duplicateIds;
}

function getDuplicateKeys(asset: InspirationAsset) {
  const keys = new Set<string>();
  addNormalizedKey(keys, "file", asset.filePath);
  addNormalizedKey(keys, "original", asset.originalImageUrl);
  addNormalizedKey(keys, "image", asset.imageUrl);
  addNormalizedKey(keys, "sha256", asset.capturedMetadata?.image.sha256);

  const byteSize = asset.capturedMetadata?.image.byteSize;
  if (asset.title && asset.width > 0 && asset.height > 0 && byteSize) {
    keys.add(
      [
        "shape",
        asset.title.trim().toLowerCase(),
        String(asset.width),
        String(asset.height),
        String(byteSize)
      ].join(":")
    );
  }

  return keys;
}

function addNormalizedKey(keys: Set<string>, prefix: string, value?: string) {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) {
    return;
  }

  keys.add(`${prefix}:${normalized}`);
}
