import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { modelKeyStatusLabels } from "@/components/generation/generation-labels";
import { FigmaChevronDownIcon } from "@/components/icons/figma";
import type { ModelProvider } from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type ModelPickerProps = {
  providers: ModelProvider[];
  selectedProvider?: ModelProvider;
  open: boolean;
  surface?: "home" | "sidebar";
  onOpenChange: (open: boolean) => void;
  onSelectProvider: (providerId: string) => void;
};

export function ModelPicker({
  providers,
  selectedProvider,
  open,
  surface = "sidebar",
  onOpenChange,
  onSelectProvider
}: ModelPickerProps) {
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const isSidebarSurface = surface === "sidebar";
  const builtinProviders = providers.filter(
    (provider) => provider.source !== "user" && provider.enabled
  );
  const customProviders = providers.filter(
    (provider) => provider.source === "user" && provider.enabled
  );
  const providerGroups = [
    { id: "builtin", label: "内置模型", providers: builtinProviders },
    { id: "custom", label: "自定义模型", providers: customProviders }
  ].filter((group) => group.providers.length > 0);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        pickerRef.current?.contains(target)
      ) {
        return;
      }

      onOpenChange(false);
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    }

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [onOpenChange, open]);

  return (
    <div ref={pickerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        className={cn(
          "font-latin min-w-0 rounded-full text-sm font-normal text-[#8e8e90] hover:bg-zinc-100 hover:text-zinc-900",
          isSidebarSurface ? "h-[26px] w-auto justify-start gap-2 px-0" : "h-8 px-2.5"
        )}
        onClick={() => onOpenChange(!open)}
        title="选择生成模型"
        aria-label={
          selectedProvider
            ? `选择生成模型：${selectedProvider.name}`
            : "选择生成模型"
        }
        aria-expanded={open}
      >
        <span className={cn("truncate", isSidebarSurface ? "max-w-[130px]" : "max-w-[180px]")}>
          {selectedProvider?.name ?? "选择模型"}
        </span>
        <FigmaChevronDownIcon
          className={cn(
            "shrink-0 transition-transform",
            isSidebarSurface ? "h-[5px] w-[9px]" : "ml-1.5 h-[5px] w-[9px]",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </Button>

      {open ? (
        <div className="font-cjk absolute bottom-10 right-0 z-30 w-[320px] rounded-2xl border border-zinc-200 bg-white p-2 text-left shadow-[0_18px_60px_rgba(15,23,42,0.14)]">
          <div className="max-h-[320px] overflow-y-auto">
            {providerGroups.map((group) => (
              <div key={group.id} className="py-1">
                <div className="px-3 py-2 text-xs font-medium text-zinc-500">
                  {group.label}
                </div>
                {group.providers.map((provider) => (
                  <button
                    key={provider.id}
                    type="button"
                    className={cn(
                      "flex w-full min-w-0 items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition-colors",
                      "hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selectedProvider?.id === provider.id &&
                        provider.keyStatus === "valid"
                        ? "bg-blue-50"
                        : undefined
                    )}
                    onClick={() => onSelectProvider(provider.id)}
                  >
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-latin truncate text-sm font-semibold text-zinc-950">
                          {provider.name}
                        </span>
                        {provider.source === "user" ? (
                          <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] text-blue-600">
                            自定义
                          </span>
                        ) : null}
                      </span>
                      <span className="font-latin mt-1 block truncate text-xs text-zinc-500">
                        {provider.maskedKey ?? provider.defaultModel}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-xs",
                        provider.keyStatus === "valid"
                          ? "bg-blue-100 text-blue-600"
                          : "bg-zinc-100 text-zinc-500"
                      )}
                    >
                      {modelKeyStatusLabels[provider.keyStatus]}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
