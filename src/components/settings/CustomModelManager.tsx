import {
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Wand2,
  Power,
  Trash2,
  X
} from "lucide-react";
import { useMemo, useState } from "react";
import { modelKeyStatusLabels } from "@/components/generation/generation-labels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createCustomModel,
  deleteCustomModel,
  listModelProviders,
  testCustomModel,
  updateCustomModel
} from "@/lib/tauri/commands";
import type {
  GenerationRequest,
  ModelApiProtocol,
  ModelCapability,
  ModelProvider
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type CustomModelManagerProps = {
  providers: ModelProvider[];
  onProvidersChange: (providers: ModelProvider[]) => void;
};

type CustomModelFormValues = {
  name: string;
  providerType: ModelProvider["type"];
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  defaultSize: GenerationRequest["size"];
  defaultQuality: NonNullable<GenerationRequest["quality"]>;
  textToImage: boolean;
  imageToImage: boolean;
  textToVideo: boolean;
  imageToVideo: boolean;
  multiReference: boolean;
  multiOutput: boolean;
  maskEdit: boolean;
  removeBackground: boolean;
  upscale: boolean;
  expand: boolean;
  erase: boolean;
  fusion: boolean;
  enabled: boolean;
};

type FormMode =
  | { type: "create" }
  | { type: "edit"; provider: ModelProvider };

const DEFAULT_FORM_VALUES: CustomModelFormValues = {
  name: "",
  providerType: "custom",
  protocol: "openai_images",
  baseUrl: "https://api.openai.com/v1",
  modelId: "gpt-image-2",
  apiKey: "",
  defaultSize: "1024x1024",
  defaultQuality: "medium",
  textToImage: true,
  imageToImage: true,
  textToVideo: false,
  imageToVideo: false,
  multiReference: false,
  multiOutput: false,
  maskEdit: true,
  removeBackground: true,
  upscale: true,
  expand: true,
  erase: true,
  fusion: true,
  enabled: true
};

const SIZE_OPTIONS: GenerationRequest["size"][] = [
  "1024x1024",
  "1024x1536",
  "1536x1024"
];
const QUALITY_OPTIONS: NonNullable<GenerationRequest["quality"]>[] = [
  "low",
  "medium",
  "high"
];
const PROTOCOL_OPTIONS: ModelApiProtocol[] = [
  "openai_images",
  "openai_videos",
  "openai_responses",
  "image2_proxy",
  "custom_http"
];

export function CustomModelManager({
  providers,
  onProvidersChange
}: CustomModelManagerProps) {
  const customProviders = useMemo(
    () => providers.filter((provider) => provider.source === "user"),
    [providers]
  );
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [formValues, setFormValues] =
    useState<CustomModelFormValues>(DEFAULT_FORM_VALUES);
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [configSnippet, setConfigSnippet] = useState("");
  const canSave =
    Boolean(formValues.name.trim()) &&
    Boolean(formValues.baseUrl.trim()) &&
    Boolean(formValues.modelId.trim()) &&
    (formMode?.type === "edit" || Boolean(formValues.apiKey.trim())) &&
    !saving;

  function openCreateForm() {
    setFormMode({ type: "create" });
    setFormValues(DEFAULT_FORM_VALUES);
    setConfigSnippet("");
    setMessage("");
  }

  function openEditForm(provider: ModelProvider) {
    setFormMode({ type: "edit", provider });
    setFormValues(getFormValuesFromProvider(provider));
    setConfigSnippet("");
    setMessage("");
  }

  function handleExtractConfigSnippet() {
    const extracted = extractOpenAiImagesConfig(configSnippet);
    if (!extracted) {
      setMessage("没有识别到 Base URL、模型 ID 或 API key，请检查粘贴内容。");
      return;
    }
    const extractedModelId = extracted.modelId ?? formValues.modelId;
    const shouldEnableCanvasAi = isGptImageModelId(extractedModelId);

    setFormValues((currentValues) => ({
      ...currentValues,
      name: currentValues.name.trim() || extracted.name || "Mossx GPT Image",
      protocol: "openai_images",
      providerType: "custom",
      baseUrl: extracted.baseUrl ?? currentValues.baseUrl,
      modelId: extracted.modelId ?? currentValues.modelId,
      apiKey: extracted.apiKey ?? currentValues.apiKey,
      defaultSize: extracted.size ?? currentValues.defaultSize,
      defaultQuality: "medium",
      textToImage: true,
      imageToImage: shouldEnableCanvasAi ? true : currentValues.imageToImage,
      maskEdit: shouldEnableCanvasAi ? true : currentValues.maskEdit,
      removeBackground: shouldEnableCanvasAi ? true : currentValues.removeBackground,
      upscale: shouldEnableCanvasAi ? true : currentValues.upscale,
      expand: shouldEnableCanvasAi ? true : currentValues.expand,
      erase: shouldEnableCanvasAi ? true : currentValues.erase,
      fusion: shouldEnableCanvasAi ? true : currentValues.fusion,
      multiReference: shouldEnableCanvasAi ? true : currentValues.multiReference
    }));
    setMessage(
      shouldEnableCanvasAi
        ? "已识别为 OpenAI Images 兼容模型。画布会直接尝试图片编辑，如果上游拒绝请求会提示协议适配信息。"
        : "已从代码片段提取配置，请点“测试连接”确认。"
    );
  }

  async function refreshProviders(messageText: string) {
    const result = await listModelProviders();
    if (result.ok) {
      onProvidersChange(result.data);
    }
    setMessage(result.ok ? messageText : result.error.message);
  }

  async function handleTestConnection() {
    const savedKeyAvailable = formMode?.type === "edit" && Boolean(formMode.provider.maskedKey);
    if (!formValues.apiKey.trim() && !savedKeyAvailable) {
      setMessage("请输入 API key 后再测试连接。");
      return;
    }

    setTesting(true);
    setMessage("");
    const result = await testCustomModel({
      providerId: formMode?.type === "edit" ? formMode.provider.id : undefined,
      protocol: formValues.protocol,
      baseUrl: formValues.baseUrl,
      modelId: formValues.modelId,
      apiKey: formValues.apiKey.trim() || undefined
    });
    setTesting(false);
    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }

    setMessage(result.data.message ?? "自定义模型连接成功。");
  }

  async function handleSave() {
    if (!formMode || !canSave) {
      return;
    }

    setSaving(true);
    setMessage("");
    const capabilities = getCapabilitiesFromForm(formValues);
    const result =
      formMode.type === "create"
        ? await createCustomModel({
            name: formValues.name,
            providerType: formValues.providerType,
            protocol: formValues.protocol,
            baseUrl: formValues.baseUrl,
            modelId: formValues.modelId,
            apiKey: formValues.apiKey,
            defaultSize: formValues.defaultSize,
            defaultQuality: formValues.defaultQuality,
            capabilities,
            enabled: formValues.enabled
          })
        : await updateCustomModel({
            providerId: formMode.provider.id,
            patch: {
              name: formValues.name,
              providerType: formValues.providerType,
              protocol: formValues.protocol,
              baseUrl: formValues.baseUrl,
              modelId: formValues.modelId,
              defaultSize: formValues.defaultSize,
              defaultQuality: formValues.defaultQuality,
              capabilities,
              enabled: formValues.enabled
            },
            apiKey: formValues.apiKey.trim() || undefined
          });
    setSaving(false);

    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }

    const nextProviders =
      formMode.type === "create"
        ? [...providers, result.data]
        : providers.map((provider) =>
            provider.id === result.data.id ? result.data : provider
          );
    onProvidersChange(nextProviders);
    setFormMode(null);
    await refreshProviders(
      formMode.type === "create" ? "自定义模型已添加。" : "自定义模型已更新。"
    );
  }

  async function handleToggleProvider(provider: ModelProvider) {
    const result = await updateCustomModel({
      providerId: provider.id,
      patch: {
        enabled: !provider.enabled
      }
    });
    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }

    onProvidersChange(
      providers.map((item) => (item.id === provider.id ? result.data : item))
    );
    await refreshProviders(result.data.enabled ? "模型已启用。" : "模型已禁用。");
  }

  async function handleDeleteProvider() {
    if (!deleteTargetId) {
      return;
    }

    const result = await deleteCustomModel({ providerId: deleteTargetId });
    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }

    onProvidersChange(providers.filter((provider) => provider.id !== deleteTargetId));
    setDeleteTargetId(null);
    await refreshProviders("自定义模型已删除。");
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">自定义模型</h2>
          <p className="mt-1 text-sm text-zinc-500">
            支持 OpenAI Images 兼容协议；添加后会进入模型选择、画布生成和用量统计。
          </p>
        </div>
        <Button type="button" onClick={openCreateForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          添加自定义模型
        </Button>
      </div>

      {message ? (
        <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
          {message}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {customProviders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-4 py-8 text-center text-sm text-zinc-500 lg:col-span-2">
            还没有自定义模型。
          </div>
        ) : (
          customProviders.map((provider) => (
            <CustomModelCard
              key={provider.id}
              provider={provider}
              onEdit={openEditForm}
              onToggle={(item) => void handleToggleProvider(item)}
              onDelete={(providerId) => setDeleteTargetId(providerId)}
            />
          ))
        )}
      </div>

        {formMode ? (
        <CustomModelFormDialog
          mode={formMode}
          values={formValues}
          configSnippet={configSnippet}
          testing={testing}
          saving={saving}
          canSave={canSave}
          onChange={setFormValues}
          onConfigSnippetChange={setConfigSnippet}
          onExtractConfigSnippet={handleExtractConfigSnippet}
          onClose={() => setFormMode(null)}
          onTest={() => void handleTestConnection()}
          onSave={() => void handleSave()}
        />
      ) : null}

      {deleteTargetId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/30 px-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[420px] rounded-lg border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
            <h3 className="text-base font-semibold text-zinc-950">
              删除自定义模型
            </h3>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              删除后会从模型选择和用量列表中移除，本机保存的 key 也会一起删除。
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeleteTargetId(null)}
              >
                取消
              </Button>
              <Button type="button" onClick={() => void handleDeleteProvider()}>
                删除
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

type CustomModelCardProps = {
  provider: ModelProvider;
  onEdit: (provider: ModelProvider) => void;
  onToggle: (provider: ModelProvider) => void;
  onDelete: (providerId: string) => void;
};

function CustomModelCard({
  provider,
  onEdit,
  onToggle,
  onDelete
}: CustomModelCardProps) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-zinc-950">
              {provider.name}
            </h3>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
              自定义
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs",
                provider.enabled
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-zinc-200 text-zinc-600"
              )}
            >
              {provider.enabled ? "已启用" : "已禁用"}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-zinc-500">
            {provider.defaultModel}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconActionButton
            label={provider.enabled ? "禁用模型" : "启用模型"}
            onClick={() => onToggle(provider)}
          >
            <Power className="h-4 w-4" aria-hidden="true" />
          </IconActionButton>
          <IconActionButton label="编辑模型" onClick={() => onEdit(provider)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </IconActionButton>
          <IconActionButton label="删除模型" onClick={() => onDelete(provider.id)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </IconActionButton>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-zinc-500 sm:grid-cols-2">
        <span className="truncate">协议 {provider.protocol ?? "openai_images"}</span>
        <span className="truncate">
          key {modelKeyStatusLabels[provider.keyStatus]}
        </span>
        <span className="truncate sm:col-span-2">
          {provider.maskedKey ?? "未保存 key"}
        </span>
        <span className="truncate sm:col-span-2">
          {provider.baseUrl ?? provider.customConfig?.baseUrl ?? "未设置 Base URL"}
        </span>
      </div>
    </div>
  );
}

