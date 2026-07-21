import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CanvasGenerationSidebar } from "@/components/canvas/CanvasGenerationSidebar";
import { CanvasHistoryPanel } from "@/components/canvas/CanvasHistoryPanel";
import { CanvasProjectTitleEditor } from "@/components/canvas/CanvasProjectTitleEditor";
import { CanvasViewport } from "@/components/canvas/CanvasViewport";
import {
  FigmaBackArrowIcon,
  FigmaHistoryIcon
} from "@/components/icons/figma";
import { Button } from "@/components/ui/button";
import { useOutsideInteraction } from "@/hooks/useOutsideInteraction";
import type { CanvasHistoryStep } from "@/features/canvas-history/types";
import type {
  AiGenerationRecord,
  CanvasDocumentChangeOptions,
  CanvasDocument,
  CanvasDocumentUpdater,
  CanvasAiMaskPayload,
  CanvasAiActionKind,
  CanvasAiActionRunOptions,
  CanvasImageExpandRequest,
  CanvasGenerationPreview,
  CanvasNodePatch,
  GenerationComposerSubmit,
  ModelProvider
} from "@/features/generation/types";
import {
  CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
  canAttemptCanvasAiAction,
  getCanvasAiActionName
} from "@/features/generation/canvas-ai-actions";
import { isCanvasImageNode } from "@/components/canvas/canvas-node-utils";
import { cn } from "@/lib/utils/cn";

const HISTORY_PANEL_WIDTH = 332;
const HISTORY_PANEL_MARGIN = 16;

type CanvasWorkspacePageProps = {
  document: CanvasDocument;
  historySteps: CanvasHistoryStep[];
  autosaveStatus: "idle" | "saving" | "saved" | "error";
  providers: ModelProvider[];
  selectedProviderId: string;
  modelPickerOpen: boolean;
  isSubmitting: boolean;
  generationMessage: string;
  composerResetKey: number;
  onBack: () => void;
  onModelPickerOpenChange: (open: boolean) => void;
  onSelectProvider: (providerId: string) => void;
  onSubmitGeneration: (request: GenerationComposerSubmit) => Promise<boolean>;
  onStopGeneration?: () => void;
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
    onAccepted?: () => void;
  }) => Promise<boolean>;
  onConfigureProviderKey: (providerId: string) => void;
  canvasAiActionState: CanvasAiActionState;
  canvasGenerationPreviews: CanvasGenerationPreview[];
  aiGenerationRecords: AiGenerationRecord[];
  onDocumentChange: (
    updater: CanvasDocumentUpdater,
    options?: CanvasDocumentChangeOptions
  ) => void;
  onPasteSystemClipboardMedia?: (
    files: File[],
    insertionPoint: { x: number; y: number } | null
  ) => Promise<boolean>;
  onPasteSystemClipboardText?: (
    text: string,
    truncated: boolean,
    insertionPoint: { x: number; y: number } | null
  ) => boolean;
  onToast?: (message: string) => void;
  onRenameProject: (projectId: string, nextName: string) => void;
  onJumpToHistoryStep: (stepIndex: number) => void;
};

