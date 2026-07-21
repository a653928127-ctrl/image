import type {
  InspirationAsset,
  InspirationSearchResult
} from "@/features/inspiration/types";

type RankedAsset = {
  asset: InspirationAsset;
  score: number;
  reason: InspirationSearchResult["reason"];
};

type SearchReason = InspirationSearchResult["reason"];

type SearchFields = {
  visualField: string;
  metadataField: string;
  objectField: string;
  ocrField: string;
  combinedField: string;
};

const querySynonyms: Record<string, string[]> = {
  人物: [
    "人物",
    "人像",
    "人",
    "人脸",
    "脸",
    "身体",
    "手",
    "真人",
    "模特",
    "person",
    "people",
    "human",
    "face",
    "portrait",
    "character",
    "hand",
    "body"
  ],
  人像: ["人物", "人像", "portrait", "face", "person", "model", "human"],
  海报: ["海报", "poster", "campaign", "宣传图", "版式", "key visual"],
  黄色海报: [
    "黄色海报",
    "黄色",
    "yellow",
    "orange yellow",
    "poster",
    "yellow poster",
    "campaign",
    "宣传图",
    "版式"
  ],
  网页: ["网页", "网站", "website", "landing page", "web design", "页面"],
  网页设计: [
    "网页设计",
    "网页",
    "网站",
    "website",
    "landing page",
    "web design",
    "web app",
    "页面",
    "dashboard",
    "ui"
  ],
  ui: ["ui", "界面", "app", "dashboard", "mobile screen", "web app", "screen"],
  字体: ["字体", "排版", "typography", "lettering", "type", "text"],
  包装: ["包装", "package", "packaging", "label", "产品包装"],
  建筑: ["建筑", "building", "architecture", "空间", "几何线条"],
  鞋: ["鞋", "shoe", "sneaker", "运动鞋", "footwear"]
};

export function getExpandedSearchTerms(query: string) {
  const normalized = normalizeTerm(query);
  if (!normalized) {
    return new Set<string>();
  }

  const terms = new Set([normalized]);
  for (const [key, values] of Object.entries(querySynonyms)) {
    const normalizedKey = normalizeTerm(key);
    if (normalized.includes(normalizedKey) || normalizedKey.includes(normalized)) {
      for (const value of values) {
        terms.add(normalizeTerm(value));
      }
    }
  }

  for (const part of normalized.split(/\s+/)) {
    if (part) {
      terms.add(part);
    }
  }

  return terms;
}

export function scoreAssetForAiQuery(
  asset: InspirationAsset,
  query: string
): { score: number; reason: SearchReason } {
  const normalizedQuery = normalizeTerm(query);
  const terms = getExpandedSearchTerms(query);
  if (terms.size === 0) {
    return { score: 0, reason: "metadata" as const };
  }

  const visualSearch = asset.visualSearch;
  const objectText = visualSearch?.objects
    .map((object) => object.label)
    .join(" ");
  const fields = buildSearchFields({
    asset,
    objectText,
    visualSearch
  });

  if (!matchesRequiredTermGroups(fields, normalizedQuery)) {
    return { score: 0, reason: "metadata" as const };
  }

  let visualScore = 0;
  let metadataScore = 0;
  let objectScore = 0;
  let ocrScore = 0;

  for (const term of terms) {
    if (!term) {
      continue;
    }

    if (fields.visualField.includes(term)) {
      visualScore += 3;
    }

    if (fields.metadataField.includes(term)) {
      metadataScore += 1;
    }

    if (fields.objectField.includes(term)) {
      objectScore += 4;
    }

    if (fields.ocrField.includes(term)) {
      ocrScore += 2;
    }
  }

  const score = objectScore + visualScore + ocrScore + metadataScore;
  const reason: SearchReason =
    objectScore > 0
      ? "vision_label"
      : ocrScore > 0
        ? "ocr"
        : visualScore > 0
          ? "embedding"
          : "metadata";

  return { score, reason };
}

function buildSearchFields({
  asset,
  objectText,
  visualSearch
}: {
  asset: InspirationAsset;
  objectText?: string;
  visualSearch: InspirationAsset["visualSearch"];
}): SearchFields {
  const visualField = normalizeSearchField([
    visualSearch?.caption,
    visualSearch?.ocrText,
    ...(visualSearch?.sceneLabels ?? []),
    ...(visualSearch?.semanticKeywords ?? []),
    objectText
  ]);
  const metadataField = normalizeSearchField([
    asset.title,
    asset.sourceSite,
    asset.sourceTitle,
    asset.aiPromptTitle,
    ...asset.aiPromptKeywords,
    ...asset.tags.map((tag) => tag.label),
    ...asset.dominantColors
  ]);
  const objectField = normalizeTerm(objectText ?? "");
  const ocrField = normalizeTerm(visualSearch?.ocrText ?? "");

  return {
    visualField,
    metadataField,
    objectField,
    ocrField,
    combinedField: `${visualField} ${metadataField}`
  };
}

export function rankAssetsForAiQuery(
  assets: InspirationAsset[],
  query: string,
  remoteResults: InspirationSearchResult[] = []
) {
  const remoteScoreByAssetId = new Map(
    remoteResults.map((result) => [result.assetId, result])
  );
  const rankedAssets: RankedAsset[] = [];

  for (const asset of assets) {
    const remoteResult = remoteScoreByAssetId.get(asset.id);
    const localScore = scoreAssetForAiQuery(asset, query);
    const remoteWeightedScore = remoteResult ? remoteResult.score * 10 : 0;
    const score = localScore.score + remoteWeightedScore;
    if (score <= 0) {
      continue;
    }

    const reason: SearchReason = remoteResult?.reason ?? localScore.reason;
    rankedAssets.push({
      asset,
      score,
      reason
    });
  }

  return rankedAssets
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      return b.asset.capturedAt.localeCompare(a.asset.capturedAt);
    })
    .map((item) => item.asset);
}

function normalizeSearchField(values: Array<string | undefined>) {
  return normalizeTerm(values.filter(Boolean).join(" "));
}

function matchesRequiredTermGroups(fields: SearchFields, normalizedQuery: string) {
  const requiredGroups = getRequiredTermGroups(normalizedQuery);
  if (requiredGroups.length === 0) {
    return true;
  }

  return requiredGroups.every((group) =>
    group.some((term) => fields.combinedField.includes(term))
  );
}

function getRequiredTermGroups(normalizedQuery: string) {
  const asksForYellowPoster =
    (normalizedQuery.includes("黄色") && normalizedQuery.includes("海报")) ||
    normalizedQuery.includes("yellow poster");

  if (asksForYellowPoster) {
    return [
      ["黄色", "橙黄", "yellow", "orange yellow", "#fef3c7", "#f97316"],
      ["黄色海报", "海报", "海报背景", "poster", "poster background", "campaign"]
    ];
  }

  return [];
}

function normalizeTerm(value: string) {
  return value.trim().toLowerCase();
}
