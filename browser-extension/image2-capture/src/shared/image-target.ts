import type {
  CapturedDomContext,
  CapturedImageInfo,
  CapturedPageInfo
} from "./capture-types";

const BACKGROUND_LOOKUP_DEPTH = 6;
const ANCESTOR_IMAGE_LOOKUP_DEPTH = 8;
const MAX_DESCENDANT_IMAGES_PER_LAYER = 48;
const POINT_PADDING_PX = 18;
const NEAR_POINT_PADDING_PX = 96;
const MIN_CAPTURE_SIZE_PX = 24;
const TEXT_LIMIT = 360;
const LAZY_SOURCE_ATTRIBUTES = [
  "data-src",
  "data-original",
  "data-lazy-src",
  "data-image",
  "data-image-url",
  "data-pin-media",
  "data-original-src",
  "data-actualsrc",
  "data-full-src",
  "data-orig-src",
  "data-high-res-src"
] as const;

export type CapturedImageTarget = {
  image: CapturedImageInfo;
  domContext: CapturedDomContext;
};

type CapturedImageLookup = {
  eventTarget: EventTarget | null;
  clientX: number;
  clientY: number;
};

type ImageCandidate = {
  element: Element;
  kind: "image" | "background" | "video";
  score: number;
};

export function findCapturedImageTarget(
  lookup: CapturedImageLookup
): CapturedImageTarget | null {
  const targetElement = getElementFromTarget(lookup.eventTarget);
  if (!targetElement) {
    return null;
  }

  const candidate = findBestImageCandidate(
    targetElement,
    lookup.clientX,
    lookup.clientY
  );
  if (!candidate) {
    return null;
  }

  const image = getCandidateMediaInfo(candidate);

  if (!image.url) {
    return null;
  }

  return {
    image,
    domContext: getDomContext(candidate.element)
  };
}

export function getCapturedPageInfo(): CapturedPageInfo {
  return {
    url: window.location.href,
    title: document.title,
    origin: window.location.origin,
    referrer: document.referrer || undefined,
    language: document.documentElement.lang || undefined
  };
}

function getElementFromTarget(target: EventTarget | null) {
  if (target instanceof Element) {
    return target;
  }

  return null;
}

function findBestImageCandidate(
  targetElement: Element,
  clientX: number,
  clientY: number
) {
  const candidates = new Map<Element, ImageCandidate>();

  for (const element of getPointStack(clientX, clientY)) {
    collectElementCandidates(element, clientX, clientY, candidates, 120);
  }

  let element: Element | null = targetElement;
  let depth = 0;
  while (
    element &&
    element !== document.documentElement &&
    depth < ANCESTOR_IMAGE_LOOKUP_DEPTH
  ) {
    collectElementCandidates(
      element,
      clientX,
      clientY,
      candidates,
      Math.max(0, 90 - depth * 8)
    );
    element = element.parentElement;
    depth += 1;
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score)[0];
}

function collectElementCandidates(
  element: Element,
  clientX: number,
  clientY: number,
  candidates: Map<Element, ImageCandidate>,
  sourceScore: number
) {
  const directImage = getNearestImageElement(element);
  if (directImage) {
    addImageCandidate(directImage, clientX, clientY, sourceScore, candidates);
  }

  const directVideo = getNearestVideoElement(element);
  if (directVideo) {
    addVideoCandidate(directVideo, clientX, clientY, sourceScore + 18, candidates);
  }

  const backgroundTarget = findBackgroundImageElement(element);
  if (backgroundTarget) {
    addBackgroundCandidate(
      backgroundTarget,
      clientX,
      clientY,
      sourceScore - 10,
      candidates
    );
  }

  if (isBroadPageContainer(element)) {
    return;
  }

  const descendantImages = Array.from(
    element.querySelectorAll<HTMLImageElement>("img")
  ).slice(0, MAX_DESCENDANT_IMAGES_PER_LAYER);
  for (const image of descendantImages) {
    const rect = image.getBoundingClientRect();
    if (!isVisibleImageRect(rect)) {
      continue;
    }

    if (
      isPointInsideRect(rect, clientX, clientY, NEAR_POINT_PADDING_PX) ||
      isLargestVisualChild(element, image)
    ) {
      addImageCandidate(image, clientX, clientY, sourceScore - 14, candidates);
    }
  }

  const descendantVideos = Array.from(
    element.querySelectorAll<HTMLVideoElement>("video")
  ).slice(0, MAX_DESCENDANT_IMAGES_PER_LAYER);
  for (const video of descendantVideos) {
    const rect = video.getBoundingClientRect();
    if (!isVisibleImageRect(rect)) {
      continue;
    }

    if (
      isPointInsideRect(rect, clientX, clientY, NEAR_POINT_PADDING_PX) ||
      isLargestVisualMediaChild(element, video)
    ) {
      addVideoCandidate(video, clientX, clientY, sourceScore + 4, candidates);
    }
  }
}