export function CanvasWorkspacePage({
  document,
  historySteps,
  autosaveStatus,
  providers,
  selectedProviderId,
  modelPickerOpen,
  isSubmitting,
  generationMessage,
  composerResetKey,
  onBack,
  onModelPickerOpenChange,
  onSelectProvider,
  onSubmitGeneration,
  onStopGeneration,
  onRunCanvasAiAction,
  onConfigureProviderKey,
  canvasAiActionState,
  canvasGenerationPreviews,
  aiGenerationRecords,
  onDocumentChange,
  onPasteSystemClipboardMedia,
  onPasteSystemClipboardText,
  onToast,
  onRenameProject,
  onJumpToHistoryStep
}: CanvasWorkspacePageProps) {
  const [historyPanelOpen, setHistoryPanelOpen] = useState(false);
  const [historyPanelPosition, setHistoryPanelPosition] = useState({
    left: HISTORY_PANEL_MARGIN,
    top: 56
  });
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [eraserNodeId, setEraserNodeId] = useState<string | null>(null);
  const [expandNodeId, setExpandNodeId] = useState<string | null>(null);
  const canvasChromeRef = useRef<HTMLDivElement | null>(null);
  const historyButtonRef = useRef<HTMLButtonElement | null>(null);
  const historyPanelRef = useRef<HTMLElement | null>(null);
  const historyOutsideRefs = useMemo(
    () => [historyButtonRef, historyPanelRef],
    []
  );
  useOutsideInteraction({
    enabled: historyPanelOpen,
    refs: historyOutsideRefs,
    onOutside: () => setHistoryPanelOpen(false)
  });

  useLayoutEffect(() => {
    if (!historyPanelOpen) {
      return;
    }

    const root = canvasChromeRef.current?.getBoundingClientRect();
    const anchor = historyButtonRef.current?.getBoundingClientRect();
    if (!root || !anchor) {
      return;
    }

    const maxLeft = Math.max(
      HISTORY_PANEL_MARGIN,
      root.width - HISTORY_PANEL_WIDTH - HISTORY_PANEL_MARGIN
    );
    const centeredLeft =
      anchor.left - root.left + anchor.width / 2 - HISTORY_PANEL_WIDTH / 2;

    setHistoryPanelPosition({
      left: Math.min(Math.max(centeredLeft, HISTORY_PANEL_MARGIN), maxLeft),
      top: anchor.bottom - root.top + 8
    });
  }, [document.name, historyPanelOpen]);

  const selectedProvider = providers.find(
    (provider) => provider.id === selectedProviderId
  );
  const selectedNode = document.nodes.find(
    (node) => node.id === document.selectedNodeId
  );
  const selectedNodeIds = useMemo(
    () =>
      document.selectedNodeIds?.length
        ? document.selectedNodeIds
        : document.selectedNodeId
          ? [document.selectedNodeId]
          : [],
    [document.selectedNodeId, document.selectedNodeIds]
  );
  const selectedNodes = useMemo(
    () => {
      const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
      return selectedNodeIds.flatMap((nodeId) => {
        const node = nodesById.get(nodeId);
        return node ? [node] : [];
      });
    },
    [document.nodes, selectedNodeIds]
  );
  const selectedImageNode =
    selectedNode && isCanvasImageNode(selectedNode) ? selectedNode : undefined;
  const selectedAsset = selectedImageNode
    ? document.assets.find((asset) => asset.id === selectedImageNode.assetId)
    : undefined;
  const eraserNode =
    eraserNodeId && selectedImageNode?.id === eraserNodeId ? selectedImageNode : undefined;
  const eraserAsset =
    eraserNode && selectedAsset?.id === eraserNode.assetId ? selectedAsset : undefined;
  const expandNode =
    expandNodeId && selectedImageNode?.id === expandNodeId ? selectedImageNode : undefined;
  const expandAsset =
    expandNode && selectedAsset?.id === expandNode.assetId ? selectedAsset : undefined;
  const activeGenerationPreviews = useMemo(
    () =>
      canvasGenerationPreviews.filter(
        (preview) => preview.canvasDocumentId === document.id
      ),
    [canvasGenerationPreviews, document.id]
  );
  const activeGenerationRecords = useMemo(
    () =>
      aiGenerationRecords.filter(
        (record) =>
          record.source === "canvas" && record.canvasDocumentId === document.id
      ),
    [aiGenerationRecords, document.id]
  );
  const canvasAiActionBar =
    selectedImageNode && selectedAsset
      ? getCanvasAiActionBar({
          provider: selectedProvider,
          actionState: canvasAiActionState,
          nodeId: selectedImageNode.id,
          onRunAction: (action, options) => {
            if (action === "erase") {
              setEraserNodeId(selectedImageNode.id);
              return;
            }

            if (action === "expand") {
              setExpandNodeId(selectedImageNode.id);
              return;
            }

            if (action === "upscale") {
              if (!options?.upscale) {
                return;
              }
              void onRunCanvasAiAction({
                action,
                nodeId: selectedImageNode.id,
                assetId: selectedAsset.id,
                upscaleTarget: options.upscale
              });
              return;
            }

            void onRunCanvasAiAction({
              action,
              nodeId: selectedImageNode.id,
              assetId: selectedAsset.id
            });
          },
          onConfigureKey: () => {
            if (selectedProvider) {
              onConfigureProviderKey(selectedProvider.id);
            }
          },
          onDisabledAction: (reason) => onToast?.(reason)
        })
      : undefined;

  function updateNode(
    nodeId: string,
    patch: CanvasNodePatch,
    options?: CanvasDocumentChangeOptions
  ) {
    onDocumentChange(
      (currentDocument) => ({
        ...currentDocument,
        nodes: currentDocument.nodes.map((node) =>
          node.id === nodeId ? { ...node, ...patch } : node
        ),
        updatedAt: new Date().toISOString()
      }),
      options
    );
  }

  function handleSelectNode(nodeId: string | null, nodeIds?: string[]) {
    setSelectionVersion((version) => version + 1);
    onDocumentChange(
      (currentDocument) => ({
        ...currentDocument,
        selectedNodeId: nodeId,
        selectedNodeIds: nodeId ? nodeIds ?? [nodeId] : []
      }),
      { history: "skip", autosave: "skip" }
    );
  }

  return (
    <div className="font-cjk flex h-full min-w-0 overflow-hidden bg-[#f3f3f3]">
      <div
        ref={canvasChromeRef}
        className="relative flex min-w-0 flex-1 overflow-hidden"
      >
        <div className="absolute left-4 top-6 z-50 flex h-6 min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-[22px] w-[22px] shrink-0 rounded-full bg-[#d9d9d9] p-0 text-[#09090b] hover:bg-[#d0d0d0] hover:text-[#09090b]"
            onClick={onBack}
            aria-label="返回项目来源"
          >
            <FigmaBackArrowIcon className="h-[9px] w-[9px]" aria-hidden="true" />
          </Button>
          <CanvasProjectTitleEditor
            name={document.name}
            onRename={(nextName) =>
              onRenameProject(document.projectId, nextName)
            }
          />
          <span className="h-2.5 w-px shrink-0 bg-[#d9d9d9]" aria-hidden="true" />
          <button
            ref={historyButtonRef}
            type="button"
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] text-[#8e8e90] hover:text-[#09090b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
            onClick={() => setHistoryPanelOpen((open) => !open)}
            aria-label={historyPanelOpen ? "关闭历史步骤" : "打开历史步骤"}
            aria-expanded={historyPanelOpen}
          >
            <FigmaHistoryIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="absolute right-4 top-6 z-50 flex h-6 items-center gap-2">
          <div className="flex h-6 items-center gap-1.5 rounded-[5px] px-2 text-xs leading-5 text-[#8e8e90]">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                autosaveStatus === "error" ? "bg-red-500" : "bg-[#bcfe3d]"
              )}
              aria-hidden="true"
            />
            {autosaveStatusLabels[autosaveStatus]}
          </div>
        </div>
        {historyPanelOpen ? (
          <CanvasHistoryPanel
            ref={historyPanelRef}
            steps={historySteps}
            position={historyPanelPosition}
            onJumpToStep={(stepIndex) => {
              onJumpToHistoryStep(stepIndex);
              setHistoryPanelOpen(false);
            }}
          />
        ) : null}
          <CanvasViewport
            document={document}
            onDocumentChange={onDocumentChange}
            onSelectNode={handleSelectNode}
            onUpdateNode={updateNode}
            imageAiActionBar={canvasAiActionBar}
            generationPreviews={activeGenerationPreviews}
            onPasteSystemClipboardMedia={onPasteSystemClipboardMedia}
            onPasteSystemClipboardText={onPasteSystemClipboardText}
            onToast={onToast}
            canvasChromeSuppressed={historyPanelOpen}
            expandSession={
              expandNode && expandAsset
                ? {
                    node: expandNode,
                    asset: expandAsset,
                    providerName: selectedProvider?.name,
                    maxWidth:
                      selectedProvider?.capabilities?.canvasAiActions?.maxExpandWidth,
                    maxHeight:
                      selectedProvider?.capabilities?.canvasAiActions?.maxExpandHeight,
                    applying:
                      canvasAiActionState.status === "running" &&
                      canvasAiActionState.action === "expand" &&
                      canvasAiActionState.nodeId === expandNode.id,
                    onCancel: () => setExpandNodeId(null),
                    onApply: (expand) => {
                      setExpandNodeId(null);
                      void onRunCanvasAiAction({
                        action: "expand",
                        nodeId: expandNode.id,
                        assetId: expandAsset.id,
                        expand
                      });
                    }
                  }
                : undefined
            }
            eraserSession={
              eraserNode && eraserAsset
                ? {
                    node: eraserNode,
                    asset: eraserAsset,
                    applying:
                      canvasAiActionState.status === "running" &&
                      canvasAiActionState.action === "erase" &&
                      canvasAiActionState.nodeId === eraserNode.id,
                    onCancel: () => setEraserNodeId(null),
                    onApply: async (mask, maskPreviewUrl) => {
                      const succeeded = await onRunCanvasAiAction({
                        action: "erase",
                        nodeId: eraserNode.id,
                        assetId: eraserAsset.id,
                        mask,
                        maskPreviewUrl,
                        onAccepted: () => setEraserNodeId(null)
                      });
                      if (succeeded) {
                        setEraserNodeId(null);
                      }
                    }
                  }
                : undefined
            }
          />
      </div>
      <CanvasGenerationSidebar
        projectId={document.projectId}
        canvasDocumentId={document.id}
        providers={providers}
        selectedProvider={selectedProvider}
        modelPickerOpen={modelPickerOpen}
        isSubmitting={isSubmitting}
        generationMessage={generationMessage}
        composerResetKey={composerResetKey}
        records={activeGenerationRecords}
        nodes={document.nodes}
        assets={document.assets}
        selectedNode={selectedImageNode}
        selectedNodes={selectedNodes}
        selectionVersion={selectionVersion}
        selectedAsset={selectedAsset}
        onClearSelection={() => handleSelectNode(null)}
        onRestoreSelection={handleSelectNode}
        onModelPickerOpenChange={onModelPickerOpenChange}
        onSelectProvider={onSelectProvider}
        onSubmitGeneration={onSubmitGeneration}
        onRunCanvasAiAction={onRunCanvasAiAction}
        onStopGeneration={onStopGeneration}
        onToast={onToast}
      />
    </div>
  );
}

