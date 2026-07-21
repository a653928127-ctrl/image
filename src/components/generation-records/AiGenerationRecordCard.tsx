import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ImageIcon,
  Loader2,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  AiGenerationRecord,
  AiGenerationRecordStatus
} from "@/features/generation/types";
import type { GeneratedProject } from "@/features/projects/types";
import type { ModelProvider } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type AiGenerationRecordCardProps = {
  record: AiGenerationRecord;
  selected: boolean;
  project?: GeneratedProject;
  provider?: ModelProvider;
  onSelect: (recordId: string) => void;
  onDeleteRequest: (record: AiGenerationRecord) => void;
};

const statusLabels: Record<AiGenerationRecordStatus, string> = {
  running: "生成中",
  needs_clarification: "待补充",
  success: "已完成",
  failed: "失败",
  cancelled: "已取消"
};

export function AiGenerationRecordCard({
  record,
  selected,
  project,
  provider,
  onSelect,
  onDeleteRequest
}: AiGenerationRecordCardProps) {
  const thumbnail = record.results[0]?.imageUrl ?? record.references[0]?.imageUrl;
  const projectLabel = getProjectLabel(record, project);

  return (
    <article
      className={cn(
        "group grid min-w-0 grid-cols-[112px_1fr_auto] gap-4 rounded-lg border bg-white p-3 text-left transition-colors",
        selected
          ? "border-zinc-950 shadow-[0_12px_32px_rgba(15,23,42,0.08)]"
          : "border-zinc-200 hover:border-zinc-300"
      )}
    >
      <button
        type="button"
        className="min-w-0 text-left"
        onClick={() => onSelect(record.id)}
        aria-label="查看生成记录详情"
      >
        <div className="relative h-[92px] overflow-hidden rounded-md bg-zinc-100">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-zinc-400">
              {record.status === "running" ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
          )}
        </div>
      </button>

      <button
        type="button"
        className="min-w-0 text-left"
        onClick={() => onSelect(record.id)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <StatusPill status={record.status} />
          <span className="truncate text-xs text-zinc-500">
            {provider?.name ?? record.providerId}
            {record.modelId ? ` · ${record.modelId}` : ""}
          </span>
        </div>
        <div className="mt-2 line-clamp-2 text-sm font-medium leading-6 text-zinc-950">
          {record.prompt}
        </div>
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span className="truncate">{projectLabel}</span>
          <span>{formatRecordTime(record.completedAt ?? record.createdAt)}</span>
          <span>{record.references.length} 张参考图</span>
          {record.apiEndpoint ? (
            <span className="font-mono text-[11px]">{record.apiEndpoint}</span>
          ) : null}
        </div>
      </button>

      <div className="flex items-start">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full text-zinc-400 opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
          onClick={() => onDeleteRequest(record)}
          aria-label="删除记录"
          title="删除记录"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}

function StatusPill({ status }: { status: AiGenerationRecordStatus }) {
  const Icon =
    status === "success"
      ? CheckCircle2
      : status === "failed"
        ? AlertCircle
        : status === "running"
          ? Loader2
          : Clock3;

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium",
        status === "success" && "bg-emerald-50 text-emerald-700",
        status === "failed" && "bg-red-50 text-red-700",
        status === "running" && "bg-blue-50 text-blue-700",
        status === "needs_clarification" && "bg-amber-50 text-amber-700",
        status === "cancelled" && "bg-zinc-100 text-zinc-600"
      )}
    >
      <Icon
        className={cn("h-3.5 w-3.5", status === "running" && "animate-spin")}
        aria-hidden="true"
      />
      {statusLabels[status]}
    </span>
  );
}

function getProjectLabel(record: AiGenerationRecord, project?: GeneratedProject) {
  const fallbackName = record.projectNameSnapshot ?? "未生成项目";
  if (!record.projectId) {
    return "未生成项目";
  }

  if (!project) {
    return `项目已删除 · ${fallbackName}`;
  }

  if (project.deletedAt) {
    return `项目在回收站 · ${record.projectNameSnapshot ?? project.name}`;
  }

  return record.projectNameSnapshot ?? project.name;
}

function formatRecordTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}
