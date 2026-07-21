import {
  useDeferredValue,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction
} from "react";
import { InspirationDetailPanel } from "@/components/inspiration/InspirationDetailPanel";
import { InspirationMasonryGrid } from "@/components/inspiration/InspirationMasonryGrid";
import { InspirationToolbar } from "@/components/inspiration/InspirationToolbar";
import {
  defaultInspirationFilters,
  DEFAULT_TILE_WIDTH,
  getAvailableColors,
  getFilteredInspirationAssets,
  getFolderName,
  getAvailableTags,
  getInspirationSourceUrl,
  normalizeTagLabel,
  createUserTagId,
  sortInspirationAssets
} from "@/components/inspiration/inspiration-utils";
import { rankAssetsForAiQuery } from "@/components/inspiration/inspiration-ai-search";
import {
  downloadAsset,
  openExternalUrl,
  searchInspirationByText,
  updateInspirationAsset
} from "@/lib/tauri/commands";
import type {
  InspirationAsset,
  InspirationFilters,
  InspirationFolder,
  InspirationFolderId,
  InspirationManagedTag,
  InspirationSearchResult,
  InspirationSortMode,
  InspirationZoomValue
} from "@/features/inspiration/types";

type OpenPanel = "color" | "tag" | "time" | null;
type AiSearchStatus = "idle" | "searching" | "ready" | "fallback" | "error";

type InspirationLibraryPageProps = {
  assets: InspirationAsset[];
  folders: InspirationFolder[];
  managedTags: InspirationManagedTag[];
  activeFolderId: string;
  compact?: boolean;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onAssetsChange: Dispatch<SetStateAction<InspirationAsset[]>>;
  onManagedTagsChange: Dispatch<SetStateAction<InspirationManagedTag[]>>;
  onAddAssetToLastOpenProject?: (asset: InspirationAsset) => Promise<{
    ok: boolean;
    projectName?: string;
    message: string;
  }>;
  duplicateAssetIds?: Set<string> | null;
  onClearDuplicateScan?: () => void;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};

