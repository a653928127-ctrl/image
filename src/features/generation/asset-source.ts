import type { GeneratedImageAsset } from "@/features/generation/types";

export function getSourceImagePathOrUrl(asset: GeneratedImageAsset) {
  return getImageSourcePathOrUrl(asset);
}

export function getImageSourcePathOrUrl(asset: {
  url: string;
  sourcePathOrUrl?: string;
  thumbnailUrl?: string;
}) {
  const candidates = [
    normalizeSourcePathOrUrl(asset.sourcePathOrUrl),
    normalizeSourcePathOrUrl(asset.url),
    normalizeSourcePathOrUrl(asset.thumbnailUrl)
  ].filter(isNonEmptyString);
  const readablePreviewSource = candidates.find(isReadablePreviewSource);

  return readablePreviewSource ?? candidates[0] ?? asset.url;
}

function normalizeSourcePathOrUrl(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? getOriginalPathFromTauriAssetUrl(normalized) ?? normalized : undefined;
}

function isNonEmptyString(value: string | undefined): value is string {
  return Boolean(value);
}

function isReadablePreviewSource(value: string) {
  if (value.startsWith("data:") || value.startsWith("file:")) {
    return true;
  }

  if (value.startsWith("http://") || value.startsWith("https://")) {
    return false;
  }

  if (value.startsWith("blob:")) {
    return false;
  }

  return true;
}

export function getOriginalPathFromTauriAssetUrl(url: string) {
  try {
    const parsed = new URL(url);
    const pathParam = parsed.searchParams.get("path");
    if (pathParam) {
      return safeDecodeUriComponent(pathParam);
    }

    if (parsed.protocol === "asset:" || parsed.hostname === "asset.localhost") {
      return safeDecodeUriComponent(parsed.pathname);
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function safeDecodeUriComponent(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
