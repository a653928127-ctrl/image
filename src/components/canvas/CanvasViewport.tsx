import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CanvasBottomToolbar } from "@/components/canvas/CanvasBottomToolbar";
import { CanvasAiEraserOverlay } from "@/components/canvas/CanvasAiEraserOverlay";
import { CanvasInlineAiTaskProgressOverlay } from "@/components/canvas/CanvasInlineAiTaskProgressOverlay";
import { CanvasImageExpandOverlay } from "@/components/canvas/CanvasImageExpandOverlay";
import { CanvasBrushNode } from "@/components/canvas/CanvasBrushNode";
import { CanvasFrameNode } from "@/components/canvas/CanvasFrameNode";
import { CanvasImageContextMenu } from "@/components/canvas/CanvasImageContextMenu";
import { CanvasImageNode } from "@/components/canvas/CanvasImageNode";
import { CanvasMarkerNode } from "@/components/canvas/CanvasMarkerNode";
import {
  CanvasImageScreenOverlay,
  type CanvasImageOverlayItem
} from "@/components/canvas/CanvasImageScreenOverlay";
import { ShapeSvg } from "@/components/canvas/CanvasShapeNode";
import { CanvasShapeNode } from "@/components/canvas/CanvasShapeNode";
import { CanvasTextNode } from "@/components/canvas/CanvasTextNode";
import type { CanvasAiActionButtonState } from "@/components/canvas/CanvasImageAiActionBar";
import { screenDeltaToWorldDelta } from "@/components/canvas/canvas-screen-geometry";
import {
  createCanvasClipboardPayload,
  createCanvasClipboardPayloadFromSelection,
  hasCanvasClipboardPayload,
  loadCanvasClipboardPayload,
  pasteCanvasClipboardPayload,
  readSystemClipboardMediaFiles,
  readSystemClipboardText,
  saveCanvasClipboardPayload,
  writeCanvasAssetToSystemClipboard
} from "@/components/canvas/canvas-clipboard-utils";
import {
  canMoveCanvasNodeDown,
  canMoveCanvasNodeUp,
  moveCanvasNodeOneLayerDown,
  moveCanvasNodeOneLayerUp,
  moveCanvasNodeToBottom,
  moveCanvasNodeToTop
} from "@/components/canvas/canvas-layer-utils";
import {
  createCanvasBrushNode,
  createCanvasFrameNode,
  createCanvasMarkerNode,
  createCanvasShapeNode,
  createCanvasTextNode,
  createLineLikeShapeNode,
  getCanvasMarkerImageBinding,
  getCanvasMarkerWorldPoint,
  getAddShapeHistoryLabel,
  getNextCanvasMarkerIndex,
  isCanvasBrushNode,
  isCanvasFrameNode,
  isCanvasImageNode,
  isLineLikeShape,
  isCanvasMarkerNode,
  isCanvasShapeNode,
  isCanvasTextNode,
  pointsToSvgPath,
  SHAPE_DRAW_THRESHOLD,
  updateLineLikeEndpoint
} from "@/components/canvas/canvas-node-utils";
import type {
  CanvasBrushPoint,
  CanvasAiMaskPayload,
  CanvasAiActionKind,
  CanvasAiActionRunOptions,
  CanvasImageExpandRequest,
  CanvasGenerationPreview,
  CanvasDocumentChangeOptions,
  CanvasDocument,
  CanvasDocumentUpdater,
  CanvasImageNode as CanvasImageNodeType,
  CanvasNode,
  CanvasNodePatch,
  CanvasFrameNode as CanvasFrameNodeType,
  CanvasShapeKind,
  CanvasShapeNode as CanvasShapeNodeType,
  CanvasTool,
  CanvasViewportState
} from "@/features/generation/types";
import {
  getOriginalPathFromTauriAssetUrl,
  getSourceImagePathOrUrl
} from "@/features/generation/asset-source";
import { exportCanvasAsset } from "@/lib/tauri/commands";
import { cn } from "@/lib/utils/cn";

type CanvasViewportProps = {
  document: CanvasDocument;
  onDocumentChange: (
    updater: CanvasDocumentUpdater,
    options?: CanvasDocumentChangeOptions
  ) => void;
  onSelectNode: (nodeId: string | null, nodeIds?: string[]) => void;
  onUpdateNode: (
    nodeId: string,
    patch: CanvasNodePatch,
    options?: CanvasDocumentChangeOptions
  ) => void;
  imageAiActionBar?: {
    nodeId: string;
    removeBackground: CanvasAiActionButtonState;
    upscale: CanvasAiActionButtonState;
    expand: CanvasAiActionButtonState;
    erase: CanvasAiActionButtonState;
    onRunAction: (
      action: CanvasAiActionKind,
      options?: CanvasAiActionRunOptions
    ) => void;
    onConfigureKey: () => void;
    onDisabledAction?: (reason: string) => void;
  };
  expandSession?: {
    node: Extract<CanvasNode, { type: "image" }>;
    asset: NonNullable<GeneratedAssetForViewport>;
    providerName?: string;
    maxWidth?: number;
    maxHeight?: number;
    applying: boolean;
    onCancel: () => void;
    onApply: (request: CanvasImageExpandRequest) => void;
  };
  generationPreviews?: CanvasGenerationPreview[];
  canvasChromeSuppressed?: boolean;
  eraserSession?: {
    node: Extract<CanvasNode, { type: "image" }>;
    asset: NonNullable<GeneratedAssetForViewport>;
    applying: boolean;
    onCancel: () => void;
    onApply: (mask: CanvasAiMaskPayload, maskPreviewUrl: string) => Promise<void>;
  };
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
};

type GeneratedAssetForViewport = CanvasDocument["assets"][number];

export type ResizeHandle =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "top"
  | "right"
  | "bottom"
  | "left";

type CanvasInteraction =
  | { type: "idle" }
  | { type: "space-pan-ready" }
  | {
      type: "panning";
      pointerId: number;
      captureElement: HTMLElement | null;
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      type: "dragging-node";
      pointerId: number;
      captureElement: Element | null;
      nodeId: string;
      nodeType: CanvasNode["type"];
      draggedNodes: Array<{
        nodeId: string;
        nodeType: CanvasNode["type"];
        startX: number;
        startY: number;
      }>;
      startClientX: number;
      startClientY: number;
      startZoom: number;
    }
  | {
      type: "resizing-node";
      pointerId: number;
      captureElement: Element | null;
      nodeId: string;
      handle: ResizeHandle;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      startWidth: number;
      startHeight: number;
      startZoom: number;
    }
  | {
      type: "editing-line-endpoint";
      pointerId: number;
      captureElement: Element | null;
      nodeId: string;
      nodeShape: "line" | "arrow";
      endpoint: "start" | "end";
    }
  | {
      type: "drawing-shape";
      pointerId: number;
      captureElement: HTMLElement | null;
      shape: CanvasShapeKind;
      startWorldX: number;
      startWorldY: number;
      currentWorldX: number;
      currentWorldY: number;
      shiftKey: boolean;
      altKey: boolean;
    }
  | {
      type: "drawing-frame";
      pointerId: number;
      captureElement: HTMLElement | null;
      startWorldX: number;
      startWorldY: number;
      currentWorldX: number;
      currentWorldY: number;
    }
  | {
      type: "drawing-brush";
      pointerId: number;
      captureElement: HTMLElement | null;
      points: CanvasBrushPoint[];
    }
  | {
      type: "marquee-select";
      pointerId: number;
      captureElement: HTMLElement | null;
      startWorldX: number;
      startWorldY: number;
      currentWorldX: number;
      currentWorldY: number;
    };

type InteractionViewState = CanvasInteraction["type"];

type CanvasPointerLikeEvent = {
  pointerId: number;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  altKey: boolean;
  buttons: number;
  preventDefault: () => void;
};

const MIN_NODE_WIDTH = 48;
const MIN_NODE_HEIGHT = 48;
const MARQUEE_SELECT_THRESHOLD = 4;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 4;
const MOUSE_INTERACTION_POINTER_ID = -1;
const DEBUG_CANVAS_INTERACTION =
  import.meta.env.DEV && import.meta.env.VITE_DEBUG_CANVAS_INTERACTION === "true";

