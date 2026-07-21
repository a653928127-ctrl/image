import type { ModelProvider } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type ModelQuickSelectProps = {
  providers: ModelProvider[];
  selectedProviderId: string;
  onSelect: (providerId: string) => void;
};

export function ModelQuickSelect({
  providers,
  selectedProviderId,
  onSelect
}: ModelQuickSelectProps) {
  const quickProviders = providers
    .filter((provider) => provider.enabled)
    .slice(0, 5);

  return (
    <div className="mx-auto mt-6 flex w-full max-w-[640px] flex-wrap justify-center gap-3">
      {quickProviders.map((provider) => (
        <button
          key={provider.id}
          type="button"
          onClick={() => onSelect(provider.id)}
          className={cn(
            "h-8 min-w-[105px] max-w-[150px] rounded-full border px-4 text-[13px] font-normal transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            selectedProviderId === provider.id && provider.keyStatus === "valid"
              ? "border-[#bcfe3d] bg-[#bcfe3d] text-zinc-950"
              : "border-[#e5e5e2] bg-[#f7f7f7] text-zinc-900 hover:bg-white"
          )}
          title={
            provider.keyStatus === "valid"
              ? provider.name
              : `${provider.name} 需要配置 key`
          }
        >
          <span className="font-latin block truncate">{provider.name}</span>
        </button>
      ))}
    </div>
  );
}
