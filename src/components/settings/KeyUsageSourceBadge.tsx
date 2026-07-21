import { cn } from "@/lib/utils/cn";
import type { KeyUsageDataSource } from "@/features/generation/types";
import { dataSourceLabels } from "@/components/settings/key-usage-formatters";

type KeyUsageSourceBadgeProps = {
  source: KeyUsageDataSource;
};

const sourceClassNames: Record<KeyUsageDataSource, string> = {
  provider_api: "border-emerald-200 bg-emerald-50 text-emerald-700",
  image2_server: "border-blue-200 bg-blue-50 text-blue-700",
  local_estimate: "border-amber-200 bg-amber-50 text-amber-700",
  manual: "border-zinc-200 bg-zinc-50 text-zinc-600",
  unavailable: "border-zinc-200 bg-zinc-50 text-zinc-500"
};

export function KeyUsageSourceBadge({ source }: KeyUsageSourceBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-medium",
        sourceClassNames[source]
      )}
    >
      {dataSourceLabels[source]}
    </span>
  );
}
