import type { AiGenerationRecord } from "@/features/generation/types";

const AI_GENERATION_RECORDS_STORAGE_KEY = "image2.aiGenerationRecords.v1";

export function loadStoredAiGenerationRecords(
  fallback: AiGenerationRecord[] = []
): AiGenerationRecord[] {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const rawValue = window.localStorage.getItem(
      AI_GENERATION_RECORDS_STORAGE_KEY
    );

    if (!rawValue) {
      return fallback;
    }

    const parsed = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsed)) {
      return fallback;
    }

    return parsed.filter(isAiGenerationRecordLike);
  } catch (error) {
    console.warn("[generation-record-storage] failed to load records", error);
    return fallback;
  }
}

export function saveStoredAiGenerationRecords(records: AiGenerationRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      AI_GENERATION_RECORDS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch (error) {
    console.warn("[generation-record-storage] failed to save records", error);
  }
}

function isAiGenerationRecordLike(
  value: unknown
): value is AiGenerationRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<AiGenerationRecord>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.prompt === "string" &&
    typeof candidate.providerId === "string" &&
    typeof candidate.status === "string" &&
    Array.isArray(candidate.references) &&
    Array.isArray(candidate.results) &&
    Array.isArray(candidate.resultAssetIds) &&
    candidate.aiGenerated === true
  );
}
