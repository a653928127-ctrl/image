import { useEffect, useMemo, useRef, useState } from "react";
import canvasEmptyLightbulbUrl from "@/assets/figma/canvas-empty-lightbulb.png";
import { CanvasGenerationPreviewShimmer } from "@/components/canvas/CanvasGenerationPreviewShimmer";
import { FigmaLoadingIcon } from "@/components/icons/figma";
import type {
  AiGenerationRecord,
  AiGenerationRecordStatus,
  ModelProvider
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CanvasGenerationConversationListProps = {
  records: AiGenerationRecord[];
  providers: ModelProvider[];
};

export function CanvasGenerationConversationList({
  records,
  providers
}: CanvasGenerationConversationListProps) {
  const runningCount = records.filter((record) => record.status === "running").length;
  const [nowTick, setNowTick] = useState(() => Date.now());
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const providersById = useMemo(
    () => new Map(providers.map((provider) => [provider.id, provider])),
    [providers]
  );
  const chronologicalRecords = useMemo(
    () =>
      records
        .map((record, index) => ({ record, index }))
        .sort((left, right) => {
          const leftTime = Date.parse(left.record.startedAt ?? left.record.createdAt);
          const rightTime = Date.parse(right.record.startedAt ?? right.record.createdAt);
          if (leftTime !== rightTime) {
            return leftTime - rightTime;
          }

          return left.index - right.index;
        })
        .map((item) => item.record),
    [records]
  );
  const latestRecordId =
    chronologicalRecords[chronologicalRecords.length - 1]?.id ?? null;

  useEffect(() => {
    if (runningCount === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runningCount]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [latestRecordId]);

  if (chronologicalRecords.length === 0) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center text-center">
        <div className="mb-5 h-[120px] w-[110px] overflow-hidden" aria-hidden="true">
          <img
            src={canvasEmptyLightbulbUrl}
            alt=""
            className="h-[120px] w-[180px] max-w-none -translate-x-[36px] select-none"
            draggable={false}
          />
        </div>
        <div className="text-sm text-zinc-900">
          自主填key，我来帮你完成工作
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {chronologicalRecords.map((record) => (
        <div key={record.id} className="space-y-3">
          <CanvasUserMessageCard record={record} />
          <CanvasGenerationMessageCard
            record={record}
            providerName={getProviderDisplayName(record, providersById)}
            now={nowTick}
          />
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}

function CanvasUserMessageCard({ record }: { record: AiGenerationRecord }) {
  const visibleReferences = record.references.slice(0, 2);
  const hiddenReferenceCount = Math.max(0, record.references.length - visibleReferences.length);

  return (
    <article className="flex flex-col items-end gap-2">
      {visibleReferences.length > 0 ? (
        <UserMessageReferenceStrip
          references={visibleReferences}
          hiddenCount={hiddenReferenceCount}
        />
      ) : null}
      <div className="max-w-[335px] rounded-2xl bg-[#f3f3f4] px-4 py-3 text-sm leading-6 text-zinc-900">
        {record.prompt}
      </div>
      {record.canvasContextSummary ? (
        <div className="max-w-[335px] text-xs leading-4 text-zinc-500">
          基于框选内容 · {record.canvasContextSummary.replace(/^已框选\s*/, "")}
        </div>
      ) : null}
    </article>
  );
}

function UserMessageReferenceStrip({
  references,
  hiddenCount
}: {
  references: AiGenerationRecord["references"];
  hiddenCount: number;
}) {
  return (
    <div className="flex max-w-[335px] justify-end gap-2">
      {references.map((reference, index) => (
        <div
          key={reference.id}
          className="relative h-[70px] w-[70px] overflow-hidden rounded-xl bg-zinc-100"
        >
          <img
            src={reference.imageUrl}
            alt={reference.name ?? "已发送图片"}
            className="h-full w-full object-cover"
            draggable={false}
          />
          <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-zinc-950 px-1 text-[11px] font-semibold leading-none text-white">
            {index + 1}
          </span>
        </div>
      ))}
      {hiddenCount > 0 ? (
        <div className="flex h-[70px] w-[70px] items-center justify-center rounded-xl bg-[#f3f3f4] text-xs font-medium text-zinc-500">
          +{hiddenCount} 张
        </div>
      ) : null}
    </div>
  );
}

type CanvasGenerationMessageCardProps = {
  record: AiGenerationRecord;
  providerName: string;
  now: number;
};

function CanvasGenerationMessageCard({
  record,
  providerName,
  now
}: CanvasGenerationMessageCardProps) {
  const startedAt = Date.parse(record.startedAt ?? record.createdAt);
  const completedAt = record.completedAt ? Date.parse(record.completedAt) : undefined;
  const elapsedMs = Math.max(
    0,
    (record.status === "running" ? now : completedAt ?? now) - startedAt
  );
  const estimateMs = record.estimatedDurationMs ?? 120_000;
  const isFailed = record.status === "failed";
  const firstResult = record.results[0];
  const referenceCount = record.references.length;
  const previewUrl = isFailed
    ? undefined
    : firstResult?.imageUrl ?? record.progress?.previewUrl;
  const shouldShowPreviewArea =
    record.status === "running" || (!isFailed && Boolean(previewUrl));
  const shouldShowReferenceContext = !isFailed && referenceCount > 0;
  const actionLabel = getActionLabel(record.action);
  const attempts = record.generationAttempts ?? [];

  return (
    <article className="font-cjk text-sm leading-6 text-zinc-900">
      {shouldShowReferenceContext ? (
        <div className="mb-3 rounded-xl border border-zinc-100 bg-zinc-50 px-2.5 py-2">
          <div className="flex items-center gap-2">
            <ReferenceThumbnailStack references={record.references} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-700">{actionLabel}</div>
              <div className="truncate text-xs text-zinc-500">
                {getReferenceSummary(record)}
              </div>
            </div>
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 items-center gap-1.5">
        <div className="font-latin truncate text-sm font-medium leading-none text-[#8e8e90]">
          {providerName}
        </div>
        <span className="font-latin shrink-0 text-sm font-normal leading-none text-[#b2b2b1]">
          {formatConversationDate(record.startedAt ?? record.createdAt)}
        </span>
      </div>

      <div className="mt-3 whitespace-pre-line text-sm leading-6 text-zinc-900">
        {getRecordNarrative(record)}
      </div>

      {record.apiEndpoint || attempts.length > 0 ? (
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-xs text-zinc-500">
          {record.apiEndpoint ? (
            <span className="rounded-md bg-zinc-100 px-2 py-1 font-mono text-[11px] text-zinc-700">
              {record.apiEndpoint}
            </span>
          ) : null}
          {attempts.length > 0 ? (
            <span>
              {attempts.length} 次尝试 · {getAttemptSummary(attempts)}
            </span>
          ) : null}
        </div>
      ) : null}

      {attempts.length > 0 ? <GenerationAttemptTimeline attempts={attempts} /> : null}

      {record.status !== "needs_clarification" && shouldShowPreviewArea ? (
        <div className="mt-3">
          {record.status === "running" ? (
            <CanvasGenerationPreviewShimmer className="h-[215px] w-full rounded-xl" compact />
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={record.prompt}
              className="h-[215px] w-full rounded-xl object-cover"
            />
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-zinc-400">
        <span className="inline-flex min-w-0 items-center gap-2">
          <span className="truncate text-sm leading-[1.61] text-[#1e1e1e]">
            {statusLabelForFooter(record.status)}
          </span>
          {record.status === "running" ? (
            <FigmaLoadingIcon className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-500" aria-hidden="true" />
          ) : null}
        </span>
        <span className="font-latin shrink-0 text-sm leading-[1.61] text-[#b2b2b1]">
          {record.progress?.phase ? `${getPhaseLabel(record.progress.phase)} · ` : ""}
          {formatDurationForFooter(elapsedMs)}
          {record.status === "running" ? ` / ${formatEstimate(estimateMs)}` : ""}
        </span>
      </div>
    </article>
  );
}

function getRecordNarrative(record: AiGenerationRecord) {
  if (record.status === "success" && record.resultSummary) {
    return record.resultSummary;
  }

  if (record.status === "needs_clarification" && record.errorMessage) {
    return record.errorMessage;
  }

  if (record.status === "failed" && record.errorMessage) {
    return record.errorMessage;
  }

  if (record.status === "running") {
    return "我看到你的需求了，正在分析画布内容并生成结果。";
  }

  return "需求已接收，结果会追加到当前画布。";
}

function statusLabelForFooter(status: AiGenerationRecordStatus) {
  if (status === "running") {
    return "努力生成中...";
  }
  if (status === "success") {
    return "生成完成";
  }
  if (status === "failed") {
    return "生成失败";
  }
  if (status === "needs_clarification") {
    return "等待补充";
  }
  return "已取消";
}

function formatConversationDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date
    .toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    })
    .replaceAll("/", " , ");
}

function GenerationAttemptTimeline({
  attempts
}: {
  attempts: NonNullable<AiGenerationRecord["generationAttempts"]>;
}) {
  return (
    <div className="mt-2 space-y-1.5 rounded-xl border border-zinc-100 bg-zinc-50 px-2.5 py-2">
      {attempts.map((attempt) => (
        <div key={attempt.attempt} className="min-w-0 text-xs leading-5">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="shrink-0 font-medium text-zinc-700">
              尝试 {attempt.attempt}
            </span>
            <span className={cn("shrink-0", getAttemptStatusClassName(attempt.status))}>
              {getAttemptStatusLabel(attempt.status)}
            </span>
          </div>
          {attempt.promptOptimizationStatus &&
          attempt.promptOptimizationStatus !== "not_needed" ? (
            <div className="text-[11px] leading-4 text-blue-600">
              {attempt.promptOptimizationStatus === "ai_optimized"
                ? "AI 已优化提示词"
                : "使用降复杂度提示词"}
            </div>
          ) : null}
          <div className="line-clamp-2 break-words text-[11px] leading-4 text-zinc-500">
            {attempt.prompt}
          </div>
          {attempt.errorMessage ? (
            <div className="line-clamp-2 break-words text-[11px] leading-4 text-red-600">
              {attempt.errorMessage}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function ReferenceThumbnailStack({
  references
}: {
  references: AiGenerationRecord["references"];
}) {
  const visibleReferences = references.slice(0, 3);
  const hiddenCount = Math.max(0, references.length - visibleReferences.length);

  return (
    <div className="flex shrink-0 items-center">
      {visibleReferences.map((reference, index) => (
        <div
          key={reference.id}
          className={cn(
            "relative h-10 w-10 overflow-hidden rounded-lg border border-white bg-white shadow-sm",
            index > 0 && "-ml-2"
          )}
          style={{ zIndex: visibleReferences.length - index }}
        >
          <img
            src={reference.imageUrl}
            alt={reference.name ?? "参考图"}
            className="h-full w-full object-cover"
            draggable={false}
          />
        </div>
      ))}
      {hiddenCount > 0 ? (
        <div className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg border border-white bg-blue-100 text-xs font-semibold text-blue-700 shadow-sm">
          +{hiddenCount}
        </div>
      ) : null}
    </div>
  );
}

function getReferenceSummary(record: AiGenerationRecord) {
  if (record.references.length === 1) {
    return record.references[0]?.name ?? "选中图片";
  }

  if (record.action === "image_fusion") {
    return `${record.references.length} 张图片参与多图生成`;
  }

  return `${record.references.length} 张参考图`;
}

function getProviderDisplayName(
  record: AiGenerationRecord,
  providersById: Map<string, ModelProvider>
) {
  const provider = providersById.get(record.providerId);
  return provider?.name ?? record.modelId ?? record.providerId;
}

function getAttemptSummary(
  attempts: NonNullable<AiGenerationRecord["generationAttempts"]>
) {
  const lastAttempt = attempts.at(-1);
  if (!lastAttempt) {
    return "等待开始";
  }
  if (lastAttempt.status === "success") {
    return `第 ${lastAttempt.attempt} 次成功`;
  }
  if (lastAttempt.status === "prompt_optimizing") {
    return "正在优化提示词";
  }
  if (lastAttempt.status === "running") {
    return `第 ${lastAttempt.attempt} 次进行中`;
  }
  return `第 ${lastAttempt.attempt} 次失败`;
}

function getAttemptStatusLabel(
  status: NonNullable<AiGenerationRecord["generationAttempts"]>[number]["status"]
) {
  if (status === "running") {
    return "请求中";
  }
  if (status === "prompt_optimizing") {
    return "优化中";
  }
  if (status === "success") {
    return "成功";
  }
  return "失败";
}

function getAttemptStatusClassName(
  status: NonNullable<AiGenerationRecord["generationAttempts"]>[number]["status"]
) {
  if (status === "success") {
    return "text-emerald-600";
  }
  if (status === "failed") {
    return "text-red-600";
  }
  if (status === "prompt_optimizing") {
    return "text-blue-600";
  }
  return "text-zinc-500";
}

function getActionLabel(action: AiGenerationRecord["action"]) {
  if (action === "annotated_image_edit") {
    return "基于标注编辑";
  }
  if (action === "image_to_image") {
    return "基于选中图片生成";
  }
  if (action === "remove_background") {
    return "基于选中图片去背景";
  }
  if (action === "upscale") {
    return "基于选中图片放大";
  }
  if (action === "expand") {
    return "基于选中图片扩展";
  }
  if (action === "erase") {
    return "基于选中图片擦除";
  }
  return "参考图";
}

function getPhaseLabel(phase: NonNullable<AiGenerationRecord["progress"]>["phase"]) {
  if (phase === "queued") {
    return "排队中";
  }
  if (phase === "requesting") {
    return "请求中";
  }
  if (phase === "generating") {
    return "生成中";
  }
  if (phase === "receiving") {
    return "接收中";
  }
  if (phase === "saving") {
    return "保存中";
  }
  if (phase === "failed") {
    return "失败";
  }
  return "已完成";
}

function formatDurationForFooter(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes}分钟` : `${minutes}分${seconds}s`;
}

function formatEstimate(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `${minutes}分钟`;
}
