import { Eraser, Expand, Loader2, Sparkles, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CanvasUpscaleResolutionMenu } from "@/components/canvas/CanvasUpscaleResolutionMenu";
import type {
  CanvasAiActionKind,
  CanvasAiActionRunOptions,
  CanvasUpscaleRequest
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

export type CanvasAiActionButtonState = {
  action: CanvasAiActionKind;
  label: string;
  disabled: boolean;
  running: boolean;
  reason?: string;
};

type CanvasImageAiActionBarProps = {
  removeBackground: CanvasAiActionButtonState;
  upscale: CanvasAiActionButtonState;
  expand: CanvasAiActionButtonState;
  erase: CanvasAiActionButtonState;
  sourceWidth: number;
  sourceHeight: number;
  onRunAction: (
    action: CanvasAiActionKind,
    options?: CanvasAiActionRunOptions
  ) => void;
  onConfigureKey: () => void;
  onDisabledAction?: (reason: string) => void;
  onUpscaleMenuOpenChange?: (open: boolean) => void;
};

export function CanvasImageAiActionBar({
  removeBackground,
  upscale,
  expand,
  erase,
  sourceWidth,
  sourceHeight,
  onRunAction,
  onConfigureKey,
  onDisabledAction,
  onUpscaleMenuOpenChange
}: CanvasImageAiActionBarProps) {
  const [upscaleMenuOpen, setUpscaleMenuOpen] = useState(false);
  const upscaleButtonRef = useRef<HTMLDivElement | null>(null);
  const visibleUpscaleMenuOpen =
    upscaleMenuOpen && !upscale.disabled && !upscale.running;

  useEffect(() => {
    onUpscaleMenuOpenChange?.(visibleUpscaleMenuOpen);
    return () => onUpscaleMenuOpenChange?.(false);
  }, [onUpscaleMenuOpenChange, visibleUpscaleMenuOpen]);

  useEffect(() => {
    if (!visibleUpscaleMenuOpen) {
      return;
    }

    function closeOnOutside(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        upscaleButtonRef.current?.contains(target)
      ) {
        return;
      }
      setUpscaleMenuOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUpscaleMenuOpen(false);
      }
    }

    window.addEventListener("pointerdown", closeOnOutside, true);
    window.addEventListener("keydown", closeOnEscape, true);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutside, true);
      window.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [visibleUpscaleMenuOpen]);

  function handleSelectUpscale(request: CanvasUpscaleRequest) {
    setUpscaleMenuOpen(false);
    onRunAction("upscale", { upscale: request });
  }

  return (
    <div
      className="pointer-events-none flex h-12 items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 p-1.5 shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur"
    >
      <AiActionButton
        state={removeBackground}
        icon="remove"
        onRunAction={onRunAction}
        onConfigureKey={onConfigureKey}
        onDisabledAction={onDisabledAction}
      />
      <div ref={upscaleButtonRef} className="pointer-events-auto relative">
        <AiActionButton
          state={upscale}
          icon="upscale"
          onRunAction={(action) => {
            if (upscale.running) {
              return;
            }
            setUpscaleMenuOpen((open) =>
              action === "upscale" ? !visibleUpscaleMenuOpen : open
            );
          }}
          onConfigureKey={onConfigureKey}
          onDisabledAction={onDisabledAction}
        />
        {visibleUpscaleMenuOpen ? (
          <CanvasUpscaleResolutionMenu
            sourceWidth={sourceWidth}
            sourceHeight={sourceHeight}
            onSelect={handleSelectUpscale}
          />
        ) : null}
      </div>
      <AiActionButton
        state={expand}
        icon="expand"
        onRunAction={onRunAction}
        onConfigureKey={onConfigureKey}
        onDisabledAction={onDisabledAction}
      />
      <AiActionButton
        state={erase}
        icon="erase"
        onRunAction={onRunAction}
        onConfigureKey={onConfigureKey}
        onDisabledAction={onDisabledAction}
      />
    </div>
  );
}

function AiActionButton({
  state,
  icon,
  onRunAction,
  onConfigureKey,
  onDisabledAction
}: {
  state: CanvasAiActionButtonState;
  icon: "remove" | "upscale" | "expand" | "erase";
  onRunAction: (action: CanvasAiActionKind) => void;
  onConfigureKey: () => void;
  onDisabledAction?: (reason: string) => void;
}) {
  const needsKey = state.reason?.includes("key") || state.reason?.includes("Key");
  const title = state.running
    ? `正在处理：${state.label}`
    : state.reason ?? state.label;
  const Icon =
    state.running
      ? Loader2
      : icon === "remove"
        ? Sparkles
        : icon === "upscale"
          ? ZoomIn
          : icon === "expand"
            ? Expand
            : Eraser;

  return (
    <button
      type="button"
      className={cn(
        "pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        state.disabled
          ? "border-zinc-200 bg-zinc-50 text-zinc-400"
          : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300 hover:bg-zinc-50"
      )}
      title={title}
      aria-label={title}
      disabled={state.running}
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (state.running) {
          return;
        }
        if (state.disabled) {
          if (needsKey) {
            onConfigureKey();
          } else if (state.reason) {
            onDisabledAction?.(state.reason);
          }
          return;
        }
        onRunAction(state.action);
      }}
    >
      <Icon
        className={cn("h-[18px] w-[18px]", state.running && "animate-spin")}
        aria-hidden="true"
      />
    </button>
  );
}