function addImageCandidate(
  image: HTMLImageElement,
  clientX: number,
  clientY: number,
  sourceScore: number,
  candidates: Map<Element, ImageCandidate>
) {
  const rect = image.getBoundingClientRect();
  if (!isVisibleImageRect(rect)) {
    return;
  }

  const url = getImageElementUrl(image);
  if (!url) {
    return;
  }

  addCandidate(image, {
    element: image,
    kind: "image",
    score: sourceScore + getPointScore(rect, clientX, clientY)
  }, candidates);
}

function addBackgroundCandidate(
  element: Element,
  clientX: number,
  clientY: number,
  sourceScore: number,
  candidates: Map<Element, ImageCandidate>
) {
  const rect = element.getBoundingClientRect();
  if (!isVisibleImageRect(rect)) {
    return;
  }

  if (!isPointInsideRect(rect, clientX, clientY, NEAR_POINT_PADDING_PX)) {
    return;
  }

  addCandidate(element, {
    element,
    kind: "background",
    score: sourceScore + getPointScore(rect, clientX, clientY) - 20
  }, candidates);
}

function addVideoCandidate(
  video: HTMLVideoElement,
  clientX: number,
  clientY: number,
  sourceScore: number,
  candidates: Map<Element, ImageCandidate>
) {
  const rect = video.getBoundingClientRect();
  if (!isVisibleImageRect(rect)) {
    return;
  }

  const url = getVideoElementUrl(video);
  if (!url) {
    return;
  }

  addCandidate(video, {
    element: video,
    kind: "video",
    score: sourceScore + getPointScore(rect, clientX, clientY) + 24
  }, candidates);
}

function addCandidate(
  key: Element,
  candidate: ImageCandidate,
  candidates: Map<Element, ImageCandidate>
) {
  const existing = candidates.get(key);
  if (!existing || candidate.score > existing.score) {
    candidates.set(key, candidate);
  }
}

function getPointStack(clientX: number, clientY: number) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return [];
  }

  return document.elementsFromPoint(clientX, clientY);
}

function getNearestImageElement(element: Element) {
  if (element instanceof HTMLImageElement) {
    return element;
  }

  const closestImage = element.closest("img");
  return closestImage instanceof HTMLImageElement ? closestImage : null;
}

function getNearestVideoElement(element: Element) {
  if (element instanceof HTMLVideoElement) {
    return element;
  }

  const closestVideo = element.closest("video");
  return closestVideo instanceof HTMLVideoElement ? closestVideo : null;
}

function getPointScore(rect: DOMRect, clientX: number, clientY: number) {
  if (isPointInsideRect(rect, clientX, clientY, POINT_PADDING_PX)) {
    return 1_000 + Math.min(rect.width * rect.height, 120_000) / 10_000;
  }

  if (isPointInsideRect(rect, clientX, clientY, NEAR_POINT_PADDING_PX)) {
    return 620 - getDistanceToRect(rect, clientX, clientY);
  }

  return 120 - getDistanceToRect(rect, clientX, clientY) / 4;
}

function getDistanceToRect(rect: DOMRect, clientX: number, clientY: number) {
  const dx =
    clientX < rect.left
      ? rect.left - clientX
      : clientX > rect.right
        ? clientX - rect.right
        : 0;
  const dy =
    clientY < rect.top
      ? rect.top - clientY
      : clientY > rect.bottom
        ? clientY - rect.bottom
        : 0;
  return Math.hypot(dx, dy);
}