const autosaveStatusLabels = {
  idle: "已保存",
  saving: "保存中...",
  saved: "已保存",
  error: "保存失败"
} as const;

export type CanvasAiActionState =
  | { status: "idle" }
  | {
      status: "running";
      action: CanvasAiActionKind;
      nodeId: string;
      startedAt: string;
    };

function getCanvasAiActionBar({
  provider,
  actionState,
  nodeId,
  onRunAction,
  onConfigureKey,
  onDisabledAction
}: {
  provider?: ModelProvider;
  actionState: CanvasAiActionState;
  nodeId: string;
  onRunAction: (
    action: CanvasAiActionKind,
    options?: CanvasAiActionRunOptions
  ) => void;
  onConfigureKey: () => void;
  onDisabledAction?: (reason: string) => void;
}) {
  return {
    nodeId,
    removeBackground: getCanvasAiActionButtonState({
      provider,
      action: "remove_background",
      label: "去除背景",
      actionState,
      nodeId
    }),
    upscale: getCanvasAiActionButtonState({
      provider,
      action: "upscale",
      label: "无损放大",
      actionState,
      nodeId
    }),
    expand: getCanvasAiActionButtonState({
      provider,
      action: "expand",
      label: "图片扩展",
      actionState,
      nodeId
    }),
    erase: getCanvasAiActionButtonState({
      provider,
      action: "erase",
      label: "橡皮擦",
      actionState,
      nodeId
    }),
    onRunAction,
    onConfigureKey,
    onDisabledAction
  };
}

