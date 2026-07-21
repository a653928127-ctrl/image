import { useMemo, useState } from "react";
import type {
  KeyUsageEvent,
  KeyUsageEventStatus,
  ModelProvider
} from "@/features/generation/types";
import {
  formatCost,
  formatDateTime,
  formatQuotaValue,
  usageStatusLabels
} from "@/components/settings/key-usage-formatters";

type KeyUsageDataTableProps = {
  providers: ModelProvider[];
  events: KeyUsageEvent[];
};

const pageSize = 50;

export function KeyUsageDataTable({
  providers,
  events
}: KeyUsageDataTableProps) {
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | KeyUsageEventStatus>(
    "all"
  );
  const providerNameById = useMemo(
    () => new Map(providers.map((provider) => [provider.id, provider.name])),
    [providers]
  );
  const visibleEvents = useMemo(() => {
    return events
      .filter((event) =>
        providerFilter === "all" ? true : event.providerId === providerFilter
      )
      .filter((event) =>
        statusFilter === "all" ? true : event.status === statusFilter
      )
      .slice(0, pageSize);
  }, [events, providerFilter, statusFilter]);

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">用量明细</h2>
          <p className="mt-1 text-sm text-zinc-500">最近 50 条生成记录，失败也会保留。</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
            value={providerFilter}
            onChange={(event) => setProviderFilter(event.target.value)}
          >
            <option value="all">全部 provider</option>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>
          <select
            className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as "all" | KeyUsageEventStatus)
            }
          >
            <option value="all">全部状态</option>
            <option value="success">成功</option>
            <option value="failed">失败</option>
            <option value="cancelled">已取消</option>
          </select>
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="px-5 py-10 text-sm text-zinc-500">
          暂无用量明细。完成一次生成后，这里会记录本机消耗和错误原因。
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">时间</th>
                <th className="px-5 py-3 font-medium">模型</th>
                <th className="px-5 py-3 font-medium">状态</th>
                <th className="px-5 py-3 font-medium">输出</th>
                <th className="px-5 py-3 font-medium">参考图</th>
                <th className="px-5 py-3 font-medium">消耗</th>
                <th className="px-5 py-3 font-medium">预估费用</th>
                <th className="px-5 py-3 font-medium">错误</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visibleEvents.map((event) => (
                <tr key={event.id}>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatDateTime(event.createdAt)}
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-medium text-zinc-900">
                      {providerNameById.get(event.providerId) ?? event.providerId}
                    </div>
                    <div className="text-xs text-zinc-500">{event.modelId}</div>
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {usageStatusLabels[event.status]}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">{event.imageCount} 张</td>
                  <td className="px-5 py-3 text-zinc-600">
                    {event.inputImageCount} 张
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatQuotaValue(event.units.find((unit) => unit.unit === "credit"))}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatCost(event.estimatedCost?.amount, event.estimatedCost?.currency)}
                  </td>
                  <td className="max-w-[220px] truncate px-5 py-3 text-zinc-500">
                    {event.errorMessage ?? event.errorCode ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
