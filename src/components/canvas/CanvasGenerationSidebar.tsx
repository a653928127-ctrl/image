import type {
  CanvasAiActionKind,
  CanvasAiActionRunOptions,
  CanvasAnnotationContext,
  CanvasSelectionContext,
  AiGenerationRecord,
  CanvasNode,
  CanvasImageNode,
  CanvasMarkerContext,
  CanvasMarkerNode,
  CanvasMarkerTargetRecognition,
  CanvasMarkerTargetRecognitionStatus,
  CanvasAiMaskPayload,
  CanvasImageExpandRequest,
  GenerationComposerSubmit,
  GeneratedImageAsset,
  ModelProvider
} from "@/features/generation/types";
import {
  collectCanvasAnnotationContext,
  collectCanvasSelectionContext,
  createCanvasAnnotationEraseMask,
  createCanvasSelectedImageInput,
  createCanvasSelectionEraseMask,
  resolveCanvasAnnotationIntent,
  shouldUseCanvasAnnotationEraseMask,
  summarizeCanvasSelection,
  toCanvasAnnotationContextFromSelection,
  toMarkerContext
} from "@/features/generation/canvas-instruction-context";
import { getSourceImagePathOrUrl } from "@/features/generation/asset-source";
import { GenerationComposer } from "@/components/generation/GenerationComposer";
import { CanvasGenerationConversationList } from "@/components/canvas/CanvasGenerationConversationList";
import { SelectedMarkerContextChip } from "@/components/canvas/SelectedMarkerContextChip";
import {
  SelectedImageContextChip,
  SelectedImagesContextChip
} from "@/components/canvas/SelectedImageContextChip";
import { FigmaXIcon } from "@/components/icons/figma";
import {
  createMarkerPromptContext,
  describeMarkerTarget
} from "@/features/generation/canvas-marker-target-summary";
import { createMarkerTargetRecognitionImageDataUrls } from "@/features/generation/canvas-marker-target-crop";
import {
  getCanvasMarkerImageBinding,
  getCanvasMarkerWorldPoint
} from "@/components/canvas/canvas-node-utils";
import { recognizeCanvasMarkerTarget } from "@/lib/tauri/commands";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from "react";

const EMPTY_DISMISSED_MARKER_CONTEXT_IDS = new Set<string>();

type MarkerRecognitionCacheEntry = {
  status: CanvasMarkerTargetRecognitionStatus;
  recognition?: CanvasMarkerTargetRecognition;
  errorMessage?: string;
  updatedAt: string;
};

type MarkerRecognitionCandidate = {
  cacheKey: string;
  markerId: string;
  markerLabel: string;
  imageNodeId: string;
  assetId: string;
  imageUrl: string;
  relativePoint: { x: number; y: number };
};

type CanvasGenerationSidebarProps = {
  projectId: string;
  canvasDocumentId: string;
  providers: ModelProvider[];
  selectedProvider?: ModelProvider;
  modelPickerOpen: boolean;
  isSubmitting: boolean;
  generationMessage: string;
  composerResetKey: number;
  records: AiGenerationRecord[];
  nodes: CanvasNode[];
  assets: GeneratedImageAsset[];
  selectedNode?: CanvasImageNode;
  selectedNodes: CanvasNode[];
  selectionVersion: number;
  selectedAsset?: GeneratedImageAsset;
  onClearSelection: () => void;
  onRestoreSelection: (nodeId: string | null, nodeIds?: string[]) => void;
  onModelPickerOpenChange: (open: boolean) => void;
  onSelectProvider: (providerId: string) => void;
  onSubmitGeneration: (request: GenerationComposerSubmit) => Promise<boolean>;
  onRunCanvasAiAction: (request: {
    action: CanvasAiActionKind;
    nodeId: string;
    assetId: string;
    scale?: 2 | 4;
    upscaleTarget?: CanvasAiActionRunOptions["upscale"];
    expand?: CanvasImageExpandRequest;
    mask?: CanvasAiMaskPayload;
    maskPreviewUrl?: string;
    prompt?: string;
  }) => Promise<boolean>;
  onStopGeneration?: () => void;
  onToast?: (message: string) => void;
};

