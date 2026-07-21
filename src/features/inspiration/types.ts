export type Asset = {
  id: string;
  kind: "generated_image" | "reference_image" | "inspiration" | "canvas_export";
  filePath: string;
  thumbnailPath?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  width?: number;
  height?: number;
  hash?: string;
  tags: string[];
  categoryId?: string;
  aiGenerated: boolean;
  metadata: Record<string, unknown>;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type InspirationCapture = {
  id: string;
  title: string;
  source: string;
  category: string;
  capturedAtLabel: string;
  swatch: string;
  status: "saved" | "review_pending" | "blocked";
};

export type InspirationFolder = {
  id: string;
  name: string;
  system: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InspirationFolderId = string;

export type InspirationAssetStatus = "active" | "trashed";

export type Image2CaptureSource = "browser-extension";

export type CapturedPageInfo = {
  url: string;
  title: string;
  origin: string;
  referrer?: string;
  language?: string;
};

export type CapturedImageInfo = {
  mediaType?: "image" | "video";
  url: string;
  originalSrc?: string;
  currentSrc?: string;
  srcset?: string;
  alt?: string;
  title?: string;
  fileName?: string;
  mimeType?: string;
  byteSize?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  renderedWidth?: number;
  renderedHeight?: number;
  dataUrl?: string;
  sha256?: string;
  candidateUrls?: string[];
  renderedRect?: CapturedImageRect;
  captureFallback?: "original-bytes" | "visible-region";
};

export type CapturedImageRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio: number;
};

export type CapturedDomContext = {
  elementTagName: string;
  elementClasses: string[];
  elementId?: string;
  ariaLabel?: string;
  nearestLinkUrl?: string;
  nearestFigcaption?: string;
  surroundingText?: string;
  selectedText?: string;
  metaDescription?: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  openGraphImage?: string;
};

export type CaptureUserAction =
  | {
      modifier: "meta" | "alt";
      mouseButton: "right";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "none";
      mouseButton: "drag";
      clientX: number;
      clientY: number;
    }
  | {
      modifier: "double-meta";
      mouseButton: "screenshot";
      clientX: number;
      clientY: number;
      rect: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
    };

export type Image2CaptureRequest = {
  requestId: string;
  source: Image2CaptureSource;
  capturedAt: string;
  extensionVersion: string;
  page: CapturedPageInfo;
  image: CapturedImageInfo;
  domContext: CapturedDomContext;
  userAction: CaptureUserAction;
};

export type InspirationTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  color?: string;
};

export type InspirationManagedTag = {
  id: string;
  label: string;
  source: "ai" | "user";
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
};

export type InspirationVisualObject = {
  label: string;
  confidence: number;
};

export type InspirationVisualSearchMetadata = {
  caption: string;
  objects: InspirationVisualObject[];
  sceneLabels: string[];
  ocrText: string;
  semanticKeywords: string[];
  embedding?: number[];
  indexedAt?: string;
  indexVersion: number;
};

export type InspirationAsset = {
  id: string;
  mediaType?: "image" | "video";
  title: string;
  imageUrl: string;
  thumbnailUrl?: string;
  filePath?: string;
  thumbnailPath?: string;
  sourceUrl: string;
  sourceTitle?: string;
  sourceSite?: string;
  sourceType?: "browser-extension" | "local-upload" | "clipboard" | "generated";
  sourcePageTitle?: string;
  sourceOrigin?: string;
  originalImageUrl?: string;
  capturedMetadata?: Image2CaptureRequest;
  width: number;
  height: number;
  dominantColors: string[];
  tags: InspirationTag[];
  folderId: InspirationFolderId;
  previousFolderId?: InspirationFolderId | null;
  status: InspirationAssetStatus;
  aiPromptTitle: string;
  aiPrompt: string;
  aiPromptKeywords: string[];
  visualSearch?: InspirationVisualSearchMetadata;
  embeddingStatus: "none" | "pending" | "ready" | "failed";
  moderationStatus: "not_required" | "pending" | "passed" | "warned" | "blocked";
  capturedAt: string;
  updatedAt: string;
  deletedAt?: string;
};

export type InspirationSortMode =
  | "created_desc"
  | "created_asc"
  | "tag_count_desc"
  | "tag_name_asc"
  | "color_match";

export type InspirationSearchMode = "text" | "ai_text" | "image";

export type InspirationFilters = {
  query: string;
  searchMode: InspirationSearchMode;
  selectedColor?: string;
  selectedTagIds: string[];
  activeFolderId: InspirationFolderId;
  sortMode: InspirationSortMode;
  capturedAfter?: string;
  capturedBefore?: string;
};

export type InspirationZoomValue = number;

export type InspirationSearchResult = {
  assetId: string;
  score: number;
  reason: "embedding" | "vision_label" | "ocr" | "metadata" | "tag";
};
