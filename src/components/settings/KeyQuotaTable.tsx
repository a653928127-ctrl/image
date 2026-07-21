import { KeyUsageSourceBadge } from "@/components/settings/KeyUsageSourceBadge";
import {
  formatDate,
  formatQuotaUnit
} from "@/components/settings/key-usage-formatters";
import type { ModelProvider } from "@/features/generation/types";

type KeyQuotaTableProps = {
  providers: ModelProvider[];
};

export function KeyQuotaTable({ providers }: KeyQuotaTableProps) {
  const rows = providers.flatMap((provider) =>
    (provider.usage?.quota ?? []).map((quota) => ({
      provider,
      quota
    }))
  );

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="border-b border-zinc-100 px-5 py-4">
        <h2 className="text-base font-semibold text-zinc-950">额度表</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-5 py-3 font-medium">Provider</th>
              <th className="px-5 py-3 font-medium">单位</th>
              <th className="px-5 py-3 font-medium">总额度</th>
              <th className="px-5 py-3 font-medium">已用</th>
              <th className="px-5 py-3 font-medium">剩余</th>
              <th className="px-5 py-3 font-medium">重置时间</th>
              <th className="px-5 py-3 font-medium">数据来源</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.map(({ provider, quota }) => (
              <tr key={`${provider.id}-${quota.unit}`}>
                <td className="px-5 py-3 font-medium text-zinc-900">
                  {provider.name}
                </td>
                <td className="px-5 py-3 text-zinc-600">
                  {formatQuotaUnit(quota.unit)}
                </td>
                <td className="px-5 py-3 text-zinc-600">
                  {quota.total ?? "平台未返回"}
                </td>
                <td className="px-5 py-3 text-zinc-600">{quota.used}</td>
                <td className="px-5 py-3 text-zinc-600">
                  {quota.remaining ?? "平台未返回"}
                </td>
                <td className="px-5 py-3 text-zinc-600">
                  {formatDate(quota.resetAt)}
                </td>
                <td className="px-5 py-3">
                  <KeyUsageSourceBadge
                    source={provider.usage?.dataSource ?? "unavailable"}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