function isPointInsideRect(
  rect: DOMRect,
  clientX: number,
  clientY: number,
  padding = 0
) {
  return (
    clientX >= rect.left - padding &&
    clientX <= rect.right + padding &&
    clientY >= rect.top - padding &&
    clientY <= rect.bottom + padding
  );
}

function isVisibleImageRect(rect: DOMRect) {
  return rect.width >= MIN_CAPTURE_SIZE_PX && rect.height >= MIN_CAPTURE_SIZE_PX;
}

function isBroadPageContainer(element: Element) {
  if (element === document.body) {
    return true;
  }

  const rect = element.getBoundingClientRect();
  return rect.width > window.innerWidth * 0.82 && rect.height > window.innerHeight * 0.82;
}

function isLargestVisualChild(container: Element, image: HTMLImageElement) {
  return isLargestVisualMediaChild(container, image);
}

function isLargestVisualMediaChild(
  container: Element,
  media: HTMLImageElement | HTMLVideoElement
) {
  const containerRect = container.getBoundingClientRect();
  const mediaRect = media.getBoundingClientRect();
  if (!isVisibleImageRect(containerRect) || !isVisibleImageRect(mediaRect)) {
    return false;
  }

  const imageArea = mediaRect.width * mediaRect.height;
  const containerArea = containerRect.width * containerRect.height;
  return imageArea / containerArea > 0.28;
}

function getCandidateMediaInfo(candidate: ImageCandidate): CapturedImageInfo {
  if (candidate.kind === "image" && candidate.element instanceof HTMLImageElement) {
    return getImageElementInfo(candidate.element);
  }

  if (candidate.kind === "video" && candidate.element instanceof HTMLVideoElement) {
    return getVideoElementInfo(candidate.element);
  }

  return getBackgroundImageInfo(candidate.element);
}

function getImageElementInfo(image: HTMLImageElement): CapturedImageInfo {
  const rect = image.getBoundingClientRect();
  const candidateUrls = getImageCandidateUrls(image);
  const url = pickFirstNonEmpty(candidateUrls) ?? "";

  return {
    mediaType: "image",
    url: normalizeImageUrl(url),
    originalSrc: image.getAttribute("src") ?? undefined,
    currentSrc: image.currentSrc || undefined,
    srcset: image.getAttribute("srcset") ?? undefined,
    alt: image.alt || undefined,
    title: image.title || undefined,
    fileName: getFileNameFromUrl(url),
    mimeType: getMimeTypeFromUrl(url),
    naturalWidth: image.naturalWidth || undefined,
    naturalHeight: image.naturalHeight || undefined,
    renderedWidth: Math.round(rect.width),
    renderedHeight: Math.round(rect.height),
    candidateUrls,
    renderedRect: getRenderedRect(rect)
  };
}

function getImageElementUrl(image: HTMLImageElement) {
  return pickFirstNonEmpty(getImageCandidateUrls(image));
}

function getImageCandidateUrls(image: HTMLImageElement) {
  const pictureSources = Array.from(
    image.closest("picture")?.querySelectorAll("source[srcset]") ?? []
  ).flatMap((source) => getSrcsetCandidates(source.getAttribute("srcset")));
  const openGraphImage = getMetaContent("og:image");

  return uniqueUrls(
    [
      image.currentSrc,
      image.src,
      ...getSrcsetCandidates(image.getAttribute("srcset")),
      ...pictureSources,
      ...LAZY_SOURCE_ATTRIBUTES.map((attribute) => image.getAttribute(attribute)),
      openGraphImage
    ]
      .filter(Boolean)
      .map((value) => normalizeImageUrl(value!))
  );
}

