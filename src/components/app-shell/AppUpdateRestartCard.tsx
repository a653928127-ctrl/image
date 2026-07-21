import { Loader2, RefreshCcw } from "lucide-react";
import type { UseAppUpdaterResult } from "@/hooks/useAppUpdater";
import { cn } from "@/lib/utils/cn";

type AppUpdateRestartCardProps = {
  collapsed: boolean;
  updater: UseAppUpdaterResult;
};

export function AppUpdateRestartCard({
  collapsed,
  updater
}: AppUpdateRestartCardProps) {
  const { status, update, restart } = updater;
  const isVisible =
    Boolean(update) &&
    (status === "preparing" || status === "ready" || status === "restarting");

  if (!isVisible || !update) {
    return null;
  }

  const isPreparing = status === "preparing";
  const isRestarting = status === "restarting";
  const title = isPreparing ? "正在准备新版本" : "新版本已准备好";

  if (collapsed) {
    return (
      <button
        type="button"
        className={cn(
          "mb-3 flex h-11 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          isPreparing || isRestarting ? "cursor-default opacity-80" : ""
        )}
        onClick={() => {
          if (!isPreparing && !isRestarting) {
            void restart();
          }
        }}
        disabled={isPreparing || isRestarting}
        aria-label={isPreparing ? "正在准备新版本" : "新版本已准备好，点击重启"}
        title={isPreparing ? "正在准备新版本" : "新版本已准备好，点击重启"}
      >
        {isPreparing || isRestarting ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCcw className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <div className="mb-5 rounded-[22px] border border-zinc-100 bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.10)]">
      <div className="text-lg font-medium leading-snug text-zinc-950">{title}</div>
      <div className="mt-2 text-lg leading-snug text-zinc-950">V{update.version}</div>
      <button
        type="button"
        className="mt-4 inline-flex h-11 items-center justify-center rounded-full bg-black px-7 text-base font-medium text-white transition hover:bg-zinc-800 disabled:cursor-default disabled:bg-zinc-300"
        onClick={() => void restart()}
        disabled={isPreparing || isRestarting}
      >
        {isPreparing ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            准备中
          </>
        ) : isRestarting ? (
          "正在重启..."
        ) : (
          "重启"
        )}
      </button>
    </div>
  );
}
