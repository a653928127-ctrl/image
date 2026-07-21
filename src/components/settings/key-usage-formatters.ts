import type {
  KeyBillingMode,
  KeyUsageDataSource,
  KeyUsageEventStatus,
  KeyUsageQuota
} from "@/features/generation/types";

export const billingModeLabels: Record<KeyBillingMode, string> = {
  bring_your_own_key: "自带 provider key",
  subscription: "订阅制",
  credit_pack: "次数/点数包",
  usage_based: "按量付费",
  trial: "试用/赠送",
  team_shared: "团队共享",
  unknown: "平台未返回"
};

export const dataSourceLabels: Record<KeyUsageDataSource, string> = {
  provider_api: "Provider 真实数据",
  image2_server: "Image2 服务端",
  local_estimate: "本机估算",
  manual: "手动录入",
  unavailable: "平台未返回"
};

export const usageStatusLabels: Record<KeyUsageEventStatus, string> = {
  success: "成功",
  failed: "失败",
  cancelled: "已取消"
};

export function formatQuotaUnit(unit: KeyUsageQuota["unit"]) {
  const labels: Record<KeyUsageQuota["unit"], string> = {
    request: "次",
    image: "张",
    credit: "credits",
    token: "tokens",
    usd: "USD",
    cny: "CNY"
  };
  return labels[unit];
}

export function formatQuotaValue(quota: KeyUsageQuota | undefined) {
  if (!quota) {
    return "0";
  }

  const value = Number.isInteger(quota.used) ? quota.used : quota.used.toFixed(2);
  return `${value} ${formatQuotaUnit(quota.unit)}`;
}

export function formatCost(amount: number | undefined, currency = "USD") {
  if (!amount) {
    return currency === "CNY" ? "¥0.00" : "$0.00";
  }

  const formatter = new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  });
  return formatter.format(amount);
}

export function formatDateTime(value: string | undefined) {
  if (!value) {
    return "平台未返回";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "平台未返回";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatDate(value: string | undefined) {
  if (!value) {
    return "平台未返回";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "平台未返回";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

export function formatRemainingDays(value: string | undefined) {
  if (!value) {
    return "平台未返回";
  }

  const expiresAt = new Date(value).getTime();
  if (!Number.isFinite(expiresAt)) {
    return "平台未返回";
  }

  const days = Math.ceil((expiresAt - Date.now()) / 86_400_000);
  if (days < 0) {
    return "已过期";
  }

  return `${days} 天`;
}

export function getQuotaByUnit(quotas: KeyUsageQuota[], unit: KeyUsageQuota["unit"]) {
  return quotas.find((quota) => quota.unit === unit);
}
