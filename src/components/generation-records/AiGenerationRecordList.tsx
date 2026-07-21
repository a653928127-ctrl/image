import type { AiGenerationRecord } from "@/features/generation/types";
import type { GeneratedProject } from "@/features/projects/types";
import type { ModelProvider } from "@/features/generation/types";
import { AiGenerationRecordCard } from "@/components/generation-records/AiGenerationRecordCard";

type AiGenerationRecordListProps = {
  records: AiGenerationRecord[];
  selectedRecordId: string | null;
  projectsById: Map<string, GeneratedProject>;
  providersById: Map<string, ModelProvider>;
  onSelectRecord: (recordId: string) => void;
  onDeleteRequest: (record: AiGenerationRecord) => void;
};

export function AiGenerationRecordList({
  records,
  selectedRecordId,
  projectsById,
  providersById,
  onSelectRecord,
  onDeleteRequest
}: AiGenerationRecordListProps) {
  if (records.length === 0) {
    return (
      <div className="flex h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 text-center">
        <div className="text-lg font-medium text-zinc-950">暂无匹配记录</div>
        <div className="mt-2 text-sm text-zinc-500">
          完成一次生成后，提示词、参考图和成图会自动沉淀到这里。
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {records.map((record) => (
        <AiGenerationRecordCard
          key={record.id}
          record={record}
          selected={record.id === selectedRecordId}
          project={
            record.projectId ? projectsById.get(record.projectId) : undefined
          }
          provider={providersById.get(record.providerId)}
          onSelect={onSelectRecord}
          onDeleteRequest={onDeleteRequest}
        />
      ))}
    </div>
  );
}