export function InspirationLibraryPage({
  assets,
  folders,
  managedTags,
  activeFolderId,
  compact = false,
  scrollRef,
  onAssetsChange,
  onManagedTagsChange,
  onAddAssetToLastOpenProject,
  duplicateAssetIds,
  onClearDuplicateScan,
  onDragStartAsset,
  onDragEndAsset
}: InspirationLibraryPageProps) {
  const [tileWidth, setTileWidth] =
    useState<InspirationZoomValue>(DEFAULT_TILE_WIDTH);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [filters, setFilters] = useState<InspirationFilters>(
    defaultInspirationFilters
  );
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [currentGenerationReferenceAssetIds, setCurrentGenerationReferenceAssetIds] =
    useState<string[]>([]);
  const [actionMessage, setActionMessage] = useState("");
  const [aiSearchStatus, setAiSearchStatus] = useState<AiSearchStatus>("idle");
  const [aiSearchResults, setAiSearchResults] = useState<InspirationSearchResult[]>(
    []
  );
  const searchRequestIdRef = useRef(0);
  const selectionAnchorRequestRef = useRef<{
    assetId: string;
    requestId: number;
    cancelledByUser: boolean;
  } | null>(null);
  const selectionAnchorRequestIdRef = useRef(0);
  const anchorTimersRef = useRef<number[]>([]);
  const isProgrammaticScrollRef = useRef(false);
  const deferredQuery = useDeferredValue(filters.query);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        selectionAnchorRequestRef.current = null;
        for (const timerId of anchorTimersRef.current) {
          window.clearTimeout(timerId);
        }
        anchorTimersRef.current = [];
        setSelectedAssetId(null);
        setOpenPanel(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const availableTags = useMemo(
    () => getAvailableTags(assets, managedTags),
    [assets, managedTags]
  );
  const availableColors = useMemo(() => getAvailableColors(assets), [assets]);
  const activeFilters = useMemo(
    () => ({ ...filters, activeFolderId }),
    [activeFolderId, filters]
  );
  const filteredAssets = useMemo(
    () => getFilteredInspirationAssets(assets, activeFilters),
    [activeFilters, assets]
  );
  const duplicateScopedAssets = useMemo(() => {
    if (!duplicateAssetIds) {
      return filteredAssets;
    }

    return filteredAssets.filter((asset) => duplicateAssetIds.has(asset.id));
  }, [duplicateAssetIds, filteredAssets]);
  const visibleAssets = useMemo(
    () =>
      getVisibleAssetsForSearch({
        assets: duplicateScopedAssets,
        query: deferredQuery,
        searchMode: activeFilters.searchMode,
        searchResults: aiSearchResults,
        sortMode: activeFilters.sortMode
      }),
    [
      activeFilters.searchMode,
      activeFilters.sortMode,
      aiSearchResults,
      deferredQuery,
      duplicateScopedAssets
    ]
  );
  const selectedAsset = selectedAssetId
    ? assets.find(
        (asset) =>
          asset.id === selectedAssetId &&
          asset.status !== "trashed" &&
          !asset.deletedAt
      ) ?? null
    : null;
  const gridSelectedAssetId =
    selectedAsset && visibleAssets.some((asset) => asset.id === selectedAsset.id)
      ? selectedAsset.id
      : null;
  const selectedAssetAdded = selectedAsset
    ? currentGenerationReferenceAssetIds.includes(selectedAsset.id)
    : false;
  const normalizedDeferredQuery = deferredQuery.trim();
  const displayedAiSearchStatus =
    normalizedDeferredQuery && activeFilters.searchMode !== "image"
      ? aiSearchStatus
      : "idle";

  const clearAnchorTimers = useCallback(() => {
    for (const timerId of anchorTimersRef.current) {
      window.clearTimeout(timerId);
    }

    anchorTimersRef.current = [];
  }, []);

  const anchorSelectedAssetIntoFirstScreen = useCallback((assetId: string) => {
    const container = scrollRef?.current;
    if (!container) {
      return false;
    }

    const target = container.querySelector<HTMLElement>(
      `[data-inspiration-asset-id="${CSS.escape(assetId)}"]`
    );
    if (!target) {
      return false;
    }

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const firstScreenTop = containerRect.top + 16;
    const firstScreenBottom =
      containerRect.top + Math.min(containerRect.height * 0.72, 560);
    const targetVisibleHeight =
      Math.min(targetRect.bottom, firstScreenBottom) -
      Math.max(targetRect.top, firstScreenTop);
    if (
      targetRect.top >= firstScreenTop &&
      targetRect.top <= firstScreenBottom &&
      targetVisibleHeight >= Math.min(targetRect.height, 96)
    ) {
      return true;
    }

    isProgrammaticScrollRef.current = true;
    container.scrollTo({
      top: Math.max(0, container.scrollTop + targetRect.top - containerRect.top - 18),
      behavior: "auto"
    });
    window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 80);
    return true;
  }, [scrollRef]);

  const scheduleSelectedAssetAnchor = useCallback(
    (assetId: string, requestId: number) => {
      clearAnchorTimers();
      const delays = [0, 32, 96, 180, 320, 520, 760, 1040, 1360];

      for (const delay of delays) {
        const timerId = window.setTimeout(() => {
          const request = selectionAnchorRequestRef.current;
          if (
            !request ||
            request.requestId !== requestId ||
            request.assetId !== assetId ||
            request.cancelledByUser
          ) {
            return;
          }

          window.requestAnimationFrame(() => {
            const activeRequest = selectionAnchorRequestRef.current;
            if (
              !activeRequest ||
              activeRequest.requestId !== requestId ||
              activeRequest.assetId !== assetId ||
              activeRequest.cancelledByUser
            ) {
              return;
            }

            anchorSelectedAssetIntoFirstScreen(assetId);
          });
        }, delay);
        anchorTimersRef.current.push(timerId);
      }
    },
    [anchorSelectedAssetIntoFirstScreen, clearAnchorTimers]
  );

  useEffect(() => {
    const container = scrollRef?.current;
    if (!container) {
      return;
    }

    function handleUserScrollIntent() {
      if (isProgrammaticScrollRef.current) {
        return;
      }

      if (selectionAnchorRequestRef.current) {
        selectionAnchorRequestRef.current.cancelledByUser = true;
      }
    }

    container.addEventListener("wheel", handleUserScrollIntent, {
      passive: true
    });
    container.addEventListener("touchmove", handleUserScrollIntent, {
      passive: true
    });
    return () => {
      container.removeEventListener("wheel", handleUserScrollIntent);
      container.removeEventListener("touchmove", handleUserScrollIntent);
    };
  }, [scrollRef]);

  useEffect(() => {
    const request = selectionAnchorRequestRef.current;
    if (!request || !selectedAsset) {
      return;
    }

    scheduleSelectedAssetAnchor(request.assetId, request.requestId);

    return clearAnchorTimers;
  }, [
    clearAnchorTimers,
    gridSelectedAssetId,
    scheduleSelectedAssetAnchor,
    selectedAsset,
    tileWidth,
    visibleAssets.length
  ]);

  useEffect(() => {
    const query = deferredQuery.trim();
    if (!query || filters.searchMode === "image") {
      searchRequestIdRef.current += 1;
      return;
    }

    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;

    const timeoutId = window.setTimeout(() => {
      setAiSearchStatus("searching");
      setAiSearchResults([]);
      void searchInspirationByText({
        query,
        folderId: activeFolderId,
        selectedColor: activeFilters.selectedColor,
        selectedTagIds: activeFilters.selectedTagIds,
        capturedAfter: activeFilters.capturedAfter,
        capturedBefore: activeFilters.capturedBefore,
        limit: 200
      }).then((result) => {
        if (searchRequestIdRef.current !== requestId) {
          return;
        }

        if (result.ok) {
          setAiSearchResults(result.data);
          setAiSearchStatus("ready");
          return;
        }

        setAiSearchResults([]);
        setAiSearchStatus("fallback");
      });
    }, 240);

    return () => window.clearTimeout(timeoutId);
  }, [
    activeFilters.capturedAfter,
    activeFilters.capturedBefore,
    activeFilters.selectedColor,
    activeFilters.selectedTagIds,
    activeFolderId,
    deferredQuery,
    filters.searchMode
  ]);

  function updateFilters(nextFilters: Partial<InspirationFilters>) {
    setFilters((current) => ({ ...current, ...nextFilters }));
  }

  function handleSelectAsset(assetId: string) {
    setSelectedAssetId((currentAssetId) => {
      const nextAssetId = currentAssetId === assetId ? null : assetId;
      if (nextAssetId) {
        selectionAnchorRequestIdRef.current += 1;
        selectionAnchorRequestRef.current = {
          assetId: nextAssetId,
          requestId: selectionAnchorRequestIdRef.current,
          cancelledByUser: false
        };
      } else {
        selectionAnchorRequestRef.current = null;
        clearAnchorTimers();
      }
      return nextAssetId;
    });
  }

  function handleToggleTag(tagId: string) {
    setFilters((current) => {
      const selectedTagIds = current.selectedTagIds.includes(tagId)
        ? current.selectedTagIds.filter((id) => id !== tagId)
        : [...current.selectedTagIds, tagId];

      return { ...current, selectedTagIds };
    });
  }

  function handleCreateManagedTag(label: string) {
    const normalizedLabel = normalizeTagLabel(label);
    if (!normalizedLabel) {
      return { ok: false, message: "请输入标签名称。" };
    }

    const duplicate = managedTags.some(
      (tag) =>
        !tag.deletedAt &&
        tag.label.trim().toLowerCase() === normalizedLabel.toLowerCase()
    );
    if (duplicate) {
      return { ok: false, message: "标签已存在。" };
    }

    const now = new Date().toISOString();
    const tagId = createUserTagId(normalizedLabel, now);
    onManagedTagsChange((currentTags) => [
      ...currentTags,
      {
        id: tagId,
        label: normalizedLabel,
        source: "user",
        createdAt: now,
        updatedAt: now
      }
    ]);
    setActionMessage("标签已新增。");
    return { ok: true };
  }

  function handleDeleteManagedTag(tagId: string) {
    const targetTag = availableTags.find((tag) => tag.id === tagId);
    if (!targetTag) {
      return;
    }

    if (!window.confirm(`确定删除标签「${targetTag.label}」吗？`)) {
      return;
    }

    const now = new Date().toISOString();
    onManagedTagsChange((currentTags) =>
      currentTags.map((tag) =>
        tag.id === tagId
          ? {
              ...tag,
              deletedAt: now,
              updatedAt: now
            }
          : tag
      )
    );
    onAssetsChange((currentAssets) =>
      currentAssets.map((asset) => {
        if (!asset.tags.some((tag) => tag.id === tagId)) {
          return asset;
        }

        return {
          ...asset,
          tags: asset.tags.filter((tag) => tag.id !== tagId),
          updatedAt: now
        };
      })
    );
    setFilters((current) => ({
      ...current,
      selectedTagIds: current.selectedTagIds.filter((id) => id !== tagId)
    }));
    setActionMessage(`已删除标签「${targetTag.label}」。`);
  }

  function handleRangeChange(range: "today" | "7d" | "30d" | "all") {
    if (range === "all") {
      updateFilters({ capturedAfter: undefined, capturedBefore: undefined });
      return;
    }

    const days = range === "today" ? 1 : range === "7d" ? 7 : 30;
    const after = new Date();
    after.setDate(after.getDate() - days);
    updateFilters({ capturedAfter: after.toISOString(), capturedBefore: undefined });
  }

  function handleImageSearch() {
    updateFilters({
      searchMode: "image",
      query: "以图搜图：按颜色和标签相似排序",
      sortMode: "color_match"
    });
    setActionMessage("已进入以图搜图模拟模式，当前按颜色与标签相似度展示。");
  }

  function handleClearImageSearch() {
    updateFilters({ searchMode: "ai_text", query: "", sortMode: "created_desc" });
    setActionMessage("");
  }

  function handleAddTag(assetId: string, label: string) {
    const normalizedLabel = normalizeTagLabel(label);
    if (!normalizedLabel) {
      return;
    }

    const now = new Date().toISOString();
    const existingTag = managedTags.find(
      (tag) =>
        !tag.deletedAt &&
        tag.label.trim().toLowerCase() === normalizedLabel.toLowerCase()
    );
    const tagId = existingTag?.id ?? createUserTagId(normalizedLabel, now);

    if (!existingTag) {
      onManagedTagsChange((currentTags) => [
        ...currentTags,
        {
          id: tagId,
          label: normalizedLabel,
          source: "user",
          createdAt: now,
          updatedAt: now
        }
      ]);
    }

    onAssetsChange((currentAssets) =>
      currentAssets.map((asset) => {
        if (asset.id !== assetId) {
          return asset;
        }

        if (asset.tags.some((tag) => tag.id === tagId)) {
          return asset;
        }

        return {
          ...asset,
          tags: [
            ...asset.tags,
            { id: tagId, label: normalizedLabel, source: "user" }
          ],
          updatedAt: now
        };
      })
    );
    setActionMessage("标签已添加，后续会写入素材操作日志。");
  }

  function handleRemoveTag(assetId: string, tagId: string) {
    onAssetsChange((currentAssets) =>
      currentAssets.map((asset) =>
        asset.id === assetId
          ? { ...asset, tags: asset.tags.filter((tag) => tag.id !== tagId) }
          : asset
      )
    );
    setActionMessage("标签已从当前素材移除。");
  }

  function handleFolderChange(assetId: string, folderId: InspirationFolderId) {
    const now = new Date().toISOString();
    onAssetsChange((currentAssets) =>
      currentAssets.map((asset) =>
        asset.id === assetId
          ? {
              ...asset,
              folderId,
              updatedAt: now
            }
          : asset
      )
    );
    setActionMessage(`已移动到「${getFolderName(folders, folderId)}」，当前栏目保持不变。`);
    void updateInspirationAsset({
      assetId,
      patch: { folderId, updatedAt: now }
    }).then((result) => {
      if (!result.ok) {
        setActionMessage("移动已在本地完成，桌面同步暂不可用。");
      }
    });
  }

  function handleDeleteAsset(assetId: string) {
    const deletedAt = new Date().toISOString();
    onAssetsChange((currentAssets) =>
      currentAssets.map((asset) =>
        asset.id === assetId
          ? {
              ...asset,
              status: "trashed",
              folderId: "all",
              previousFolderId: asset.previousFolderId ?? asset.folderId,
              deletedAt,
              updatedAt: deletedAt
            }
          : asset
      )
    );
    setSelectedAssetId((currentId) => (currentId === assetId ? null : currentId));
    setActionMessage("已移入采集回收站。");
  }

  async function handleOpenSource(asset: InspirationAsset) {
    const sourceUrl = getInspirationSourceUrl(asset);
    if (!sourceUrl) {
      setActionMessage("当前素材没有来源链接。");
      return;
    }

    const result = await openExternalUrl({ url: sourceUrl });
    setActionMessage(result.ok ? "正在打开来源链接。" : result.error.message);
  }

  async function handleAddToGeneration(asset: InspirationAsset) {
    if (asset.moderationStatus === "blocked") {
      setActionMessage("该素材未通过审核，不能加入生成项目。");
      return;
    }

    if (!onAddAssetToLastOpenProject) {
      setActionMessage("请先打开一个项目，再加入本次生成。");
      return;
    }

    const result = await onAddAssetToLastOpenProject(asset);
    if (!result.ok) {
      setActionMessage(result.message);
      return;
    }

    setCurrentGenerationReferenceAssetIds((current) =>
      current.includes(asset.id) ? current : [...current, asset.id]
    );
    setActionMessage(result.message);
  }

  async function handleDownload(asset: InspirationAsset) {
    const result = await downloadAsset({ assetId: asset.id });
    setActionMessage(result.ok ? "下载任务已提交。" : result.error.message);
  }

  return (
    <div className="flex h-full min-w-0 bg-[#f7f7f7]">
      <div className="flex min-w-0 flex-1 flex-col">
        <InspirationToolbar
          tileWidth={tileWidth}
          filters={activeFilters}
          availableColors={availableColors}
          availableTags={availableTags}
          openPanel={openPanel}
          onTileWidthChange={setTileWidth}
          onOpenPanelChange={setOpenPanel}
          onQueryChange={(query) => updateFilters({ query, searchMode: "ai_text" })}
          onImageSearch={handleImageSearch}
          onClearImageSearch={handleClearImageSearch}
          onSelectColor={(color) => updateFilters({ selectedColor: color })}
          onCreateTag={handleCreateManagedTag}
          onDeleteTag={handleDeleteManagedTag}
          onToggleTag={handleToggleTag}
          onSortModeChange={(sortMode: InspirationSortMode) =>
            updateFilters({ sortMode })
          }
          onRangeChange={handleRangeChange}
        />
        <div
          ref={scrollRef}
          className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-[30px] pb-8 pt-3"
        >
          {duplicateAssetIds ? (
            <DuplicateScanBanner
              count={visibleAssets.length}
              totalCount={duplicateAssetIds.size}
              onClear={onClearDuplicateScan}
            />
          ) : null}
          <InspirationMasonryGrid
            assets={visibleAssets}
            tileWidth={tileWidth}
            selectedAssetId={gridSelectedAssetId}
            onSelectAsset={handleSelectAsset}
            onDeleteAsset={handleDeleteAsset}
            onDragStartAsset={onDragStartAsset}
            onDragEndAsset={onDragEndAsset}
          />
          <InspirationSearchStatusMessage
            query={
              activeFilters.searchMode === "image" ? "" : normalizedDeferredQuery
            }
            resultCount={visibleAssets.length}
            status={displayedAiSearchStatus}
          />
        </div>
      </div>
      {compact ? null : (
        <InspirationDetailPanel
          asset={selectedAsset}
          folders={folders}
          added={selectedAssetAdded}
          actionMessage={actionMessage}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onFolderChange={handleFolderChange}
          onOpenSource={handleOpenSource}
          onAddToGeneration={handleAddToGeneration}
          onDownload={handleDownload}
        />
      )}
    </div>
  );
}

