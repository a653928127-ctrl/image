import type {
  InspirationAsset,
  InspirationFilters,
  InspirationFolder,
  InspirationFolderId,
  InspirationManagedTag,
  InspirationSortMode
} from "@/features/inspiration/types";

export const MIN_TILE_WIDTH = 170;
export const MAX_TILE_WIDTH = 320;
export const DEFAULT_TILE_WIDTH = 248;

export const sortModeLabels: Record<InspirationSortMode, string> = {
  created_desc: "最新加入",
  created_asc: "最早加入",
  tag_count_desc: "标签最多",
  tag_name_asc: "标签名称",
  color_match: "颜色匹配"
};

export const defaultInspirationFilters: InspirationFilters = {
  query: "",
  searchMode: "ai_text",
  selectedTagIds: [],
  activeFolderId: "all",
  sortMode: "created_desc"
};

export type AvailableInspirationTag = {
  id: string;
  label: string;
  count: number;
  source: "ai" | "user";
};

export function isColorMatch(
  assetColors: string[],
  selectedColor: string | undefined
) {
  if (!selectedColor) {
    return true;
  }

  return assetColors.some(
    (color) => color.toLowerCase() === selectedColor.toLowerCase()
  );
}

export function getVisibleInspirationAssets(
  assets: InspirationAsset[],
  filters: InspirationFilters,
  deferredQuery: string
) {
  const filtered = getFilteredInspirationAssets(assets, filters);
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  if (!normalizedQuery) {
    return sortInspirationAssets(filtered, filters.sortMode);
  }

  return sortInspirationAssets(
    filtered.filter((asset) => isLegacyTextMatch(asset, normalizedQuery)),
    filters.sortMode
  );
}

export function getFilteredInspirationAssets(
  assets: InspirationAsset[],
  filters: InspirationFilters
) {
  const selectedTagIds = new Set(filters.selectedTagIds);
  const visible: InspirationAsset[] = [];

  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }

    if (
      filters.activeFolderId !== "all" &&
      asset.folderId !== filters.activeFolderId
    ) {
      continue;
    }

    if (!isColorMatch(asset.dominantColors, filters.selectedColor)) {
      continue;
    }

    if (selectedTagIds.size > 0) {
      const assetTagIds = new Set(asset.tags.map((tag) => tag.id));
      let hasAllTags = true;
      for (const tagId of selectedTagIds) {
        if (!assetTagIds.has(tagId)) {
          hasAllTags = false;
          break;
        }
      }
      if (!hasAllTags) {
        continue;
      }
    }

    if (filters.capturedAfter && asset.capturedAt < filters.capturedAfter) {
      continue;
    }

    if (filters.capturedBefore && asset.capturedAt > filters.capturedBefore) {
      continue;
    }

    visible.push(asset);
  }

  return visible;
}

export function sortInspirationAssets(
  assets: InspirationAsset[],
  sortMode: InspirationSortMode
) {
  return [...assets].sort((a, b) => compareAssets(a, b, sortMode));
}

