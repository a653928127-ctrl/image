import {
  Copy,
  ExternalLink,
  ImagePlus,
  LocateFixed,
  RotateCcw,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GenerationThumbnailStrip } from "@/components/generation-records/GenerationThumbnailStrip";
import type {
  AiGenerationRecord,
  AiGenerationResultSnapshot
} from "@/features/generation/types";
import type { GeneratedProject } from "@/features/projects/types";
import type { ModelProvider } from "@/features/generation/types";

type AiGenerationRecordDetailPanelProps = {
  record: AiGenerationRecord | null;
  project?: GeneratedProject;
  provider?: ModelProvider;
  onOpenProject: (record: AiGenerationRecord) => void;
  onLocateResult: (
    record: AiGenerationRecord,
    result: AiGenerationResultSnapshot | null
  ) => void;
  onReusePrompt: (record: AiGenerationRecord) => void;
  onCopyPrompt: (record: AiGenerationRecord) => void;
  onUseResultAsReference: (
    record: AiGenerationRecord,
    result: AiGenerationResultSnapshot
  ) => void;
  onDeleteRequest: (record: AiGenerationRecord) => void;
};

export function AiGenerationRecordDetailPanel({
  record,
  project,
  provider,
  onOpenProject,
  onLocateResult,
  onReusePrompt,
  onCopyPrompt,
  onUseResultAsReference,
  onDeleteRequest
}: AiGenerationRecordDetailPanelProps) {
  if (!record) {
    return (
      <aside className="hidden h-full w-[400px] shrink-0 border-l border-zinc-200 bg-white px-5 py-6 xl:block">
        <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-6 text-center text-sm leading-6 text-zinc-500">
          选择一条记录后，可查看成图、参考图、错误信息和复用操作。
        </div>
      </aside>
    );
  }

  const firstResult = record.results[0] ?? null;
  const previewUrl = firstResult?.imageUrl ?? record.references[0]?.imageUrl;
  const projectState = getProjectState(record, project);

  return (
    <aside className="hidden h-full w-[400px] shrink-0 border-l border-zinc-200 bg-white xl:block">
      <div className="scrollbar-subtle h-full overflow-y-auto px-5 py-6">
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt=""
              className="aspect-[4/3] w-full object-contain"
              draggable={false}
            />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center text-sm text-zinc-400">
              暂无预览
            </div>
          )}
        </div>

        <div className="mt-5 space-y-5">
          <section>
            <div className="mb-2 text-xs font-medium text-zinc-500">提示词</div>
            <div className="rounded-lg border border-zinc-200 bg-white px-3 py-3 text-sm leading-6 text-zinc-800">
              {record.prompt}
            </div>
          </section>

          <section>
            <GenerationThumbnailStrip label="参考图" items={record.references} />
          </section>

          <section>
            <GenerationThumbnailStrip label="成图" items={record.results} />
          </section>

          {record.resultSummary ? (
            <section>
              <div className="mb-2 text-xs font-medium text-zinc-500">
                生成总结
              </div>
              <div className="whitespace-pre-line rounded-lg border border-zinc-200 bg-white px-3 py-3 text-sm leading-6 text-zinc-800">
                {record.resultSummary}
              </div>
            </section>
          ) : null}

          <section className="space-y-2 text-sm leading-6">
            <DetailRow label="来源项目" value={projectState.label} />
            <DetailRow
              label="模型"
              value={`${provider?.name ?? record.providerId}${
                record.modelId ? ` · ${record.modelId}` : ""
              }`}
            />
            <DetailRow label="接口" value={record.apiEndpoint ?? "未记录"} />
            <DetailRow label="来源" value={sourceLabels[record.source]} />
            <DetailRow label="创建" value={formatFullTime(record.createdAt)} />
            <DetailRow
              label="完成"
              value={record.completedAt ? formatFullTime(record.completedAt) : "未完成"}
            />
            {record.errorMessage ? (
              <div
                className={
                  record.status === "needs_clarification"
                    ? "whitespace-pre-line rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-800"
                    : "rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm leading-6 text-red-700"
                }
              >
                {record.errorMessage}
                {record.errorCode ? ` · ${record.errorCode}` : ""}
              </div>
            ) : null}
          </section>

          {record.generationAttempts?.length ? (
            <section>
              <div className="mb-2 text-xs font-medium text-zinc-500">
                调用与重试
              </div>
              <div className="space-y-2">
                {record.generationAttempts.map((attempt) => (
                  <div
                    key={attempt.attempt}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs leading-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-800">
                        尝试 {attempt.attempt}
                      </span>
                      <span className={getAttemptStatusClassName(attempt.status)}>
                        {getAttemptStatusLabel(attempt.status)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-zinc-500">
                      {attempt.endpoint}
                    </div>
                    {attempt.promptOptimizationMessage ? (
                      <div className="mt-1 text-blue-600">
                        {attempt.promptOptimizationMessage}
                      </div>
                    ) : null}
                    <div className="mt-1 break-words text-zinc-600">
                      {attempt.prompt}
                    </div>
                    {attempt.errorMessage ? (
                      <div className="mt-1 break-words text-red-600">
                        {attempt.errorMessage}
                        {attempt.errorCode ? ` · ${attempt.errorCode}` : ""}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-start"
              disabled={projectState.disabled}
              onClick={() => onOpenProject(record)}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {projectState.buttonLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-start"
              disabled={!firstResult}
              onClick={() => onLocateResult(record, firstResult)}
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              定位结果
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-start"
              onClick={() => onReusePrompt(record)}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              复用提示词
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-start"
              onClick={() => onCopyPrompt(record)}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              复制提示词
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="col-span-2 justify-start"
              disabled={!firstResult}
              onClick={() => {
                if (firstResult) {
                  onUseResultAsReference(record, firstResult);
                }
              }}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              将成图加入灵感采集
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-2 justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => onDeleteRequest(record)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              删除记录
            </Button>
          </section>
        </div>
      </div>
    </aside>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3 border-b border-zinc-100 pb-2">
      <span className="shrink-0 text-zinc-400">{label}</span>
      <span className="min-w-0 text-right text-zinc-700">{value}</span>
    </div>
  );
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

function getProjectState(record: AiGenerationRecord, project?: GeneratedProject) {
  if (!record.projectId) {
    return {
      label: "未生成项目",
      buttonLabel: "无项目",
      disabled: true
    };
  }

  if (!project) {
    return {
      label: `项目已删除 · ${record.projectNameSnapshot ?? "未知项目"}`,
      buttonLabel: "项目已删除",
      disabled: true
    };
  }

  if (project.deletedAt) {
    return {
      label: `项目在回收站 · ${record.projectNameSnapshot ?? project.name}`,
      buttonLabel: "项目在回收站",
      disabled: false
    };
  }

  return {
    label: record.projectNameSnapshot ?? project.name,
    buttonLabel: "打开项目",
    disabled: false
  };
}

const sourceLabels = {
  "new-project": "新建项目",
  canvas: "画布",
  "inspiration-detail": "灵感详情",
  unknown: "未知"
};

function formatFullTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(date);
}