type DuplicateScanBannerProps = {
  count: number;
  totalCount: number;
  onClear?: () => void;
};

function DuplicateScanBanner({
  count,
  totalCount,
  onClear
}: DuplicateScanBannerProps) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm">
      <div className="min-w-0 text-zinc-600">
        {totalCount > 0
          ? `已扫描到 ${totalCount} 个疑似重复素材，当前筛选显示 ${count} 个。`
          : "未发现重复素材。"}
      </div>
      <button
        type="button"
        className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onClear}
      >
        清除扫描
      </button>
    </div>
  );
}

type VisibleAssetsForSearchArgs = {
  assets: InspirationAsset[];
  query: string;
  searchMode: InspirationFilters["searchMode"];
  searchResults: InspirationSearchResult[];
  sortMode: InspirationSortMode;
};

function getVisibleAssetsForSearch({
  assets,
  query,
  searchMode,
  searchResults,
  sortMode
}: VisibleAssetsForSearchArgs) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return sortInspirationAssets(assets, sortMode);
  }

  if (searchMode === "image") {
    return sortInspirationAssets(assets, sortMode);
  }

  return rankAssetsForAiQuery(assets, normalizedQuery, searchResults);
}

type InspirationSearchStatusMessageProps = {
  query: string;
  resultCount: number;
  status: AiSearchStatus;
};

function InspirationSearchStatusMessage({
  query,
  resultCount,
  status
}: InspirationSearchStatusMessageProps) {
  if (!query) {
    return null;
  }

  const message =
    status === "searching"
      ? "正在用 AI 检索素材..."
      : status === "fallback"
        ? "AI 搜索暂不可用，已使用本地视觉索引。"
        : status === "error"
          ? "AI 搜索暂不可用，已使用本地视觉索引。"
          : resultCount === 0
            ? "没有找到相关素材，可尝试人物、海报、UI、包装等关键词。"
            : `AI 搜索找到 ${resultCount} 个相关素材。`;

  return (
    <div className="sticky bottom-4 z-10 mt-4 inline-flex rounded-full bg-white/95 px-3 py-1.5 text-xs text-zinc-500 shadow-[0_10px_30px_rgba(15,23,42,0.08)] ring-1 ring-zinc-200 backdrop-blur">
      {message}
    </div>
  );
}