function getVideoElementInfo(video: HTMLVideoElement): CapturedImageInfo {
  const rect = video.getBoundingClientRect();
  const candidateUrls = getVideoCandidateUrls(video);
  const url = pickFirstNonEmpty(candidateUrls) ?? "";

  return {
    mediaType: "video",
    url: normalizeImageUrl(url),
    originalSrc: video.getAttribute("src") ?? undefined,
    currentSrc: video.currentSrc || undefined,
    srcset: undefined,
    alt: video.getAttribute("aria-label") ?? video.title ?? undefined,
    title: video.title || video.getAttribute("aria-label") || undefined,
    fileName: getFileNameFromUrl(url),
    mimeType: getMimeTypeFromUrl(url) ?? getVideoMimeTypeFromSources(video),
    naturalWidth: video.videoWidth || Math.round(rect.width) || undefined,
    naturalHeight: video.videoHeight || Math.round(rect.height) || undefined,
    renderedWidth: Math.round(rect.width),
    renderedHeight: Math.round(rect.height),
    candidateUrls,
    renderedRect: getRenderedRect(rect)
  };
}

function getVideoElementUrl(video: HTMLVideoElement) {
  return pickFirstNonEmpty(getVideoCandidateUrls(video));
}

function getVideoCandidateUrls(video: HTMLVideoElement) {
  const sourceUrls = Array.from(video.querySelectorAll<HTMLSourceElement>("source[src]"))
    .map((source) => source.src || source.getAttribute("src"));

  return uniqueUrls(
    [
      video.currentSrc,
      video.src,
      video.poster,
      ...sourceUrls,
      ...LAZY_SOURCE_ATTRIBUTES.map((attribute) => video.getAttribute(attribute))
    ]
      .filter(Boolean)
      .filter((value) => !value!.startsWith("blob:"))
      .map((value) => normalizeImageUrl(value!))
      .filter(isLikelyVideoUrl)
  );
}

function getVideoMimeTypeFromSources(video: HTMLVideoElement) {
  const sourceType = Array.from(video.querySelectorAll<HTMLSourceElement>("source[type]"))
    .map((source) => source.type)
    .find((type) => type.startsWith("video/"));
  return sourceType || undefined;
}

function getRenderedRect(rect: DOMRect) {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    devicePixelRatio: window.devicePixelRatio || 1
  };
}

function getBackgroundImageInfo(element: Element): CapturedImageInfo {
  const rect = element.getBoundingClientRect();
  const candidateUrls = extractBackgroundImageUrls(
    getComputedStyle(element).backgroundImage
  );
  const url = pickFirstNonEmpty(candidateUrls);
  return {
    mediaType: "image",
    url: normalizeImageUrl(url ?? ""),
    originalSrc: url ?? undefined,
    fileName: getFileNameFromUrl(url),
    mimeType: getMimeTypeFromUrl(url),
    renderedWidth: Math.round(rect.width),
    renderedHeight: Math.round(rect.height),
    candidateUrls,
    renderedRect: getRenderedRect(rect)
  };
}

function findBackgroundImageElement(startElement: Element) {
  let element: Element | null = startElement;
  let depth = 0;

  while (element && depth < BACKGROUND_LOOKUP_DEPTH) {
    const backgroundUrl = extractBackgroundImageUrls(
      getComputedStyle(element).backgroundImage
    )[0];
    if (backgroundUrl) {
      return element;
    }

    element = element.parentElement;
    depth += 1;
  }

  return null;
}

