import { ImagePlus, type LucideIcon } from "lucide-react";
import { ModelQuickSelect } from "@/components/generation/ModelQuickSelect";
import type {
  ComposerToolMode,
  ModelProvider
} from "@/features/generation/types";

type ComposerToolPanelProps = {
  mode: ComposerToolMode;
  providers: ModelProvider[];
  selectedProviderId: string;
  onSelectProvider: (providerId: string) => void;
};

export function ComposerToolPanel({
  mode,
  providers,
  selectedProviderId,
  onSelectProvider
}: ComposerToolPanelProps) {
  if (mode === "model") {
    return (
      <ModelQuickSelect
        providers={providers}
        selectedProviderId={selectedProviderId}
        onSelect={onSelectProvider}
      />
    );
  }

  const content = toolPanelContent[mode];
  const Icon = content.icon;
  return (
    <div className="mx-auto mt-4 flex w-full max-w-[731px] items-center justify-center gap-3 rounded-xl border border-[#e5e5e2] bg-white px-4 py-3 text-left">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-zinc-950">
          {content.title}
        </div>
        <p className="mt-1 text-xs text-zinc-500">{content.description}</p>
      </div>
    </div>
  );
}

const toolPanelContent = {
  reference: {
    icon: ImagePlus,
    title: "参考图",
    description: "已添加的参考图会显示在这里，可继续从输入框左侧添加图片。"
  }
} satisfies Record<
  Exclude<ComposerToolMode, "model">,
  {
    icon: LucideIcon;
    title: string;
    description: string;
  }
>;
