import { Loader2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ModelProvider } from "@/features/generation/types";

type ModelKeyDialogProps = {
  open: boolean;
  provider?: ModelProvider;
  errorMessage?: string;
  isSubmitting: boolean;
  onClose: () => void;
  onVerify: (key: string, baseUrl?: string) => void;
};

export function ModelKeyDialog({
  open,
  provider,
  errorMessage,
  isSubmitting,
  onClose,
  onVerify
}: ModelKeyDialogProps) {
  if (!open || !provider) {
    return null;
  }

  return (
    <ModelKeyDialogFrame
      key={provider.id}
      provider={provider}
      errorMessage={errorMessage}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onVerify={onVerify}
    />
  );
}

type ModelKeyDialogFrameProps = {
  provider: ModelProvider;
  errorMessage?: string;
  isSubmitting: boolean;
  onClose: () => void;
  onVerify: (key: string, baseUrl?: string) => void;
};

function ModelKeyDialogFrame({
  provider,
  errorMessage,
  isSubmitting,
  onClose,
  onVerify
}: ModelKeyDialogFrameProps) {
  const [keyInput, setKeyInput] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "");
  const canSubmit = keyInput.trim().length > 0 && !isSubmitting;
  const canConfigureBaseUrl =
    provider.id === "openai-gpt-image2" ||
    provider.protocol === "openai_images" ||
    provider.customConfig?.protocol === "openai_images";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/30 px-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-key-dialog-title"
    >
      <div className="w-full max-w-[460px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="model-key-dialog-title"
              className="truncate text-lg font-semibold text-zinc-950"
            >
              填写 {provider.name} key
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              使用该模型生成前，需要先配置可用 key。key 会保存到本机安全存储中。
            </p>
          </div>
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
            onClick={onClose}
            aria-label="关闭 key 填写弹窗"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-zinc-800">模型 key</span>
            <Input
              className="mt-2 h-11"
              type="password"
              value={keyInput}
              placeholder="sk-..."
              autoFocus
              onChange={(event) => setKeyInput(event.target.value)}
            />
          </label>
          {canConfigureBaseUrl ? (
            <label className="block">
              <span className="text-sm font-medium text-zinc-800">
                Base URL
              </span>
              <Input
                className="mt-2 h-11"
                value={baseUrl}
                placeholder="https://api.example.com/v1"
                onChange={(event) => setBaseUrl(event.target.value)}
              />
            </label>
          ) : null}
        </div>

        {errorMessage ? (
          <div className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={() => onVerify(keyInput, baseUrl.trim() || undefined)}
            disabled={!canSubmit}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            验证并使用
          </Button>
        </div>
      </div>
    </div>
  );
}
