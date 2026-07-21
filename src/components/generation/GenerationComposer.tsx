import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AttachmentStrip } from "@/components/generation/AttachmentStrip";
import { ModelPicker } from "@/components/generation/ModelPicker";
import {
  FigmaBrainIcon,
  FigmaComposerImageIcon,
  FigmaStopIcon,
  FigmaSubmitArrowIcon
} from "@/components/icons/figma";
import type {
  ComposerAttachment,
  ComposerToolMode,
  GenerationDraft,
  GenerationComposerSubmit,
  ModelProvider
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type GenerationComposerProps = {
  providers: ModelProvider[];
  selectedProvider?: ModelProvider;
  modelPickerOpen: boolean;
  isSubmitting: boolean;
  statusMessage?: string;
  draft?: GenerationDraft | null;
  headerSlot?: ReactNode;
  headerSlotPlacement?: "block" | "input";
  placeholder?: string;
  submitOnEnter?: boolean;
  surface?: "home" | "sidebar";
  autoFocus?: boolean;
  showIdleCaret?: boolean;
  onModelPickerOpenChange: (open: boolean) => void;
  onSelectProvider: (providerId: string) => void;
  onSubmitGeneration: (request: GenerationComposerSubmit) => Promise<boolean>;
  onStopGeneration?: () => void;
  onActiveToolChange?: (tool: ComposerToolMode) => void;
};

export function GenerationComposer({
  providers,
  selectedProvider,
  modelPickerOpen,
  isSubmitting,
  statusMessage,
  draft = null,
  headerSlot,
  headerSlotPlacement = "block",
  placeholder = "让 image2 帮你完成你要的一切",
  submitOnEnter = false,
  surface = "sidebar",
  autoFocus = false,
  showIdleCaret = false,
  onModelPickerOpenChange,
  onSelectProvider,
  onSubmitGeneration,
  onStopGeneration,
  onActiveToolChange
}: GenerationComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [thinkingEnabled, setThinkingEnabled] = useState(false);
  const [stopLocked, setStopLocked] = useState(false);
  const [promptFocused, setPromptFocused] = useState(false);
  const appliedDraftIdRef = useRef<string | null>(null);
  const trimmedPrompt = prompt.trim();
  const canAttemptSend = trimmedPrompt.length > 0 && !isSubmitting;
  const showCustomIdleCaret = showIdleCaret && prompt.length === 0 && promptFocused;
  const isSidebarSurface = surface === "sidebar";
  const showInputHeaderSlot =
    isSidebarSurface && headerSlotPlacement === "input" && Boolean(headerSlot);
  const hasSidebarExtraContent =
    isSidebarSurface && (Boolean(headerSlot) || attachments.length > 0 || Boolean(statusMessage));

  useEffect(() => {
    if (!draft || appliedDraftIdRef.current === draft.id) {
      return;
    }

    appliedDraftIdRef.current = draft.id;
    setPrompt(draft.prompt);
    setAttachments(draft.attachments ?? []);
  }, [draft]);

  useEffect(() => {
    if (!autoFocus) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [autoFocus]);

  function addFiles(files: FileList | null) {
    if (!files || files.length === 0) {
      return;
    }

    const nextAttachments = Array.from(files)
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, 4)
      .map((file) => ({
        id: `${file.name}-${file.lastModified}`,
        name: file.name,
        previewUrl: URL.createObjectURL(file)
      }));

    if (nextAttachments.length === 0) {
      return;
    }

    setAttachments((current) => [...current, ...nextAttachments].slice(0, 6));
    onActiveToolChange?.("reference");
  }

  function handleRemoveAttachment(id: string) {
    setAttachments((current) => {
      const removed = current.find((attachment) => attachment.id === id);
      if (removed?.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(removed.previewUrl);
      }

      return current.filter((attachment) => attachment.id !== id);
    });
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  }

  async function handleSubmit() {
    const normalizedPrompt = prompt.trim();
    if (!normalizedPrompt || isSubmitting) {
      return;
    }

    const submittedAttachments = attachments;
    setPrompt("");
    setAttachments([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    const submitted = await onSubmitGeneration({
      prompt: normalizedPrompt,
      thinkingEnabled,
      attachmentIds: submittedAttachments.map((attachment) => attachment.id),
      attachments: submittedAttachments
    });
    if (!submitted) {
      setPrompt(normalizedPrompt);
      setAttachments(submittedAttachments);
      return;
    }
  }

  function handleStopClick() {
    if (stopLocked) {
      return;
    }

    setStopLocked(true);
    onStopGeneration?.();
    window.setTimeout(() => setStopLocked(false), 400);
  }

  function handlePromptKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!submitOnEnter || event.nativeEvent.isComposing) {
      return;
    }

    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    void handleSubmit();
  }

  return (
    <div
      className={cn(
        "font-cjk mx-auto w-full border bg-white",
        isSidebarSurface
          ? cn(
              "mt-0 max-w-none rounded-[18px] border-[#e5e5e2] px-4 pb-2 pt-2 shadow-[0_4px_4px_0_#f6f6f6]",
              hasSidebarExtraContent ? "min-h-[118px]" : "h-[118px]"
            )
          : "mt-6 max-w-[731px] rounded-[24px] border-[#E1E4EA] px-4 py-3 shadow-[0_22px_58px_rgba(15,23,42,0.095),0_6px_18px_rgba(15,23,42,0.045)]"
      )}
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      {showInputHeaderSlot ? null : headerSlot}
      <AttachmentStrip
        attachments={attachments}
        onRemove={handleRemoveAttachment}
      />
      <div
        className={cn(
          "relative",
          showInputHeaderSlot &&
            "flex min-h-[64px] flex-wrap items-start gap-x-2 gap-y-1"
        )}
      >
        {showInputHeaderSlot ? (
          <div className="shrink-0 pt-0.5 [&>*]:mb-0">{headerSlot}</div>
        ) : null}
        {showCustomIdleCaret ? (
          <span
            className="pointer-events-none absolute left-3 top-0 h-7 w-[2px] rounded-full bg-zinc-950 animate-[image2-caret-blink_1s_steps(1)_infinite]"
            aria-hidden="true"
          />
        ) : null}
        <Textarea
          ref={textareaRef}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onFocus={() => setPromptFocused(true)}
          onBlur={() => setPromptFocused(false)}
          onKeyDown={handlePromptKeyDown}
          placeholder={placeholder}
          className={cn(
            "border-0 bg-transparent p-0 text-sm leading-7 text-zinc-900 shadow-none outline-none placeholder:text-[#b2b2b1] focus-visible:ring-0 focus-visible:ring-offset-0",
            isSidebarSurface
              ? showInputHeaderSlot
                ? "min-h-9 min-w-[140px] flex-1 basis-[180px] w-auto"
                : "min-h-[64px]"
              : "min-h-[58px]",
            showCustomIdleCaret ? "caret-transparent" : "caret-zinc-950",
            showIdleCaret ? "pl-3" : undefined
          )}
        />
      </div>
      {statusMessage ? (
        <div className="mt-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          {statusMessage}
        </div>
      ) : null}
      <div
        className={cn(
          "mt-2 flex items-center justify-between gap-4",
          isSidebarSurface ? "h-7" : undefined
        )}
      >
        <div className={cn("flex items-center gap-2", isSidebarSurface ? "h-7 -ml-[5px]" : undefined)}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              addFiles(event.target.files);
              event.currentTarget.value = "";
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              "rounded-full text-zinc-900 hover:bg-zinc-100",
              isSidebarSurface ? "h-[26px] w-[26px]" : "h-8 w-8"
            )}
            onClick={() => {
              fileInputRef.current?.click();
            }}
            aria-label="添加参考图片"
          >
            <FigmaComposerImageIcon className="h-[18px] w-[18px]" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={thinkingEnabled ? "default" : "ghost"}
            size="icon"
            className={cn(
              "rounded-full",
              isSidebarSurface ? "h-[26px] w-[26px]" : "h-8 w-8",
              thinkingEnabled
                ? "bg-zinc-950 text-white"
                : "text-zinc-900 hover:bg-zinc-100"
            )}
            onClick={() => setThinkingEnabled((enabled) => !enabled)}
            title="切换思考模式"
            aria-label="切换思考模式"
          >
            <FigmaBrainIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <ModelPicker
            providers={providers}
            selectedProvider={selectedProvider}
            open={modelPickerOpen}
            surface={surface}
            onOpenChange={(open) => {
              onActiveToolChange?.("model");
              onModelPickerOpenChange(open);
            }}
            onSelectProvider={onSelectProvider}
          />
          {isSubmitting ? (
            <Button
              type="button"
              size="icon"
              className={cn(
                "rounded-full bg-zinc-950 text-white hover:bg-zinc-800",
                isSidebarSurface ? "h-7 w-7" : "h-[31px] w-[31px]"
              )}
              onClick={handleStopClick}
              disabled={stopLocked || !onStopGeneration}
              title="停止当前生成"
              aria-label="停止生成"
            >
              <FigmaStopIcon
                className={cn(isSidebarSurface ? "h-5 w-5" : "h-3.5 w-3.5")}
                aria-hidden="true"
              />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              className={cn(
                "rounded-full",
                isSidebarSurface ? "h-7 w-7" : "h-[31px] w-[31px]",
                canAttemptSend
                  ? "bg-zinc-500 text-white hover:bg-zinc-700"
                  : "bg-zinc-400 text-white hover:bg-zinc-400"
              )}
              onClick={handleSubmit}
              disabled={!canAttemptSend}
              aria-label="发送生成请求"
            >
              <FigmaSubmitArrowIcon className="h-[18px] w-[18px]" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
