import type {
  InspirationAsset,
  InspirationFolder,
  InspirationManagedTag
} from "@/features/inspiration/types";

const INSPIRATION_ASSETS_STORAGE_KEY = "image2.inspiration.assets.v1";
const INSPIRATION_FOLDERS_STORAGE_KEY = "image2.inspiration.folders.v1";
const INSPIRATION_TAGS_STORAGE_KEY = "image2.inspiration.tags.v1";
const STORAGE_SCHEMA_VERSION = 1;

type StoredInspirationAssetsEnvelope = {
  schemaVersion: typeof STORAGE_SCHEMA_VERSION;
  assets: InspirationAsset[];
};

type StoredInspirationFoldersEnvelope = {
  schemaVersion: typeof STORAGE_SCHEMA_VERSION;
  folders: InspirationFolder[];
};

type StoredInspirationTagsEnvelope = {
  schemaVersion: typeof STORAGE_SCHEMA_VERSION;
  tags: InspirationManagedTag[];
};

export function loadStoredInspirationAssets(
  fallbackAssets: InspirationAsset[]
) {
  if (!canUseLocalStorage()) {
    return fallbackAssets;
  }

  try {
    const raw = window.localStorage.getItem(INSPIRATION_ASSETS_STORAGE_KEY);
    if (!raw) {
      return fallbackAssets;
    }

    const parsed = JSON.parse(raw) as Partial<StoredInspirationAssetsEnvelope>;
    if (
      parsed.schemaVersion !== STORAGE_SCHEMA_VERSION ||
      !Array.isArray(parsed.assets)
    ) {
      return fallbackAssets;
    }

    return hydrateStoredAssetsWithFallback(
      parsed.assets.filter(isStoredInspirationAsset),
      fallbackAssets
    );
  } catch (error) {
    console.warn("[inspiration-storage] failed to load stored assets", error);
    return fallbackAssets;
  }
}

export function saveStoredInspirationAssets(assets: InspirationAsset[]) {
  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    const envelope: StoredInspirationAssetsEnvelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      assets
    };
    window.localStorage.setItem(
      INSPIRATION_ASSETS_STORAGE_KEY,
      JSON.stringify(envelope)
    );
    return true;
  } catch (error) {
    console.warn("[inspiration-storage] failed to save assets", error);
    return false;
  }
}

export function loadStoredInspirationFolders(
  fallbackFolders: InspirationFolder[]
) {
  if (!canUseLocalStorage()) {
    return fallbackFolders;
  }

  try {
    const raw = window.localStorage.getItem(INSPIRATION_FOLDERS_STORAGE_KEY);
    if (!raw) {
      return fallbackFolders;
    }

    const parsed = JSON.parse(raw) as Partial<StoredInspirationFoldersEnvelope>;
    if (
      parsed.schemaVersion !== STORAGE_SCHEMA_VERSION ||
      !Array.isArray(parsed.folders)
    ) {
      return fallbackFolders;
    }

    return parsed.folders.filter(isStoredInspirationFolder);
  } catch (error) {
    console.warn("[inspiration-storage] failed to load stored folders", error);
    return fallbackFolders;
  }
}

export function saveStoredInspirationFolders(folders: InspirationFolder[]) {
  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    const envelope: StoredInspirationFoldersEnvelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      folders
    };
    window.localStorage.setItem(
      INSPIRATION_FOLDERS_STORAGE_KEY,
      JSON.stringify(envelope)
    );
    return true;
  } catch (error) {
    console.warn("[inspiration-storage] failed to save folders", error);
    return false;
  }
}

export function loadStoredInspirationTags(
  fallbackTags: InspirationManagedTag[]
) {
  if (!canUseLocalStorage()) {
    return fallbackTags;
  }

  try {
    const raw = window.localStorage.getItem(INSPIRATION_TAGS_STORAGE_KEY);
    if (!raw) {
      return fallbackTags;
    }

    const parsed = JSON.parse(raw) as Partial<StoredInspirationTagsEnvelope>;
    if (
      parsed.schemaVersion !== STORAGE_SCHEMA_VERSION ||
      !Array.isArray(parsed.tags)
    ) {
      return fallbackTags;
    }

    return parsed.tags.filter(isStoredInspirationManagedTag);
  } catch (error) {
    console.warn("[inspiration-storage] failed to load stored tags", error);
    return fallbackTags;
  }
}

export function saveStoredInspirationTags(tags: InspirationManagedTag[]) {
  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    const envelope: StoredInspirationTagsEnvelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      tags
    };
    window.localStorage.setItem(
      INSPIRATION_TAGS_STORAGE_KEY,
      JSON.stringify(envelope)
    );
    return true;
  } catch (error) {
    console.warn("[inspiration-storage] failed to save tags", error);
    return false;
  }
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hydrateStoredAssetsWithFallback(
  storedAssets: InspirationAsset[],
  fallbackAssets: InspirationAsset[]
) {
  const fallbackAssetById = new Map(
    fallbackAssets.map((asset) => [asset.id, asset])
  );

  return storedAssets.map((asset) => {
    const fallbackAsset = fallbackAssetById.get(asset.id);
    if (!fallbackAsset) {
      return asset;
    }

    return {
      ...fallbackAsset,
      ...asset,
      visualSearch: asset.visualSearch ?? fallbackAsset.visualSearch,
      embeddingStatus:
        asset.visualSearch || fallbackAsset.visualSearch
          ? asset.embeddingStatus === "none"
            ? "ready"
            : (asset.embeddingStatus ?? fallbackAsset.embeddingStatus)
          : (asset.embeddingStatus ?? fallbackAsset.embeddingStatus)
    };
  });
}

function isStoredInspirationAsset(value: unknown): value is InspirationAsset {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<InspirationAsset>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.imageUrl === "string" &&
    typeof candidate.folderId === "string" &&
    candidate.status !== undefined
  );
}

function isStoredInspirationFolder(value: unknown): value is InspirationFolder {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<InspirationFolder>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.system === "boolean"
  );
}

function isStoredInspirationManagedTag(
  value: unknown
): value is InspirationManagedTag {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<InspirationManagedTag>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.label === "string" &&
    (candidate.source === "ai" || candidate.source === "user") &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string" &&
    (candidate.deletedAt === undefined || typeof candidate.deletedAt === "string")
  );
}
