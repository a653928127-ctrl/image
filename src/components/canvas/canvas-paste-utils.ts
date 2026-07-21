import type {
  CanvasImageNode,
  CanvasTextNode,
  GeneratedImageAsset
} from "@/features/generation/types";
import { createCanvasNodeId } from "@/components/canvas/canvas-node-utils";

export type CanvasClipboardPayload =
  | {
      kind: "media";
      files: File[];
    }
  | {
      kind: "text";
      text: string;
      truncated: boolean;
    }
  | {
      kind: "empty";
    };

const MAX_CLIPBOARD_TEXT_LENGTH = 4000;
const CLIPBOARD_MEDIA_MAX_WIDTH = 320;
const CLIPBOARD_MEDIA_GAP = 32;
const CLIPBOARD_MEDIA_COLUMNS = 3;
const CLIPBOARD_MEDIA_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
  "bmp",
  "tiff",
  "tif",
  "mp4",
  "webm",
  "mov",
  "m4v",
  "avi",
  "mkv"
]);

export function isEditablePasteTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable ||
    target.closest("[data-radix-dialog-content]") !== null
  );
}

export function extractCanvasClipboardPayload(
  clipboardData: DataTransfer | null
): CanvasClipboardPayload {
  if (!clipboardData) {
    return { kind: "empty" };
  }

  const mediaFiles = extractClipboardMediaFiles(clipboardData);
  if (mediaFiles.length > 0) {
    return {
      kind: "media",
      files: mediaFiles
    };
  }

  const normalizedText = normalizeClipboardText(
    clipboardData.getData("text/plain")
  );
  if (!normalizedText.text) {
    return { kind: "empty" };
  }

  return {
    kind: "text",
    text: normalizedText.text,
    truncated: normalizedText.truncated
  };
}

export function createCanvasTextNodeFromClipboard({
  text,
  x,
  y
}: {
  text: string;
  x: number;
  y: number;
}): CanvasTextNode {
  const size = estimateClipboardTextSize(text);

  return {
    id: createCanvasNodeId("text"),
    type: "text",
    x: Math.round(x),
    y: Math.round(y),
    width: size.width,
    height: size.height,
    text,
    fontSize: 24,
    fontWeight: 500,
    color: "#18181b",
    align: "left"
  };
}

export function createClipboardCanvasNodes({
  assets,
  startX,
  startY
}: {
  assets: GeneratedImageAsset[];
  startX: number;
  startY: number;
}): CanvasImageNode[] {
  const rowHeights: number[] = [];

  return assets.map((asset, index) => {
    const column = index % CLIPBOARD_MEDIA_COLUMNS;
    const row = Math.floor(index / CLIPBOARD_MEDIA_COLUMNS);
    const size = getClipboardMediaNodeSize(asset);
    const previousRowsHeight = rowHeights
      .slice(0, row)
      .reduce((total, height) => total + height + CLIPBOARD_MEDIA_GAP, 0);

    rowHeights[row] = Math.max(rowHeights[row] ?? 0, size.height);

    return {
      id: `node-${asset.id}`,
      type: "image",
      assetId: asset.id,
      name: getClipboardCanvasImageName(asset),
      x: Math.round(startX + column * (CLIPBOARD_MEDIA_MAX_WIDTH + CLIPBOARD_MEDIA_GAP)),
      y: Math.round(startY + previousRowsHeight),
      width: size.width,
      height: size.height
    };
  });
}

function getClipboardCanvasImageName(asset: GeneratedImageAsset) {
  const fallback = asset.mediaType === "video" ? "视频" : "图片";
  const normalized = asset.prompt.split(/[\n\r]/)[0]?.trim();
  if (!normalized) {
    return fallback;
  }

  return normalized.length > 12 ? `${normalized.slice(0, 12)}...` : normalized;
}

export function isClipboardMediaFile(file: File) {
  if (file.type.startsWith("image/") || file.type.startsWith("video/")) {
    return true;
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  return extension ? CLIPBOARD_MEDIA_EXTENSIONS.has(extension) : false;
}

function extractClipboardMediaFiles(clipboardData: DataTransfer) {
  const files: File[] = [];
  const seen = new Set<string>();

  for (const file of Array.from(clipboardData.files)) {
    appendUniqueMediaFile(files, seen, file);
  }

  for (const item of Array.from(clipboardData.items)) {
    if (item.kind !== "file") {
      continue;
    }

    const file = item.getAsFile();
    if (file) {
      appendUniqueMediaFile(files, seen, file);
    }
  }

  return files;
}

function appendUniqueMediaFile(files: File[], seen: Set<string>, file: File) {
  if (!isClipboardMediaFile(file)) {
    return;
  }

  const key = `${file.name}:${file.type}:${file.size}:${file.lastModified}`;
  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  files.push(file);
}

export function normalizeClipboardText(rawText: string) {
  const text = rawText.trim();
  if (text.length <= MAX_CLIPBOARD_TEXT_LENGTH) {
    return {
      text,
      truncated: false
    };
  }

  return {
    text: text.slice(0, MAX_CLIPBOARD_TEXT_LENGTH),
    truncated: true
  };
}

function estimateClipboardTextSize(text: string) {
  const lines = text.split(/\r\n|\r|\n/);
  const longestLineLength = lines.reduce(
    (maxLength, line) => Math.max(maxLength, line.length),
    0
  );
  const width = clamp(Math.round(longestLineLength * 14 + 32), 180, 420);
  const wrappedLineCount = lines.reduce(
    (count, line) => count + Math.max(1, Math.ceil(line.length / 22)),
    0
  );
  const height = clamp(wrappedLineCount * 32 + 28, 56, 320);

  return {
    width,
    height
  };
}

function getClipboardMediaNodeSize(asset: GeneratedImageAsset) {
  if (asset.mediaType === "video") {
    return {
      width: CLIPBOARD_MEDIA_MAX_WIDTH,
      height: 180
    };
  }

  const safeWidth = Math.max(asset.width, 1);
  const safeHeight = Math.max(asset.height, 1);
  const ratio = safeHeight / safeWidth;
  const width = safeWidth > safeHeight ? CLIPBOARD_MEDIA_MAX_WIDTH : 260;
  const height = Math.round(width * ratio);

  return {
    width,
    height: clamp(height, 120, 420)
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