export function CanvasViewport({
  document,
  onDocumentChange,
  onSelectNode,
  onUpdateNode,
  imageAiActionBar,
  generationPreviews = [],
  canvasChromeSuppressed = false,
  expandSession,
  eraserSession,
  onPasteSystemClipboardMedia,
  onPasteSystemClipboardText,
  onToast
}: CanvasViewportProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const activeInteractionRef = useRef<CanvasInteraction>({ type: "idle" });
  const interactionBeforeDocumentRef = useRef<CanvasDocument | null>(null);
  const stopGlobalPointerTrackingRef = useRef<(() => void) | null>(null);
  const latestDocumentRef = useRef(document);
  const endInteractionRef = useRef<(reason: string) => void>(() => undefined);
  const commitTextEditByIdRef = useRef<(nodeId: string) => void>(() => undefined);
  const onSelectNodeRef = useRef(onSelectNode);
  const handleSelectedNodeShortcutRef = useRef<
    (event: KeyboardEvent) => boolean
  >(() => false);
  const onToastRef = useRef(onToast);
  const onPasteSystemClipboardMediaRef = useRef(onPasteSystemClipboardMedia);
  const onPasteSystemClipboardTextRef = useRef(onPasteSystemClipboardText);
  const isSpacePressedRef = useRef(false);
  const lastShiftPointerToggleRef = useRef<{
    nodeId: string;
    timeStamp: number;
  } | null>(null);
  const contextMenuPointRef = useRef<{
    nodeId: string;
    point: { x: number; y: number };
  } | null>(null);
  const pendingNodePatchRef = useRef<{
    patches: Array<{
      nodeId: string;
      patch: CanvasNodePatch;
    }>;
  } | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const pendingViewportRef = useRef<CanvasViewportState | null>(null);
  const viewportFrameRef = useRef<number | null>(null);
  const textEditBeforeDocumentRef = useRef<CanvasDocument | null>(null);
  const [interactionViewState, setInteractionViewState] =
    useState<InteractionViewState>("idle");
  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [activeShape, setActiveShape] =
    useState<CanvasShapeKind>("rectangle");
  const [selectMenuOpen, setSelectMenuOpen] = useState(false);
  const [markerMenuOpen, setMarkerMenuOpen] = useState(false);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [draftFrame, setDraftFrame] = useState<CanvasFrameNodeType | null>(null);
  const [draftShape, setDraftShape] = useState<CanvasShapeNodeType | null>(null);
  const [draftBrushPoints, setDraftBrushPoints] = useState<CanvasBrushPoint[]>([]);
  const [draftMarquee, setDraftMarquee] = useState<Bounds | null>(null);
  const [editingTextNodeId, setEditingTextNodeId] = useState<string | null>(null);
  const [imageVideoMessageVisible, setImageVideoMessageVisible] = useState(false);
  const [frameComingSoonVisible, setFrameComingSoonVisible] = useState(false);
  const [canvasClipboardAvailable, setCanvasClipboardAvailable] = useState(() =>
    hasCanvasClipboardPayload()
  );
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  const assetsById = useMemo(
    () => new Map(document.assets.map((asset) => [asset.id, asset])),
    [document.assets]
  );
  const selectedNodeId = document.selectedNodeId ?? null;
  const selectedNodeIds = useMemo(
    () =>
      document.selectedNodeIds?.length
        ? document.selectedNodeIds
        : selectedNodeId
          ? [selectedNodeId]
          : [],
    [document.selectedNodeIds, selectedNodeId]
  );
  const selectedNodeIdSet = useMemo(
    () => new Set(selectedNodeIds),
    [selectedNodeIds]
  );
  const selectedNode = useMemo(
    () => document.nodes.find((node) => node.id === selectedNodeId) ?? null,
    [document.nodes, selectedNodeId]
  );
  const selectedImageNode = useMemo(() => {
    return selectedNode && isCanvasImageNode(selectedNode) ? selectedNode : null;
  }, [selectedNode]);
  const selectedBrushNode =
    selectedNode && isCanvasBrushNode(selectedNode) ? selectedNode : null;
  const selectedImageAsset = selectedImageNode
    ? assetsById.get(selectedImageNode.assetId)
    : undefined;
  const selectedFrameNode = useMemo(() => {
    return selectedNode && isCanvasFrameNode(selectedNode) ? selectedNode : null;
  }, [selectedNode]);
  const nodesById = useMemo(
    () => new Map(document.nodes.map((node) => [node.id, node])),
    [document.nodes]
  );
  const selectedBounds = useMemo(
    () =>
      selectedNodeIds.length > 1
        ? getSelectionBounds(
            document.nodes.filter((node) => selectedNodeIdSet.has(node.id)),
            nodesById
          )
        : null,
    [document.nodes, nodesById, selectedNodeIdSet, selectedNodeIds.length]
  );
  const imageOverlayItems = useMemo<CanvasImageOverlayItem[]>(
    () =>
      document.nodes.flatMap((node) => {
        if (!isCanvasImageNode(node)) {
          return [];
        }

        const asset = assetsById.get(node.assetId);
        if (!asset) {
          return [];
        }

        return [
          {
            node,
            asset,
            selected: selectedNodeIdSet.has(node.id)
          }
        ];
      }),
    [assetsById, document.nodes, selectedNodeIdSet]
  );
  const viewport = document.viewport;
  const eraserActive = Boolean(eraserSession);
  const expandActive = Boolean(expandSession);
  const systemClipboardReadAvailable =
    typeof navigator !== "undefined" &&
    Boolean(navigator.clipboard?.read || navigator.clipboard?.readText);
  const showFrameComingSoonMessage = useCallback(() => {
    setFrameComingSoonVisible(true);
    onToast?.("画框功能正在开发中，暂时不可用。");
  }, [onToast]);

  useEffect(() => {
    latestDocumentRef.current = document;
  }, [document]);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  useEffect(() => {
    onPasteSystemClipboardMediaRef.current = onPasteSystemClipboardMedia;
  }, [onPasteSystemClipboardMedia]);

  useEffect(() => {
    onPasteSystemClipboardTextRef.current = onPasteSystemClipboardText;
  }, [onPasteSystemClipboardText]);

  useEffect(() => {
    const currentViewportElement = viewportRef.current;
    if (!currentViewportElement) {
      return;
    }
    const viewportElement: HTMLDivElement = currentViewportElement;

    function updateViewportSize() {
      setViewportSize((current) => {
        const next = {
          width: viewportElement.clientWidth,
          height: viewportElement.clientHeight
        };
        if (current.width === next.width && current.height === next.height) {
          return current;
        }
        return next;
      });
    }

    updateViewportSize();
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateViewportSize);
    resizeObserver?.observe(viewportElement);
    window.addEventListener("resize", updateViewportSize);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateViewportSize);
    };
  }, []);

  useEffect(() => {
    endInteractionRef.current = endInteraction;
  });

  useEffect(() => {
    handleSelectedNodeShortcutRef.current = handleSelectedNodeShortcut;
  });

  useEffect(() => {
    commitTextEditByIdRef.current = commitTextEditById;
  });

  useEffect(() => {
    const activeTextNodeId = editingTextNodeId;
    if (activeTextNodeId === null) {
      return;
    }
    const committedTextNodeId: string = activeTextNodeId;

    function handleWindowPointerDown(event: PointerEvent) {
      if (isTargetInsideCanvasNode(event.target, committedTextNodeId)) {
        return;
      }

      commitTextEditByIdRef.current(committedTextNodeId);
    }

    window.addEventListener("pointerdown", handleWindowPointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", handleWindowPointerDown, true);
    };
  }, [editingTextNodeId]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target)) {
        return;
      }

      if (
        !eraserActive &&
        !expandActive &&
        activeTool === "select" &&
        getCurrentSelectedNodeIds(latestDocumentRef.current).length > 0 &&
        handleSelectedNodeShortcutRef.current(event)
      ) {
        return;
      }

      if (event.code === "Escape") {
        if (expandSession) {
          expandSession.onCancel();
          return;
        }

        if (shapeMenuOpen) {
          setShapeMenuOpen(false);
          return;
        }

        if (selectMenuOpen || markerMenuOpen) {
          setSelectMenuOpen(false);
          setMarkerMenuOpen(false);
          return;
        }

        if (activeTool === "marker") {
          setActiveTool("select");
          endInteractionRef.current("escape");
          return;
        }

        if (latestDocumentRef.current.selectedNodeId) {
          onSelectNodeRef.current(null);
          endInteractionRef.current("escape");
          return;
        }

        setActiveTool("select");
        endInteractionRef.current("escape");
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        isSpacePressedRef.current = true;
        if (activeInteractionRef.current.type === "idle") {
          setActiveInteraction({ type: "space-pan-ready" });
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.shiftKey) {
        if (event.code === "KeyL") {
          setActiveTool("shape");
          setActiveShape("arrow");
          setShapeMenuOpen(false);
        }
        return;
      }

      if (event.code === "KeyV") {
        setActiveTool("select");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyH") {
        setActiveTool("hand");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyB" || event.code === "KeyP") {
        setActiveTool("brush");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyT") {
        setActiveTool("text");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyM") {
        setActiveTool("marker");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyF") {
        showFrameComingSoonMessage();
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyR") {
        setActiveTool("shape");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setActiveShape("rectangle");
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyL") {
        setActiveTool("shape");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setActiveShape("line");
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyO") {
        setActiveTool("shape");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setActiveShape("ellipse");
        setShapeMenuOpen(false);
        return;
      }
      if (event.code === "KeyS") {
        setActiveTool("shape");
        setSelectMenuOpen(false);
        setMarkerMenuOpen(false);
        setActiveShape("star");
        setShapeMenuOpen(false);
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.code !== "Space") {
        return;
      }

      isSpacePressedRef.current = false;
      if (activeInteractionRef.current.type === "space-pan-ready") {
        setActiveInteraction({ type: "idle" });
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    activeTool,
    eraserActive,
    expandActive,
    expandSession,
    markerMenuOpen,
    selectMenuOpen,
    shapeMenuOpen,
    showFrameComingSoonMessage
  ]);

  useEffect(() => {
    return () => {
      endInteractionRef.current("unmount");
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
      }
      if (viewportFrameRef.current !== null) {
        window.cancelAnimationFrame(viewportFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!imageVideoMessageVisible) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setImageVideoMessageVisible(false);
    }, 1800);
    return () => window.clearTimeout(timeoutId);
  }, [imageVideoMessageVisible]);

  useEffect(() => {
    if (!frameComingSoonVisible) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setFrameComingSoonVisible(false);
    }, 1800);
    return () => window.clearTimeout(timeoutId);
  }, [frameComingSoonVisible]);

  function setActiveInteraction(interaction: CanvasInteraction) {
    activeInteractionRef.current = interaction;
    setInteractionViewState(interaction.type);
    debugInteraction("set", interaction);
  }

  function beginGlobalPointerTracking() {
    if (stopGlobalPointerTrackingRef.current) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      handleInteractionPointerMove(event);
    };
    const handleMouseMove = (event: MouseEvent) => {
      handleInteractionPointerMove(createPointerLikeMouseEvent(event));
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (isInteractionPointer(event.pointerId)) {
        endInteraction("window-pointerup");
      }
    };
    const handleMouseUp = () => {
      const interaction = activeInteractionRef.current;
      if (
        isInteractionPointer(MOUSE_INTERACTION_POINTER_ID) ||
        isMouseFallbackCompatibleInteraction(interaction)
      ) {
        endInteraction("window-mouseup");
      }
    };
    const handlePointerCancel = (event: PointerEvent) => {
      if (isInteractionPointer(event.pointerId)) {
        endInteraction("window-pointercancel");
      }
    };
    const handleWindowBlur = () => {
      isSpacePressedRef.current = false;
      endInteraction("window-blur");
    };
    const handleVisibilityChange = () => {
      if (globalThis.document.visibilityState !== "visible") {
        isSpacePressedRef.current = false;
        endInteraction("visibility-hidden");
      }
    };
    const handleContextMenu = (event: MouseEvent) => {
      const interaction = activeInteractionRef.current;
      if (interaction.type === "idle" || interaction.type === "space-pan-ready") {
        return;
      }

      event.preventDefault();
      endInteraction("contextmenu");
    };

    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("mousemove", handleMouseMove, true);
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("mouseup", handleMouseUp, true);
    window.addEventListener("pointercancel", handlePointerCancel, true);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("contextmenu", handleContextMenu, true);
    globalThis.document.addEventListener("visibilitychange", handleVisibilityChange);

    stopGlobalPointerTrackingRef.current = () => {
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("mousemove", handleMouseMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("mouseup", handleMouseUp, true);
      window.removeEventListener("pointercancel", handlePointerCancel, true);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("contextmenu", handleContextMenu, true);
      globalThis.document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }

  function stopGlobalPointerTracking() {
    stopGlobalPointerTrackingRef.current?.();
    stopGlobalPointerTrackingRef.current = null;
  }

  function isInteractionPointer(pointerId: number) {
    const interaction = activeInteractionRef.current;
    return (
      interaction.type !== "idle" &&
      interaction.type !== "space-pan-ready" &&
      interaction.pointerId === pointerId
    );
  }

  function ensureNoStaleInteraction(reason: string) {
    const interaction = activeInteractionRef.current;
    if (interaction.type === "idle" || interaction.type === "space-pan-ready") {
      return;
    }

    endInteraction(reason);
  }

  function commitViewport(nextViewport: CanvasViewportState) {
    onDocumentChange(
      (currentDocument) => ({
        ...currentDocument,
        viewport: nextViewport,
        updatedAt: new Date().toISOString()
      }),
      { history: "skip", autosave: "schedule" }
    );
  }

  function queueViewport(nextViewport: CanvasViewportState) {
    pendingViewportRef.current = nextViewport;
    latestDocumentRef.current = {
      ...latestDocumentRef.current,
      viewport: nextViewport
    };

    if (viewportFrameRef.current !== null) {
      return;
    }

    viewportFrameRef.current = window.requestAnimationFrame(() => {
      viewportFrameRef.current = null;
      flushPendingViewport();
    });
  }

  function flushPendingViewport() {
    if (viewportFrameRef.current !== null) {
      window.cancelAnimationFrame(viewportFrameRef.current);
      viewportFrameRef.current = null;
    }

    const pendingViewport = pendingViewportRef.current;
    pendingViewportRef.current = null;
    if (!pendingViewport) {
      return;
    }

    commitViewport(pendingViewport);
  }

  function selectNode(nodeId: string | null, nodeIds?: string[]) {
    const nextNodeIds = nodeId ? nodeIds ?? [nodeId] : [];
    latestDocumentRef.current = {
      ...latestDocumentRef.current,
      selectedNodeId: nodeId,
      selectedNodeIds: nextNodeIds
    };
    onSelectNode(nodeId, nextNodeIds);
  }

  function selectNodes(nodes: CanvasNode[]) {
    if (nodes.length === 0) {
      selectNode(null);
      return;
    }

    const primaryNode =
      nodes.find((node) => isCanvasImageNode(node)) ?? nodes[0];
    selectNode(
      primaryNode.id,
      nodes.map((node) => node.id)
    );
  }

  function toggleNodeInSelection(nodeId: string) {
    const currentDocument = latestDocumentRef.current;
    const currentSelectedIds = getCurrentSelectedNodeIds(currentDocument);
    const nextSelectedIds = currentSelectedIds.includes(nodeId)
      ? currentSelectedIds.filter((id) => id !== nodeId)
      : [...currentSelectedIds, nodeId];
    const nodesById = new Map(currentDocument.nodes.map((node) => [node.id, node]));
    const nextSelectedNodes = nextSelectedIds.flatMap((id) => {
      const node = nodesById.get(id);
      return node ? [node] : [];
    });
    const primaryNode =
      nextSelectedNodes.find((node) => isCanvasImageNode(node)) ??
      nextSelectedNodes[0] ??
      null;

    selectNode(
      primaryNode?.id ?? null,
      nextSelectedNodes.map((node) => node.id)
    );
  }

  function queueNodePatch(nodeId: string, patch: CanvasNodePatch) {
    queueNodePatches([{ nodeId, patch }]);
  }

  function queueNodePatches(
    patches: Array<{ nodeId: string; patch: CanvasNodePatch }>
  ) {
    pendingNodePatchRef.current = { patches };
    if (animationFrameRef.current !== null) {
      return;
    }

    animationFrameRef.current = window.requestAnimationFrame(() => {
      animationFrameRef.current = null;
      flushPendingNodePatch();
    });
  }

  function flushPendingNodePatch() {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    const pendingPatch = pendingNodePatchRef.current;
    pendingNodePatchRef.current = null;
    if (!pendingPatch) {
      return;
    }

    latestDocumentRef.current = applyNodePatchesToDocument(
      latestDocumentRef.current,
      pendingPatch.patches
    );
    if (pendingPatch.patches.length === 1) {
      const patch = pendingPatch.patches[0];
      onUpdateNode(patch.nodeId, patch.patch, {
        history: "skip",
        autosave: "skip"
      });
      return;
    }

    onDocumentChange(
      (currentDocument) =>
        applyNodePatchesToDocument(currentDocument, pendingPatch.patches),
      { history: "skip", autosave: "skip" }
    );
  }

  function beginInteraction(interaction: CanvasInteraction) {
    ensureNoStaleInteraction("begin-clears-stale");
    interactionBeforeDocumentRef.current =
      interaction.type === "dragging-node" ||
      interaction.type === "resizing-node" ||
      interaction.type === "editing-line-endpoint"
        ? latestDocumentRef.current
        : null;
    setActiveInteraction(interaction);
    beginGlobalPointerTracking();

    if (interaction.type !== "idle" && interaction.type !== "space-pan-ready") {
      const captureElement = interaction.captureElement;
      if (!captureElement) {
        return;
      }

      try {
        captureElement.setPointerCapture(interaction.pointerId);
      } catch {
        debugInteraction("setPointerCapture failed", interaction);
      }
    }
  }

  function endInteraction(reason: string) {
    flushPendingNodePatch();
    flushPendingViewport();

    const interaction = activeInteractionRef.current;
    const beforeDocument = interactionBeforeDocumentRef.current;
    const afterDocument =
      interaction.type === "dragging-node"
        ? updateFrameMembershipForDraggedNodes(
            syncLinkedMarkersAfterDraggedImageMove(
              rebindDraggedMarkersAfterMove(
                latestDocumentRef.current,
                interaction.draggedNodes
              ),
              interaction.draggedNodes
            ),
            interaction.draggedNodes
          )
        : latestDocumentRef.current;
    latestDocumentRef.current = afterDocument;
    interactionBeforeDocumentRef.current = null;
    const captureElement =
      interaction.type === "idle" || interaction.type === "space-pan-ready"
        ? null
        : interaction.captureElement;
    const pointerId =
      interaction.type === "idle" || interaction.type === "space-pan-ready"
        ? null
        : interaction.pointerId;

    if (captureElement && pointerId !== null) {
      try {
        if (captureElement.hasPointerCapture(pointerId)) {
          captureElement.releasePointerCapture(pointerId);
        }
      } catch {
        debugInteraction("releasePointerCapture failed", { reason, pointerId });
      }
    }

    stopGlobalPointerTracking();
    setActiveInteraction(
      isSpacePressedRef.current ? { type: "space-pan-ready" } : { type: "idle" }
    );

    if (
      beforeDocument &&
      (interaction.type === "dragging-node" ||
        interaction.type === "resizing-node" ||
        interaction.type === "editing-line-endpoint")
    ) {
      onDocumentChange(afterDocument, {
        history: "record",
        historyBefore: beforeDocument,
        historyLabel:
          interaction.type === "dragging-node"
            ? interaction.draggedNodes.length > 1
              ? "移动选中内容"
              : getMoveNodeHistoryLabel(interaction.nodeType)
            : interaction.type === "editing-line-endpoint"
              ? interaction.nodeShape === "arrow"
                ? "调整箭头"
                : "调整线条"
              : "缩放图片",
        autosave: "schedule"
      });
    }

    if (interaction.type === "drawing-shape") {
      if (reason === "escape") {
        setDraftShape(null);
      } else {
        commitShapeInteraction(interaction);
      }
    }

    if (interaction.type === "drawing-frame") {
      if (reason === "escape") {
        setDraftFrame(null);
      } else {
        commitFrameInteraction(interaction);
      }
    }

    if (interaction.type === "drawing-brush") {
      if (reason === "escape") {
        setDraftBrushPoints([]);
      } else {
        commitBrushInteraction(interaction);
      }
    }

    if (interaction.type === "marquee-select") {
      if (reason === "escape") {
        setDraftMarquee(null);
      } else {
        commitMarqueeSelection(interaction);
      }
    }

    debugInteraction("end", { reason, interaction });
  }

  function handleInteractionPointerMove(event: CanvasPointerLikeEvent) {
    const interaction = activeInteractionRef.current;
    if (interaction.type === "idle" || interaction.type === "space-pan-ready") {
      return;
    }

    if (
      interaction.pointerId !== event.pointerId &&
      !(
        event.pointerId === MOUSE_INTERACTION_POINTER_ID &&
        isMouseFallbackCompatibleInteraction(interaction)
      )
    ) {
      return;
    }

    if (event.buttons === 0 && shouldEndInteractionWhenButtonsAreReleased(interaction)) {
      endInteraction("buttons-released-without-up");
      return;
    }

    event.preventDefault();

    if (interaction.type === "drawing-shape") {
      const nextPoint = getWorldPointFromPointer(event);
      const nextInteraction = {
        ...interaction,
        currentWorldX: nextPoint.x,
        currentWorldY: nextPoint.y,
        shiftKey: event.shiftKey,
        altKey: event.altKey
      };
      activeInteractionRef.current = nextInteraction;
      setDraftShape(
        isLineLikeShape(interaction.shape)
          ? createLineLikeShapeNode({
              shape: interaction.shape,
              startX: interaction.startWorldX,
              startY: interaction.startWorldY,
              endX: nextPoint.x,
              endY: nextPoint.y,
              shiftKey: event.shiftKey
            })
          : createCanvasShapeNode({
              shape: interaction.shape,
              startX: interaction.startWorldX,
              startY: interaction.startWorldY,
              endX: nextPoint.x,
              endY: nextPoint.y,
              shiftKey: event.shiftKey,
              altKey: event.altKey
            })
      );
      return;
    }

    if (interaction.type === "drawing-frame") {
      const nextPoint = getWorldPointFromPointer(event);
      const nextInteraction = {
        ...interaction,
        currentWorldX: nextPoint.x,
        currentWorldY: nextPoint.y
      };
      activeInteractionRef.current = nextInteraction;
      setDraftFrame(
        createCanvasFrameNode({
          startX: nextInteraction.startWorldX,
          startY: nextInteraction.startWorldY,
          endX: nextInteraction.currentWorldX,
          endY: nextInteraction.currentWorldY
        }) ?? {
          id: "draft-frame",
          type: "frame",
          x: Math.min(nextInteraction.startWorldX, nextInteraction.currentWorldX),
          y: Math.min(nextInteraction.startWorldY, nextInteraction.currentWorldY),
          width: Math.abs(nextInteraction.currentWorldX - nextInteraction.startWorldX),
          height: Math.abs(nextInteraction.currentWorldY - nextInteraction.startWorldY),
          fill: "#ffffff",
          stroke: "#d9d9d9",
          strokeWidth: 1
        }
      );
      return;
    }

    if (interaction.type === "drawing-brush") {
      const nextPoint = getWorldPointFromPointer(event);
      const lastPoint = interaction.points[interaction.points.length - 1];
      if (!lastPoint || getPointDistance(lastPoint, nextPoint) >= 2) {
        const nextPoints = [...interaction.points, nextPoint];
        activeInteractionRef.current = {
          ...interaction,
          points: nextPoints
        };
        setDraftBrushPoints(nextPoints);
      }
      return;
    }

    if (interaction.type === "marquee-select") {
      const nextPoint = getWorldPointFromPointer(event);
      const nextInteraction = {
        ...interaction,
        currentWorldX: nextPoint.x,
        currentWorldY: nextPoint.y
      };
      activeInteractionRef.current = nextInteraction;
      setDraftMarquee(
        getMarqueeBounds(
          nextInteraction.startWorldX,
          nextInteraction.startWorldY,
          nextInteraction.currentWorldX,
          nextInteraction.currentWorldY
        )
      );
      return;
    }

    if (interaction.type === "resizing-node") {
      queueNodePatch(interaction.nodeId, getResizePatch(interaction, event));
      return;
    }

    if (interaction.type === "editing-line-endpoint") {
      const node = latestDocumentRef.current.nodes.find(
        (item) => item.id === interaction.nodeId
      );
      if (!node || !isCanvasShapeNode(node) || !isLineLikeShape(node.shape)) {
        return;
      }

      const nextPoint = getWorldPointFromPointer(event);
      queueNodePatch(
        interaction.nodeId,
        updateLineLikeEndpoint({
          node,
          endpoint: interaction.endpoint,
          worldX: nextPoint.x,
          worldY: nextPoint.y,
          shiftKey: event.shiftKey
        })
      );
      return;
    }

    if (interaction.type === "dragging-node") {
      const dx = (event.clientX - interaction.startClientX) / interaction.startZoom;
      const dy = (event.clientY - interaction.startClientY) / interaction.startZoom;
      const draggedNodeIds = new Set(
        interaction.draggedNodes.map((draggedNode) => draggedNode.nodeId)
      );
      queueNodePatches(
        interaction.draggedNodes.map((draggedNode) => {
          const nextPoint = {
            x: Math.round(draggedNode.startX + dx),
            y: Math.round(draggedNode.startY + dy)
          };
          const markerBinding =
            draggedNode.nodeType === "marker"
              ? getCanvasMarkerImageBinding(
                  latestDocumentRef.current.nodes,
                  nextPoint,
                  draggedNodeIds
                )
              : null;

          return {
            nodeId: draggedNode.nodeId,
            patch: {
              x: nextPoint.x,
              y: nextPoint.y,
              ...(markerBinding
                ? {
                    linkedImageNodeId: markerBinding.linkedImageNodeId,
                    imageRelativePoint: markerBinding.imageRelativePoint
                  }
                : {})
            }
          };
        })
      );
      return;
    }

    if (interaction.type === "panning") {
      queueViewport({
        ...latestDocumentRef.current.viewport,
        panX: interaction.startPanX + event.clientX - interaction.startClientX,
        panY: interaction.startPanY + event.clientY - interaction.startClientY
      });
    }
  }

  function beginPanning(
    pointerId: number,
    captureElement: HTMLElement,
    clientX: number,
    clientY: number
  ) {
    beginInteraction({
      type: "panning",
      pointerId,
      captureElement,
      startClientX: clientX,
      startClientY: clientY,
      startPanX: latestDocumentRef.current.viewport.panX,
      startPanY: latestDocumentRef.current.viewport.panY
    });
  }

  function handleViewportPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button === 1) {
      event.preventDefault();
      beginPanning(
        event.pointerId,
        event.currentTarget,
        event.clientX,
        event.clientY
      );
      return;
    }

    if (event.button !== 0) {
      return;
    }

    ensureNoStaleInteraction("viewport-pointerdown-clears-stale");

    if (isMarkerShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (isSpacePressedRef.current) {
      event.preventDefault();
      beginPanning(
        event.pointerId,
        event.currentTarget,
        event.clientX,
        event.clientY
      );
      return;
    }

    if (activeTool === "hand") {
      event.preventDefault();
      beginPanning(
        event.pointerId,
        event.currentTarget,
        event.clientX,
        event.clientY
      );
      return;
    }

    if (event.target === event.currentTarget) {
      handleBlankCanvasPointerDown(event);
    }
  }

  function handleViewportPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    handleInteractionPointerMove(event);
  }

  function handlePointerSessionEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (isInteractionPointer(event.pointerId)) {
      endInteraction(event.type);
    }
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    event.preventDefault();

    if (!event.metaKey && !event.ctrlKey) {
      const currentViewport = latestDocumentRef.current.viewport;
      const deltaX = event.shiftKey && event.deltaX === 0
        ? event.deltaY
        : event.deltaX;
      const deltaY = event.shiftKey ? 0 : event.deltaY;
      if (deltaX === 0 && deltaY === 0) {
        return;
      }

      queueViewport({
        ...currentViewport,
        panX: currentViewport.panX - deltaX,
        panY: currentViewport.panY - deltaY
      });
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const currentViewport = latestDocumentRef.current.viewport;
    const nextZoom = clamp(
      currentViewport.zoom * (event.deltaY > 0 ? 0.9 : 1.1),
      MIN_ZOOM,
      MAX_ZOOM
    );
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const worldX = (pointerX - currentViewport.panX) / currentViewport.zoom;
    const worldY = (pointerY - currentViewport.panY) / currentViewport.zoom;

    queueViewport({
      panX: pointerX - worldX * nextZoom,
      panY: pointerY - worldY * nextZoom,
      zoom: nextZoom
    });
  }

  function handleNodePointerDown(
    node: CanvasNode,
    event: React.PointerEvent<Element>
  ) {
    debugInteraction("node-pointerdown", {
      activeTool,
      button: event.button,
      isSpacePressed: isSpacePressedRef.current,
      nodeId: node.id,
      pointerId: event.pointerId
    });

    if (
      !eraserActive &&
      !expandActive &&
      event.button === 0 &&
      !isSpacePressedRef.current &&
      isMarkerShortcut(event)
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (isCanvasMarkerNode(node)) {
        selectNode(node.id);
        return;
      }

      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (
      !eraserActive &&
      !expandActive &&
      event.button === 0 &&
      !isSpacePressedRef.current &&
      activeTool === "marker" &&
      isCanvasMarkerNode(node)
    ) {
      event.preventDefault();
      event.stopPropagation();
      selectNode(node.id);
      return;
    }

    if (
      !eraserActive &&
      !expandActive &&
      event.button === 0 &&
      !isSpacePressedRef.current &&
      activeTool === "marker"
    ) {
      event.preventDefault();
      event.stopPropagation();
      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (
      eraserActive ||
      expandActive ||
      event.button !== 0 ||
      isSpacePressedRef.current ||
      activeTool !== "select"
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey) {
      lastShiftPointerToggleRef.current = {
        nodeId: node.id,
        timeStamp: event.timeStamp
      };
      toggleNodeInSelection(node.id);
      return;
    }

    const draggedNodes = getDraggedNodesForPointerDown(node);
    if (draggedNodes.length === 1 && draggedNodes[0].nodeId === node.id) {
      selectNode(node.id);
    }
    beginInteraction({
      type: "dragging-node",
      pointerId: event.pointerId,
      captureElement: event.currentTarget,
      nodeId: node.id,
      nodeType: node.type,
      draggedNodes,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startZoom: latestDocumentRef.current.viewport.zoom
    });
  }

  function handleNodeMouseDown(
    node: CanvasNode,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    debugInteraction("node-mousedown", {
      activeTool,
      button: event.button,
      isSpacePressed: isSpacePressedRef.current,
      nodeId: node.id
    });

    if (isMarkerShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (
      activeInteractionRef.current.type !== "idle" ||
      eraserActive ||
      expandActive ||
      event.button !== 0 ||
      isSpacePressedRef.current ||
      activeTool !== "select"
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey) {
      const lastPointerToggle = lastShiftPointerToggleRef.current;
      if (
        lastPointerToggle?.nodeId === node.id &&
        Math.abs(event.timeStamp - lastPointerToggle.timeStamp) < 500
      ) {
        return;
      }

      toggleNodeInSelection(node.id);
      return;
    }

    const draggedNodes = getDraggedNodesForPointerDown(node);
    if (draggedNodes.length === 1 && draggedNodes[0].nodeId === node.id) {
      selectNode(node.id);
    }
    beginInteraction({
      type: "dragging-node",
      pointerId: MOUSE_INTERACTION_POINTER_ID,
      captureElement: event.currentTarget,
      nodeId: node.id,
      nodeType: node.type,
      draggedNodes,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startZoom: latestDocumentRef.current.viewport.zoom
    });
  }

  function getDraggedNodesForPointerDown(node: CanvasNode) {
    const currentDocument = latestDocumentRef.current;
    const selectedIds = getCurrentSelectedNodeIds(currentDocument);
    const selectedIdSet = new Set(selectedIds);
    const dragNodeIds =
      selectedIdSet.has(node.id) && selectedIds.length > 1
        ? selectedIds
        : [node.id];
    const dragNodeIdSet = new Set(dragNodeIds);
    const currentNodesById = new Map(currentDocument.nodes.map((item) => [item.id, item]));
    const expandedDragNodeIdSet = new Set(dragNodeIdSet);
    for (const item of currentDocument.nodes) {
      if (isCanvasFrameNode(item) && dragNodeIdSet.has(item.id)) {
        for (const childNode of currentDocument.nodes) {
          if (childNode.frameId === item.id) {
            expandedDragNodeIdSet.add(childNode.id);
          }
        }
      }
    }

    return currentDocument.nodes
      .filter((item) => expandedDragNodeIdSet.has(item.id))
      .map((item) => {
        const startPoint = isCanvasMarkerNode(item)
          ? getCanvasMarkerWorldPoint(item, currentNodesById)
          : { x: item.x, y: item.y };
        return {
          nodeId: item.id,
          nodeType: item.type,
          startX: startPoint.x,
          startY: startPoint.y
        };
      });
  }

  function handleResizePointerDown(
    node: CanvasNode,
    handle: ResizeHandle,
    event: React.PointerEvent<HTMLButtonElement>
  ) {
    if (eraserActive || expandActive || event.button !== 0 || !isCanvasImageNode(node)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    selectNode(node.id);
    beginInteraction({
      type: "resizing-node",
      pointerId: event.pointerId,
      captureElement: event.currentTarget,
      nodeId: node.id,
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width,
      startHeight: node.height,
      startZoom: latestDocumentRef.current.viewport.zoom
    });
  }

  function handleResizeMouseDown(
    node: CanvasNode,
    handle: ResizeHandle,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    if (
      activeInteractionRef.current.type !== "idle" ||
      eraserActive ||
      expandActive ||
      event.button !== 0 ||
      !isCanvasImageNode(node)
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    selectNode(node.id);
    beginInteraction({
      type: "resizing-node",
      pointerId: MOUSE_INTERACTION_POINTER_ID,
      captureElement: event.currentTarget,
      nodeId: node.id,
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width,
      startHeight: node.height,
      startZoom: latestDocumentRef.current.viewport.zoom
    });
  }

  function handleImageRename(node: CanvasImageNodeType, name: string) {
    const nextName = name.trim();
    if (!nextName || node.name === nextName) {
      return;
    }

    onUpdateNode(node.id, { name: nextName }, {
      history: "record",
      historyLabel: "重命名图片",
      autosave: "schedule"
    });
  }

  function handleTextEditStart(node: Extract<CanvasNode, { type: "text" }>) {
    if (eraserActive || expandActive) {
      return;
    }

    ensureNoStaleInteraction("text-edit-start");
    selectNode(node.id);
    textEditBeforeDocumentRef.current = latestDocumentRef.current;
    setEditingTextNodeId(node.id);
  }

  function handleTextChange(
    node: Extract<CanvasNode, { type: "text" }>,
    text: string
  ) {
    const patch: CanvasNodePatch = { text };
    latestDocumentRef.current = applyNodePatchToDocument(
      latestDocumentRef.current,
      node.id,
      patch
    );
    onUpdateNode(node.id, patch, {
      history: "skip",
      autosave: "skip"
    });
  }

  function handleTextEditCommit(node: Extract<CanvasNode, { type: "text" }>) {
    commitTextEditById(node.id);
  }

  function commitTextEditById(nodeId: string) {
    if (editingTextNodeId !== nodeId) {
      return;
    }

    const beforeDocument = textEditBeforeDocumentRef.current;
    textEditBeforeDocumentRef.current = null;
    setEditingTextNodeId(null);
    if (!beforeDocument) {
      return;
    }

    const latestTextNode = latestDocumentRef.current.nodes.find(
      (item): item is Extract<CanvasNode, { type: "text" }> =>
        item.id === nodeId && isCanvasTextNode(item)
    );
    if (!latestTextNode) {
      return;
    }

    const normalizedText = latestTextNode.text.trimEnd();
    const nextDocument =
      normalizedText === latestTextNode.text
        ? latestDocumentRef.current
        : applyNodePatchToDocument(latestDocumentRef.current, nodeId, {
            text: normalizedText
          });
    latestDocumentRef.current = nextDocument;

    onDocumentChange(nextDocument, {
      history: "record",
      historyBefore: beforeDocument,
      historyLabel: "编辑文案",
      autosave: "schedule"
    });
  }

  function handleTextEditCancel(node: Extract<CanvasNode, { type: "text" }>) {
    if (editingTextNodeId !== node.id) {
      return;
    }

    const beforeDocument = textEditBeforeDocumentRef.current;
    textEditBeforeDocumentRef.current = null;
    setEditingTextNodeId(null);
    if (!beforeDocument) {
      return;
    }

    latestDocumentRef.current = beforeDocument;
    onDocumentChange(beforeDocument, {
      history: "skip",
      autosave: "skip"
    });
  }

  function handleLineEndpointPointerDown(
    node: CanvasShapeNodeType,
    endpoint: "start" | "end",
    event: React.PointerEvent<HTMLButtonElement>
  ) {
    if (event.button !== 0 || !isLineLikeShape(node.shape)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    selectNode(node.id);
    beginInteraction({
      type: "editing-line-endpoint",
      pointerId: event.pointerId,
      captureElement: event.currentTarget,
      nodeId: node.id,
      nodeShape: node.shape,
      endpoint
    });
  }

  function handleWorldPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (isMarkerShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (event.target === event.currentTarget) {
      handleBlankCanvasPointerDown(event);
    }
  }

  function handleBlankCanvasPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0 || isSpacePressedRef.current) {
      return;
    }

    setShapeMenuOpen(false);
    setSelectMenuOpen(false);
    setMarkerMenuOpen(false);

    if (isMarkerShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (activeTool === "marker") {
      event.preventDefault();
      placeCanvasMarkerFromPointer(event);
      return;
    }

    if (activeTool === "text") {
      event.preventDefault();
      const point = getWorldPointFromPointer(event);
      const textNode = createCanvasTextNode(point.x, point.y);
      addCanvasNode(textNode, "添加文案");
      textEditBeforeDocumentRef.current = latestDocumentRef.current;
      setEditingTextNodeId(textNode.id);
      setActiveTool("select");
      return;
    }

    if (activeTool === "shape") {
      event.preventDefault();
      const point = getWorldPointFromPointer(event);
      setDraftShape(null);
      beginInteraction({
        type: "drawing-shape",
        pointerId: event.pointerId,
        captureElement: viewportRef.current,
        shape: activeShape,
        startWorldX: point.x,
        startWorldY: point.y,
        currentWorldX: point.x,
        currentWorldY: point.y,
        shiftKey: event.shiftKey,
        altKey: event.altKey
      });
      return;
    }

    if (activeTool === "frame") {
      event.preventDefault();
      setDraftFrame(null);
      showFrameComingSoonMessage();
      setActiveTool("select");
      return;
    }

    if (activeTool === "brush") {
      event.preventDefault();
      const point = getWorldPointFromPointer(event);
      setDraftBrushPoints([point]);
      beginInteraction({
        type: "drawing-brush",
        pointerId: event.pointerId,
        captureElement: viewportRef.current,
        points: [point]
      });
      return;
    }

    if (activeTool === "select") {
      event.preventDefault();
      const point = getWorldPointFromPointer(event);
      setDraftMarquee(null);
      beginInteraction({
        type: "marquee-select",
        pointerId: event.pointerId,
        captureElement: viewportRef.current,
        startWorldX: point.x,
        startWorldY: point.y,
        currentWorldX: point.x,
        currentWorldY: point.y
      });
      return;
    }
  }

  function handleToolChange(tool: CanvasTool) {
    if (tool === "frame") {
      showFrameComingSoonMessage();
      setMarkerMenuOpen(false);
      return;
    }

    setActiveTool(tool);
    if (tool !== "shape") {
      setShapeMenuOpen(false);
    }
    if (tool !== "select" && tool !== "hand") {
      setSelectMenuOpen(false);
    }
    if (tool !== "marker") {
      setMarkerMenuOpen(false);
    }
  }

  function handleShapeChange(shape: CanvasShapeKind) {
    setActiveTool("shape");
    setActiveShape(shape);
    setSelectMenuOpen(false);
    setMarkerMenuOpen(false);
  }

  function updateBrushNodeStyle(
    nodeId: string,
    patch: Pick<CanvasNodePatch, "stroke" | "strokeWidth">,
    historyLabel: string
  ) {
    const currentDocument = latestDocumentRef.current;
    const currentNode = currentDocument.nodes.find(
      (node): node is Extract<CanvasNode, { type: "brush" }> =>
        node.id === nodeId && isCanvasBrushNode(node)
    );
    if (!currentNode) {
      return;
    }

    const normalizedPatch: CanvasNodePatch = {};
    if (typeof patch.stroke === "string" && patch.stroke !== currentNode.stroke) {
      normalizedPatch.stroke = patch.stroke;
    }
    if (
      typeof patch.strokeWidth === "number" &&
      patch.strokeWidth !== currentNode.strokeWidth
    ) {
      normalizedPatch.strokeWidth = clamp(Math.round(patch.strokeWidth), 1, 32);
    }
    if (Object.keys(normalizedPatch).length === 0) {
      return;
    }

    const nextDocument = applyNodePatchToDocument(
      currentDocument,
      nodeId,
      normalizedPatch
    );
    latestDocumentRef.current = {
      ...nextDocument,
      selectedNodeId: nodeId,
      selectedNodeIds: [nodeId]
    };
    onDocumentChange(
      (document) => ({
        ...applyNodePatchToDocument(document, nodeId, normalizedPatch),
        selectedNodeId: nodeId,
        selectedNodeIds: [nodeId]
      }),
      { history: "record", historyLabel, autosave: "schedule" }
    );
  }

  function updateFrameNodeStyle(nodeId: string, fill: string) {
    const currentDocument = latestDocumentRef.current;
    const currentNode = currentDocument.nodes.find(
      (node): node is CanvasFrameNodeType =>
        node.id === nodeId && isCanvasFrameNode(node)
    );
    if (!currentNode || currentNode.fill.toLowerCase() === fill.toLowerCase()) {
      return;
    }

    const nextDocument = applyNodePatchToDocument(currentDocument, nodeId, {
      fill
    });
    latestDocumentRef.current = {
      ...nextDocument,
      selectedNodeId: nodeId,
      selectedNodeIds: [nodeId]
    };
    onDocumentChange(
      (document) => ({
        ...applyNodePatchToDocument(document, nodeId, { fill }),
        selectedNodeId: nodeId,
        selectedNodeIds: [nodeId]
      }),
      { history: "record", historyLabel: "修改画框底色", autosave: "schedule" }
    );
  }


  function addCanvasNode(node: CanvasNode, historyLabel: string) {
    const nextNode =
      node.type === "frame"
        ? node
        : ({ ...node, frameId: getContainingFrameId(latestDocumentRef.current.nodes, node) } as CanvasNode);
    latestDocumentRef.current = {
      ...latestDocumentRef.current,
      nodes: [...latestDocumentRef.current.nodes, nextNode],
      selectedNodeId: nextNode.id,
      selectedNodeIds: [nextNode.id],
      updatedAt: new Date().toISOString()
    };
    onDocumentChange(
      (currentDocument) => ({
        ...currentDocument,
        nodes: [...currentDocument.nodes, nextNode],
        selectedNodeId: nextNode.id,
        selectedNodeIds: [nextNode.id],
        updatedAt: new Date().toISOString()
      }),
      { history: "record", historyLabel }
    );
  }

  function placeCanvasMarkerFromPointer(event: { clientX: number; clientY: number }) {
    const currentDocument = latestDocumentRef.current;
    const point = getWorldPointFromPointer(event);
    const markerNode = createCanvasMarkerNode({
      x: point.x,
      y: point.y,
      markerIndex: getNextCanvasMarkerIndex(currentDocument.nodes),
      ...getCanvasMarkerImageBinding(currentDocument.nodes, point)
    });
    setShapeMenuOpen(false);
    addCanvasNode(markerNode, "添加记号");
  }

  function handleImageContextMenu(
    node: Extract<CanvasNode, { type: "image" }>,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    if (eraserActive) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    event.stopPropagation();
    selectNode(node.id);
    contextMenuPointRef.current = {
      nodeId: node.id,
      point: getWorldPointFromPointer(event)
    };
  }

  function copyCanvasImageNode(nodeId: string, toastMessage = "已复制图片。") {
    const context = getCanvasImageContext(nodeId);
    if (!context) {
      showCanvasToast("没有找到可复制的图片。");
      return false;
    }

    const payload = createCanvasClipboardPayload(context);
    saveCanvasClipboardPayload(payload);
    setCanvasClipboardAvailable(true);
    void writeCanvasAssetToSystemClipboard(context.asset);
    if (toastMessage) {
      showCanvasToast(toastMessage);
    }
    return true;
  }

  function copySelectedCanvasImageNodes() {
    const currentDocument = latestDocumentRef.current;
    const selectedIds = getCurrentSelectedNodeIds(currentDocument);
    if (selectedIds.length === 0) {
      showCanvasToast("请先选中要复制的内容。");
      return false;
    }

    const payload = createCanvasClipboardPayloadFromSelection({
      document: currentDocument,
      nodeIds: selectedIds
    });
    if (!payload) {
      showCanvasToast("当前选中内容没有可复制的画布节点。");
      return false;
    }

    saveCanvasClipboardPayload(payload);
    setCanvasClipboardAvailable(true);
    if (payload.assets.length === 1 && payload.nodes.length === 1) {
      void writeCanvasAssetToSystemClipboard(payload.assets[0]);
    }
    showCanvasToast(payload.nodes.length > 1 ? `已复制 ${payload.nodes.length} 个内容。` : "已复制。");
    return true;
  }

  function cutSelectedCanvasImageNodes() {
    if (!copySelectedCanvasImageNodes()) {
      return false;
    }

    return deleteSelectedCanvasNodes("剪切选中内容", "已剪切。");
  }

  function cutCanvasImageNode(nodeId: string) {
    if (!copyCanvasImageNode(nodeId, "")) {
      return;
    }

    removeCanvasNode(nodeId, "剪切图片", "已剪切图片。");
  }

  async function pasteCanvasClipboardAtViewportCenter() {
    const payload = loadCanvasClipboardPayload();
    if (payload) {
      const currentDocument = latestDocumentRef.current;
      const result = pasteCanvasClipboardPayload({
        document: currentDocument,
        payload,
        insertionPoint: getViewportCenterWorldPoint()
      });
      commitCanvasDocument(result.document, payload.nodes.length > 1 ? "粘贴选中内容" : "粘贴内容");
      showCanvasToast(payload.nodes.length > 1 ? `已粘贴 ${payload.nodes.length} 个内容。` : "已粘贴。");
      return true;
    }

    const insertionPoint = getViewportCenterWorldPoint();
    const files = await readSystemClipboardMediaFiles();
    if (files.length > 0 && onPasteSystemClipboardMediaRef.current) {
      const didPaste = await onPasteSystemClipboardMediaRef.current(files, insertionPoint);
      if (!didPaste) {
        showCanvasToast("没有可粘贴的图片。");
      }
      return didPaste;
    }

    const text = await readSystemClipboardText();
    if (text.text && onPasteSystemClipboardTextRef.current) {
      const didPaste = onPasteSystemClipboardTextRef.current(
        text.text,
        text.truncated,
        insertionPoint
      );
      if (!didPaste) {
        showCanvasToast("没有可粘贴的内容。");
      }
      return didPaste;
    }

    showCanvasToast("剪贴板里没有可粘贴到画布的内容。");
    return false;
  }

  async function pasteCanvasImageNode(nodeId: string) {
    const payload = loadCanvasClipboardPayload();
    const insertionPoint = getMenuInsertionPoint(nodeId);
    if (payload) {
      const currentDocument = latestDocumentRef.current;
      const result = pasteCanvasClipboardPayload({
        document: currentDocument,
        payload,
        anchorNodeId: nodeId,
        insertionPoint
      });
      commitCanvasDocument(result.document, "粘贴内容");
      showCanvasToast("已粘贴。");
      return;
    }

    const files = await readSystemClipboardMediaFiles();
    if (files.length > 0 && onPasteSystemClipboardMediaRef.current) {
      const didPaste = await onPasteSystemClipboardMediaRef.current(
        files,
        insertionPoint
      );
      if (!didPaste) {
        showCanvasToast("没有可粘贴的图片。");
      }
      return;
    }

    const text = await readSystemClipboardText();
    if (text.text && onPasteSystemClipboardTextRef.current) {
      const didPaste = onPasteSystemClipboardTextRef.current(
        text.text,
        text.truncated,
        insertionPoint
      );
      if (!didPaste) {
        showCanvasToast("没有可粘贴的内容。");
      }
      return;
    }

    showCanvasToast("剪贴板里没有可粘贴到画布的内容。");
  }

  function deleteCanvasImageNode(nodeId: string) {
    removeCanvasNode(nodeId, "删除图片", "已删除图片。");
  }

  function deleteSelectedCanvasNodes(historyLabel?: string, toastMessage?: string) {
    const currentDocument = latestDocumentRef.current;
    const selectedIds = getCurrentSelectedNodeIds(currentDocument);
    if (selectedIds.length === 0) {
      return false;
    }

    const selectedIdSet = new Set(selectedIds);
    const firstSelectedIndex = currentDocument.nodes.findIndex((node) =>
      selectedIdSet.has(node.id)
    );
    if (firstSelectedIndex < 0) {
      return false;
    }

    const nextNodes = currentDocument.nodes.flatMap((node) => {
      if (selectedIdSet.has(node.id)) {
        return [];
      }

      if (node.frameId && selectedIdSet.has(node.frameId)) {
        return [{ ...node, frameId: null } as CanvasNode];
      }

      return [node];
    });
    const firstSelectedNode = currentDocument.nodes[firstSelectedIndex];
    const nextSelectedNode =
      nextNodes[Math.min(firstSelectedIndex, nextNodes.length - 1)] ?? null;
    commitCanvasDocument(
      {
        ...currentDocument,
        nodes: nextNodes,
        selectedNodeId: nextSelectedNode?.id ?? null,
        selectedNodeIds: nextSelectedNode ? [nextSelectedNode.id] : [],
        updatedAt: new Date().toISOString()
      },
      historyLabel ?? (selectedIds.length > 1
        ? "删除选中内容"
        : getDeleteNodeHistoryLabel(firstSelectedNode.type))
    );
    showCanvasToast(toastMessage ?? (selectedIds.length > 1 ? "已删除选中内容。" : "已删除。"));
    return true;
  }

  function moveCanvasImageLayer(
    nodeId: string,
    historyLabel: string,
    moveNodes: (nodes: CanvasNode[], nodeId: string) => CanvasNode[]
  ) {
    const currentDocument = latestDocumentRef.current;
    const nextNodes = moveNodes(currentDocument.nodes, nodeId);
    if (nextNodes === currentDocument.nodes) {
      return;
    }

    commitCanvasDocument(
      {
        ...currentDocument,
        nodes: nextNodes,
        selectedNodeId: nodeId,
        updatedAt: new Date().toISOString()
      },
      historyLabel
    );
  }

  async function exportCanvasImageNode(nodeId: string) {
    const context = getCanvasImageContext(nodeId);
    if (!context) {
      showCanvasToast("没有找到可导出的图片。");
      return;
    }

    const result = await exportCanvasAsset({
      assetId: context.asset.id,
      sourcePathOrUrl: getSourceImagePathOrUrl(context.asset),
      suggestedFileName: getCanvasAssetExportFileName(context.asset)
    });

    if (!result.ok) {
      showCanvasToast(result.error.message || "导出失败，请稍后重试。");
      return;
    }

    showCanvasToast(
      result.data.status === "cancelled" ? "已取消导出。" : "已导出图片。"
    );
  }

  function handleSelectedNodeShortcut(event: KeyboardEvent) {
    const modifierPressed = event.metaKey || event.ctrlKey;
    const onlyLayerKey =
      !modifierPressed && !event.altKey && !event.shiftKey && !event.metaKey;
    const currentDocument = latestDocumentRef.current;
    const selectedIds = getCurrentSelectedNodeIds(currentDocument);
    const nodeId = currentDocument.selectedNodeId;
    const selectedNode = nodeId
      ? currentDocument.nodes.find((node) => node.id === nodeId)
      : undefined;

    if (modifierPressed && event.code === "KeyC") {
      event.preventDefault();
      return copySelectedCanvasImageNodes();
    }

    if (modifierPressed && event.code === "KeyX") {
      event.preventDefault();
      return cutSelectedCanvasImageNodes();
    }

    if (modifierPressed && event.code === "KeyV") {
      event.preventDefault();
      void pasteCanvasClipboardAtViewportCenter();
      return true;
    }

    if (event.code === "Backspace" || event.code === "Delete") {
      event.preventDefault();
      return deleteSelectedCanvasNodes();
    }

    if (
      selectedIds.length !== 1 ||
      !selectedNode ||
      !isCanvasImageNode(selectedNode)
    ) {
      return false;
    }

    if (modifierPressed && event.code === "BracketRight") {
      event.preventDefault();
      moveCanvasImageLayer(selectedNode.id, "上移一层", moveCanvasNodeOneLayerUp);
      return true;
    }

    if (modifierPressed && event.code === "BracketLeft") {
      event.preventDefault();
      moveCanvasImageLayer(selectedNode.id, "下移一层", moveCanvasNodeOneLayerDown);
      return true;
    }

    if (onlyLayerKey && event.code === "BracketRight") {
      event.preventDefault();
      moveCanvasImageLayer(selectedNode.id, "移动至顶层", moveCanvasNodeToTop);
      return true;
    }

    if (onlyLayerKey && event.code === "BracketLeft") {
      event.preventDefault();
      moveCanvasImageLayer(selectedNode.id, "移动至底层", moveCanvasNodeToBottom);
      return true;
    }

    return false;
  }

  function removeCanvasNode(
    nodeId: string,
    historyLabel: string,
    toastMessage: string
  ) {
    const currentDocument = latestDocumentRef.current;
    const nodeIndex = currentDocument.nodes.findIndex((node) => node.id === nodeId);
    if (nodeIndex < 0) {
      return;
    }

    const nextNodes = currentDocument.nodes.flatMap((node) => {
      if (node.id === nodeId) {
        return [];
      }

      if (node.frameId === nodeId) {
        return [{ ...node, frameId: null } as CanvasNode];
      }

      return [node];
    });
    const nextSelectedNode =
      nextNodes[Math.min(nodeIndex, nextNodes.length - 1)] ?? null;
    commitCanvasDocument(
      {
        ...currentDocument,
        nodes: nextNodes,
        selectedNodeId: nextSelectedNode?.id ?? null,
        selectedNodeIds: nextSelectedNode ? [nextSelectedNode.id] : [],
        updatedAt: new Date().toISOString()
      },
      historyLabel
    );
    showCanvasToast(toastMessage);
  }

  function commitCanvasDocument(
    nextDocument: CanvasDocument,
    historyLabel: string
  ) {
    latestDocumentRef.current = nextDocument;
    onDocumentChange(nextDocument, {
      history: "record",
      historyLabel,
      autosave: "schedule"
    });
  }

  function getCanvasImageContext(nodeId: string) {
    const currentDocument = latestDocumentRef.current;
    const node = currentDocument.nodes.find((item) => item.id === nodeId);
    if (!node || !isCanvasImageNode(node)) {
      return null;
    }

    const asset = currentDocument.assets.find((item) => item.id === node.assetId);
    if (!asset) {
      return null;
    }

    return {
      document: currentDocument,
      node,
      asset
    };
  }

  function getMenuInsertionPoint(nodeId: string) {
    const menuPoint = contextMenuPointRef.current;
    if (menuPoint?.nodeId === nodeId) {
      return menuPoint.point;
    }

    const node = latestDocumentRef.current.nodes.find((item) => item.id === nodeId);
    return node
      ? {
          x: node.x + 32,
          y: node.y + 32
        }
      : null;
  }

  function getViewportCenterWorldPoint() {
    const viewportElement = viewportRef.current;
    if (!viewportElement) {
      return null;
    }

    const rect = viewportElement.getBoundingClientRect();
    return getWorldPointFromClient(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      viewportElement,
      latestDocumentRef.current.viewport
    );
  }

  function showCanvasToast(message: string) {
    onToastRef.current?.(message);
  }

  function commitShapeInteraction(
    interaction: Extract<CanvasInteraction, { type: "drawing-shape" }>
  ) {
    const shapeNode = isLineLikeShape(interaction.shape)
      ? createLineLikeShapeNode({
          shape: interaction.shape,
          startX: interaction.startWorldX,
          startY: interaction.startWorldY,
          endX: interaction.currentWorldX,
          endY: interaction.currentWorldY,
          shiftKey: interaction.shiftKey
        })
      : createCanvasShapeNode({
          shape: interaction.shape,
          startX: interaction.startWorldX,
          startY: interaction.startWorldY,
          endX: interaction.currentWorldX,
          endY: interaction.currentWorldY,
          shiftKey: interaction.shiftKey,
          altKey: interaction.altKey
        });
    setDraftShape(null);
    if (!shapeNode || getDrawDistance(interaction) < SHAPE_DRAW_THRESHOLD) {
      return;
    }

    addCanvasNode(shapeNode, getAddShapeHistoryLabel(interaction.shape));
  }

  function commitFrameInteraction(
    interaction: Extract<CanvasInteraction, { type: "drawing-frame" }>
  ) {
    const frameNode = createCanvasFrameNode({
      startX: interaction.startWorldX,
      startY: interaction.startWorldY,
      endX: interaction.currentWorldX,
      endY: interaction.currentWorldY
    });
    setDraftFrame(null);
    if (!frameNode) {
      return;
    }

    addCanvasNode(frameNode, "添加画框");
  }

  function getDrawDistance(
    interaction: Extract<CanvasInteraction, { type: "drawing-shape" }>
  ) {
    return Math.hypot(
      interaction.currentWorldX - interaction.startWorldX,
      interaction.currentWorldY - interaction.startWorldY
    );
  }

  function commitBrushInteraction(
    interaction: Extract<CanvasInteraction, { type: "drawing-brush" }>
  ) {
    const brushNode = createCanvasBrushNode(interaction.points);
    setDraftBrushPoints([]);
    if (!brushNode) {
      return;
    }

    addCanvasNode(brushNode, "画笔标注");
  }

  function commitMarqueeSelection(
    interaction: Extract<CanvasInteraction, { type: "marquee-select" }>
  ) {
    const bounds = getMarqueeBounds(
      interaction.startWorldX,
      interaction.startWorldY,
      interaction.currentWorldX,
      interaction.currentWorldY
    );
    setDraftMarquee(null);
    if (
      Math.hypot(
        interaction.currentWorldX - interaction.startWorldX,
        interaction.currentWorldY - interaction.startWorldY
      ) < MARQUEE_SELECT_THRESHOLD
    ) {
      selectNode(null);
      return;
    }

    const currentNodesById = new Map(
      latestDocumentRef.current.nodes.map((node) => [node.id, node])
    );
    selectNodes(
      latestDocumentRef.current.nodes.filter((node) =>
        nodeIntersectsBounds(node, bounds, currentNodesById)
      )
    );
  }

  function getWorldPointFromPointer(event: {
    clientX: number;
    clientY: number;
  }): CanvasBrushPoint {
    const viewportElement = viewportRef.current;
    if (!viewportElement) {
      return { x: 0, y: 0 };
    }

    return getWorldPointFromClient(
      event.clientX,
      event.clientY,
      viewportElement,
      latestDocumentRef.current.viewport
    );
  }

  return (
    <div
      ref={viewportRef}
      data-canvas-viewport="true"
      className={cn(
        "relative min-h-0 flex-1 overflow-hidden bg-[#f3f3f3] outline-none",
        interactionViewState === "panning"
          ? "cursor-grabbing"
          : interactionViewState === "space-pan-ready"
            ? "cursor-grab"
            : getToolCursor(activeTool)
      )}
      tabIndex={0}
      style={{ touchAction: "none", overscrollBehavior: "none" }}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handlePointerSessionEnd}
      onPointerCancel={handlePointerSessionEnd}
      onLostPointerCapture={handlePointerSessionEnd}
      onAuxClick={(event) => event.preventDefault()}
      onWheel={handleWheel}
    >
      <div
        className="absolute left-0 top-0 h-px w-px will-change-transform"
        style={{
          transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
          transformOrigin: "0 0"
        }}
        onPointerDown={handleWorldPointerDown}
      >
        {document.nodes.map((node, nodeIndex) => {
          const stackIndex = getCanvasNodeZIndex(node, nodeIndex);
          const selected = selectedNodeIdSet.has(node.id);
          if (isCanvasFrameNode(node)) {
            return (
              <CanvasFrameNode
                key={node.id}
                node={node}
                selected={selected}
                disabled={
                  eraserActive ||
                  expandActive ||
                  activeTool !== "select" ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
                onMouseDown={handleNodeMouseDown}
              />
            );
          }

          if (isCanvasImageNode(node)) {
            const asset = assetsById.get(node.assetId);
            const canMoveUp = canMoveCanvasNodeUp(document.nodes, node.id);
            const canMoveDown = canMoveCanvasNodeDown(document.nodes, node.id);
            return (
              <CanvasImageNode
                key={node.id}
                node={node}
                asset={asset}
                selected={selected}
                disabled={
                  eraserActive ||
                  expandActive ||
                  activeTool !== "select" ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
                onMouseDown={handleNodeMouseDown}
                onContextMenu={handleImageContextMenu}
                contextMenu={
                  eraserActive || expandActive ? undefined : (
                    <CanvasImageContextMenu
                      canCopy={Boolean(asset)}
                      canCut={Boolean(asset)}
                      canPaste={canvasClipboardAvailable || systemClipboardReadAvailable}
                      canMoveUp={canMoveUp}
                      canMoveDown={canMoveDown}
                      canMoveToTop={canMoveUp}
                      canMoveToBottom={canMoveDown}
                      canExport={Boolean(asset?.url)}
                      canDelete
                      onCopy={() => {
                        copyCanvasImageNode(node.id);
                      }}
                      onCut={() => cutCanvasImageNode(node.id)}
                      onPaste={() => pasteCanvasImageNode(node.id)}
                      onMoveUp={() =>
                        moveCanvasImageLayer(
                          node.id,
                          "上移一层",
                          moveCanvasNodeOneLayerUp
                        )
                      }
                      onMoveDown={() =>
                        moveCanvasImageLayer(
                          node.id,
                          "下移一层",
                          moveCanvasNodeOneLayerDown
                        )
                      }
                      onMoveToTop={() =>
                        moveCanvasImageLayer(
                          node.id,
                          "移动至顶层",
                          moveCanvasNodeToTop
                        )
                      }
                      onMoveToBottom={() =>
                        moveCanvasImageLayer(
                          node.id,
                          "移动至底层",
                          moveCanvasNodeToBottom
                        )
                      }
                      onExport={() => exportCanvasImageNode(node.id)}
                      onDelete={() => deleteCanvasImageNode(node.id)}
                    />
                  )
                }
              />
            );
          }

          if (isCanvasMarkerNode(node)) {
            return (
              <CanvasMarkerNode
                key={node.id}
                node={node}
                worldPoint={getCanvasMarkerWorldPoint(node, nodesById)}
                viewport={viewport}
                selected={selected}
                disabled={
                  eraserActive ||
                  expandActive ||
                  (activeTool !== "select" && activeTool !== "marker") ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
              />
            );
          }

          if (isCanvasTextNode(node)) {
            return (
              <CanvasTextNode
                key={node.id}
                node={node}
                selected={selected}
                editing={editingTextNodeId === node.id}
                disabled={
                  eraserActive ||
                  expandActive ||
                  activeTool !== "select" ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
                onEditStart={handleTextEditStart}
                onTextChange={handleTextChange}
                onEditCommit={handleTextEditCommit}
                onEditCancel={handleTextEditCancel}
              />
            );
          }

          if (isCanvasShapeNode(node)) {
            return (
              <CanvasShapeNode
                key={node.id}
                node={node}
                selected={selected}
                disabled={
                  eraserActive ||
                  expandActive ||
                  activeTool !== "select" ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
                onLineEndpointPointerDown={handleLineEndpointPointerDown}
              />
            );
          }

          if (isCanvasBrushNode(node)) {
            return (
              <CanvasBrushNode
                key={node.id}
                node={node}
                selected={selected}
                disabled={
                  eraserActive ||
                  expandActive ||
                  activeTool !== "select" ||
                  interactionViewState === "space-pan-ready" ||
                  interactionViewState === "panning"
                }
                stackIndex={stackIndex}
                onPointerDown={handleNodePointerDown}
              />
            );
          }

          return null;
        })}
        {draftFrame ? <DraftFrameNode node={draftFrame} /> : null}
        {draftShape ? <DraftShapeNode node={draftShape} /> : null}
        {draftBrushPoints.length > 1 ? (
          <DraftBrushPath points={draftBrushPoints} />
        ) : null}
        {selectedBounds ? <CanvasMultiSelectionBounds bounds={selectedBounds} /> : null}
        {draftMarquee ? <CanvasMarqueeSelectionRect bounds={draftMarquee} /> : null}
        {!eraserActive && !expandActive && selectedBrushNode ? (
          <CanvasBrushStyleToolbar
            node={selectedBrushNode}
            zoom={viewport.zoom}
            onChangeColor={(color) =>
              updateBrushNodeStyle(
                selectedBrushNode.id,
                { stroke: color },
                "修改画笔颜色"
              )
            }
            onChangeStrokeWidth={(strokeWidth) =>
              updateBrushNodeStyle(
                selectedBrushNode.id,
                { strokeWidth },
                "修改画笔粗细"
              )
            }
          />
        ) : null}
        {!eraserActive && !expandActive && selectedFrameNode ? (
          <CanvasFrameStyleToolbar
            node={selectedFrameNode}
            zoom={viewport.zoom}
            onChangeFill={(fill) =>
              updateFrameNodeStyle(selectedFrameNode.id, fill)
            }
          />
        ) : null}
      </div>

      <div
        className="pointer-events-none absolute inset-0 z-30"
        data-canvas-screen-overlay="true"
      >
        <CanvasInlineAiTaskProgressOverlay
          previews={generationPreviews}
          nodes={document.nodes}
          viewport={viewport}
          viewportSize={viewportSize}
        />
        {!canvasChromeSuppressed ? (
          <CanvasImageScreenOverlay
            images={imageOverlayItems}
            selectedImageNode={selectedImageNode}
            selectedImageAsset={selectedImageAsset}
            viewport={viewport}
            viewportSize={viewportSize}
            showSelectionControls={
              !eraserActive &&
              !expandActive &&
              Boolean(selectedImageNode && selectedImageAsset)
            }
            onResizePointerDown={handleResizePointerDown}
            onResizeMouseDown={handleResizeMouseDown}
            onRename={handleImageRename}
            aiActionBar={
              !eraserActive &&
              !expandActive &&
              selectedImageNode &&
              imageAiActionBar &&
              imageAiActionBar.nodeId === selectedImageNode.id
                ? {
                    removeBackground: imageAiActionBar.removeBackground,
                    upscale: imageAiActionBar.upscale,
                    expand: imageAiActionBar.expand,
                    erase: imageAiActionBar.erase,
                    onRunAction: imageAiActionBar.onRunAction,
                    onConfigureKey: imageAiActionBar.onConfigureKey,
                    onDisabledAction: imageAiActionBar.onDisabledAction
                  }
                : undefined
            }
          />
        ) : null}
        {!canvasChromeSuppressed && expandSession ? (
          <CanvasImageExpandOverlay
            node={expandSession.node}
            asset={expandSession.asset}
            viewport={viewport}
            viewportSize={viewportSize}
            providerName={expandSession.providerName}
            maxWidth={expandSession.maxWidth}
            maxHeight={expandSession.maxHeight}
            running={expandSession.applying}
            onCancel={expandSession.onCancel}
            onConfirm={expandSession.onApply}
          />
        ) : null}
        {!canvasChromeSuppressed && eraserSession ? (
          <CanvasAiEraserOverlay
            node={eraserSession.node}
            asset={eraserSession.asset}
            viewport={viewport}
            viewportSize={viewportSize}
            applying={eraserSession.applying}
            onCancel={eraserSession.onCancel}
            onApply={eraserSession.onApply}
          />
        ) : null}
      </div>

      {imageVideoMessageVisible ? (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-zinc-950 px-4 py-2 text-sm text-white shadow-lg">
          Image/video 导入将在后续版本开放。
        </div>
      ) : null}
      {frameComingSoonVisible ? (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-zinc-950 px-4 py-2 text-sm text-white shadow-lg">
          画框功能正在开发中，暂时不可用。
        </div>
      ) : null}
      {!eraserActive && !expandActive ? (
        <CanvasBottomToolbar
          activeTool={activeTool}
          activeShape={activeShape}
          selectMenuOpen={selectMenuOpen}
          markerMenuOpen={markerMenuOpen}
          shapeMenuOpen={shapeMenuOpen}
          onToolChange={handleToolChange}
          onShapeChange={handleShapeChange}
          onSelectMenuOpenChange={setSelectMenuOpen}
          onMarkerMenuOpenChange={setMarkerMenuOpen}
          onShapeMenuOpenChange={setShapeMenuOpen}
          onImageVideoClick={() => setImageVideoMessageVisible(true)}
          onFrameComingSoon={showFrameComingSoonMessage}
        />
      ) : null}
    </div>
  );
}

function DraftShapeNode({ node }: { node: CanvasShapeNodeType }) {
  return (
    <div
      className="pointer-events-none absolute z-[30000] opacity-70"
      style={{
        height: node.height,
        left: node.x,
        top: node.y,
        width: node.width
      }}
    >
      <ShapeSvg node={{ ...node, stroke: "#2563eb" }} />
    </div>
  );
}

function DraftFrameNode({ node }: { node: CanvasFrameNodeType }) {
  return (
    <div
      className="pointer-events-none absolute z-[500] rounded-[10px] opacity-75"
      style={{
        backgroundColor: node.fill,
        border: `${node.strokeWidth ?? 1}px solid ${node.stroke ?? "#d9d9d9"}`,
        height: node.height,
        left: node.x,
        top: node.y,
        width: node.width
      }}
    />
  );
}

function DraftBrushPath({ points }: { points: CanvasBrushPoint[] }) {
  const bounds = points.reduce(
    (current, point) => ({
      minX: Math.min(current.minX, point.x),
      minY: Math.min(current.minY, point.y),
      maxX: Math.max(current.maxX, point.x),
      maxY: Math.max(current.maxY, point.y)
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    }
  );
  const padding = 8;
  const x = bounds.minX - padding;
  const y = bounds.minY - padding;
  const width = Math.max(8, bounds.maxX - bounds.minX + padding * 2);
  const height = Math.max(8, bounds.maxY - bounds.minY + padding * 2);
  const localPoints = points.map((point) => ({
    x: point.x - x,
    y: point.y - y
  }));

  return (
    <svg
      className="pointer-events-none absolute z-[30000] overflow-visible opacity-80"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ left: x, top: y }}
    >
      <path
        d={pointsToSvgPath(localPoints)}
        fill="none"
        stroke="#2563eb"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CanvasMarqueeSelectionRect({ bounds }: { bounds: Bounds }) {
  return (
    <div
      className="pointer-events-none absolute z-[45000] rounded-md border border-blue-500 bg-blue-500/10"
      style={{
        height: bounds.height,
        left: bounds.x,
        top: bounds.y,
        width: bounds.width
      }}
    />
  );
}

function CanvasMultiSelectionBounds({ bounds }: { bounds: Bounds }) {
  return (
    <div
      className="pointer-events-none absolute z-[39000] rounded-md border border-blue-500/80 bg-blue-500/[0.03]"
      style={{
        height: bounds.height,
        left: bounds.x,
        top: bounds.y,
        width: bounds.width
      }}
    />
  );
}

const BRUSH_COLOR_SWATCHES = [
  "#18181b",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#2563eb",
  "#9333ea",
  "#ffffff"
];

const FRAME_FILL_SWATCHES = [
  "#ffffff",
  "#f7f7f7",
  "#fef3c7",
  "#dcfce7",
  "#dbeafe",
  "#f3e8ff",
  "#fee2e2",
  "#18181b"
];

function CanvasBrushStyleToolbar({
  node,
  zoom,
  onChangeColor,
  onChangeStrokeWidth
}: {
  node: Extract<CanvasNode, { type: "brush" }>;
  zoom: number;
  onChangeColor: (color: string) => void;
  onChangeStrokeWidth: (strokeWidth: number) => void;
}) {
  const scale = 1 / Math.max(zoom, 0.4);
  const strokeWidth = clamp(Math.round(node.strokeWidth), 1, 32);

  return (
    <div
      className="pointer-events-none absolute z-[41000]"
      style={{
        left: node.x + node.width / 2,
        top: node.y,
        transform: `translate(-50%, calc(-100% - 18px)) scale(${scale})`,
        transformOrigin: "bottom center"
      }}
    >
      <div
        className="pointer-events-auto flex items-center overflow-hidden rounded-full border border-zinc-200 bg-white/95 shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur"
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-1 border-r border-zinc-200 px-3 py-2">
          {BRUSH_COLOR_SWATCHES.map((color) => {
            const selected = color.toLowerCase() === node.stroke.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                className={cn(
                  "h-6 w-6 rounded-full border outline-none transition focus-visible:ring-2 focus-visible:ring-blue-500",
                  selected
                    ? "border-blue-500 ring-2 ring-blue-500/25"
                    : "border-zinc-300 hover:border-zinc-500",
                  color === "#ffffff" && "bg-white"
                )}
                style={{ backgroundColor: color }}
                title={`画笔颜色 ${color}`}
                aria-label={`画笔颜色 ${color}`}
                onClick={() => onChangeColor(color)}
              />
            );
          })}
        </div>
        <div className="flex items-center gap-2 px-3 py-2 text-zinc-800">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md text-lg leading-none">
            ≡
          </span>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-md text-lg leading-none text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="减小画笔粗细"
            onClick={() => onChangeStrokeWidth(strokeWidth - 1)}
          >
            -
          </button>
          <label className="flex items-center gap-1 text-sm text-zinc-500">
            <input
              type="number"
              min={1}
              max={32}
              value={strokeWidth}
              className="h-8 w-12 rounded-md border border-zinc-200 bg-white text-center text-sm font-medium text-zinc-950 outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="画笔粗细"
              onChange={(event) =>
                onChangeStrokeWidth(Number(event.currentTarget.value))
              }
            />
            Px
          </label>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-md text-lg leading-none text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="增大画笔粗细"
            onClick={() => onChangeStrokeWidth(strokeWidth + 1)}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

function CanvasFrameStyleToolbar({
  node,
  zoom,
  onChangeFill
}: {
  node: CanvasFrameNodeType;
  zoom: number;
  onChangeFill: (fill: string) => void;
}) {
  const scale = 1 / Math.max(zoom, 0.4);
  const normalizedFill = node.fill.toLowerCase();

  return (
    <div
      className="pointer-events-none absolute z-[41000]"
      style={{
        left: node.x,
        top: node.y,
        transform: `translate(0, calc(-100% - 14px)) scale(${scale})`,
        transformOrigin: "bottom left"
      }}
    >
      <div
        className="pointer-events-auto flex items-center gap-1 rounded-full border border-zinc-200 bg-white/95 px-2 py-2 shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur"
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {FRAME_FILL_SWATCHES.map((color) => {
          const selected = color.toLowerCase() === normalizedFill;
          return (
            <button
              key={color}
              type="button"
              className={cn(
                "h-6 w-6 rounded-full border outline-none transition focus-visible:ring-2 focus-visible:ring-blue-500",
                selected
                  ? "border-blue-500 ring-2 ring-blue-500/25"
                  : "border-zinc-300 hover:border-zinc-500"
              )}
              style={{ backgroundColor: color }}
              aria-label={`画框底色 ${color}`}
              title={`画框底色 ${color}`}
              onClick={() => onChangeFill(color)}
            />
          );
        })}
        <label className="ml-1 flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-zinc-300 bg-white focus-within:ring-2 focus-within:ring-blue-500">
          <span className="sr-only">自定义画框底色</span>
          <input
            type="color"
            value={node.fill}
            className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
            onChange={(event) => onChangeFill(event.currentTarget.value)}
          />
        </label>
      </div>
    </div>
  );
}

type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function getCanvasNodeZIndex(node: CanvasNode, index: number) {
  if (isCanvasFrameNode(node)) {
    return index;
  }
  if (isCanvasImageNode(node)) {
    return index + 1;
  }
  if (isCanvasMarkerNode(node)) {
    return 30_000 + index;
  }
  if (isCanvasAnnotationNode(node)) {
    return 20_000 + index;
  }
  return 10_000 + index;
}

function isCanvasAnnotationNode(node: CanvasNode) {
  return (
    isCanvasTextNode(node) ||
    isCanvasMarkerNode(node) ||
    isCanvasBrushNode(node) ||
    (isCanvasShapeNode(node) && isLineLikeShape(node.shape))
  );
}

function getMarqueeBounds(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): Bounds {
  const x = Math.min(startX, currentX);
  const y = Math.min(startY, currentY);
  return {
    x,
    y,
    width: Math.abs(currentX - startX),
    height: Math.abs(currentY - startY)
  };
}

function nodeIntersectsBounds(
  node: CanvasNode,
  bounds: Bounds,
  nodesById?: Map<string, CanvasNode>
) {
  return boundsIntersect(getNodeBounds(node, nodesById), bounds);
}

function getSelectionBounds(
  nodes: CanvasNode[],
  nodesById: Map<string, CanvasNode>
) {
  if (nodes.length === 0) {
    return null;
  }

  const firstBounds = getNodeBounds(nodes[0], nodesById);
  const result = nodes.slice(1).reduce(
    (current, node) => {
      const bounds = getNodeBounds(node, nodesById);
      const minX = Math.min(current.x, bounds.x);
      const minY = Math.min(current.y, bounds.y);
      const maxX = Math.max(current.x + current.width, bounds.x + bounds.width);
      const maxY = Math.max(current.y + current.height, bounds.y + bounds.height);
      return {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY
      };
    },
    { ...firstBounds }
  );

  return {
    x: result.x - 6,
    y: result.y - 6,
    width: result.width + 12,
    height: result.height + 12
  };
}

function getNodeBounds(
  node: CanvasNode,
  nodesById?: Map<string, CanvasNode>
): Bounds {
  if (isCanvasMarkerNode(node)) {
    const worldPoint = nodesById
      ? getCanvasMarkerWorldPoint(node, nodesById)
      : { x: node.x, y: node.y };
    return {
      x: worldPoint.x - 16,
      y: worldPoint.y - 16,
      width: 32,
      height: 32
    };
  }

  return {
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height
  };
}

function boundsIntersect(first: Bounds, second: Bounds) {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

function pointInBounds(point: { x: number; y: number }, bounds: Bounds) {
  return (
    point.x >= bounds.x &&
    point.x <= bounds.x + bounds.width &&
    point.y >= bounds.y &&
    point.y <= bounds.y + bounds.height
  );
}

function getResizePatch(
  session: Extract<CanvasInteraction, { type: "resizing-node" }>,
  event: CanvasPointerLikeEvent
): CanvasNodePatch {
  const dx = screenDeltaToWorldDelta(
    event.clientX - session.startClientX,
    session.startZoom
  );
  const dy = screenDeltaToWorldDelta(
    event.clientY - session.startClientY,
    session.startZoom
  );
  const patch = {
    x: session.startX,
    y: session.startY,
    width: session.startWidth,
    height: session.startHeight
  };

  if (session.handle.includes("right")) {
    patch.width = Math.max(MIN_NODE_WIDTH, session.startWidth + dx);
  }
  if (session.handle.includes("left")) {
    const nextWidth = Math.max(MIN_NODE_WIDTH, session.startWidth - dx);
    patch.x = session.startX + session.startWidth - nextWidth;
    patch.width = nextWidth;
  }
  if (session.handle.includes("bottom")) {
    patch.height = Math.max(MIN_NODE_HEIGHT, session.startHeight + dy);
  }
  if (session.handle.includes("top")) {
    const nextHeight = Math.max(MIN_NODE_HEIGHT, session.startHeight - dy);
    patch.y = session.startY + session.startHeight - nextHeight;
    patch.height = nextHeight;
  }

  const isCornerHandle =
    session.handle === "top-left" ||
    session.handle === "top-right" ||
    session.handle === "bottom-left" ||
    session.handle === "bottom-right";
  if (isCornerHandle || event.shiftKey) {
    return getAspectLockedResizePatch(session, patch);
  }

  return {
    x: Math.round(patch.x),
    y: Math.round(patch.y),
    width: Math.round(patch.width),
    height: Math.round(patch.height)
  };
}

function getAspectLockedResizePatch(
  session: Extract<CanvasInteraction, { type: "resizing-node" }>,
  patch: {
    x: number;
    y: number;
    width: number;
    height: number;
  }
): CanvasNodePatch {
  const aspectRatio = session.startWidth / session.startHeight;
  const widthDelta = Math.abs(patch.width - session.startWidth);
  const heightDelta = Math.abs(patch.height - session.startHeight);
  const nextWidth =
    widthDelta >= heightDelta
      ? patch.width
      : Math.max(MIN_NODE_WIDTH, patch.height * aspectRatio);
  const nextHeight = Math.max(MIN_NODE_HEIGHT, nextWidth / aspectRatio);
  const nextPatch = {
    x: session.startX,
    y: session.startY,
    width: nextWidth,
    height: nextHeight
  };

  if (session.handle.includes("left")) {
    nextPatch.x = session.startX + session.startWidth - nextWidth;
  }
  if (session.handle.includes("top")) {
    nextPatch.y = session.startY + session.startHeight - nextHeight;
  }

  return {
    x: Math.round(nextPatch.x),
    y: Math.round(nextPatch.y),
    width: Math.round(nextPatch.width),
    height: Math.round(nextPatch.height)
  };
}

function shouldEndInteractionWhenButtonsAreReleased(interaction: CanvasInteraction) {
  return (
    interaction.type !== "dragging-node" &&
    interaction.type !== "resizing-node" &&
    interaction.type !== "editing-line-endpoint"
  );
}

function isMouseFallbackCompatibleInteraction(interaction: CanvasInteraction) {
  return (
    interaction.type === "dragging-node" ||
    interaction.type === "resizing-node" ||
    interaction.type === "editing-line-endpoint"
  );
}

function createPointerLikeMouseEvent(event: MouseEvent): CanvasPointerLikeEvent {
  return {
    pointerId: MOUSE_INTERACTION_POINTER_ID,
    clientX: event.clientX,
    clientY: event.clientY,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    buttons: event.buttons,
    preventDefault: () => event.preventDefault()
  };
}

function getWorldPointFromClient(
  clientX: number,
  clientY: number,
  viewportElement: HTMLElement,
  viewport: CanvasViewportState
): CanvasBrushPoint {
  const rect = viewportElement.getBoundingClientRect();
  return {
    x: (clientX - rect.left - viewport.panX) / viewport.zoom,
    y: (clientY - rect.top - viewport.panY) / viewport.zoom
  };
}

function rebindDraggedMarkersAfterMove(
  document: CanvasDocument,
  draggedNodes: Array<{
    nodeId: string;
    nodeType: CanvasNode["type"];
    startX: number;
    startY: number;
  }>
): CanvasDocument {
  if (!draggedNodes.some((node) => node.nodeType === "marker")) {
    return document;
  }

  const draggedNodeIds = new Set(draggedNodes.map((node) => node.nodeId));
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  let changed = false;
  const nodes = document.nodes.map((node) => {
    if (!draggedNodeIds.has(node.id) || !isCanvasMarkerNode(node)) {
      return node;
    }

    const point = getCanvasMarkerWorldPoint(node, nodesById);
    const binding = getCanvasMarkerImageBinding(
      document.nodes,
      point,
      draggedNodeIds
    );
    const nextNode = {
      ...node,
      x: Math.round(point.x),
      y: Math.round(point.y),
      linkedImageNodeId: binding.linkedImageNodeId,
      imageRelativePoint: binding.imageRelativePoint
    };
    changed =
      changed ||
      nextNode.x !== node.x ||
      nextNode.y !== node.y ||
      nextNode.linkedImageNodeId !== node.linkedImageNodeId ||
      nextNode.imageRelativePoint?.x !== node.imageRelativePoint?.x ||
      nextNode.imageRelativePoint?.y !== node.imageRelativePoint?.y;
    return nextNode;
  });

  return changed ? { ...document, nodes } : document;
}

function syncLinkedMarkersAfterDraggedImageMove(
  document: CanvasDocument,
  draggedNodes: Array<{
    nodeId: string;
    nodeType: CanvasNode["type"];
    startX: number;
    startY: number;
  }>
): CanvasDocument {
  const draggedImageIds = new Set(
    draggedNodes
      .filter((node) => node.nodeType === "image")
      .map((node) => node.nodeId)
  );
  if (draggedImageIds.size === 0) {
    return document;
  }

  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  let changed = false;
  const nodes = document.nodes.map((node) => {
    if (
      !isCanvasMarkerNode(node) ||
      !node.linkedImageNodeId ||
      !draggedImageIds.has(node.linkedImageNodeId)
    ) {
      return node;
    }

    const point = getCanvasMarkerWorldPoint(node, nodesById);
    const nextX = Math.round(point.x);
    const nextY = Math.round(point.y);
    if (nextX === node.x && nextY === node.y) {
      return node;
    }

    changed = true;
    return {
      ...node,
      x: nextX,
      y: nextY
    };
  });

  return changed ? { ...document, nodes } : document;
}

function updateFrameMembershipForDraggedNodes(
  document: CanvasDocument,
  draggedNodes: Array<{
    nodeId: string;
    nodeType: CanvasNode["type"];
    startX: number;
    startY: number;
  }>
): CanvasDocument {
  const draggedNodeIds = new Set(draggedNodes.map((node) => node.nodeId));
  const frameIds = new Set(
    document.nodes
      .filter((node) => isCanvasFrameNode(node))
      .map((node) => node.id)
  );
  if (frameIds.size === 0) {
    return document;
  }

  let changed = false;
  const nodes = document.nodes.map((node) => {
    if (!draggedNodeIds.has(node.id) || isCanvasFrameNode(node)) {
      return node;
    }

    const nextFrameId = getContainingFrameId(document.nodes, node, node.id);
    if ((node.frameId ?? null) === nextFrameId) {
      return node;
    }

    changed = true;
    return { ...node, frameId: nextFrameId };
  });

  return changed ? { ...document, nodes, updatedAt: new Date().toISOString() } : document;
}

function getContainingFrameId(
  nodes: CanvasNode[],
  node: CanvasNode,
  excludeNodeId?: string
) {
  if (isCanvasFrameNode(node)) {
    return null;
  }

  const center = {
    x: node.x + node.width / 2,
    y: node.y + node.height / 2
  };
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const candidate = nodes[index];
    if (
      candidate.id !== excludeNodeId &&
      isCanvasFrameNode(candidate) &&
      pointInBounds(center, candidate)
    ) {
      return candidate.id;
    }
  }

  return null;
}

function getCurrentSelectedNodeIds(document: CanvasDocument) {
  if (document.selectedNodeIds?.length) {
    return document.selectedNodeIds;
  }

  return document.selectedNodeId ? [document.selectedNodeId] : [];
}

function isTargetInsideCanvasNode(target: EventTarget | null, nodeId: string) {
  return (
    target instanceof Element &&
    Boolean(target.closest(`[data-canvas-node-id="${nodeId}"]`))
  );
}

function getPointDistance(a: CanvasBrushPoint, b: CanvasBrushPoint) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isMarkerShortcut(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}) {
  return event.button === 0 && (event.metaKey || event.ctrlKey) && !event.altKey;
}

function getMoveNodeHistoryLabel(nodeType: CanvasNode["type"]) {
  if (nodeType === "frame") {
    return "移动画框";
  }

  if (nodeType === "image") {
    return "移动图片";
  }

  if (nodeType === "text") {
    return "移动文案";
  }

  if (nodeType === "shape") {
    return "移动形状";
  }

  if (nodeType === "marker") {
    return "移动记号";
  }

  return "移动画笔";
}

function getDeleteNodeHistoryLabel(nodeType: CanvasNode["type"]) {
  if (nodeType === "frame") {
    return "删除画框";
  }

  if (nodeType === "image") {
    return "删除图片";
  }
  if (nodeType === "text") {
    return "删除文案";
  }
  if (nodeType === "brush") {
    return "删除画笔";
  }
  if (nodeType === "marker") {
    return "删除记号";
  }
  return "删除形状";
}

function getToolCursor(tool: CanvasTool) {
  if (tool === "hand") {
    return "cursor-grab";
  }

  if (tool === "brush") {
    return "cursor-crosshair";
  }

  if (tool === "text") {
    return "cursor-text";
  }

  if (tool === "shape") {
    return "cursor-crosshair";
  }

  if (tool === "marker") {
    return "cursor-crosshair";
  }

  if (tool === "frame") {
    return "cursor-crosshair";
  }

  return "cursor-default";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function applyNodePatchToDocument(
  document: CanvasDocument,
  nodeId: string,
  patch: CanvasNodePatch
): CanvasDocument {
  return applyNodePatchesToDocument(document, [{ nodeId, patch }]);
}

function applyNodePatchesToDocument(
  document: CanvasDocument,
  patches: Array<{ nodeId: string; patch: CanvasNodePatch }>
): CanvasDocument {
  const patchesByNodeId = new Map(
    patches.map((item) => [item.nodeId, item.patch])
  );
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      patchesByNodeId.has(node.id)
        ? ({ ...node, ...patchesByNodeId.get(node.id) } as CanvasNode)
        : node
    ),
    updatedAt: new Date().toISOString()
  };
}

function getCanvasAssetExportFileName(asset: GeneratedAssetForViewport) {
  const extension = inferAssetExportExtension(asset.url);
  const title = asset.prompt
    .replace(/\s+/g, " ")
    .replace(/[\\/:*?"<>|]/g, "-")
    .trim()
    .slice(0, 48);
  return `${title || asset.id}.${extension}`;
}

function inferAssetExportExtension(url: string) {
  const sourcePath = getOriginalPathFromTauriAssetUrl(url) ?? url;
  const extension = sourcePath.split("?")[0]?.split(".").pop()?.toLowerCase();
  if (
    extension === "jpg" ||
    extension === "jpeg" ||
    extension === "webp" ||
    extension === "gif" ||
    extension === "mp4" ||
    extension === "webm" ||
    extension === "mov"
  ) {
    return extension === "jpeg" ? "jpg" : extension;
  }

  return "png";
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

function debugInteraction(message: string, payload?: unknown) {
  if (!DEBUG_CANVAS_INTERACTION) {
    return;
  }

  console.log(`[canvas-interaction] ${message}`, payload);
}