function isLegacyTextMatch(asset: InspirationAsset, normalizedQuery: string) {
  const searchable = [
    asset.title,
    asset.sourceSite,
    asset.sourceTitle,
    asset.aiPromptTitle,
    asset.aiPrompt,
    ...asset.aiPromptKeywords,
    ...asset.tags.map((tag) => tag.label)
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return searchable.includes(normalizedQuery);
}

function compareAssets(
  a: InspirationAsset,
  b: InspirationAsset,
  sortMode: InspirationSortMode
) {
  if (sortMode === "created_asc") {
    return a.capturedAt.localeCompare(b.capturedAt);
  }

  if (sortMode === "tag_count_desc") {
    return b.tags.length - a.tags.length;
  }

  if (sortMode === "tag_name_asc") {
    const aLabel = a.tags[0]?.label ?? "";
    const bLabel = b.tags[0]?.label ?? "";
    return aLabel.localeCompare(bLabel, "zh-Hans-CN");
  }

  return b.capturedAt.localeCompare(a.capturedAt);
}

export function getAvailableTags(
  assets: InspirationAsset[],
  managedTags: InspirationManagedTag[]
): AvailableInspirationTag[] {
  const tagMap = new Map<string, AvailableInspirationTag>();

  for (const tag of managedTags) {
    if (tag.deletedAt) {
      continue;
    }

    tagMap.set(tag.id, {
      id: tag.id,
      label: tag.label,
      source: tag.source,
      count: 0
    });
  }

  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }

    for (const tag of asset.tags) {
      const existing = tagMap.get(tag.id);
      if (existing) {
        existing.count += 1;
      } else {
        tagMap.set(tag.id, {
          id: tag.id,
          label: tag.label,
          source: tag.source,
          count: 1
        });
      }
    }
  }

  return Array.from(tagMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "zh-Hans-CN")
  );
}

export function deriveManagedTagsFromAssets(
  assets: InspirationAsset[]
): InspirationManagedTag[] {
  const tagById = new Map<string, InspirationManagedTag>();
  const now = new Date().toISOString();

  for (const asset of assets) {
    for (const tag of asset.tags) {
      if (tagById.has(tag.id)) {
        continue;
      }

      tagById.set(tag.id, {
        id: tag.id,
        label: tag.label,
        source: tag.source,
        createdAt: asset.capturedAt || now,
        updatedAt: asset.updatedAt || now
      });
    }
  }

  return Array.from(tagById.values());
}

export function mergeManagedTagsFromAssets(
  currentTags: InspirationManagedTag[],
  assets: InspirationAsset[]
) {
  const tagById = new Map(currentTags.map((tag) => [tag.id, tag]));
  const now = new Date().toISOString();

  for (const asset of assets) {
    for (const tag of asset.tags) {
      if (tagById.has(tag.id)) {
        continue;
      }

      tagById.set(tag.id, {
        id: tag.id,
        label: tag.label,
        source: tag.source,
        createdAt: asset.capturedAt || now,
        updatedAt: asset.updatedAt || now
      });
    }
  }

  return Array.from(tagById.values());
}

export function normalizeTagLabel(label: string) {
  return label.trim().replace(/\s+/g, " ").slice(0, 20);
}

export function createUserTagId(label: string, value: string) {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = value.replace(/\D/g, "").slice(-12) || String(Date.now());
  return `tag-user-${slug || "custom"}-${suffix}`;
}

export function getAvailableColors(assets: InspirationAsset[]) {
  const colors = new Set<string>();
  for (const asset of assets) {
    for (const color of asset.dominantColors) {
      colors.add(color);
    }
  }

  return Array.from(colors).slice(0, 12);
}

export function getFolderCounts(
  assets: InspirationAsset[],
  folders: InspirationFolder[]
) {
  const counts = new Map<string, number>();
  for (const folder of folders) {
    counts.set(folder.id, 0);
  }
  const validFolderIds = new Set(folders.map((folder) => folder.id));

  let allCount = 0;
  for (const asset of assets) {
    if (asset.status === "trashed" || asset.deletedAt) {
      continue;
    }

    allCount += 1;
    if (validFolderIds.has(asset.folderId)) {
      counts.set(asset.folderId, (counts.get(asset.folderId) ?? 0) + 1);
    }
  }

  counts.set("all", allCount);
  return counts;
}

export function getFolderName(
  folders: InspirationFolder[],
  folderId: InspirationFolderId
) {
  return folders.find((folder) => folder.id === folderId)?.name ?? "未分类";
}

export function getInspirationSourceUrl(asset: InspirationAsset) {
  return (
    asset.sourceUrl ||
    asset.capturedMetadata?.page.url ||
    asset.sourceOrigin ||
    ""
  );
}
