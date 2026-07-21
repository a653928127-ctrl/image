import { Download, ExternalLink, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FloatingVideoPlayer } from "@/components/inspiration/FloatingVideoPlayer";
import { InspirationDetailImagePreview } from "@/components/inspiration/InspirationDetailImagePreview";
import { InspirationFolderSelect } from "@/components/inspiration/InspirationFolderSelect";
import { InspirationTagEditor } from "@/components/inspiration/InspirationTagEditor";
import { getInspirationSourceUrl } from "@/components/inspiration/inspiration-utils";
import type {
  InspirationAsset,
  InspirationFolder,
  InspirationFolderId
} from "@/features/inspiration/types";

type InspirationDetailPanelProps = {
  asset: InspirationAsset | null;
  folders: InspirationFolder[];
  added: boolean;
  actionMessage: string;
  onAddTag: (assetId: string, label: string) => void;
  onRemoveTag: (assetId: string, tagId: string) => void;
  onFolderChange: (assetId: string, folderId: InspirationFolderId) => void;
  onOpenSource: (asset: InspirationAsset) => void;
  onAddToGeneration: (asset: InspirationAsset) => void;
  onDownload: (asset: InspirationAsset) => void;
};

export function InspirationDetailPanel({
  asset,
  folders,
  added,
  actionMessage,
  onAddTag,
  onRemoveTag,
  onFolderChange,
  onOpenSource,
  onAddToGeneration,
  onDownload
}: InspirationDetailPanelProps) {
  if (!asset) {
    return null;
  }

  const sourceUrl = getInspirationSourceUrl(asset);

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col bg-[#f7f7f7] p-3 pl-0">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-white bg-white">
      <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-5">
        {asset.mediaType === "video" ? (
          <FloatingVideoPlayer asset={asset}>
            {(openVideo) => (
              <>
                <InspirationDetailImagePreview
                  asset={asset}
                  onPlayVideo={openVideo}
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3 h-10 w-full rounded-xl"
                  onClick={openVideo}
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  小窗播放
                </Button>
              </>
            )}
          </FloatingVideoPlayer>
        ) : (
          <InspirationDetailImagePreview asset={asset} />
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-zinc-50 px-3 py-3">
          <span className="min-w-0 flex-1 truncate text-sm text-zinc-600">
            {sourceUrl || "暂无来源链接"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={() => onOpenSource(asset)}
            aria-label="打开来源链接"
            title="打开来源链接"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="mt-3 rounded-xl bg-zinc-50 p-4 text-sm leading-6 text-zinc-600">
          <div className="mb-2 font-medium text-zinc-950">
            {asset.aiPromptTitle}
          </div>
          <p>{asset.aiPrompt}</p>
        </div>

        <BrowserCaptureDetails asset={asset} />

        <InspirationTagEditor
          tags={asset.tags}
          onAddTag={(label) => onAddTag(asset.id, label)}
          onRemoveTag={(tagId) => onRemoveTag(asset.id, tagId)}
        />

        <InspirationFolderSelect
          folderId={asset.folderId}
          folders={folders}
          onFolderChange={(folderId) => onFolderChange(asset.id, folderId)}
        />

        {actionMessage ? (
          <div className="mt-4 rounded-xl bg-zinc-50 px-3 py-2 text-sm text-zinc-500">
            {actionMessage}
          </div>
        ) : null}
      </div>

      <div className="grid shrink-0 gap-3 border-t border-zinc-100 bg-white p-4">
        <Button
          type="button"
          className="h-11 rounded-xl"
          disabled={asset.moderationStatus === "blocked" || added}
          onClick={() => onAddToGeneration(asset)}
        >
          {added ? "已加入本次生成" : "加入本次生成"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-11 rounded-xl"
          onClick={() => onDownload(asset)}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          下载
        </Button>
      </div>
      </div>
    </aside>
  );
}

type BrowserCaptureDetailsProps = {
  asset: InspirationAsset;
};

function BrowserCaptureDetails({ asset }: BrowserCaptureDetailsProps) {
  const metadata = asset.capturedMetadata;
  const isBrowserCapture = asset.sourceType === "browser-extension" || metadata;
  if (!isBrowserCapture) {
    return null;
  }

  const imageWidth = metadata?.image.naturalWidth ?? asset.width;
  const imageHeight = metadata?.image.naturalHeight ?? asset.height;
  const originalImageUrl = asset.originalImageUrl ?? metadata?.image.url;
  const mediaLabel = asset.mediaType === "video" ? "视频" : "图片";
  const pageTitle = asset.sourcePageTitle ?? metadata?.page.title;
  const sourceOrigin = asset.sourceOrigin ?? metadata?.page.origin;
  const capturedAt = metadata?.capturedAt ?? asset.capturedAt;
  const fallbackLabel =
    metadata?.image.captureFallback === "visible-region"
      ? "可见区域截图"
      : metadata?.image.captureFallback === "original-bytes"
        ? "原图数据"
        : undefined;

  return (
    <div className="mt-3 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-600">
      <div className="mb-3 font-medium text-zinc-950">浏览器采集信息</div>
      <dl className="space-y-3">
        <DetailRow label="页面标题" value={pageTitle} />
        <DetailRow label="来源站点" value={sourceOrigin ?? asset.sourceSite} />
        <DetailRow label="采集时间" value={formatCapturedAt(capturedAt)} />
        <DetailRow label="保存方式" value={fallbackLabel} />
        <DetailRow label={`${mediaLabel}尺寸`} value={`${imageWidth} x ${imageHeight}`} />
        <DetailRow label={`${mediaLabel}地址`} value={originalImageUrl} multiline />
        <DetailRow
          label="周边文本"
          value={
            metadata?.domContext.nearestFigcaption ??
            metadata?.domContext.surroundingText
          }
          multiline
        />
      </dl>
    </div>
  );
}

type DetailRowProps = {
  label: string;
  value?: string;
  multiline?: boolean;
};

function DetailRow({ label, value, multiline = false }: DetailRowProps) {
  if (!value) {
    return null;
  }

  return (
    <div>
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd
        className={
          multiline
            ? "mt-1 break-all leading-5 text-zinc-700"
            : "mt-1 truncate text-zinc-700"
        }
      >
        {value}
      </dd>
    </div>
  );
}

function formatCapturedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}
