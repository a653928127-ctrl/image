import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type {
  AiGenerationRecordSource,
  AiGenerationRecordStatus
} from "@/features/generation/types";

export type AiGenerationRecordProjectFilter = "all" | "none" | string;
export type AiGenerationRecordStatusFilter = "all" | AiGenerationRecordStatus;
export type AiGenerationRecordSourceFilter = "all" | AiGenerationRecordSource;
export type AiGenerationRecordTimeFilter = "all" | "today" | "7d" | "30d";
export type AiGenerationRecordSortMode =
  | "newest"
  | "oldest"
  | "failed_first";

export type AiGenerationRecordFiltersValue = {
  query: string;
  projectId: AiGenerationRecordProjectFilter;
  status: AiGenerationRecordStatusFilter;
  source: AiGenerationRecordSourceFilter;
  time: AiGenerationRecordTimeFilter;
  hasReferences: boolean;
  sort: AiGenerationRecordSortMode;
};

export type AiGenerationRecordProjectOption = {
  id: string;
  label: string;
};

type AiGenerationRecordFiltersProps = {
  value: AiGenerationRecordFiltersValue;
  projectOptions: AiGenerationRecordProjectOption[];
  onChange: (value: AiGenerationRecordFiltersValue) => void;
};

export function AiGenerationRecordFilters({
  value,
  projectOptions,
  onChange
}: AiGenerationRecordFiltersProps) {
  function patchValue(patch: Partial<AiGenerationRecordFiltersValue>) {
    onChange({ ...value, ...patch });
  }

  return (
    <div className="space-y-3 border-b border-zinc-200 bg-white px-8 py-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
          aria-hidden="true"
        />
        <Input
          value={value.query}
          onChange={(event) => patchValue({ query: event.target.value })}
          placeholder="搜索提示词、项目、模型或错误信息"
          className="h-10 rounded-lg pl-9"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="项目"
          value={value.projectId}
          onChange={(nextValue) => patchValue({ projectId: nextValue })}
        >
          <option value="all">全部项目</option>
          <option value="none">未生成项目</option>
          {projectOptions.map((project) => (
            <option key={project.id} value={project.id}>
              {project.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="状态"
          value={value.status}
          onChange={(nextValue) =>
            patchValue({
              status: nextValue as AiGenerationRecordStatusFilter
            })
          }
        >
          <option value="all">全部状态</option>
          <option value="running">生成中</option>
          <option value="needs_clarification">待补充</option>
          <option value="success">已完成</option>
          <option value="failed">失败</option>
          <option value="cancelled">已取消</option>
        </FilterSelect>
        <FilterSelect
          label="来源"
          value={value.source}
          onChange={(nextValue) =>
            patchValue({
              source: nextValue as AiGenerationRecordSourceFilter
            })
          }
        >
          <option value="all">全部来源</option>
          <option value="new-project">新建项目</option>
          <option value="canvas">画布</option>
          <option value="inspiration-detail">灵感详情</option>
          <option value="unknown">未知</option>
        </FilterSelect>
        <FilterSelect
          label="时间"
          value={value.time}
          onChange={(nextValue) =>
            patchValue({
              time: nextValue as AiGenerationRecordTimeFilter
            })
          }
        >
          <option value="all">全部时间</option>
          <option value="today">今天</option>
          <option value="7d">7 天内</option>
          <option value="30d">30 天内</option>
        </FilterSelect>
        <FilterSelect
          label="排序"
          value={value.sort}
          onChange={(nextValue) =>
            patchValue({
              sort: nextValue as AiGenerationRecordSortMode
            })
          }
        >
          <option value="newest">最新生成</option>
          <option value="oldest">最早生成</option>
          <option value="failed_first">失败优先</option>
        </FilterSelect>
        <label className="inline-flex h-9 select-none items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={value.hasReferences}
            onChange={(event) =>
              patchValue({ hasReferences: event.target.checked })
            }
            className="h-4 w-4 rounded border-zinc-300"
          />
          有参考图
        </label>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-700">
      <span className="text-zinc-400">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="max-w-[180px] bg-transparent text-sm font-medium text-zinc-800 outline-none"
      >
        {children}
      </select>
    </label>
  );
}