type CustomModelFormDialogProps = {
  mode: FormMode;
  values: CustomModelFormValues;
  configSnippet: string;
  testing: boolean;
  saving: boolean;
  canSave: boolean;
  onChange: (values: CustomModelFormValues) => void;
  onConfigSnippetChange: (value: string) => void;
  onExtractConfigSnippet: () => void;
  onClose: () => void;
  onTest: () => void;
  onSave: () => void;
};

function CustomModelFormDialog({
  mode,
  values,
  configSnippet,
  testing,
  saving,
  canSave,
  onChange,
  onConfigSnippetChange,
  onExtractConfigSnippet,
  onClose,
  onTest,
  onSave
}: CustomModelFormDialogProps) {
  const title = mode.type === "create" ? "添加自定义模型" : "编辑自定义模型";

  function updateField<Key extends keyof CustomModelFormValues>(
    key: Key,
    value: CustomModelFormValues[Key]
  ) {
    if (key === "protocol") {
      const nextProtocol = value as ModelApiProtocol;
      if (nextProtocol === "openai_videos") {
        onChange({
          ...values,
          protocol: nextProtocol,
          textToImage: false,
          imageToImage: false,
          textToVideo: true,
          imageToVideo: true,
          multiReference: false,
          maskEdit: false,
          removeBackground: false,
          upscale: false,
          expand: false,
          erase: false,
          fusion: false
        });
        return;
      }

      if (values.protocol === "openai_videos") {
        onChange({
          ...values,
          protocol: nextProtocol,
          textToImage: true,
          imageToImage: true,
          textToVideo: false,
          imageToVideo: false,
          maskEdit: true,
          removeBackground: true,
          upscale: true,
          expand: true,
          erase: true,
          fusion: true
        });
        return;
      }
    }

    onChange({ ...values, [key]: value });
  }

  function updateFields(patch: Partial<CustomModelFormValues>) {
    onChange({ ...values, ...patch });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/30 px-6 py-8 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-model-form-title"
    >
      <div className="max-h-full w-full max-w-[760px] overflow-y-auto rounded-lg border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="custom-model-form-title"
              className="text-lg font-semibold text-zinc-950"
            >
              {title}
            </h3>
            <p className="mt-1 text-sm text-zinc-500">
              支持 OpenAI Images 兼容图片模型；视频模型可使用 OpenAI Videos 兼容协议。
            </p>
          </div>
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
            onClick={onClose}
            aria-label="关闭自定义模型弹窗"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 rounded-lg border border-dashed border-zinc-200 bg-zinc-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-zinc-800">
                从代码片段提取配置
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                支持 Python requests / curl，自动识别 Base URL、模型 ID、API key 和尺寸。
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExtractConfigSnippet}
            >
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              提取
            </Button>
          </div>
          <Textarea
            className="mt-3 min-h-28 font-mono text-xs"
            value={configSnippet}
            onChange={(event) => onConfigSnippetChange(event.target.value)}
            placeholder={'requests.post("https://api.example.com/v1/images/generations", headers={"Authorization": "Bearer sk-..."}, json={"model": "gpt-image-2", "size": "1024x1024"})'}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="显示名称">
            <Input
              value={values.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="我的 GPT Image"
            />
          </Field>
          <Field label="模型 ID">
            <Input
              value={values.modelId}
              onChange={(event) => updateField("modelId", event.target.value)}
              placeholder="gpt-image-2"
            />
          </Field>
          <Field label="协议类型">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={values.protocol}
              onChange={(event) =>
                updateField("protocol", event.target.value as ModelApiProtocol)
              }
            >
              {PROTOCOL_OPTIONS.map((protocol) => (
                <option key={protocol} value={protocol}>
                  {protocol}
                </option>
              ))}
            </select>
          </Field>
          <Field label="服务商类型">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={values.providerType}
              onChange={(event) =>
                updateField("providerType", event.target.value as ModelProvider["type"])
              }
            >
              <option value="custom">OpenAI 兼容</option>
              <option value="openai">OpenAI</option>
              <option value="nano-banana">Nano Banana</option>
              <option value="midjourney">Midjourney</option>
            </select>
          </Field>
          <Field label="Base URL" className="md:col-span-2">
            <Input
              value={values.baseUrl}
              onChange={(event) => updateField("baseUrl", event.target.value)}
              placeholder="https://api.openai.com/v1"
            />
          </Field>
          <Field label={mode.type === "create" ? "API key" : "API key（留空则不更换）"}>
            <Input
              type="password"
              value={values.apiKey}
              onChange={(event) => updateField("apiKey", event.target.value)}
              placeholder={
                mode.type === "edit" && mode.provider.maskedKey
                  ? "输入新 key 才会替换已保存 key"
                  : "sk-..."
              }
            />
            {mode.type === "edit" && mode.provider.maskedKey ? (
              <p className="mt-2 text-xs text-zinc-500">
                已保存 key：{mode.provider.maskedKey}，留空保存会继续使用。
              </p>
            ) : null}
          </Field>
          <Field label="默认尺寸">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={values.defaultSize}
              onChange={(event) =>
                updateField("defaultSize", event.target.value as GenerationRequest["size"])
              }
            >
              {SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </Field>
          <Field label="默认质量">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={values.defaultQuality}
              onChange={(event) =>
                updateField(
                  "defaultQuality",
                  event.target.value as NonNullable<GenerationRequest["quality"]>
                )
              }
            >
              {QUALITY_OPTIONS.map((quality) => (
                <option key={quality} value={quality}>
                  {quality}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-center gap-2 pt-6">
            <input
              id="custom-model-enabled"
              type="checkbox"
              className="h-4 w-4 rounded border-zinc-300"
              checked={values.enabled}
              onChange={(event) => updateField("enabled", event.target.checked)}
            />
            <label htmlFor="custom-model-enabled" className="text-sm text-zinc-700">
              添加后启用
            </label>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2 rounded-lg bg-zinc-50 p-3 md:grid-cols-3">
          <CapabilityToggle
            label="文生图"
            checked={values.textToImage}
            onChange={(checked) => updateField("textToImage", checked)}
          />
          <CapabilityToggle
            label="参考图"
            checked={values.imageToImage}
            onChange={(checked) => updateField("imageToImage", checked)}
          />
          <CapabilityToggle
            label="多参考图"
            checked={values.multiReference}
            onChange={(checked) => updateField("multiReference", checked)}
          />
          <CapabilityToggle
            label="多图输出"
            checked={values.multiOutput}
            onChange={(checked) => updateField("multiOutput", checked)}
          />
          <CapabilityToggle
            label="文生视频"
            checked={values.textToVideo}
            onChange={(checked) => updateField("textToVideo", checked)}
          />
          <CapabilityToggle
            label="图生视频"
            checked={values.imageToVideo}
            onChange={(checked) => {
              updateFields({
                imageToVideo: checked,
                imageToImage: checked ? true : values.imageToImage
              });
            }}
          />
        </div>

        <div className="mt-4 rounded-lg border border-zinc-200 bg-white p-3">
          <div className="text-sm font-medium text-zinc-900">
            高级：限制图片编辑功能
          </div>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            OpenAI Images 兼容模型会优先直接尝试图片编辑。只有确认某个功能无法通过当前代理协议稳定使用时，才需要在这里关闭。
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-5">
            <CapabilityToggle
              label="去除背景"
              checked={values.removeBackground}
              onChange={(checked) => {
                updateFields({
                  removeBackground: checked,
                  maskEdit: checked ? true : values.maskEdit
                });
              }}
            />
            <CapabilityToggle
              label="无损放大"
              checked={values.upscale}
              onChange={(checked) => {
                updateFields({
                  upscale: checked,
                  imageToImage: checked ? true : values.imageToImage
                });
              }}
            />
            <CapabilityToggle
              label="图片扩展"
              checked={values.expand}
              onChange={(checked) => {
                updateFields({
                  expand: checked,
                  maskEdit: checked ? true : values.maskEdit
                });
              }}
            />
            <CapabilityToggle
              label="AI 橡皮擦"
              checked={values.erase}
              onChange={(checked) => {
                updateFields({
                  erase: checked,
                  maskEdit: checked ? true : values.maskEdit
                });
              }}
            />
            <CapabilityToggle
              label="多图融合"
              checked={values.fusion}
              onChange={(checked) => {
                updateFields({
                  fusion: checked,
                  multiReference: checked ? true : values.multiReference,
                  imageToImage: checked ? true : values.imageToImage
                });
              }}
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button type="button" variant="outline" onClick={onTest} disabled={testing || saving}>
            {testing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            测试连接
          </Button>
          <Button type="button" onClick={onSave} disabled={!canSave}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            保存
          </Button>
        </div>
      </div>
    </div>
  );
}

type FieldProps = {
  label: string;
  className?: string;
  children: React.ReactNode;
};

function Field({ label, className, children }: FieldProps) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="text-sm font-medium text-zinc-800">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

type CapabilityToggleProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function CapabilityToggle({ label, checked, onChange }: CapabilityToggleProps) {
  return (
    <label className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-zinc-700">
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-zinc-300"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

type IconActionButtonProps = {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
};

function IconActionButton({ label, children, onClick }: IconActionButtonProps) {
  return (
    <button
      type="button"
      className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-white hover:text-zinc-900"
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

function getFormValuesFromProvider(provider: ModelProvider): CustomModelFormValues {
  const capabilities = provider.capabilities ?? getDefaultCapabilities();

  return {
    name: provider.name,
    providerType: provider.type,
    protocol: provider.protocol ?? "openai_images",
    baseUrl: provider.baseUrl ?? provider.customConfig?.baseUrl ?? "https://api.openai.com/v1",
    modelId: provider.defaultModel,
    apiKey: "",
    defaultSize: provider.customConfig?.defaultSize ?? capabilities.supportedSizes[0] ?? "1024x1024",
    defaultQuality:
      provider.customConfig?.defaultQuality ??
      capabilities.supportedQualities[1] ??
      "medium",
    textToImage: capabilities.textToImage,
    imageToImage: capabilities.imageToImage,
    textToVideo: Boolean(capabilities.textToVideo),
    imageToVideo: Boolean(capabilities.imageToVideo),
    multiReference: capabilities.multiReference,
    multiOutput: capabilities.multiOutput,
    maskEdit: capabilities.maskEdit,
    removeBackground: Boolean(capabilities.canvasAiActions?.removeBackground),
    upscale: Boolean(capabilities.canvasAiActions?.upscale),
    expand: Boolean(capabilities.canvasAiActions?.expand),
    erase: Boolean(capabilities.canvasAiActions?.erase),
    fusion: Boolean(capabilities.canvasAiActions?.fusion),
    enabled: provider.enabled
  };
}

function getCapabilitiesFromForm(values: CustomModelFormValues): ModelCapability {
  const supportsCanvasAiActions =
    values.removeBackground ||
    values.upscale ||
    values.expand ||
    values.erase ||
    values.fusion;
  return {
    textToImage: values.textToImage,
    imageToImage: values.imageToImage,
    textToVideo: values.textToVideo,
    imageToVideo: values.imageToVideo,
    multiReference: values.multiReference || values.fusion,
    multiOutput: values.multiOutput,
    maskEdit: values.maskEdit,
    canvasAiActions:
      supportsCanvasAiActions
        ? {
            removeBackground: values.removeBackground,
            upscale: values.upscale,
            expand: values.expand,
            erase: values.erase,
            fusion: values.fusion,
            maxInputBytes: 50 * 1024 * 1024,
            maxMaskBytes: 10 * 1024 * 1024,
            maxExpandWidth: 4096,
            maxExpandHeight: 4096,
            maxFusionImages: 8,
            supportedInputFormats: ["png", "webp", "jpg", "jpeg"],
            supportedMaskFormats: ["png"],
            supportedOutputFormats: ["png", "webp"],
            upscaleScales: [2, 4]
          }
        : undefined,
    supportedSizes: SIZE_OPTIONS,
    supportedQualities: QUALITY_OPTIONS
  };
}

function getDefaultCapabilities(): ModelCapability {
  return {
    textToImage: true,
    imageToImage: true,
    textToVideo: false,
    imageToVideo: false,
    multiReference: false,
    multiOutput: false,
    maskEdit: true,
    canvasAiActions: {
      removeBackground: true,
      upscale: true,
      expand: true,
      erase: true,
      fusion: true,
      maxInputBytes: 50 * 1024 * 1024,
      maxMaskBytes: 10 * 1024 * 1024,
      maxExpandWidth: 4096,
      maxExpandHeight: 4096,
      maxFusionImages: 8,
      supportedInputFormats: ["png", "webp", "jpg", "jpeg"],
      supportedMaskFormats: ["png"],
      supportedOutputFormats: ["png", "webp"],
      upscaleScales: [2, 4]
    },
    supportedSizes: SIZE_OPTIONS,
    supportedQualities: QUALITY_OPTIONS
  };
}

function isGptImageModelId(modelId: string) {
  return modelId.trim().startsWith("gpt-image-");
}

type ExtractedOpenAiImagesConfig = {
  name?: string;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  size?: GenerationRequest["size"];
};

function extractOpenAiImagesConfig(
  snippet: string
): ExtractedOpenAiImagesConfig | null {
  const source = snippet.trim();
  if (!source) {
    return null;
  }

  const endpoint =
    getFirstMatch(source, /requests\.post\(\s*["']([^"']+)["']/i) ??
    getFirstMatch(source, /curl\s+(?:-[A-Za-z]\s+[^ ]+\s+)*["']?(https?:\/\/[^\s"']+)/i) ??
    getFirstMatch(source, /https?:\/\/[^\s"']+\/images\/generations/i);
  const baseUrl = endpoint ? endpoint.replace(/\/images\/generations\/?$/i, "") : undefined;
  const modelId =
    getJsonLikeValue(source, "model") ??
    getFirstMatch(source, /model=([A-Za-z0-9_.:-]+)/i);
  const apiKey =
    getFirstMatch(source, /Authorization["']?\s*:\s*["']Bearer\s+([^"']+)["']/i) ??
    getFirstMatch(source, /Bearer\s+([A-Za-z0-9._-]+)/i);
  const size = normalizeGenerationSize(getJsonLikeValue(source, "size"));

  if (!baseUrl && !modelId && !apiKey && !size) {
    return null;
  }

  return {
    name: undefined,
    baseUrl,
    modelId,
    apiKey,
    size
  };
}

function getJsonLikeValue(source: string, key: string) {
  return getFirstMatch(
    source,
    new RegExp(`["']${key}["']\\s*:\\s*["']([^"']+)["']`, "i")
  );
}

function getFirstMatch(source: string, pattern: RegExp) {
  return source.match(pattern)?.[1]?.trim();
}

function normalizeGenerationSize(value?: string) {
  if (!value) {
    return undefined;
  }

  return SIZE_OPTIONS.find((size) => size === value.trim());
}