function extractBackgroundImageUrls(backgroundImage: string) {
  if (!backgroundImage || backgroundImage === "none") {
    return [];
  }

  const urls: string[] = [];
  for (const match of backgroundImage.matchAll(/url\\((['"]?)(.*?)\\1\\)/g)) {
    if (match[2]) {
      urls.push(normalizeImageUrl(match[2]));
    }
  }

  return uniqueUrls(urls);
}

function getDomContext(element: Element): CapturedDomContext {
  const nearestLink = element.closest("a[href]");
  const figure = element.closest("figure");
  const figcaption = figure?.querySelector("figcaption");
  const surroundingText = collectSurroundingText(element);

  return {
    elementTagName: element.tagName.toLowerCase(),
    elementClasses: Array.from(element.classList).slice(0, 12),
    elementId: element.id || undefined,
    ariaLabel: element.getAttribute("aria-label") ?? undefined,
    nearestLinkUrl:
      nearestLink instanceof HTMLAnchorElement ? nearestLink.href : undefined,
    nearestFigcaption: cleanText(figcaption?.textContent),
    surroundingText,
    selectedText: cleanText(window.getSelection()?.toString()),
    metaDescription: getMetaContent("description"),
    openGraphTitle: getMetaContent("og:title"),
    openGraphDescription: getMetaContent("og:description"),
    openGraphImage: getMetaContent("og:image")
  };
}

function collectSurroundingText(element: Element) {
  const chunks = [
    element.getAttribute("alt"),
    element.getAttribute("title"),
    element.getAttribute("aria-label"),
    element.closest("a")?.textContent,
    element.parentElement?.textContent,
    element.parentElement?.parentElement?.textContent
  ];

  return cleanText(chunks.filter(Boolean).join(" "));
}

function cleanText(value: string | null | undefined) {
  const normalized = value?.replace(/\\s+/g, " ").trim();
  if (!normalized) {
    return undefined;
  }

  return normalized.slice(0, TEXT_LIMIT);
}

function getMetaContent(name: string) {
  const selector =
    name.startsWith("og:")
      ? `meta[property="${CSS.escape(name)}"]`
      : `meta[name="${CSS.escape(name)}"]`;
  return cleanText(document.querySelector(selector)?.getAttribute("content"));
}

function pickFirstNonEmpty(values: Array<string | null | undefined>) {
  return values.find((value) => value && value.trim().length > 0);
}

function getSrcsetCandidates(srcset: string | null) {
  if (!srcset) {
    return [];
  }

  return srcset
    .split(",")
    .map(parseSrcsetCandidate)
    .filter((candidate): candidate is { url: string; weight: number } => Boolean(candidate))
    .sort((a, b) => b.weight - a.weight)
    .map((candidate) => normalizeImageUrl(candidate.url));
}

function parseSrcsetCandidate(candidate: string) {
  const [url, descriptor] = candidate.trim().split(/\s+/);
  if (!url) {
    return null;
  }

  if (!descriptor) {
    return { url, weight: 1 };
  }

  if (descriptor.endsWith("w")) {
    return { url, weight: Number.parseFloat(descriptor) || 1 };
  }

  if (descriptor.endsWith("x")) {
    return { url, weight: (Number.parseFloat(descriptor) || 1) * 10_000 };
  }

  return { url, weight: 1 };
}

function uniqueUrls(urls: string[]) {
  return Array.from(new Set(urls.filter(Boolean)));
}

function normalizeImageUrl(url: string) {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
}

function getFileNameFromUrl(url: string | null | undefined) {
  if (!url || url.startsWith("data:")) {
    return undefined;
  }

  try {
    const parsed = new URL(url, window.location.href);
    const fileName = parsed.pathname.split("/").filter(Boolean).at(-1);
    return fileName || undefined;
  } catch {
    return undefined;
  }
}

function getMimeTypeFromUrl(url: string | null | undefined) {
  if (!url) {
    return undefined;
  }

  if (url.startsWith("data:")) {
    return /^data:([^;,]+)/.exec(url)?.[1];
  }

  const lowerUrl = url.toLowerCase();
  if (lowerUrl.endsWith(".jpg") || lowerUrl.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  if (lowerUrl.endsWith(".png")) {
    return "image/png";
  }
  if (lowerUrl.endsWith(".webp")) {
    return "image/webp";
  }
  if (lowerUrl.endsWith(".gif")) {
    return "image/gif";
  }
  if (lowerUrl.endsWith(".avif")) {
    return "image/avif";
  }
  if (lowerUrl.endsWith(".mp4") || lowerUrl.endsWith(".m4v")) {
    return "video/mp4";
  }
  if (lowerUrl.endsWith(".webm")) {
    return "video/webm";
  }
  if (lowerUrl.endsWith(".mov")) {
    return "video/quicktime";
  }
  if (lowerUrl.endsWith(".ogv") || lowerUrl.endsWith(".ogg")) {
    return "video/ogg";
  }

  return undefined;
}

function isLikelyVideoUrl(url: string) {
  const mimeType = getMimeTypeFromUrl(url);
  if (mimeType?.startsWith("video/")) {
    return true;
  }

  try {
    const parsed = new URL(url, window.location.href);
    return /(^|[/?&=._-])(mp4|webm|mov|m4v|ogv)([/?&=._-]|$)/i.test(parsed.href);
  } catch {
    return false;
  }
}
