import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KeyUsageSourceBadge } from "@/components/settings/KeyUsageSourceBadge";
import {
  billingModeLabels,
  formatCost,
  formatDate,
  formatQuotaValue,
  formatRemainingDays,
  getQuotaByUnit
} from "@/components/settings/key-usage-formatters";
import type { ModelProvider } from "@/features/generation/types";

type KeyUsageProviderCardProps = {
  provider: ModelProvider;
  refreshing: boolean;
  onRefresh: (providerId: string) => void;
  onChangeKey: (providerId: string) => void;
  onOpenBilling?: (url: string) => void;
};

export function KeyUsageProviderCard({
  provider,
  refreshing,
  onRefresh,
  onChangeKey,
  onOpenBilling
}: KeyUsageProviderCardProps) {
  const usage = provider.usage;
  const billingPlan = usage?.billingPlan;
  const imageQuota = getQuotaByUnit(usage?.currentCycle ?? [], "image");
  const requestQuota = getQuotaByUnit(usage?.currentCycle ?? [], "request");
  const creditQuota = getQuotaByUnit(usage?.currentCycle ?? [], "credit");
  const dataSource = usage?.dataSource ?? "unavailable";
  const billingUrl = billingPlan?.officialBillingUrl;

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-5">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold text-zinc-950">
              {provider.name}
            </h2>
            <KeyUsageSourceBadge source={dataSource} />
          </div>
          <div className="mt-1 text-sm text-zinc-500">
            {provider.maskedKey ?? "未配置 key"} · 默认模型 {provider.defaultModel}
          </div>
          <div className="mt-2 text-sm text-zinc-600">
            {billingModeLabels[provider.billingMode ?? billingPlan?.mode ?? "unknown"]}
            {billingPlan?.planName ? ` · ${billingPlan.planName}` : ""}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onRefresh(provider.id)}
            disabled={refreshing}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {refreshing ? "刷新中" : "刷新用量"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onChangeKey(provider.id)}
          >
            更换 key
          </Button>
          {billingUrl ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onOpenBilling?.(billingUrl)}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              官方账单
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
        <Metric label="本周期输出" value={formatQuotaValue(imageQuota)} />
        <Metric label="本周期请求" value={formatQuotaValue(requestQuota)} />
        <Metric label="本机 credits" value={formatQuotaValue(creditQuota)} />
        <Metric
          label="预估费用"
          value={formatCost(usage?.estimatedCost?.amount, usage?.estimatedCost?.currency)}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 text-sm text-zinc-600 md:grid-cols-3">
        <div>到期时间：{formatDate(billingPlan?.expiresAt)}</div>
        <div>剩余时间：{formatRemainingDays(billingPlan?.expiresAt)}</div>
        <div>刷新时间：{formatDate(usage?.refreshedAt)}</div>
      </div>

      {usage?.warnings.length ? (
        <div className="mt-4 space-y-2">
          {usage.warnings.slice(0, 2).map((warning) => (
            <div
              key={warning.id}
              className="rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-600"
            >
              {warning.message}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-zinc-50 p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-base font-semibold text-zinc-950">{value}</div>
    </div>
  );
}
