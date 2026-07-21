import { useEffect, useMemo, useRef, useState } from "react";
import { CustomModelManager } from "@/components/settings/CustomModelManager";
import { KeyQuotaTable } from "@/components/settings/KeyQuotaTable";
import { KeyRemainingTimeTable } from "@/components/settings/KeyRemainingTimeTable";
import { KeyUsageDataTable } from "@/components/settings/KeyUsageDataTable";
import { KeyUsageOverview } from "@/components/settings/KeyUsageOverview";
import { KeyUsageProviderCard } from "@/components/settings/KeyUsageProviderCard";
import { Button } from "@/components/ui/button";
import {
  getAppVersion,
  listKeyUsage,
  openExternalUrl,
  refreshKeyUsage
} from "@/lib/tauri/commands";
import {
  loadKeyUsageCache,
  saveKeyUsageCache
} from "@/lib/key-usage/key-usage-storage";
import type { KeyUsageEvent, ModelProvider } from "@/features/generation/types";

type AccountSettingsPageProps = {
  providers: ModelProvider[];
  onProvidersChange: (providers: ModelProvider[]) => void;
  onChangeProviderKey: (providerId: string) => void;
};

type LoadStatus = "idle" | "loading" | "ready" | "failed";

export function AccountSettingsPage({
  providers,
  onProvidersChange,
  onChangeProviderKey
}: AccountSettingsPageProps) {
  const cachedUsage = useMemo(() => loadKeyUsageCache(), []);
  const [usageProviders, setUsageProviders] = useState<ModelProvider[]>(
    () => cachedUsage?.providers ?? providers
  );
  const [usageEvents, setUsageEvents] = useState<KeyUsageEvent[]>(
    () => cachedUsage?.usageEvents ?? []
  );
  const [status, setStatus] = useState<LoadStatus>(
    cachedUsage ? "ready" : "idle"
  );
  const [message, setMessage] = useState("");
  const [versionLabel, setVersionLabel] = useState("Image2");
  const [refreshingProviderId, setRefreshingProviderId] = useState<string | null>(
    null
  );
  const latestProvidersRef = useRef(providers);
  const onProvidersChangeRef = useRef(onProvidersChange);
  const mergedProviders = useMemo(
    () => mergeProvidersWithUsage(providers, usageProviders),
    [providers, usageProviders]
  );
  const configuredProviders = useMemo(
    () =>
      mergedProviders.filter(
        (provider) => provider.keyStatus === "valid" || Boolean(provider.maskedKey)
      ),
    [mergedProviders]
  );
  const unconfiguredProviders = useMemo(
    () =>
      mergedProviders.filter(
        (provider) => provider.keyStatus !== "valid" && !provider.maskedKey
      ),
    [mergedProviders]
  );

  useEffect(() => {
    latestProvidersRef.current = providers;
  }, [providers]);

  useEffect(() => {
    onProvidersChangeRef.current = onProvidersChange;
  }, [onProvidersChange]);

  useEffect(() => {
    let cancelled = false;
    async function loadVersion() {
      const result = await getAppVersion();
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setVersionLabel(`${result.data.productName} v${result.data.version}`);
      }
    }

    void loadVersion();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadUsage() {
      setStatus((currentStatus) =>
        currentStatus === "ready" ? currentStatus : "loading"
      );
      const result = await listKeyUsage({ includeEvents: true });
      if (cancelled) {
        return;
      }

      if (!result.ok) {
        setStatus("failed");
        setMessage(result.error.message);
        return;
      }

      setStatus("ready");
      setMessage("");
      setUsageProviders(result.data.providers);
      setUsageEvents(sortUsageEvents(result.data.usageEvents));
      onProvidersChangeRef.current(
        mergeProvidersWithUsage(latestProvidersRef.current, result.data.providers)
      );
      saveKeyUsageCache(result.data.providers, result.data.usageEvents);
    }

    void loadUsage();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRefreshProvider(providerId: string) {
    setRefreshingProviderId(providerId);
    const result = await refreshKeyUsage({ providerId });
    setRefreshingProviderId(null);

    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }

    const nextUsageEvents = sortUsageEvents(
      replaceProviderEvents(usageEvents, result.data.usageEvents, providerId)
    );
    const nextUsageProviders = upsertProviderUsage(
      usageProviders,
      result.data.provider
    );
    const nextProviders = upsertProviderUsage(mergedProviders, result.data.provider);
    setUsageProviders((currentProviders) =>
      upsertProviderUsage(currentProviders, result.data.provider)
    );
    setUsageEvents(nextUsageEvents);
    onProvidersChange(nextProviders);
    saveKeyUsageCache(nextUsageProviders, nextUsageEvents);
    setMessage("用量已刷新。");
  }

  async function handleRefreshAllProviders() {
    setRefreshingProviderId("all");
    const results = await Promise.all(
      configuredProviders.map((provider) =>
        refreshKeyUsage({ providerId: provider.id })
      )
    );
    setRefreshingProviderId(null);

    const failed = results.find((result) => !result.ok);
    const successful = results
      .filter((result) => result.ok)
      .map((result) => result.data);

    if (successful.length > 0) {
      const nextUsageProviders = successful.reduce(
        (currentProviders, item) => upsertProviderUsage(currentProviders, item.provider),
        usageProviders
      );
      const refreshedProviderIds = new Set(
        successful.map((item) => item.provider.id)
      );
      const nextEvents = sortUsageEvents([
        ...successful.flatMap((item) => item.usageEvents),
        ...usageEvents.filter(
          (event) => !refreshedProviderIds.has(event.providerId)
        )
      ]);
      const nextProviders = mergeProvidersWithUsage(providers, nextUsageProviders);
      setUsageProviders(nextUsageProviders);
      setUsageEvents(nextEvents);
      onProvidersChange(nextProviders);
      saveKeyUsageCache(nextProviders, nextEvents);
    }

    setMessage(failed && !failed.ok ? failed.error.message : "全部用量已刷新。");
  }

  async function handleOpenBilling(url: string) {
    const result = await openExternalUrl({ url });
    setMessage(result.ok ? "已打开官方账单页面。" : result.error.message);
  }

  return (
    <div className="scrollbar-subtle h-full overflow-y-auto bg-zinc-50 px-8 py-8">
      <div className="mx-auto w-full max-w-[1280px] space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-zinc-950">
              账号设置 & key
            </h1>
            <p className="mt-2 max-w-[760px] text-sm leading-6 text-zinc-500">
              key 由 Tauri 后端管理；这里展示脱敏状态、本机生成统计和平台可返回的用量信息。
            </p>
            <div className="mt-3 inline-flex rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600">
              {versionLabel}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleRefreshAllProviders()}
            disabled={Boolean(refreshingProviderId) || configuredProviders.length === 0}
          >
            刷新全部
          </Button>
        </div>

        <KeyUsageOverview
          providers={configuredProviders}
          totalProviderCount={mergedProviders.length}
          usageEvents={usageEvents}
        />

        <CustomModelManager
          providers={mergedProviders}
          onProvidersChange={onProvidersChange}
        />

        {message || status === "loading" ? (
          <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-600">
            {status === "loading" ? "正在同步 key 用量..." : message}
          </div>
        ) : null}

        {unconfiguredProviders.length > 0 ? (
          <section className="rounded-lg border border-dashed border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">
                  未配置 key 的模型
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  这些模型只保留填写入口，保存并验证 key 后才会展示用量数据。
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {unconfiguredProviders.map((provider) => (
                <div
                  key={provider.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-zinc-100 bg-zinc-50 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-zinc-900">
                      {provider.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">
                      默认模型 {provider.defaultModel}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onChangeProviderKey(provider.id)}
                  >
                    填写 key
                  </Button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="space-y-3">
          {configuredProviders.map((provider) => (
            <KeyUsageProviderCard
              key={provider.id}
              provider={provider}
              refreshing={
                refreshingProviderId === provider.id ||
                refreshingProviderId === "all"
              }
              onRefresh={(providerId) => void handleRefreshProvider(providerId)}
              onChangeKey={onChangeProviderKey}
              onOpenBilling={(url) => void handleOpenBilling(url)}
            />
          ))}
        </div>

        {configuredProviders.length > 0 ? (
          <>
            <KeyUsageDataTable providers={configuredProviders} events={usageEvents} />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <KeyRemainingTimeTable providers={configuredProviders} />
              <KeyQuotaTable providers={configuredProviders} />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function mergeProvidersWithUsage(
  baseProviders: ModelProvider[],
  usageProviders: ModelProvider[]
) {
  const usageProviderById = new Map(
    usageProviders.map((provider) => [provider.id, provider])
  );
  const merged = baseProviders.map((provider) => {
    const usageProvider = usageProviderById.get(provider.id);
    if (!usageProvider) {
      return provider;
    }

    return {
      ...provider,
      keyStatus: usageProvider.keyStatus ?? provider.keyStatus,
      maskedKey: usageProvider.maskedKey ?? provider.maskedKey,
      billingMode: usageProvider.billingMode ?? provider.billingMode,
      usage: usageProvider.usage ?? provider.usage,
      updatedAt: usageProvider.updatedAt ?? provider.updatedAt
    };
  });

  for (const provider of usageProviders) {
    if (!baseProviders.some((item) => item.id === provider.id)) {
      merged.push(provider);
    }
  }

  return merged;
}

function upsertProviderUsage(providers: ModelProvider[], provider: ModelProvider) {
  const exists = providers.some((item) => item.id === provider.id);
  if (!exists) {
    return [...providers, provider];
  }

  return providers.map((item) =>
    item.id === provider.id
      ? {
          ...item,
          keyStatus: provider.keyStatus ?? item.keyStatus,
          maskedKey: provider.maskedKey ?? item.maskedKey,
          billingMode: provider.billingMode ?? item.billingMode,
          usage: provider.usage ?? item.usage,
          updatedAt: provider.updatedAt ?? item.updatedAt
        }
      : item
  );
}

function replaceProviderEvents(
  currentEvents: KeyUsageEvent[],
  providerEvents: KeyUsageEvent[],
  providerId: string
) {
  return [
    ...providerEvents,
    ...currentEvents.filter((event) => event.providerId !== providerId)
  ];
}

function sortUsageEvents(events: KeyUsageEvent[]) {
  return [...events].sort(
    (first, second) =>
      Date.parse(second.createdAt) - Date.parse(first.createdAt)
  );
}
