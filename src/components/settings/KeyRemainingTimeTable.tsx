import type { ModelProvider } from "@/features/generation/types";
import {
  billingModeLabels,
  formatDate,
  formatRemainingDays
} from "@/components/settings/key-usage-formatters";

type KeyRemainingTimeTableProps = {
  providers: ModelProvider[];
};

export function KeyRemainingTimeTable({ providers }: KeyRemainingTimeTableProps) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="border-b border-zinc-100 px-5 py-4">
        <h2 className="text-base font-semibold text-zinc-950">剩余时间表</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-5 py-3 font-medium">Provider</th>
              <th className="px-5 py-3 font-medium">购买方式</th>
              <th className="px-5 py-3 font-medium">周期开始</th>
              <th className="px-5 py-3 font-medium">周期结束</th>
              <th className="px-5 py-3 font-medium">剩余天数</th>
              <th className="px-5 py-3 font-medium">状态</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {providers.map((provider) => {
              const plan = provider.usage?.billingPlan;
              return (
                <tr key={provider.id}>
                  <td className="px-5 py-3 font-medium text-zinc-900">
                    {provider.name}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {billingModeLabels[provider.billingMode ?? plan?.mode ?? "unknown"]}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatDate(plan?.startsAt)}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatDate(plan?.expiresAt)}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {formatRemainingDays(plan?.expiresAt)}
                  </td>
                  <td className="px-5 py-3 text-zinc-600">
                    {plan?.expiresAt ? "正常" : "平台未返回"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