export function CanvasGenerationSidebar({
  projectId,
  canvasDocumentId,
  providers,
  selectedProvider,
  modelPickerOpen,
  isSubmitting,
  generationMessage,
  composerResetKey,
  records,
  nodes,
  assets,
  selectedNode,
  selectedNodes,
  selectionVersion,
  selectedAsset,
  onClearSelection,
  onRestoreSelection,
  onModelPickerOpenChange,
  onSelectProvider,
  onSubmitGeneration,
  onRunCanvasAiAction,
  onStopGeneration,
  onToast
}: CanvasGenerationSidebarProps) {
  const selectionSummary =
    selectedNodes.length > 1 ? summarizeCanvasSelection(selectedNodes) : "";
  const hasSelectionContext = selectedNodes.length > 1;
  const selectedMarkers = useMemo(
    () =>
      selectedNodes.filter(
        (node): node is CanvasMarkerNode => node.type === "marker"
      ),
    [selectedNodes]
  );
  const selectedMarkerIdsKey = selectedMarkers.map((marker) => marker.id).join("|");
  const selectedMarkerSelectionKey = `${selectedMarkerIdsKey}:${selectionVersion}`;
  const [dismissedMarkerContextState, setDismissedMarkerContextState] =
    useState<{
      selectionKey: string;
      ids: Set<string>;
    }>(() => ({ selectionKey: "", ids: new Set() }));
  const [markerRecognitionCache, setMarkerRecognitionCache] = useState<
    Map<string, MarkerRecognitionCacheEntry>
  >(() => new Map());
  const markerRecognitionCacheRef = useRef(markerRecognitionCache);
  const dismissedMarkerContextIds =
    dismissedMarkerContextState.selectionKey === selectedMarkerSelectionKey
      ? dismissedMarkerContextState.ids
      : EMPTY_DISMISSED_MARKER_CONTEXT_IDS;
  const assetsById = useMemo(
    () => new Map(assets.map((asset) => [asset.id, asset])),
    [assets]
  );
  const nodesById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );
  const selectedImageChips = useMemo(
    () =>
      selectedNodes.flatMap((node) => {
        if (node.type !== "image") {
          return [];
        }

        const asset = assetsById.get(node.assetId);
        return asset
          ? [
              {
                id: node.id,
                imageUrl: asset.thumbnailUrl ?? asset.url,
                title: asset.prompt
              }
            ]
          : [];
      }),
    [assetsById, selectedNodes]
  );
  const markerContexts = useMemo(
    () =>
      selectedMarkers.map((marker) =>
        createSelectedMarkerContext({
          marker,
          nodesById,
          assetsById
        })
    ),
    [assetsById, nodesById, selectedMarkers]
  );
  const visibleBaseMarkerContexts = useMemo(
    () =>
      markerContexts.filter(
        (context) => !dismissedMarkerContextIds.has(context.marker.id)
      ),
    [dismissedMarkerContextIds, markerContexts]
  );
  const recognitionCandidates = useMemo(
    () => visibleBaseMarkerContexts.flatMap(createMarkerRecognitionCandidate),
    [visibleBaseMarkerContexts]
  );
  const recognitionCandidateKey = recognitionCandidates
    .map((candidate) => candidate.cacheKey)
    .join("|");
  const visibleMarkerContexts = useMemo(
    () =>
      visibleBaseMarkerContexts.map((context) =>
        withMarkerRecognitionSummary(context, markerRecognitionCache)
      ),
    [markerRecognitionCache, visibleBaseMarkerContexts]
  );
  const selectedMarkerChips = visibleMarkerContexts.map((context) => ({
    id: context.marker.id,
    label: context.marker.label,
    markerIndex: context.marker.markerIndex,
    imageUrl: context.asset?.thumbnailUrl ?? context.asset?.url,
    imageTitle: context.asset?.prompt,
    targetSummary: context.targetSummary
  }));

  useEffect(() => {
    markerRecognitionCacheRef.current = markerRecognitionCache;
  }, [markerRecognitionCache]);

  useEffect(() => {
    if (
      !selectedProvider?.id ||
      !selectedProvider.defaultModel ||
      recognitionCandidates.length === 0
    ) {
      return;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      for (const candidate of recognitionCandidates) {
        const existing = markerRecognitionCacheRef.current.get(candidate.cacheKey);
        if (existing?.status === "recognizing" || existing?.status === "recognized") {
          continue;
        }

        setMarkerRecognitionCache((current) => {
          const latest = current.get(candidate.cacheKey);
          if (latest?.status === "recognizing" || latest?.status === "recognized") {
            return current;
          }

          const next = new Map(current);
          next.set(candidate.cacheKey, {
            status: "recognizing",
            updatedAt: new Date().toISOString()
          });
          return next;
        });

        void recognizeMarkerCandidate({
          candidate,
          providerId: selectedProvider.id,
          modelId: selectedProvider.defaultModel,
          isCancelled: () => cancelled,
          setMarkerRecognitionCache
        });
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [
    recognitionCandidateKey,
    recognitionCandidates,
    selectedProvider?.defaultModel,
    selectedProvider?.id
  ]);

  function dismissMarkerContext(markerId: string) {
    setDismissedMarkerContextState((current) => {
      const currentIds =
        current.selectionKey === selectedMarkerSelectionKey
          ? current.ids
          : EMPTY_DISMISSED_MARKER_CONTEXT_IDS;
      const nextIds = new Set(currentIds);
      nextIds.add(markerId);
      return {
        selectionKey: selectedMarkerSelectionKey,
        ids: nextIds
      };
    });
  }

  function canUseCurrentProviderForFusion() {
    if (!selectedProvider) {
      return false;
    }

    return selectedProvider.enabled;
  }

  function getSelectionSnapshot() {
    return {
      nodeId: selectedNode?.id ?? selectedNodes[0]?.id ?? null,
      nodeIds: selectedNodes.map((node) => node.id)
    };
  }

  async function submitAndClearSelection(
    request: GenerationComposerSubmit
  ) {
    const selectionSnapshot = getSelectionSnapshot();
    const shouldClearSelection = selectionSnapshot.nodeIds.length > 0;
    if (shouldClearSelection) {
      onClearSelection();
    }

    const submitted = await onSubmitGeneration(request);
    if (!submitted && shouldClearSelection) {
      onRestoreSelection(selectionSnapshot.nodeId, selectionSnapshot.nodeIds);
    }

    return submitted;
  }

  async function runCanvasAiActionAndClearSelection(
    request: Parameters<typeof onRunCanvasAiAction>[0]
  ) {
    const selectionSnapshot = getSelectionSnapshot();
    const shouldClearSelection = selectionSnapshot.nodeIds.length > 0;
    if (shouldClearSelection) {
      onClearSelection();
    }

    const submitted = await onRunCanvasAiAction(request);
    if (!submitted && shouldClearSelection) {
      onRestoreSelection(selectionSnapshot.nodeId, selectionSnapshot.nodeIds);
    }

    return submitted;
  }

  async function handleSubmitGeneration(request: GenerationComposerSubmit) {
    const markerImageContext = resolveSelectedMarkerImageContext(visibleMarkerContexts);
    if (visibleMarkerContexts.length > 0 && !markerImageContext) {
      onToast?.("请先把记号放到要编辑的图片位置上。");
      return false;
    }

    if (markerImageContext?.targetRecognitionStatus === "recognizing") {
      onToast?.("正在识别标记对象，请稍等一下。");
      return false;
    }

    if (markerImageContext) {
      const selectedImage = createCanvasSelectedImageInput(
        markerImageContext.imageNode,
        markerImageContext.asset,
        getSourceImagePathOrUrl(markerImageContext.asset)
      );
      const canvasAnnotationContext: CanvasAnnotationContext = {
        imageNodeId: markerImageContext.imageNode.id,
        textNotes: [],
        arrows: [],
        brushMarks: [],
        markers: [markerImageContext.markerContext]
      };
      const canvasSelectionContext: CanvasSelectionContext = {
        primaryImageNodeId: markerImageContext.imageNode.id,
        selectedNodeIds: [markerImageContext.marker.id],
        imageNodes: [selectedImage],
        textNotes: [],
        arrows: [],
        brushMarks: [],
        markers: [markerImageContext.markerContext],
        intent: resolveCanvasAnnotationIntent(request.prompt, {
          textNotes: [],
          arrows: [],
          brushMarks: [],
          markers: [markerImageContext.markerContext]
        }),
        summary: `${markerImageContext.marker.label} · ${markerImageContext.targetSummary}`
      };

      return submitAndClearSelection({
        ...request,
        prompt: appendMarkerPromptContext({
          prompt: request.prompt,
          markerContext: markerImageContext.markerContext,
          targetSummary: markerImageContext.targetSummary
        }),
        projectId,
        canvasDocumentId,
        instructionMode: "auto",
        selectedImage,
        canvasAnnotationContext,
        canvasSelectionContext,
        referenceNodeId: markerImageContext.imageNode.id,
        referenceAssetId: markerImageContext.asset.id,
        attachmentIds: [
          ...new Set([markerImageContext.asset.id, ...request.attachmentIds])
        ]
      });
    }

    const activeSelectedNodes = selectedNodes.filter(
      (node) => node.type !== "marker" || !dismissedMarkerContextIds.has(node.id)
    );
    const selectedNodeIds = activeSelectedNodes.map((node) => node.id);
    const activeHasSelectionContext = activeSelectedNodes.length > 1;
    const activeSelectedImageCount = activeSelectedNodes.filter(
      (node) => node.type === "image"
    ).length;
    const selectionContext =
      activeHasSelectionContext
        ? await collectCanvasSelectionContext({
            nodes,
            assets,
            selectedNodeIds,
            getSourcePathOrUrl: getSourceImagePathOrUrl,
            prompt: request.prompt
          })
        : null;

    if (activeHasSelectionContext && activeSelectedImageCount === 0) {
      onToast?.("已框选标注内容，请把图片一起框选后再发送。");
      return false;
    }

    const selectedImage =
      selectedNode && selectedAsset
        ? createCanvasSelectedImageInput(
            selectedNode,
            selectedAsset,
            getSourceImagePathOrUrl(selectedAsset)
        )
        : undefined;
    const canvasAnnotationContext =
      selectionContext && selectionContext.primaryImageNodeId
        ? toCanvasAnnotationContextFromSelection(selectionContext)
        : selectedNode
          ? await collectCanvasAnnotationContext({
              nodes,
              imageNode: selectedNode,
              asset: selectedAsset,
              prompt: request.prompt
            })
          : undefined;

    if (selectionContext && activeSelectedImageCount >= 2) {
      if (!canUseCurrentProviderForFusion()) {
        onToast?.("当前模型未启用，请先启用或切换模型。");
        return false;
      }

      const selectedImageAssetIds = selectionContext.imageNodes.map(
        (image) => image.assetId
      );
      const primaryImage =
        selectionContext.imageNodes.find(
          (image) => image.nodeId === selectionContext.primaryImageNodeId
        ) ?? selectionContext.imageNodes[0];
      return submitAndClearSelection({
        ...request,
        projectId,
        canvasDocumentId,
        instructionMode: request.instructionMode ?? "auto",
        selectedImage: undefined,
        canvasAnnotationContext: undefined,
        canvasSelectionContext: selectionContext,
        referenceNodeId: primaryImage?.nodeId ?? null,
        referenceAssetId: primaryImage?.assetId ?? null,
        attachmentIds: [
          ...new Set([...selectedImageAssetIds, ...request.attachmentIds])
        ]
      });
    }

    if (
      selectionContext?.intent === "erase_marked_area" &&
      shouldUseCanvasAnnotationEraseMask(request.prompt) &&
      selectedNode &&
      selectedAsset
    ) {
      const mask = await createCanvasSelectionEraseMask({
        imageNode: selectedNode,
        asset: selectedAsset,
        nodes,
        selectedNodeIds
      });
      if (mask) {
        return runCanvasAiActionAndClearSelection({
          action: "erase",
          nodeId: selectedNode.id,
          assetId: selectedAsset.id,
          mask: mask.payload,
          maskPreviewUrl: mask.previewUrl,
          prompt: request.prompt
        });
      }
    }

    if (
      !selectionContext &&
      canvasAnnotationContext &&
      selectedNode &&
      selectedAsset &&
      shouldUseCanvasAnnotationEraseMask(request.prompt) &&
      resolveCanvasAnnotationIntent(request.prompt, {
        textNotes: canvasAnnotationContext.textNotes,
        arrows: canvasAnnotationContext.arrows,
        brushMarks: canvasAnnotationContext.brushMarks,
        markers: canvasAnnotationContext.markers
      }) ===
        "erase_marked_area"
    ) {
      const mask = await createCanvasAnnotationEraseMask({
        imageNode: selectedNode,
        asset: selectedAsset,
        nodes,
        annotationContext: canvasAnnotationContext
      });
      if (mask) {
        return runCanvasAiActionAndClearSelection({
          action: "erase",
          nodeId: selectedNode.id,
          assetId: selectedAsset.id,
          mask: mask.payload,
          maskPreviewUrl: mask.previewUrl,
          prompt: request.prompt
        });
      }
    }

    return submitAndClearSelection({
      ...request,
      projectId,
      canvasDocumentId,
      instructionMode: selectedImage ? "auto" : request.instructionMode,
      selectedImage,
      canvasAnnotationContext,
      canvasSelectionContext: selectionContext ?? undefined,
      referenceNodeId: selectedNode?.id ?? null,
      referenceAssetId: selectedNode?.assetId ?? null,
      attachmentIds: selectedNode
        ? [...new Set([selectedNode.assetId, ...request.attachmentIds])]
        : request.attachmentIds
    });
  }

  return (
    <aside className="font-cjk flex h-full w-[411px] shrink-0 bg-[#f3f3f3] py-3 pl-0 pr-3">
      <div className="flex min-h-0 w-[399px] max-w-full flex-col rounded-[20px] bg-white shadow-[inset_1px_0_0_0_#e4e4e7]">
        <div className="flex h-12 shrink-0 items-center justify-between px-4">
          <div className="text-sm font-semibold text-zinc-950">生成对话</div>
        </div>
        <div className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {selectedNode ? (
            <div className="mb-3 rounded-xl bg-[#f3f3f4] px-4 py-3 text-sm leading-6 text-zinc-700">
              {hasSelectionContext
                ? "当前对话会理解框选图片、文字、画笔圈选、箭头指向和记号位置。"
                : "当前对话会以选中图片作为参考上下文。"}
            </div>
          ) : visibleMarkerContexts.length > 0 ? (
            <div className="mb-3 rounded-xl bg-[#f3f3f4] px-4 py-3 text-sm leading-6 text-zinc-700">
              当前对话会针对选中的标记位置。
            </div>
          ) : null}
          <CanvasGenerationConversationList records={records} providers={providers} />
        </div>
        <div className="shrink-0 px-2.5 pb-2.5 pt-2">
          <div className="w-[379px] max-w-full">
            <GenerationComposer
              key={composerResetKey}
              providers={providers}
              selectedProvider={selectedProvider}
              modelPickerOpen={modelPickerOpen}
              isSubmitting={isSubmitting}
              statusMessage={generationMessage}
              placeholder={
                selectedNode || selectedMarkerChips.length > 0
                  ? "要求后续变更"
                  : undefined
              }
              submitOnEnter
              headerSlot={
                selectedMarkerChips.length > 0 ? (
                  <SelectedMarkerContextChip
                    markers={selectedMarkerChips}
                    onDismissMarkerContext={dismissMarkerContext}
                  />
                ) : selectedImageChips.length > 1 ? (
                  <SelectedImagesContextChip
                    images={selectedImageChips}
                    onClear={onClearSelection}
                  />
                ) : hasSelectionContext ? (
                  <CanvasSelectionContextChip
                    summary={selectionSummary}
                    onClear={onClearSelection}
                  />
                ) : selectedNode && selectedAsset ? (
                  <SelectedImageContextChip
                    imageUrl={selectedAsset.url}
                    title={selectedAsset.prompt}
                    onClear={onClearSelection}
                  />
                ) : null
              }
              headerSlotPlacement={
                selectedMarkerChips.length > 0 ? "input" : "block"
              }
              onModelPickerOpenChange={onModelPickerOpenChange}
              onSelectProvider={onSelectProvider}
              onSubmitGeneration={handleSubmitGeneration}
              onStopGeneration={onStopGeneration}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}

function CanvasSelectionContextChip({
  summary,
  onClear
}: {
  summary: string;
  onClear: () => void;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
      <span className="min-w-0 truncate">{summary}</span>
      <button
        type="button"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-blue-700 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        aria-label="取消框选内容"
        onClick={onClear}
      >
        <FigmaXIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

type SelectedMarkerContext = {
  marker: CanvasMarkerNode;
  markerContext: CanvasMarkerContext;
  imageNode?: CanvasImageNode;
  asset?: GeneratedImageAsset;
  targetSummary: string;
  targetRecognitionStatus?: CanvasMarkerTargetRecognitionStatus;
};

function createSelectedMarkerContext({
  marker,
  nodesById,
  assetsById
}: {
  marker: CanvasMarkerNode;
  nodesById: Map<string, CanvasNode>;
  assetsById: Map<string, GeneratedImageAsset>;
}): SelectedMarkerContext {
  const markerPoint = getCanvasMarkerWorldPoint(marker, nodesById);
  const explicitLinkedNode = marker.linkedImageNodeId
    ? nodesById.get(marker.linkedImageNodeId)
    : undefined;
  const fallbackBinding = marker.linkedImageNodeId
    ? null
    : getCanvasMarkerImageBinding(Array.from(nodesById.values()), markerPoint, new Set([marker.id]));
  const linkedImageNodeId =
    marker.linkedImageNodeId ?? fallbackBinding?.linkedImageNodeId;
  const linkedNode = linkedImageNodeId ? nodesById.get(linkedImageNodeId) : undefined;
  const imageNode =
    explicitLinkedNode?.type === "image"
      ? explicitLinkedNode
      : linkedNode?.type === "image"
        ? linkedNode
        : undefined;
  const asset = imageNode ? assetsById.get(imageNode.assetId) : undefined;
  const markerForContext =
    fallbackBinding?.linkedImageNodeId && fallbackBinding.imageRelativePoint
      ? {
          ...marker,
          linkedImageNodeId: fallbackBinding.linkedImageNodeId,
          imageRelativePoint: fallbackBinding.imageRelativePoint
        }
      : marker;
  const markerContext = toMarkerContext(
    markerForContext,
    imageNode,
    asset,
    nodesById
  );
  const targetSummary = describeMarkerTarget({
    linkedImageNodeId: markerContext.linkedImageNodeId,
    imageRelativePoint: markerContext.imageRelativeTarget,
    canvasPoint: { x: markerContext.x, y: markerContext.y }
  });

  return {
    marker,
    markerContext,
    imageNode,
    asset,
    targetSummary
  };
}

function createMarkerRecognitionCandidate(
  context: SelectedMarkerContext
): MarkerRecognitionCandidate[] {
  if (
    !context.imageNode ||
    !context.asset ||
    !context.markerContext.imageRelativeTarget
  ) {
    return [];
  }

  const imageUrl = context.asset.url;
  return [
    {
      cacheKey: getMarkerRecognitionCacheKey({
        markerId: context.marker.id,
        imageNodeId: context.imageNode.id,
        assetId: context.asset.id,
        relativePoint: context.markerContext.imageRelativeTarget
      }),
      markerId: context.marker.id,
      markerLabel: context.marker.label,
      imageNodeId: context.imageNode.id,
      assetId: context.asset.id,
      imageUrl,
      relativePoint: context.markerContext.imageRelativeTarget
    }
  ];
}

function withMarkerRecognitionSummary(
  context: SelectedMarkerContext,
  markerRecognitionCache: Map<string, MarkerRecognitionCacheEntry>
): SelectedMarkerContext {
  const candidate = createMarkerRecognitionCandidate(context)[0];
  const recognitionState = candidate
    ? markerRecognitionCache.get(candidate.cacheKey)
    : undefined;
  const targetRecognitionStatus =
    recognitionState?.status ?? (candidate ? "recognizing" : undefined);

  return {
    ...context,
    targetRecognitionStatus,
    targetSummary: describeMarkerTarget({
      linkedImageNodeId: context.markerContext.linkedImageNodeId,
      imageRelativePoint: context.markerContext.imageRelativeTarget,
      canvasPoint: { x: context.markerContext.x, y: context.markerContext.y },
      recognition: recognitionState?.recognition,
      recognitionStatus: targetRecognitionStatus
    })
  };
}

function getMarkerRecognitionCacheKey({
  markerId,
  imageNodeId,
  assetId,
  relativePoint
}: {
  markerId: string;
  imageNodeId: string;
  assetId: string;
  relativePoint: { x: number; y: number };
}) {
  return [
    assetId,
    imageNodeId,
    markerId,
    Math.round(relativePoint.x * 1000),
    Math.round(relativePoint.y * 1000)
  ].join(":");
}

async function recognizeMarkerCandidate({
  candidate,
  providerId,
  modelId,
  isCancelled,
  setMarkerRecognitionCache
}: {
  candidate: MarkerRecognitionCandidate;
  providerId: string;
  modelId: string;
  isCancelled: () => boolean;
  setMarkerRecognitionCache: Dispatch<
    SetStateAction<Map<string, MarkerRecognitionCacheEntry>>
  >;
}) {
  try {
    const imageDataUrls = await createMarkerTargetRecognitionImageDataUrls({
      imageUrl: candidate.imageUrl,
      relativePoint: candidate.relativePoint
    });
    if (isCancelled()) {
      return;
    }

    const result = await recognizeCanvasMarkerTarget({
      providerId,
      modelId,
      markerId: candidate.markerId,
      imageNodeId: candidate.imageNodeId,
      assetId: candidate.assetId,
      relativePoint: candidate.relativePoint,
      imageDataUrls,
      markerLabel: candidate.markerLabel
    });
    if (isCancelled()) {
      return;
    }

    const updatedAt = new Date().toISOString();
    setMarkerRecognitionCache((current) => {
      const next = new Map(current);
      if (result.ok) {
        next.set(candidate.cacheKey, {
          status: "recognized",
          recognition: {
            markerId: candidate.markerId,
            imageNodeId: candidate.imageNodeId,
            assetId: candidate.assetId,
            relativePoint: candidate.relativePoint,
            targetLabel: result.data.targetLabel,
            targetDescription: result.data.targetDescription,
            confidence: result.data.confidence,
            updatedAt
          },
          updatedAt
        });
      } else {
        next.set(candidate.cacheKey, {
          status: "failed",
          errorMessage: result.error.message,
          updatedAt
        });
      }

      return next;
    });
  } catch (error) {
    if (isCancelled()) {
      return;
    }

    setMarkerRecognitionCache((current) => {
      const next = new Map(current);
      next.set(candidate.cacheKey, {
        status: "failed",
        errorMessage:
          error instanceof Error ? error.message : "标记对象识别失败。",
        updatedAt: new Date().toISOString()
      });
      return next;
    });
  }
}

function resolveSelectedMarkerImageContext(
  contexts: SelectedMarkerContext[]
): Required<Pick<SelectedMarkerContext, "imageNode" | "asset">> &
  SelectedMarkerContext | null {
  for (const context of contexts) {
    if (!context.imageNode || !context.asset) {
      continue;
    }

    if (context.markerContext.linkedImageNodeId !== context.imageNode.id) {
      continue;
    }

    return {
      ...context,
      imageNode: context.imageNode,
      asset: context.asset
    };
  }

  return null;
}

function appendMarkerPromptContext({
  prompt,
  markerContext,
  targetSummary
}: {
  prompt: string;
  markerContext: CanvasMarkerContext;
  targetSummary: string;
}) {
  return [
    prompt.trim(),
    createMarkerPromptContext(markerContext, targetSummary)
  ]
    .filter(Boolean)
    .join("\n\n");
}
