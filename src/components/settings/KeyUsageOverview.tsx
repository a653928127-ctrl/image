import { AlertTriangle, CheckCircle2, KeyRound, Zap } from "lucide-react";
import type { KeyUsageEvent, ModelProvider } from "@/features/generation/types";
import { formatCost, getQuotaByUnit } from "@/components/settings/key-usage-formatters";

type KeyUsageOverviewProps = {
  providers: ModelProvider[];
  totalProviderCount: number;
  usageEvents: KeyUsageEvent[];
};

export function KeyUsageOverview({
  providers,
  totalProviderCount,
  usageEvents
}: KeyUsageOverviewProps) {
  const configuredCount = providers.filter(
    (provider) => provider.keyStatus === "valid"
  ).length;
  const availableCount = providers.filter(
    (provider) => provider.enabled && provider.keyStatus === "valid"
  ).length;
  const todayImageCount = providers.reduce((total, provider) => {
    const imageQuota = getQuotaByUnit(provider.usage?.today ?? [], "image");
    return total + (imageQuota?.used ?? 0);
  }, 0);
  const monthlyCost = providers.reduce(
    (total, provider) => total + (provider.usage?.estimatedCost?.amount ?? 0),
    0
  );
  const warningCount = providers.reduce(
    (total, provider) =>
      total +
      (provider.usage?.warnings.filter((warning) => warning.level !== "info").length ??
        0),
    0
  );
  const failedCount = usageEvents.filter((event) => event.status === "failed").length;

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
      <OverviewTile
        icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
        label="已配置 key"
        value={`${configuredCount} / ${totalProviderCount}`}
      />
      <OverviewTile
        icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        label="可用 key"
        value={`${availableCount}`}
      />
      <OverviewTile
        icon={<Zap className="h-4 w-4" aria-hidden="true" />}
        label="今日生成"
        value={`${todayImageCount} 张`}
      />
      <OverviewTile
        icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
        label="本机预估消耗"
        value={formatCost(monthlyCost)}
      />
      <OverviewTile
        icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
        label="风险/失败"
        value={`${warningCount + failedCount}`}
      />
    </div>
  );
}

function OverviewTile({
  icon,
  label,
  value
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        {icon}
        {label}
      </div>
      <div className="mt-3 text-2xl font-semibold text-zinc-950">{value}</div>
    </div>
  );
}