function getCanvasAiActionButtonState({
  provider,
  action,
  label,
  actionState,
  nodeId
}: {
  provider?: ModelProvider;
  action: CanvasAiActionKind;
  label: string;
  actionState: CanvasAiActionState;
  nodeId: string;
}) {
  const running =
    actionState.status === "running" &&
    actionState.action === action &&
    actionState.nodeId === nodeId;
  const otherActionRunning = actionState.status === "running" && !running;
  const reason = getCanvasAiActionDisabledReason({
    provider,
    action,
    otherActionRunning
  });

  return {
    action,
    label,
    running,
    disabled: running || Boolean(reason),
    reason
  };
}

function getCanvasAiActionDisabledReason({
  provider,
  action,
  otherActionRunning
}: {
  provider?: ModelProvider;
  action: CanvasAiActionKind;
  otherActionRunning: boolean;
}) {
  if (otherActionRunning) {
    return "正在处理图片";
  }

  if (!provider) {
    return "请先选择一个生成模型";
  }

  if (!provider.enabled) {
    return "该模型已禁用";
  }

  if (provider.keyStatus === "missing") {
    if (action === "erase") {
      return "配置当前模型 key 后可使用 AI 橡皮擦";
    }
    if (action === "expand") {
      return "配置当前模型 key 后可使用图片扩展";
    }
    return `配置当前模型 key 后可使用${getCanvasAiActionName(action)}`;
  }

  if (provider.keyStatus === "validating") {
    return "正在验证 key";
  }

  if (provider.keyStatus !== "valid") {
    return "Key 无效，请重新配置";
  }

  if (!canAttemptCanvasAiAction(provider, action)) {
    if (action === "erase") {
      return "当前模型不支持 AI 橡皮擦。";
    }
    if (action === "expand") {
      return "当前模型不支持图片扩展。";
    }
    return CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE;
  }

  return undefined;
}
