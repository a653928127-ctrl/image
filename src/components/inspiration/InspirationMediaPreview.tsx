import { Image, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createVideoPosterFromUrl } from "@/components/inspiration/video-thumbnail";
import type { InspirationAsset } from "@/features/inspiration/types";
import { cn } from "@/lib/utils/cn";

type InspirationMediaPreviewProps = {
  asset: InspirationAsset;
  mode?: "card" | "detail";
  className?: string;
  imageClassName?: string;
  generateVideoPoster?: boolean;
  showVideoBadge?: boolean;
  onClickPlay?: () => void;
};

export function InspirationMediaPreview({
  asset,
  mode = "card",
  className,
  imageClassName,
  generateVideoPoster = mode === "detail",
  showVideoBadge = true,
  onClickPlay
}: InspirationMediaPreviewProps) {
  const [failed, setFailed] = useState(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const isVideo = asset.mediaType === "video";
  const explicitPoster = useMemo(
    () => getVideoPosterSource(asset),
    [asset]
  );
  const imageSource = isVideo
    ? explicitPoster ?? posterUrl
    : asset.thumbnailUrl ?? asset.imageUrl;

  useEffect(() => {
    if (!isVideo || !generateVideoPoster || explicitPoster || posterFailed) {
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    void createVideoPosterFromUrl(asset.imageUrl).then((nextPosterUrl) => {
      if (cancelled) {
        if (nextPosterUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(nextPosterUrl);
        }
        return;
      }

      objectUrl = nextPosterUrl;
      setPosterUrl(nextPosterUrl);
      if (!nextPosterUrl) {
        setPosterFailed(true);
      }
    });

    return () => {
      cancelled = true;
      if (objectUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [asset.imageUrl, explicitPoster, generateVideoPoster, isVideo, posterFailed]);

  if (failed || (!imageSource && isVideo)) {
    return (
      <FallbackPreview
        asset={asset}
        className={className}
        isVideo={isVideo}
        onClickPlay={onClickPlay}
      />
    );
  }

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden",
        className
      )}
    >
      <img
        src={imageSource ?? undefined}
        alt={asset.title}
        className={cn(
          "absolute inset-0 h-full w-full",
          mode === "detail" ? "object-contain" : "object-cover",
          imageClassName
        )}
        loading={mode === "card" ? "lazy" : "eager"}
        decoding="async"
        draggable={false}
        onError={() => {
          if (isVideo && explicitPoster && !posterUrl && !posterFailed) {
            setPosterFailed(true);
            return;
          }

          setFailed(true);
        }}
      />
      {isVideo && showVideoBadge ? (
        <button
          type="button"
          className="absolute left-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white shadow-sm"
          onClick={(event) => {
            event.stopPropagation();
            onClickPlay?.();
          }}
          aria-label="播放视频"
          title="播放视频"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

type FallbackPreviewProps = {
  asset: InspirationAsset;
  className?: string;
  isVideo: boolean;
  onClickPlay?: () => void;
};

function FallbackPreview({
  asset,
  className,
  isVideo,
  onClickPlay
}: FallbackPreviewProps) {
  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center",
        className
      )}
      style={{
        background: `linear-gradient(135deg, ${asset.dominantColors[0] ?? "#f4f4f5"}, ${asset.dominantColors[1] ?? "#d4d4d8"})`
      }}
    >
      {isVideo ? (
        <button
          type="button"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white"
          onClick={(event) => {
            event.stopPropagation();
            onClickPlay?.();
          }}
          aria-label="播放视频"
          title="播放视频"
        >
          <Play className="h-5 w-5 fill-current" aria-hidden="true" />
        </button>
      ) : (
        <Image className="h-7 w-7 text-zinc-500/70" aria-hidden="true" />
      )}
    </div>
  );
}

function getVideoPosterSource(asset: InspirationAsset) {
  const candidates = [asset.thumbnailUrl, asset.thumbnailPath].filter(Boolean);
  return candidates.find((candidate) => candidate !== asset.imageUrl) ?? null;
}
