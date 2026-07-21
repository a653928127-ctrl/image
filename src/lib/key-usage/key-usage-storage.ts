import type { KeyUsageEvent, ModelProvider } from "@/features/generation/types";

const KEY_USAGE_CACHE_STORAGE_KEY = "image2.keyUsage.cache.v1";
const KEY_USAGE_CACHE_SCHEMA_VERSION = 1;

type KeyUsageCacheEnvelope = {
  schemaVersion: typeof KEY_USAGE_CACHE_SCHEMA_VERSION;
  providers: ModelProvider[];
  usageEvents: KeyUsageEvent[];
  updatedAt: string;
};

export function loadKeyUsageCache() {
  if (!canUseLocalStorage()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(KEY_USAGE_CACHE_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<KeyUsageCacheEnvelope>;
    if (
      parsed.schemaVersion !== KEY_USAGE_CACHE_SCHEMA_VERSION ||
      !Array.isArray(parsed.providers) ||
      !Array.isArray(parsed.usageEvents)
    ) {
      return null;
    }

    return {
      providers: parsed.providers,
      usageEvents: parsed.usageEvents,
      updatedAt: parsed.updatedAt ?? ""
    };
  } catch (error) {
    console.warn("[key-usage-storage] failed to load cache", error);
    return null;
  }
}

export function saveKeyUsageCache(
  providers: ModelProvider[],
  usageEvents: KeyUsageEvent[]
) {
  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    const envelope: KeyUsageCacheEnvelope = {
      schemaVersion: KEY_USAGE_CACHE_SCHEMA_VERSION,
      providers,
      usageEvents,
      updatedAt: new Date().toISOString()
    };
    window.localStorage.setItem(
      KEY_USAGE_CACHE_STORAGE_KEY,
      JSON.stringify(envelope)
    );
    return true;
  } catch (error) {
    console.warn("[key-usage-storage] failed to save cache", error);
    return false;
  }
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}
