import {
  startTransition,
  useDeferredValue,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { Activity, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AiGenerationRecordDetailPanel } from "@/components/generation-records/AiGenerationRecordDetailPanel";
import {
  AiGenerationRecordFilters,
  type AiGenerationRecordFiltersValue,
  type AiGenerationRecordProjectOption
} from "@/components/generation-records/AiGenerationRecordFilters";
import { AiGenerationRecordList } from "@/components/generation-records/AiGenerationRecordList";
import type {
  AiGenerationRecord,
  AiGenerationResultSnapshot
} from "@/features/generation/types";
import type { GeneratedProject } from "@/features/projects/types";
import type { InspirationAsset } from "@/features/inspiration/types";
import type { ModelProvider } from "@/features/generation/types";

type AiGenerationRecordConsolePageProps = {
  records: AiGenerationRecord[];
  projects: GeneratedProject[];
  assets: InspirationAsset[];
  providers: ModelProvider[];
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
  onDeleteRecord: (recordId: string) => void;
};

const defaultFilters: AiGenerationRecordFiltersValue = {
  query: "",
  projectId: "all",
  status: "all",
  source: "all",
  time: "all",
  hasReferences: false,
  sort: "newest"
};

export function AiGenerationRecordConsolePage({
  records,
  projects,
  providers,
  onOpenProject,
  onLocateResult,
  onReusePrompt,
  onCopyPrompt,
  onUseResultAsReference,
  onDeleteRecord
}: AiGenerationRecordConsolePageProps) {
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    records[0]?.id ?? null
  );
  const deferredQuery = useDeferredValue(filters.query);
  const projectsById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects]
  );
  const providersById = useMemo(
    () => new Map(providers.map((provider) => [provider.id, provider])),
    [providers]
  );
  const projectOptions = useMemo<AiGenerationRecordProjectOption[]>(() => {
    const optionMap = new Map<string, string>();
    for (const record of records) {
      if (!record.projectId) {
        continue;
      }

      const project = projectsById.get(record.projectId);
      optionMap.set(
        record.projectId,
        record.projectNameSnapshot ?? project?.name ?? record.projectId
      );
    }

    return Array.from(optionMap, ([id, label]) => ({ id, label })).sort((a, b) =>
      a.label.localeCompare(b.label, "zh-CN")
    );
  }, [projectsById, records]);
  const indexedRecords = useMemo(
    () =>
      records.map((record) => {
        const provider = providersById.get(record.providerId);
        const project = record.projectId
          ? projectsById.get(record.projectId)
          : undefined;
        const text = [
          record.prompt,
          record.projectNameSnapshot,
          project?.name,
          provider?.name,
          record.providerId,
          record.modelId,
          record.errorMessage,
          record.errorCode
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return { record, text };
      }),
    [projectsById, providersById, records]
  );
  const visibleRecords = useMemo(() => {
    const query = deferredQuery.trim().toLowerCase();
    const threshold = getTimeThreshold(filters.time);
    const filtered = indexedRecords
      .filter(({ record, text }) => {
        if (query && !text.includes(query)) {
          return false;
        }

        if (filters.projectId === "none" && record.projectId !== null) {
          return false;
        }

        if (
          filters.projectId !== "all" &&
          filters.projectId !== "none" &&
          record.projectId !== filters.projectId
        ) {
          return false;
        }

        if (filters.status !== "all" && record.status !== filters.status) {
          return false;
        }

        if (filters.source !== "all" && record.source !== filters.source) {
          return false;
        }

        if (filters.hasReferences && record.references.length === 0) {
          return false;
        }

        if (threshold && Date.parse(record.createdAt) < threshold) {
          return false;
        }

        return true;
      })
      .map(({ record }) => record);

    return sortRecords(filtered, filters.sort);
  }, [
    deferredQuery,
    filters.hasReferences,
    filters.projectId,
    filters.sort,
    filters.source,
    filters.status,
    filters.time,
    indexedRecords
  ]);
  const selectedRecord =
    visibleRecords.find((record) => record.id === selectedRecordId) ??
    visibleRecords[0] ??
    null;

  function updateFilters(nextFilters: AiGenerationRecordFiltersValue) {
    startTransition(() => {
      setFilters(nextFilters);
    });
  }

  function handleDeleteRequest(record: AiGenerationRecord) {
    const confirmed = window.confirm(
      "删除这条 AI 生成记录？\n\n只会删除记录台里的追溯信息，不会删除项目、画布或图片资产。"
    );
    if (!confirmed) {
      return;
    }

    onDeleteRecord(record.id);
  }

  return (
    <div className="flex h-full min-w-0 bg-white">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-zinc-200 px-8 py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[32px] font-semibold leading-tight text-zinc-950">
                AI 生成记录台
              </h1>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                统一追踪所有项目中的提示词、参考图、模型、状态和生成结果。
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <SummaryPill
                icon={<Activity className="h-4 w-4" aria-hidden="true" />}
                label="总记录"
                value={records.length}
              />
              <SummaryPill
                icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                label="已完成"
                value={records.filter((record) => record.status === "success").length}
              />
              <SummaryPill
                icon={<AlertCircle className="h-4 w-4" aria-hidden="true" />}
                label="失败"
                value={records.filter((record) => record.status === "failed").length}
              />
            </div>
          </div>
        </header>

        <AiGenerationRecordFilters
          value={filters}
          projectOptions={projectOptions}
          onChange={updateFilters}
        />

        <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-8 py-5">
          {records.length === 0 ? (
            <div className="flex h-[420px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 text-center">
              <Loader2 className="mb-4 h-6 w-6 text-zinc-300" aria-hidden="true" />
              <div className="text-lg font-medium text-zinc-950">
                还没有 AI 生成记录
              </div>
              <div className="mt-2 max-w-[360px] text-sm leading-6 text-zinc-500">
                从首页或项目画布发起一次生成后，这里会自动记录提示词、参考图、成图和模型状态。
              </div>
            </div>
          ) : (
            <AiGenerationRecordList
              records={visibleRecords}
              selectedRecordId={selectedRecord?.id ?? null}
              projectsById={projectsById}
              providersById={providersById}
              onSelectRecord={setSelectedRecordId}
              onDeleteRequest={handleDeleteRequest}
            />
          )}
        </div>
      </div>

      <AiGenerationRecordDetailPanel
        record={selectedRecord}
        project={
          selectedRecord?.projectId
            ? projectsById.get(selectedRecord.projectId)
            : undefined
        }
        provider={
          selectedRecord ? providersById.get(selectedRecord.providerId) : undefined
        }
        onOpenProject={onOpenProject}
        onLocateResult={onLocateResult}
        onReusePrompt={onReusePrompt}
        onCopyPrompt={onCopyPrompt}
        onUseResultAsReference={onUseResultAsReference}
        onDeleteRequest={handleDeleteRequest}
      />
    </div>
  );
}

function SummaryPill({
  icon,
  label,
  value
}: {
  icon: ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="min-w-[104px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-xl font-semibold text-zinc-950">{value}</div>
    </div>
  );
}

function getTimeThreshold(filter: AiGenerationRecordFiltersValue["time"]) {
  if (filter === "all") {
    return null;
  }

  const now = new Date();
  if (filter === "today") {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }

  const dayCount = filter === "7d" ? 7 : 30;
  return Date.now() - dayCount * 24 * 60 * 60 * 1000;
}

function sortRecords(
  records: AiGenerationRecord[],
  sortMode: AiGenerationRecordFiltersValue["sort"]
) {
  return [...records].sort((a, b) => {
    if (sortMode === "failed_first" && a.status !== b.status) {
      if (a.status === "failed") {
        return -1;
      }

      if (b.status === "failed") {
        return 1;
      }
    }

    const firstTime = Date.parse(a.updatedAt);
    const secondTime = Date.parse(b.updatedAt);
    return sortMode === "oldest" ? firstTime - secondTime : secondTime - firstTime;
  });
}
