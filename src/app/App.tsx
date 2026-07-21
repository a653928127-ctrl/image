import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import { listen, TauriEvent } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { AppProviders } from "@/app/providers";
import type { AppRoute, HomeScreen } from "@/app/routes";
import {
  generatedProjects,
  inspirationAssets,
  inspirationFolders,
  modelProviders
} from "@/app/mock-data";
import { AppShell } from "@/components/app-shell/AppShell";
import { BrowserPluginInstallGuideDialog } from "@/components/app-shell/BrowserPluginInstallGuideDialog";
import {
  createEmptyCanvasHistory,
  fromProjectCanvasSnapshot,
  hasMeaningfulCanvasChange,
  restoreCanvasHistory,
  syncProjectFromCanvasDocument,
  toProjectCanvasSnapshot
} from "@/components/canvas/canvas-document-utils";
import { isCanvasImageNode } from "@/components/canvas/canvas-node-utils";
import {
  createCanvasTextNodeFromClipboard,
  createClipboardCanvasNodes,
  extractCanvasClipboardPayload,
  isClipboardMediaFile,
  isEditablePasteTarget
} from "@/components/canvas/canvas-paste-utils";
import {
  loadCanvasClipboardPayload,
  pasteCanvasClipboardPayload,
  readSystemClipboardMediaFiles,
  readSystemClipboardText
} from "@/components/canvas/canvas-clipboard-utils";
import { CanvasWorkspacePage } from "@/components/canvas/CanvasWorkspacePage";
import type { CanvasAiActionState } from "@/components/canvas/CanvasWorkspacePage";
import {
  getGenerationErrorMessage,
  getGenerationFailureMessage
} from "@/components/generation/generation-labels";
import {
  CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
  canAttemptCanvasAiAction
} from "@/features/generation/canvas-ai-actions";
import { getCanvasUpscaleLabel } from "@/features/generation/canvas-upscale";
import {
  resolveCanvasInstructionMode,
  hasAnnotationContext,
  shouldReplaceSelectedImage,
  shouldRequireSelectedImage
} from "@/features/generation/canvas-instruction-context";
import {
  getImageSourcePathOrUrl,
  getOriginalPathFromTauriAssetUrl,
  getSourceImagePathOrUrl
} from "@/features/generation/asset-source";
import { ModelKeyDialog } from "@/components/generation/ModelKeyDialog";
import { InspirationFolderCreateDialog } from "@/components/inspiration/InspirationFolderCreateDialog";
import { InspirationLibraryPage } from "@/components/inspiration/InspirationLibraryPage";
import { findDuplicateInspirationAssetIds } from "@/components/inspiration/duplicate-assets";
import {
  deriveManagedTagsFromAssets,
  getFolderCounts,
  mergeManagedTagsFromAssets
} from "@/components/inspiration/inspiration-utils";
import { ProjectDeleteConfirmDialog } from "@/components/projects/ProjectDeleteConfirmDialog";
import { ProjectPreviewCard } from "@/components/projects/ProjectPreviewCard";
import { ProjectRenameDialog } from "@/components/projects/ProjectRenameDialog";
import { CollectionTrashPage } from "@/components/trash/CollectionTrashPage";
import { ProjectTrashPage } from "@/components/trash/ProjectTrashPage";
import { NewProjectPage } from "@/components/generation/NewProjectPage";
import { AiGenerationRecordConsolePage } from "@/components/generation-records/AiGenerationRecordConsolePage";
import { AccountSettingsPage } from "@/components/settings/AccountSettingsPage";
import { useAppUpdater } from "@/hooks/useAppUpdater";
import {
  addAssetToCurrentGeneration,
  cancelGenerationTask,
  consumePendingBrowserCaptures,
  createGenerationTask,
  exportBrowserCaptureExtension,
  getAppBootstrap,
  getProjectCanvas,
  importLocalMediaFileContents,
  importLocalMediaFiles,
  importLocalMediaFolder,
  pickLocalMediaFolder,
  openPath,
  restoreCollectedAsset,
  runCanvasImageAction,
  saveProjectCanvas,
  saveProviderKey,
  updateInspirationAsset,
  type CommandResult,
  type ImportLocalMediaFolderResponse,
  type PendingBrowserCapture
} from "@/lib/tauri/commands";
import {
  clearLastOpenProjectId,
  loadLastOpenProjectId,
  loadStoredProjects,
  saveLastOpenProjectId,
  saveStoredProjects
} from "@/lib/project/project-storage";
import {
  loadStoredInspirationAssets,
  loadStoredInspirationFolders,
  loadStoredInspirationTags,
  saveStoredInspirationAssets,
  saveStoredInspirationFolders,
  saveStoredInspirationTags
} from "@/lib/inspiration/inspiration-storage";
import {
  loadStoredAiGenerationRecords,
  saveStoredAiGenerationRecords
} from "@/lib/generation-records/generation-record-storage";
import {
  type CanvasHistoryEntry,
  type CanvasHistoryStep,
  type CanvasHistoryState
} from "@/features/canvas-history/types";
import type {
  AiGenerationRecord,
  AiGenerationRecordSource,
  AiGenerationReferenceSnapshot,
  AiGenerationResultSnapshot,
  CanvasAiMaskPayload,
  CanvasAiActionKind,
  CanvasImageExpandRequest,
  CanvasUpscaleRequest,
  CanvasDocumentChangeOptions,
  CanvasDocument,
  CanvasDocumentUpdater,
  CanvasGenerationPreview,
  CanvasImageNode,
  CanvasNode,
  CanvasViewportState,
  ComposerAttachment,
  GeneratedImageAsset,
  GenerationApiEndpoint,
  GenerationAttemptSnapshot,
  GenerationComposerSubmit,
  GenerationResponse,
  GenerationDraft,
  ModelKeyStatus,
  ModelProvider
} from "@/features/generation/types";
import type {
  Image2CaptureRequest,
  InspirationAsset,
  InspirationFolder,
  InspirationManagedTag
} from "@/features/inspiration/types";
import type {
  GeneratedProject,
  GeneratedProjectImage,
  ProjectCanvasSnapshot
} from "@/features/projects/types";

type AutosaveStatus = "idle" | "saving" | "saved" | "error";
type LocalImportStatus = "idle" | "picking" | "importing";
type LocalFileDropStatus = "idle" | "hovering" | "importing";
type GenerationAttemptEventPayload = {
  clientTaskId?: string | null;
  attempt: GenerationAttemptSnapshot;
};
const DEFAULT_GENERATION_ESTIMATES = {
  textToImage: 120_000,
  imageToImage: 150_000,
  canvasEdit: 90_000
} as const;
type LocalFileDropImportInput =
  | {
      kind: "paths";
      paths: string[];
    }
  | {
      kind: "files";
      files: File[];
    };
type TauriDragDropPayload =
  | { type: "enter"; paths?: string[] }
  | { type: "over" }
  | { type: "drop"; paths?: string[] }
  | { type: "leave" };

const LOCAL_FOLDER_PICK_TIMEOUT_MS = 120_000;
const LOCAL_FOLDER_IMPORT_MAX_ASSETS = 120;
const LOCAL_FOLDER_IMPORT_MAX_SCANNED_FILES = 3_000;
const LOCAL_FILE_DROP_IMPORT_MAX_ASSETS = 120;
const LOCAL_FILE_DROP_IMPORT_TIMEOUT_MS = 120_000;
const LOCAL_FILE_DROP_CONTENT_MAX_BYTES = 200 * 1024 * 1024;
const CLIPBOARD_MEDIA_IMPORT_MAX_ASSETS = 24;
const CLIPBOARD_MEDIA_IMPORT_TIMEOUT_MS = 120_000;
const SUPPORTED_LOCAL_DROP_IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
  "bmp",
  "tiff",
  "tif"
]);
const SUPPORTED_LOCAL_DROP_VIDEO_EXTENSIONS = new Set([
  "mp4",
  "webm",
  "mov",
  "m4v",
  "avi",
  "mkv"
]);

type ProjectOpenSource =
  | { route: "new-project"; homeScreen: HomeScreen }
  | { route: "all-projects" }
  | { route: "ai-generation-records" }
  | { route: "project-trash" }
  | { route: "inspiration"; activeFolderId: string };

type KeyDialogIntent =
  | { type: "select"; providerId: string }
  | {
      type: "submit";
      providerId: string;
      pendingRequest: GenerationComposerSubmit;
    }
  | {
      type: "canvas-ai-action";
      providerId: string;
      pendingRequest: {
        action: CanvasAiActionKind;
        nodeId: string;
        assetId: string;
        scale?: 2 | 4;
        upscaleTarget?: CanvasUpscaleRequest;
        expand?: CanvasImageExpandRequest;
        mask?: CanvasAiMaskPayload;
        maskPreviewUrl?: string;
        prompt?: string;
        onAccepted?: () => void;
      };
    };

type ActiveGenerationTask = {
  recordId: string;
  clientTaskId: string;
  kind: "generation" | "canvas-ai-action";
  startedAt: string;
};

type PendingGenerationClarification = {
  recordId: string;
  providerId: string;
  request: GenerationComposerSubmit;
  question: string;
  createdAt: string;
};

const initialInspirationAssets = normalizeStoredInspirationAssetsForDisplay(
  loadStoredInspirationAssets(inspirationAssets)
);

export function App() {
  const appUpdater = useAppUpdater();
  const [activeRoute, setActiveRoute] = useState<AppRoute>("new-project");
  const [homeScreen, setHomeScreen] = useState<HomeScreen>("generation");
  const [assets, setAssets] = useState<InspirationAsset[]>(() =>
    initialInspirationAssets
  );
  const [managedTags, setManagedTags] = useState<InspirationManagedTag[]>(() =>
    loadStoredInspirationTags(
      deriveManagedTagsFromAssets(initialInspirationAssets)
    )
  );
  const [projects, setProjects] = useState<GeneratedProject[]>(() =>
    loadStoredProjects(generatedProjects)
  );
  const [lastOpenProjectId, setLastOpenProjectId] = useState<string | null>(() =>
    loadLastOpenProjectId()
  );
  const [folders, setFolders] = useState<InspirationFolder[]>(() =>
    loadStoredInspirationFolders(inspirationFolders)
  );
  const [providers, setProviders] = useState<ModelProvider[]>(modelProviders);
  const [selectedProviderId, setSelectedProviderId] = useState(
    modelProviders[0]?.id ?? ""
  );
  const [keyDialogIntent, setKeyDialogIntent] =
    useState<KeyDialogIntent | null>(null);
  const [keyDialogError, setKeyDialogError] = useState("");
  const [keyDialogSubmitting, setKeyDialogSubmitting] = useState(false);
  const [projectRenameTargetId, setProjectRenameTargetId] = useState<string | null>(
    null
  );
  const [projectRenameErrorMessage, setProjectRenameErrorMessage] = useState("");
  const [projectDeleteTargetId, setProjectDeleteTargetId] = useState<string | null>(
    null
  );
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [isSubmittingGeneration, setIsSubmittingGeneration] = useState(false);
  const [generationMessage, setGenerationMessage] = useState("");
  const [activeGenerationTask, setActiveGenerationTask] =
    useState<ActiveGenerationTask | null>(null);
  const activeGenerationTaskRef = useRef<ActiveGenerationTask | null>(null);
  const pendingGenerationClarificationRef =
    useRef<PendingGenerationClarification | null>(null);
  const cancelledTaskIdsRef = useRef(new Set<string>());
  const [composerResetKey, setComposerResetKey] = useState(0);
  const [generationDraft, setGenerationDraft] =
    useState<GenerationDraft | null>(null);
  const [aiGenerationRecords, setAiGenerationRecords] = useState<
    AiGenerationRecord[]
  >(() => loadStoredAiGenerationRecords());
  const [canvasAiActionState, setCanvasAiActionState] =
    useState<CanvasAiActionState>({ status: "idle" });
  const [canvasGenerationPreviews, setCanvasGenerationPreviews] = useState<
    CanvasGenerationPreview[]
  >([]);
  const [canvasDocument, setCanvasDocument] = useState<CanvasDocument | null>(
    null
  );
  const [canvasHistory, setCanvasHistory] = useState<CanvasHistoryState>(() =>
    createEmptyCanvasHistory()
  );
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>("saved");
  const autosaveTimerRef = useRef<number | null>(null);
  const autosaveSequenceRef = useRef(0);
  const pendingAutosaveProjectsRef = useRef<GeneratedProject[] | null>(null);
  const latestProjectsRef = useRef<GeneratedProject[]>(projects);
  const latestActiveRouteRef = useRef<AppRoute>(activeRoute);
  const latestCanvasDocumentRef = useRef<CanvasDocument | null>(canvasDocument);
  const latestCanvasGenerationPreviewsRef = useRef<CanvasGenerationPreview[]>([]);
  const latestCanvasHistoryRef = useRef<CanvasHistoryState>(canvasHistory);
  const lastCanvasHistorySignatureRef = useRef("");
  const flushProjectAutosaveRef = useRef<() => void>(() => undefined);
  const undoCanvasRef = useRef<() => void>(() => undefined);
  const redoCanvasRef = useRef<() => void>(() => undefined);
  const pasteToCanvasRef = useRef<(event: ClipboardEvent) => void>(
    () => undefined
  );
  const importDroppedLocalFilesRef = useRef<
    (input: LocalFileDropImportInput) => void
  >(() => undefined);
  const importDroppedFileContentsRef = useRef<
    (files: File[]) => Promise<CommandResult<ImportLocalMediaFolderResponse>>
  >(() =>
    Promise.resolve({
      ok: true,
      data: { assets: [], skippedCount: 0, scannedCount: 0, partial: false }
    })
  );
  const applyLocalImportResultRef = useRef<
    (
      result: CommandResult<ImportLocalMediaFolderResponse>,
      source: "folder" | "drop"
    ) => void
  >(() => undefined);
  const queueDroppedLocalFilesRef = useRef<
    (input: LocalFileDropImportInput) => void
  >(() => undefined);
  const handleNativeLocalFileDropRef = useRef<
    (
      payload:
        | { type: "enter"; paths: string[] }
        | { type: "over" }
        | { type: "drop"; paths: string[] }
        | { type: "leave" }
    ) => void
  >(() => undefined);
  const lastLocalFileDropSignatureRef = useRef("");
  const lastLocalFileDropAtRef = useRef(0);
  const lastPathBasedLocalFileDropAtRef = useRef(0);
  const projectReturnTargetRef = useRef<ProjectOpenSource>({
    route: "new-project",
    homeScreen: "generation"
  });
  const importedBrowserCaptureIdsRef = useRef(
    new Set(assets.map((asset) => asset.id))
  );
  const [activeFolderId, setActiveFolderId] = useState("all");
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderErrorMessage, setFolderErrorMessage] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [browserPluginGuideOpen, setBrowserPluginGuideOpen] = useState(false);
  const [browserPluginExporting, setBrowserPluginExporting] = useState(false);
  const [browserPluginSavedPath, setBrowserPluginSavedPath] = useState<string | null>(
    null
  );
  const [browserPluginErrorMessage, setBrowserPluginErrorMessage] = useState("");
  const [localImportStatus, setLocalImportStatus] =
    useState<LocalImportStatus>("idle");
  const [localFileDropStatus, setLocalFileDropStatus] =
    useState<LocalFileDropStatus>("idle");
  const [duplicateScanAssetIds, setDuplicateScanAssetIds] =
    useState<Set<string> | null>(null);
  const [draggingInspirationAssetId, setDraggingInspirationAssetId] =
    useState<string | null>(null);
  const inspirationScrollRef = useRef<HTMLDivElement | null>(null);
  const unreadNotificationCount = 0;
  const activeProjects = useMemo(
    () => projects.filter((project) => !project.deletedAt),
    [projects]
  );
  const sortedProjects = useMemo(
    () =>
      [...activeProjects].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      ),
    [activeProjects]
  );
  const trashedProjects = useMemo(
    () =>
      projects
        .filter((project) => project.deletedAt)
        .sort((a, b) =>
          (b.deletedAt ?? b.updatedAt).localeCompare(
            a.deletedAt ?? a.updatedAt
          )
        ),
    [projects]
  );
  const canvasHistorySteps = useMemo(
    () => getCanvasHistorySteps(canvasHistory, canvasDocument),
    [canvasHistory, canvasDocument]
  );
  const folderCounts = useMemo(
    () => getFolderCounts(assets, folders),
    [assets, folders]
  );
  const trashedCollectionAssets = useMemo(
    () =>
      assets
        .filter((asset) => asset.status === "trashed")
        .sort((a, b) => {
          const dateCompare = (b.deletedAt ?? b.updatedAt).localeCompare(
            a.deletedAt ?? a.updatedAt
          );

          if (dateCompare !== 0) {
            return dateCompare;
          }

          return a.id.localeCompare(b.id);
        }),
    [assets]
  );
  const collectionTrashCount = trashedCollectionAssets.length;
  const projectTrashCount = trashedProjects.length;
  const projectRenameTarget = projectRenameTargetId
    ? projects.find((project) => project.id === projectRenameTargetId) ?? null
    : null;
  const projectDeleteTarget = projectDeleteTargetId
    ? projects.find(
        (project) => project.id === projectDeleteTargetId && !project.deletedAt
      ) ?? null
    : null;
  const selectedProvider = providers.find(
    (provider) => provider.id === selectedProviderId
  );
  const keyDialogProvider = keyDialogIntent
    ? providers.find((provider) => provider.id === keyDialogIntent.providerId)
    : undefined;

  const handleProvidersChange = useCallback((nextProviders: ModelProvider[]) => {
    const normalizedProviders =
      nextProviders.length > 0 ? nextProviders : modelProviders;
    setProviders(normalizedProviders);
    setSelectedProviderId((currentProviderId) => {
      const currentProvider = normalizedProviders.find(
        (provider) => provider.id === currentProviderId
      );
      if (currentProvider?.enabled) {
        return currentProvider.id;
      }

      const fallbackProvider =
        normalizedProviders.find(
          (provider) => provider.enabled && provider.keyStatus === "valid"
        ) ??
        normalizedProviders.find((provider) => provider.enabled) ??
        normalizedProviders[0];
      return fallbackProvider?.id ?? "";
    });
  }, []);

  useEffect(() => {
    latestProjectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    latestActiveRouteRef.current = activeRoute;
  }, [activeRoute]);

  useEffect(() => {
    if (!isTauri()) {
      return;
    }

    let cancelled = false;
    async function loadProvidersFromDesktop() {
      const result = await getAppBootstrap();
      if (cancelled || !result.ok) {
        return;
      }

      handleProvidersChange(result.data.providers);
    }

    void loadProvidersFromDesktop();
    return () => {
      cancelled = true;
    };
  }, [handleProvidersChange]);

  const latestAssetsRef = useRef(assets);

  useEffect(() => {
    latestAssetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    latestCanvasDocumentRef.current = canvasDocument;
  }, [canvasDocument]);

  useEffect(() => {
    latestCanvasGenerationPreviewsRef.current = canvasGenerationPreviews;
  }, [canvasGenerationPreviews]);

  useEffect(() => {
    latestCanvasHistoryRef.current = canvasHistory;
  }, [canvasHistory]);

  useEffect(() => {
    saveStoredInspirationAssets(assets);
  }, [assets]);

  useEffect(() => {
    saveStoredInspirationFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveStoredInspirationTags(managedTags);
  }, [managedTags]);

  useEffect(() => {
    saveStoredAiGenerationRecords(aiGenerationRecords);
  }, [aiGenerationRecords]);

  const handleGenerationAttemptEvent = useCallback(
    (payload: GenerationAttemptEventPayload) => {
      const clientTaskId = payload.clientTaskId?.trim();
      const activeTask = activeGenerationTaskRef.current;
      if (!clientTaskId || activeTask?.clientTaskId !== clientTaskId) {
        return;
      }

      const now = new Date().toISOString();
      setAiGenerationRecords((currentRecords) =>
        currentRecords.map((record) => {
          if (record.id !== activeTask.recordId) {
            return record;
          }

          return {
            ...record,
            apiEndpoint: payload.attempt.endpoint,
            generationAttempts: upsertGenerationAttempt(
              record.generationAttempts ?? [],
              payload.attempt
            ),
            progress: {
              phase:
                payload.attempt.status === "prompt_optimizing"
                  ? "requesting"
                  : payload.attempt.status === "failed"
                    ? "generating"
                    : payload.attempt.status === "success"
                      ? "receiving"
                      : "requesting",
              estimatedDurationMs: record.progress?.estimatedDurationMs,
              previewKind: record.progress?.previewKind ?? "skeleton",
              previewUrl: record.progress?.previewUrl,
              lastEventAt: now
            },
            updatedAt: now
          };
        })
      );

    },
    []
  );

  useEffect(() => {
    if (!isTauri()) {
      return;
    }

    let disposed = false;
    let cleanup: UnlistenFn | null = null;
    listen<GenerationAttemptEventPayload>(
      "image2://generation-attempt",
      (event) => handleGenerationAttemptEvent(event.payload),
      { target: { kind: "Any" } }
    )
      .then((unlisten) => {
        if (disposed) {
          unlisten();
          return;
        }
        cleanup = unlisten;
      })
      .catch((error) =>
        console.warn("[generation-attempt] failed to register listener", error)
      );

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [handleGenerationAttemptEvent]);

  useEffect(() => {
    if (!isTauri()) {
      return;
    }

    let disposed = false;
    const cleanups: UnlistenFn[] = [];
    const registerCleanup = (cleanup: UnlistenFn) => {
        if (disposed) {
          cleanup();
          return;
        }

      cleanups.push(cleanup);
    };

    getCurrentWebview()
      .onDragDropEvent((event) => handleNativeLocalFileDropRef.current(event.payload))
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register webview listener", error)
      );
    getCurrentWindow()
      .onDragDropEvent((event) => handleNativeLocalFileDropRef.current(event.payload))
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register window listener", error)
      );
    listen<TauriDragDropPayload>(
      TauriEvent.DRAG_ENTER,
      (event) => handleNativeLocalFileDropRef.current({
        type: "enter",
        paths: getTauriDragDropPayloadPaths(event.payload)
      }),
      { target: { kind: "Any" } }
    )
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register global enter listener", error)
      );
    listen<TauriDragDropPayload>(
      TauriEvent.DRAG_OVER,
      () => handleNativeLocalFileDropRef.current({ type: "over" }),
      { target: { kind: "Any" } }
    )
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register global over listener", error)
      );
    listen<TauriDragDropPayload>(
      TauriEvent.DRAG_DROP,
      (event) => handleNativeLocalFileDropRef.current({
        type: "drop",
        paths: getTauriDragDropPayloadPaths(event.payload)
      }),
      { target: { kind: "Any" } }
    )
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register global drop listener", error)
      );
    listen<TauriDragDropPayload>(
      TauriEvent.DRAG_LEAVE,
      () => handleNativeLocalFileDropRef.current({ type: "leave" }),
      { target: { kind: "Any" } }
    )
      .then(registerCleanup)
      .catch((error) =>
        console.warn("[local-file-drop] failed to register global leave listener", error)
      );

    return () => {
      disposed = true;
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, []);

  useEffect(() => {
    function handleWindowDragEnter(event: DragEvent) {
      if (!hasLocalDropFiles(event.dataTransfer)) {
        return;
      }

      event.preventDefault();
      setLocalFileDropStatus((currentStatus) =>
        currentStatus === "importing" ? currentStatus : "hovering"
      );
    }

    function handleWindowDragOver(event: DragEvent) {
      if (!hasLocalDropFiles(event.dataTransfer)) {
        return;
      }

      event.preventDefault();
      setLocalFileDropStatus((currentStatus) =>
        currentStatus === "importing" ? currentStatus : "hovering"
      );
    }

    function handleWindowDragLeave(event: DragEvent) {
      if (!hasLocalDropFiles(event.dataTransfer)) {
        return;
      }

      setLocalFileDropStatus((currentStatus) =>
        currentStatus === "importing" ? currentStatus : "idle"
      );
    }

    function handleWindowDrop(event: DragEvent) {
      if (!hasLocalDropFiles(event.dataTransfer)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      const paths = getDroppedLocalFilePaths(event.dataTransfer);
      if (paths.length > 0) {
        queueDroppedLocalFilesRef.current({ kind: "paths", paths });
        return;
      }

      if (Date.now() - lastPathBasedLocalFileDropAtRef.current < 1500) {
        return;
      }

      const files = getDroppedLocalFiles(event.dataTransfer);
      if (files.length > 0) {
        queueDroppedLocalFilesRef.current({ kind: "files", files });
        return;
      }

      setLocalFileDropStatus("idle");
      setToastMessage("没有识别到可导入的图片或视频文件。");
    }

    const listenerOptions = { capture: true };
    window.addEventListener("dragenter", handleWindowDragEnter, listenerOptions);
    window.addEventListener("dragover", handleWindowDragOver, listenerOptions);
    window.addEventListener("dragleave", handleWindowDragLeave, listenerOptions);
    window.addEventListener("drop", handleWindowDrop, listenerOptions);
    return () => {
      window.removeEventListener("dragenter", handleWindowDragEnter, listenerOptions);
      window.removeEventListener("dragover", handleWindowDragOver, listenerOptions);
      window.removeEventListener("dragleave", handleWindowDragLeave, listenerOptions);
      window.removeEventListener("drop", handleWindowDrop, listenerOptions);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ left: 0, top: 0 });
  }, [activeRoute, homeScreen]);

  useEffect(() => {
    if (!toastMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setToastMessage("");
    }, 2200);

    return () => window.clearTimeout(timeoutId);
  }, [toastMessage]);

  useEffect(() => {
    function handleBeforeUnload() {
      flushProjectAutosaveRef.current();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        flushProjectAutosaveRef.current();
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      flushProjectAutosaveRef.current();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (activeRoute !== "canvas" || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      const modifierPressed = event.metaKey || event.ctrlKey;
      const isUndo = modifierPressed && !event.shiftKey && key === "z";
      const isRedo =
        modifierPressed && ((event.shiftKey && key === "z") || key === "y");

      if (isUndo) {
        event.preventDefault();
        undoCanvasRef.current();
        return;
      }

      if (isRedo) {
        event.preventDefault();
        redoCanvasRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeRoute]);

  useEffect(() => {
    async function importPendingBrowserCaptures() {
      const result = await consumePendingBrowserCaptures();
      if (!result.ok || result.data.length === 0) {
        return;
      }

      const seenAssetIds = new Set(importedBrowserCaptureIdsRef.current);
      const uniqueAssets: InspirationAsset[] = [];
      for (const item of result.data) {
        if (seenAssetIds.has(item.assetId)) {
          continue;
        }

        seenAssetIds.add(item.assetId);
        uniqueAssets.push({
          ...createInspirationAssetFromBrowserCapture(item),
          folderId: "all",
          previousFolderId: null
        });
      }

      if (uniqueAssets.length === 0) {
        return;
      }

      for (const asset of uniqueAssets) {
        importedBrowserCaptureIdsRef.current.add(asset.id);
      }

      setAssets((currentAssets) => [...uniqueAssets, ...currentAssets]);
      setManagedTags((currentTags) =>
        mergeManagedTagsFromAssets(currentTags, uniqueAssets)
      );
      setToastMessage(`已导入 ${uniqueAssets.length} 个浏览器采集素材`);
    }

    function handleWindowFocus() {
      void importPendingBrowserCaptures();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void importPendingBrowserCaptures();
      }
    }

    void importPendingBrowserCaptures();
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  function handleRouteChange(route: AppRoute) {
    if (activeRoute === "canvas" && route !== "canvas") {
      flushProjectAutosave();
    }

    if (route === "new-project") {
      setHomeScreen("generation");
    }
    if (route !== "new-project") {
      setGenerationDraft(null);
    }
    pendingGenerationClarificationRef.current = null;
    setActiveRoute(route);
  }

  function handleModelPickerOpenChange(open: boolean) {
    setModelPickerOpen(open);
  }

  function handleProviderSelect(providerId: string) {
    setGenerationMessage("");
    setModelPickerOpen(false);
    const provider = providers.find((item) => item.id === providerId);
    if (!provider) {
      return;
    }

    if (!provider.enabled) {
      setGenerationMessage("该模型已禁用，请在设置中启用。");
      return;
    }

    if (provider.keyStatus === "valid") {
      setSelectedProviderId(providerId);
      return;
    }

    setKeyDialogError("");
    setKeyDialogIntent({ type: "select", providerId });
  }

  function handleOpenProviderKeyDialog(providerId: string) {
    setSelectedProviderId(providerId);
    setKeyDialogError("");
    setKeyDialogIntent({ type: "select", providerId });
  }

  async function handleSubmitGeneration(request: GenerationComposerSubmit) {
    if (!request.prompt.trim()) {
      return false;
    }

    const pendingClarification = pendingGenerationClarificationRef.current;
    const requestToSubmit = pendingClarification
      ? createClarifiedGenerationRequest(pendingClarification.request, request)
      : request;
    const initialProvider =
      (pendingClarification
        ? providers.find((item) => item.id === pendingClarification.providerId)
        : undefined) ??
      selectedProvider ??
      providers[0];
    if (!initialProvider) {
      setGenerationMessage("请先选择一个生成模型。");
      return false;
    }

    const thinkingPlan = requestToSubmit.thinkingEnabled
      ? createThinkingGenerationPlan({
          request: requestToSubmit,
          providers,
          preferredProvider: initialProvider
        })
      : {
          provider: initialProvider,
          request: requestToSubmit,
          message: null,
          errorMessage: null
        };
    if (thinkingPlan.errorMessage) {
      setGenerationMessage(thinkingPlan.errorMessage);
      return false;
    }

    const provider = thinkingPlan.provider;
    const plannedRequest = thinkingPlan.request;
    if (provider.id !== selectedProviderId) {
      setSelectedProviderId(provider.id);
    }
    if (!provider.enabled) {
      setGenerationMessage("该模型已禁用，请在设置中启用。");
      return false;
    }

    if (provider.keyStatus !== "valid") {
      setSelectedProviderId(provider.id);
      setKeyDialogError("");
      setKeyDialogIntent({
        type: "submit",
        providerId: provider.id,
        pendingRequest: plannedRequest
      });
      return false;
    }

    if (pendingClarification) {
      pendingGenerationClarificationRef.current = null;
    }

    return runGeneration(provider.id, plannedRequest);
  }

  async function handleVerifyProviderKey(key: string, baseUrl?: string) {
    if (!keyDialogIntent) {
      return;
    }

    setKeyDialogSubmitting(true);
    setKeyDialogError("");
    setProviders((currentProviders) =>
      updateProviderKeyStatus(
        currentProviders,
        keyDialogIntent.providerId,
        "validating"
      )
    );
    const result = await saveProviderKey({
      providerId: keyDialogIntent.providerId,
      modelId: keyDialogProvider?.defaultModel ?? "",
      key,
      baseUrl
    });
    setKeyDialogSubmitting(false);

    if (!result.ok) {
      setKeyDialogError(
        result.error.message || getGenerationErrorMessage(result.error.code)
      );
      setProviders((currentProviders) =>
        updateProviderKeyStatus(
          currentProviders,
          keyDialogIntent.providerId,
          result.error.code === "TAURI_COMMAND_UNAVAILABLE"
            ? "network_error"
            : "invalid"
        )
      );
      return;
    }

    if (!result.data.ok || result.data.status !== "valid") {
      setKeyDialogError(
        result.data.message ?? getGenerationErrorMessage(result.data.status)
      );
      setProviders((currentProviders) =>
        updateProviderKeyStatus(
          currentProviders,
          keyDialogIntent.providerId,
          result.data.status,
          result.data.maskedKey,
          baseUrl
        )
      );
      return;
    }

    setProviders((currentProviders) =>
      updateProviderKeyStatus(
        currentProviders,
        keyDialogIntent.providerId,
        "valid",
        result.data.maskedKey,
        baseUrl
      )
    );
    setSelectedProviderId(keyDialogIntent.providerId);
    setKeyDialogIntent(null);
    setKeyDialogError("");

    if (keyDialogIntent.type === "submit") {
      pendingGenerationClarificationRef.current = null;
      await runGeneration(
        keyDialogIntent.providerId,
        keyDialogIntent.pendingRequest
      );
    }
    if (keyDialogIntent.type === "canvas-ai-action") {
      await handleRunCanvasAiAction(keyDialogIntent.pendingRequest);
    }
  }

  async function runGeneration(
    providerId: string,
    request: GenerationComposerSubmit
  ) {
    const providerForRequest =
      providers.find((provider) => provider.id === providerId) ??
      selectedProvider;
    const modelId = providerForRequest?.defaultModel ?? providerId;
    const resolvedSize =
      request.size ??
      providerForRequest?.customConfig?.defaultSize ??
      providerForRequest?.capabilities?.supportedSizes[0] ??
      "1024x1024";
    const resolvedQuality =
      request.quality ??
      providerForRequest?.customConfig?.defaultQuality ??
      providerForRequest?.capabilities?.supportedQualities[1] ??
      "medium";
    const requestedInstructionMode = request.instructionMode ?? "auto";
    const isVideoRequest = request.targetMediaType === "video";
    const localInstructionMode = resolveCanvasInstructionMode({
      prompt: request.prompt,
      selectedImage: request.selectedImage,
      annotationContext: request.canvasAnnotationContext,
      requestedMode: request.instructionMode
    });
    const shouldUseAiIntentRouter = requestedInstructionMode === "auto";
    const instructionMode = shouldUseAiIntentRouter ? "auto" : localInstructionMode;
    if (
      !isVideoRequest &&
      activeRoute === "canvas" &&
      localInstructionMode === "text_to_image" &&
      !request.selectedImage &&
      shouldRequireSelectedImage(request.prompt)
    ) {
      setGenerationMessage("请先选中要编辑的图片。");
      return false;
    }
    const shouldKeepCanvasSourceImage = Boolean(request.canvasDocumentId);
    const replaceSelectedImage =
      !isVideoRequest &&
      !shouldKeepCanvasSourceImage &&
      (Boolean(request.replaceSelectedImage) ||
        (localInstructionMode !== "text_to_image" &&
          shouldReplaceSelectedImage(request.prompt)));
    const effectiveSelectedImage =
      (!shouldUseAiIntentRouter && instructionMode === "text_to_image") ||
      instructionMode === "multi_image_fusion"
        ? undefined
        : request.selectedImage;
    const effectiveReferenceNodeId =
      !shouldUseAiIntentRouter && instructionMode === "text_to_image" && request.selectedImage
        ? null
        : request.referenceNodeId ?? null;
    const effectiveReferenceAssetId =
      !shouldUseAiIntentRouter && instructionMode === "text_to_image" && request.selectedImage
        ? null
        : request.referenceAssetId ?? null;
    const effectiveAttachmentIds =
      !shouldUseAiIntentRouter && instructionMode === "text_to_image" && request.selectedImage
        ? request.attachmentIds.filter((id) => id !== request.selectedImage?.assetId)
        : request.attachmentIds;
    const effectiveRequest: GenerationComposerSubmit = {
      ...request,
      attachmentIds: effectiveAttachmentIds,
      referenceNodeId: effectiveReferenceNodeId,
      referenceAssetId: effectiveReferenceAssetId,
      instructionMode,
      selectedImage: effectiveSelectedImage,
      canvasAnnotationContext:
        instructionMode === "text_to_image"
          ? undefined
          : request.canvasAnnotationContext,
      canvasSelectionContext:
        instructionMode === "text_to_image"
          ? undefined
          : request.canvasSelectionContext,
      replaceSelectedImage
    };
    const hasReferences =
      Boolean(effectiveRequest.selectedImage) ||
      Boolean(effectiveRequest.canvasSelectionContext?.imageNodes.length) ||
      Boolean(effectiveRequest.referenceAssetId || effectiveRequest.referenceNodeId) ||
      effectiveRequest.attachmentIds.length > 0;
    const generationAction =
      isVideoRequest
        ? request.instructionMode === "image_to_video" || hasReferences
          ? "image_to_video"
          : "text_to_video"
        : localInstructionMode === "text_to_image"
        ? "text_to_image"
        : localInstructionMode === "multi_image_fusion"
          ? "image_fusion"
          : "image_to_image";
    const requestWithResolvedOptions: GenerationComposerSubmit = {
      ...effectiveRequest,
      size: resolvedSize,
      quality: resolvedQuality
    };
    const recordCreatedAt = new Date().toISOString();
    const recordId = createId("ai-record");
    const clientTaskId = createId("generation-task");
    const estimatedDurationMs = estimateGenerationDurationMs({
      records: aiGenerationRecords,
      providerId,
      modelId,
      action: generationAction,
      hasReferences
    });
    const runningRecord = createRunningAiGenerationRecord({
      id: recordId,
      source: getGenerationRecordSource(activeRoute),
      providerId,
      modelId,
      request: requestWithResolvedOptions,
      projects: latestProjectsRef.current,
      canvasDocument: latestCanvasDocumentRef.current,
      inspirationAssets: latestAssetsRef.current,
      now: recordCreatedAt,
      estimatedDurationMs
    });
    runningRecord.apiEndpoint = getGenerationApiEndpointForRequest(
      requestWithResolvedOptions
    );
    const currentCanvasDocumentAtStart = latestCanvasDocumentRef.current;
    const canvasPreview =
      activeRoute === "canvas" &&
      currentCanvasDocumentAtStart &&
      request.projectId === currentCanvasDocumentAtStart.projectId &&
      request.canvasDocumentId === currentCanvasDocumentAtStart.id
        ? createCanvasGenerationPreview({
            recordId,
            clientTaskId,
            document: currentCanvasDocumentAtStart,
            providerId,
            modelId,
            request: requestWithResolvedOptions,
            createdAt: recordCreatedAt,
            estimatedDurationMs
          })
        : null;

    upsertAiGenerationRecord(runningRecord);
    if (canvasPreview) {
      upsertCanvasGenerationPreview(canvasPreview);
    }
    setIsSubmittingGeneration(true);
    setActiveGenerationTaskState({
      recordId,
      clientTaskId,
      kind: "generation",
      startedAt: recordCreatedAt
    });
    setGenerationMessage("");
    const result = await createGenerationTask({
      clientTaskId,
      projectId: request.projectId ?? "",
      canvasDocumentId: request.canvasDocumentId,
      providerId,
      modelId,
      prompt: effectiveRequest.prompt,
      thinkingEnabled: effectiveRequest.thinkingEnabled,
      targetMediaType: effectiveRequest.targetMediaType,
      attachmentIds: effectiveRequest.attachmentIds,
      referenceAssetId: effectiveRequest.referenceAssetId ?? null,
      referenceNodeId: effectiveRequest.referenceNodeId ?? null,
      instructionMode,
      selectedImage: effectiveRequest.selectedImage,
      canvasAnnotationContext: effectiveRequest.canvasAnnotationContext,
      canvasSelectionContext: effectiveRequest.canvasSelectionContext,
      replaceSelectedImage,
      size: resolvedSize,
      quality: resolvedQuality
    });
    if (activeGenerationTaskRef.current?.clientTaskId === clientTaskId) {
      setIsSubmittingGeneration(false);
      clearActiveGenerationTask(clientTaskId);
    }

    if (
      isGenerationTaskCancelled(clientTaskId) ||
      (!result.ok && result.error.code === "GENERATION_CANCELLED")
    ) {
      markCanvasGenerationPreviewCancelled(recordId);
      markGenerationRecordCancelled(recordId);
      return true;
    }

    if (!result.ok) {
      const errorMessage = getGenerationFailureMessage(
        result.error.code,
        result.error.message
      );
      if (result.error.code === "GENERATION_INTENT_CONFIRMATION_REQUIRED") {
        removeCanvasGenerationPreview(recordId);
        pendingGenerationClarificationRef.current = {
          recordId,
          providerId,
          request: requestWithResolvedOptions,
          question: errorMessage,
          createdAt: new Date().toISOString()
        };
        updateAiGenerationRecord(recordId, {
          status: "needs_clarification",
          errorCode: result.error.code,
          errorMessage,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          progress: undefined
        });
        return true;
      }

      markCanvasGenerationPreviewFailed(recordId, errorMessage);
      updateAiGenerationRecord(recordId, {
        status: "failed",
        errorCode: result.error.code,
        errorMessage,
        completedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        progress: {
          phase: "failed",
          estimatedDurationMs,
          previewKind: "skeleton",
          lastEventAt: new Date().toISOString()
        },
        results: [],
        resultAssetIds: [],
        apiEndpoint: getGenerationApiEndpointForRequest(requestWithResolvedOptions)
      });
      return true;
    }

    const generatedAssets = result.data.assets.map(normalizeGeneratedAssetUrl);
    const resolvedInstructionMode = result.data.instructionMode;
    const resolvedScript = result.data.script;
    const resolvedAction = getGenerationRecordAction({
      ...requestWithResolvedOptions,
      instructionMode: resolvedInstructionMode
    });
    const now = new Date().toISOString();
    const idSuffix = now.replace(/\D/g, "");
    const generationId = `generation-${idSuffix}`;
    const currentCanvasDocument = latestCanvasDocumentRef.current;
    const isCanvasGeneration =
      activeRoute === "canvas" &&
      currentCanvasDocument &&
      request.projectId === currentCanvasDocument.projectId &&
      request.canvasDocumentId === currentCanvasDocument.id;
    let recordProjectId = runningRecord.projectId;
    let recordProjectNameSnapshot = runningRecord.projectNameSnapshot;
    let recordCanvasDocumentId = runningRecord.canvasDocumentId ?? null;
    let resultSnapshots: AiGenerationResultSnapshot[] = [];

    if (isCanvasGeneration) {
      const activePreview = canvasPreview
        ? getCanvasGenerationPreview(recordId) ?? canvasPreview
        : undefined;
      const nextDocument = activePreview
        ? appendAssetsToCanvasDocumentAtPoint(
            currentCanvasDocument,
            generatedAssets,
            {
              x: activePreview.x,
              y: activePreview.y
            }
          )
        : appendAssetsToCanvasDocument(
            currentCanvasDocument,
            generatedAssets,
            effectiveRequest.selectedImage?.nodeId ??
              effectiveRequest.referenceNodeId ??
              null
          );
      handleCanvasDocumentChange(nextDocument, {
        history: "record",
        historyLabel:
          resolvedInstructionMode === "multi_image_fusion"
            ? "AI 多图融合"
            : resolvedScript === "text_to_image"
              ? "生成图片"
              : "基于选中图片生成"
      });
      commitProjects((currentProjects) =>
        currentProjects.map((project) =>
          project.id === currentCanvasDocument.projectId
            ? appendGeneratedImagesToProject(
                project,
                generatedAssets,
                generationId,
                now
              )
            : project
        )
      );
      recordProjectId = currentCanvasDocument.projectId;
      recordProjectNameSnapshot =
        latestProjectsRef.current.find(
          (project) => project.id === currentCanvasDocument.projectId
        )?.name ?? currentCanvasDocument.name;
      recordCanvasDocumentId = currentCanvasDocument.id;
      resultSnapshots = generatedAssets.map((asset) =>
        toAiGenerationResultSnapshot(asset, `node-${asset.id}`)
      );
      markCanvasGenerationPreviewSuccess({
        recordId,
        previewUrl: generatedAssets[0]?.url,
        resultNodeId: generatedAssets[0] ? `node-${generatedAssets[0].id}` : undefined
      });
    } else {
      const projectId = `project-${idSuffix}`;
      const canvasId = `canvas-${idSuffix}`;
      const projectName = getProjectNameFromPrompt(request.prompt);
      const emptyHistory = createEmptyCanvasHistory();
      const document = {
        ...createCanvasDocumentFromAssets(generatedAssets),
        id: canvasId,
        name: projectName,
        projectId
      };
      commitCanvasSession(document, emptyHistory, "skip");
      commitProjects((currentProjects) => [
        {
          ...createProjectFromGeneratedAssets({
            assets: generatedAssets,
            canvasId,
            generationId,
            inspirationAssetIds: request.attachmentIds,
            name: projectName,
            now,
            projectId
          }),
          canvasDocument: toProjectCanvasSnapshot(document, emptyHistory)
        },
        ...currentProjects
      ]);
      recordProjectId = projectId;
      recordProjectNameSnapshot = projectName;
      recordCanvasDocumentId = canvasId;
      resultSnapshots = generatedAssets.map((asset) =>
        toAiGenerationResultSnapshot(asset, `node-${asset.id}`)
      );
    }
    const resultSummary = createGenerationResultSummary({
      prompt: request.prompt,
      action: resolvedAction,
      script: resolvedScript,
      apiEndpoint: result.data.apiEndpoint,
      references: runningRecord.references,
      generatedAssets,
      attempts: result.data.attempts,
      placement: getGenerationPlacementSummary({
        isCanvasGeneration: Boolean(isCanvasGeneration),
        instructionMode: resolvedInstructionMode,
        projectName: recordProjectNameSnapshot
      }),
      canvasContextSummary: runningRecord.canvasContextSummary
    });

    updateAiGenerationRecord(recordId, {
      status: "success",
      projectId: recordProjectId,
      projectNameSnapshot: recordProjectNameSnapshot,
      canvasDocumentId: recordCanvasDocumentId,
      results: resultSnapshots,
      resultAssetIds: generatedAssets.map((asset) => asset.id),
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      progress: {
        phase: "completed",
        estimatedDurationMs,
        previewKind: "final",
        previewUrl: generatedAssets[0]?.url,
        lastEventAt: new Date().toISOString()
      },
      action: resolvedAction,
      apiEndpoint: result.data.apiEndpoint,
      generationAttempts: result.data.attempts,
      resultSummary
    });
    setComposerResetKey((currentKey) => currentKey + 1);
    setGenerationDraft(null);
    startTransition(() => {
      setActiveRoute("canvas");
    });
    return true;
  }

  async function handleRunCanvasAiAction(request: {
    action: CanvasAiActionKind;
    nodeId: string;
    assetId: string;
    scale?: 2 | 4;
    upscaleTarget?: CanvasUpscaleRequest;
    expand?: CanvasImageExpandRequest;
    mask?: CanvasAiMaskPayload;
    maskPreviewUrl?: string;
    prompt?: string;
    onAccepted?: () => void;
  }): Promise<boolean> {
    const currentDocument = latestCanvasDocumentRef.current;
    const provider = selectedProvider;
    if (!currentDocument || activeRoute !== "canvas") {
      setGenerationMessage("请选择一张图片后再使用。");
      return false;
    }

    const sourceNode = currentDocument.nodes.find(
      (node): node is CanvasImageNode =>
        node.id === request.nodeId && isCanvasImageNode(node)
    );
    const sourceAsset = currentDocument.assets.find(
      (asset) => asset.id === request.assetId
    );
    if (!sourceNode || !sourceAsset) {
      setGenerationMessage("请选择一张图片后再使用。");
      return false;
    }

    if (!provider) {
      setGenerationMessage("请先选择一个生成模型。");
      return false;
    }

    if (!provider.enabled) {
      setGenerationMessage("该模型已禁用，请在设置中启用。");
      return false;
    }

    if (provider.keyStatus !== "valid") {
      setSelectedProviderId(provider.id);
      setKeyDialogError("");
      setKeyDialogIntent({
        type: "canvas-ai-action",
        providerId: provider.id,
        pendingRequest: request
      });
      return false;
    }

    if (request.action === "erase" && !request.mask) {
      setGenerationMessage("请先涂抹要清除的区域。");
      return false;
    }

    if (request.action === "expand" && !request.expand) {
      setGenerationMessage("请先设置图片扩展范围。");
      return false;
    }

    if (!canAttemptCanvasAiAction(provider, request.action)) {
      if (request.action === "erase") {
        setGenerationMessage("当前模型不支持 AI 橡皮擦。");
      } else if (request.action === "expand") {
        setGenerationMessage("当前模型不支持图片扩展。");
      } else {
        setGenerationMessage(CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE);
      }
      return false;
    }

    const now = new Date().toISOString();
    const recordId = createId("ai-record");
    const clientTaskId = createId("generation-task");
    const actionLabel = getCanvasAiActionHistoryLabel(
      request.action,
      request.upscaleTarget,
      request.expand
    );
    const estimatedDurationMs = estimateGenerationDurationMs({
      records: aiGenerationRecords,
      providerId: provider.id,
      modelId: provider.defaultModel,
      action: request.action,
      hasReferences: true
    });
    const canvasPreview = createCanvasAiActionGenerationPreview({
      recordId,
      clientTaskId,
      document: currentDocument,
      providerId: provider.id,
      modelId: provider.defaultModel,
      action: request.action,
      actionLabel,
      sourceNode,
      sourceAsset,
      previewUrl: request.maskPreviewUrl ?? sourceAsset.url,
      prompt: request.prompt?.trim() || actionLabel,
      createdAt: now,
      estimatedDurationMs
    });
    upsertAiGenerationRecord({
      id: recordId,
      source: "canvas",
      projectId: currentDocument.projectId,
      projectNameSnapshot: currentDocument.name,
      canvasDocumentId: currentDocument.id,
      providerId: provider.id,
      modelId: provider.defaultModel,
      action: request.action,
      sourceNodeId: sourceNode.id,
      sourceAssetId: sourceAsset.id,
      maskPreviewUrl: request.maskPreviewUrl,
      prompt: request.prompt?.trim() || actionLabel,
      thinkingEnabled: false,
      status: "running",
      startedAt: now,
      estimatedDurationMs,
      progress: {
        phase: "generating",
        estimatedDurationMs,
        previewKind: "reference-blur",
        previewUrl: request.maskPreviewUrl ?? sourceAsset.url,
        lastEventAt: now
      },
      references: [toCanvasAssetReferenceSnapshot(sourceAsset, sourceNode.id)],
      results: [],
      resultAssetIds: [],
      createdAt: now,
      updatedAt: now,
      aiGenerated: true
    });
    upsertCanvasGenerationPreview(canvasPreview);

    setCanvasAiActionState({
      status: "running",
      action: request.action,
      nodeId: request.nodeId,
      startedAt: now
    });
    setIsSubmittingGeneration(true);
    setActiveGenerationTaskState({
      recordId,
      clientTaskId,
      kind: "canvas-ai-action",
      startedAt: now
    });
    setGenerationMessage("");
    request.onAccepted?.();
    const result = await runCanvasImageAction({
      clientTaskId,
      projectId: currentDocument.projectId,
      canvasDocumentId: currentDocument.id,
      providerId: provider.id,
      modelId: provider.defaultModel,
      action: request.action,
      sourceAssetId: sourceAsset.id,
      sourceImagePathOrUrl: getSourceImagePathOrUrl(sourceAsset),
      sourceWidth: sourceAsset.width,
      sourceHeight: sourceAsset.height,
      scale: request.scale ?? 2,
      upscaleTarget: request.upscaleTarget?.target,
      targetLongEdge: request.upscaleTarget?.targetLongEdge,
      targetWidth: request.upscaleTarget?.targetWidth,
      targetHeight: request.upscaleTarget?.targetHeight,
      expand: request.expand,
      mask: request.mask
    });
    if (activeGenerationTaskRef.current?.clientTaskId === clientTaskId) {
      setIsSubmittingGeneration(false);
      clearActiveGenerationTask(clientTaskId);
      setCanvasAiActionState({ status: "idle" });
    }

    if (
      isGenerationTaskCancelled(clientTaskId) ||
      (!result.ok && result.error.code === "GENERATION_CANCELLED")
    ) {
      setCanvasAiActionState({ status: "idle" });
      markCanvasGenerationPreviewCancelled(recordId);
      markGenerationRecordCancelled(recordId);
      return true;
    }

    if (!result.ok) {
      const errorMessage = getGenerationFailureMessage(
        result.error.code,
        result.error.message
      );
      markCanvasGenerationPreviewFailed(recordId, errorMessage);
      updateAiGenerationRecord(recordId, {
        status: "failed",
        errorCode: result.error.code,
        errorMessage,
        completedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        progress: {
          phase: "failed",
          estimatedDurationMs,
          previewKind: "skeleton",
          lastEventAt: new Date().toISOString()
        },
        results: [],
        resultAssetIds: []
      });
      return true;
    }

    const processedAsset = normalizeGeneratedAssetUrl(result.data.asset);
    const latestDocument = latestCanvasDocumentRef.current;
    if (
      !latestDocument ||
      latestDocument.id !== currentDocument.id ||
      latestDocument.projectId !== currentDocument.projectId
    ) {
      markCanvasGenerationPreviewSuccess({
        recordId,
        previewUrl: processedAsset.url
      });
      updateAiGenerationRecord(recordId, {
        status: "success",
        results: [toAiGenerationResultSnapshot(processedAsset)],
        resultAssetIds: [processedAsset.id],
        resultSummary: createCanvasActionResultSummary({
          actionLabel,
          sourceAsset,
          processedAsset,
          writtenToCanvas: false,
          note: "当前画布已切换，结果已生成但未自动写入画布。"
        }),
        completedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        progress: {
          phase: "completed",
          estimatedDurationMs,
          previewKind: "final",
          previewUrl: processedAsset.url,
          lastEventAt: new Date().toISOString()
        }
      });
      return true;
    }

    const latestTargetNode = latestDocument.nodes.find(
      (node): node is CanvasImageNode =>
        node.id === request.nodeId && isCanvasImageNode(node)
    );
    if (!latestTargetNode) {
      markCanvasGenerationPreviewSuccess({
        recordId,
        previewUrl: processedAsset.url
      });
      updateAiGenerationRecord(recordId, {
        status: "success",
        results: [toAiGenerationResultSnapshot(processedAsset)],
        resultAssetIds: [processedAsset.id],
        resultSummary: createCanvasActionResultSummary({
          actionLabel,
          sourceAsset,
          processedAsset,
          writtenToCanvas: false,
          note: "目标图片已不存在，结果已生成但未自动写入画布。"
        }),
        completedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        progress: {
          phase: "completed",
          estimatedDurationMs,
          previewKind: "final",
          previewUrl: processedAsset.url,
          lastEventAt: new Date().toISOString()
        }
      });
      return true;
    }

    const resultNodeId = `node-${processedAsset.id}`;
    handleCanvasDocumentChange(
      (document) => {
        const targetNode =
          document.nodes.find(
            (node): node is CanvasImageNode =>
              node.id === request.nodeId && isCanvasImageNode(node)
          ) ?? latestTargetNode;
        const resultNode = createCanvasImageNodeForProcessedAsset({
          node: targetNode,
          sourceAsset,
          processedAsset,
          action: request.action,
          expand: request.expand
        });

        return {
          ...document,
          assets: upsertGeneratedAssets(document.assets, [processedAsset]),
          nodes: [
            ...document.nodes.filter((node) => node.id !== resultNode.id),
            resultNode
          ],
          selectedNodeId: resultNode.id,
          selectedNodeIds: [resultNode.id],
          updatedAt: new Date().toISOString()
        };
      },
      {
        history: "record",
        historyLabel: actionLabel,
        autosave: "schedule"
      }
    );
    commitProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === currentDocument.projectId
          ? appendGeneratedImagesToProject(
              project,
              [processedAsset],
              `canvas-ai-${Date.now()}`,
              new Date().toISOString()
            )
          : project
      )
    );
    updateAiGenerationRecord(recordId, {
      status: "success",
      results: [toAiGenerationResultSnapshot(processedAsset, resultNodeId)],
      resultAssetIds: [processedAsset.id],
      resultSummary: createCanvasActionResultSummary({
        actionLabel,
        sourceAsset,
        processedAsset,
        writtenToCanvas: true
      }),
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      progress: {
        phase: "completed",
        estimatedDurationMs,
        previewKind: "final",
        previewUrl: processedAsset.url,
        lastEventAt: new Date().toISOString()
      }
    });
    markCanvasGenerationPreviewSuccess({
      recordId,
      previewUrl: processedAsset.url,
      resultNodeId
    });
    return true;
  }

  function upsertAiGenerationRecord(record: AiGenerationRecord) {
    setAiGenerationRecords((currentRecords) =>
      [record, ...currentRecords.filter((item) => item.id !== record.id)].slice(
        0,
        1000
      )
    );
  }

  function updateAiGenerationRecord(
    recordId: string,
    patch: Partial<AiGenerationRecord>
  ) {
    setAiGenerationRecords((currentRecords) =>
      currentRecords.map((record) =>
        record.id === recordId ? { ...record, ...patch } : record
      )
    );
  }

  function getCanvasGenerationPreview(recordId: string) {
    return latestCanvasGenerationPreviewsRef.current.find(
      (preview) => preview.recordId === recordId
    );
  }

  function upsertCanvasGenerationPreview(preview: CanvasGenerationPreview) {
    setCanvasGenerationPreviews((currentPreviews) => [
      preview,
      ...currentPreviews.filter((item) => item.recordId !== preview.recordId)
    ]);
  }

  function removeCanvasGenerationPreview(recordId: string) {
    setCanvasGenerationPreviews((currentPreviews) =>
      currentPreviews.filter((preview) => preview.recordId !== recordId)
    );
  }

  function markCanvasGenerationPreviewSuccess({
    recordId,
    previewUrl,
    resultNodeId
  }: {
    recordId: string;
    previewUrl?: string;
    resultNodeId?: string;
  }) {
    setCanvasGenerationPreviews((currentPreviews) =>
      currentPreviews.map((preview) =>
        preview.recordId === recordId
          ? {
              ...preview,
              status: "success",
              phase: "completed",
              resultNodeId,
              previewKind: "final",
              previewUrl: previewUrl ?? preview.previewUrl
            }
          : preview
      )
    );
    window.setTimeout(() => {
      removeCanvasGenerationPreview(recordId);
    }, 900);
  }

  function markCanvasGenerationPreviewFailed(
    recordId: string,
    errorMessage?: string
  ) {
    setCanvasGenerationPreviews((currentPreviews) =>
      currentPreviews.map((preview) =>
        preview.recordId === recordId
          ? {
              ...preview,
              status: "failed",
              phase: "failed",
              previewKind: "skeleton",
              previewUrl: undefined,
              errorMessage
            }
          : preview
      )
    );
    window.setTimeout(() => {
      removeCanvasGenerationPreview(recordId);
    }, 4000);
  }

  function markCanvasGenerationPreviewCancelled(recordId: string) {
    setCanvasGenerationPreviews((currentPreviews) =>
      currentPreviews.map((preview) =>
        preview.recordId === recordId
          ? { ...preview, status: "cancelled", phase: "failed" }
          : preview
      )
    );
    window.setTimeout(() => {
      removeCanvasGenerationPreview(recordId);
    }, 800);
  }

  function setActiveGenerationTaskState(task: ActiveGenerationTask | null) {
    activeGenerationTaskRef.current = task;
    setActiveGenerationTask(task);
  }

  function clearActiveGenerationTask(clientTaskId: string) {
    if (activeGenerationTaskRef.current?.clientTaskId !== clientTaskId) {
      return;
    }
    setActiveGenerationTaskState(null);
  }

  function isGenerationTaskCancelled(clientTaskId: string) {
    return cancelledTaskIdsRef.current.has(clientTaskId);
  }

  function markGenerationRecordCancelled(recordId: string) {
    const now = new Date().toISOString();
    setAiGenerationRecords((currentRecords) =>
      currentRecords.map((record) =>
        record.id === recordId
          ? {
              ...record,
              status: "cancelled",
              errorCode: "GENERATION_CANCELLED",
              errorMessage: "已停止生成。",
              completedAt: now,
              updatedAt: now,
              progress: {
                phase: "failed",
                estimatedDurationMs:
                  record.progress?.estimatedDurationMs ??
                  record.estimatedDurationMs,
                previewKind: record.progress?.previewKind ?? "skeleton",
                lastEventAt: now
              }
            }
          : record
      )
    );
  }

  async function handleStopGeneration() {
    const task = activeGenerationTaskRef.current;
    if (!task) {
      return;
    }

    cancelledTaskIdsRef.current.add(task.clientTaskId);
    setActiveGenerationTaskState(null);
    setIsSubmittingGeneration(false);
    setCanvasAiActionState({ status: "idle" });
    markCanvasGenerationPreviewCancelled(task.recordId);
    markGenerationRecordCancelled(task.recordId);

    try {
      await cancelGenerationTask({ clientTaskId: task.clientTaskId });
    } catch {
      // The UI cancellation is authoritative; a late backend result is ignored.
    }
  }

  function handleFolderSelect(folderId: string) {
    setDuplicateScanAssetIds(null);
    setActiveFolderId(folderId);
    setActiveRoute("inspiration");
  }

  function handleDropInspirationAssetToFolder(assetId: string, folderId: string) {
    const now = new Date().toISOString();
    let moved = false;
    let blocked = false;

    setAssets((currentAssets) =>
      currentAssets.map((asset) => {
        if (asset.id !== assetId) {
          return asset;
        }

        if (asset.status === "trashed" || asset.deletedAt) {
          blocked = true;
          return asset;
        }

        if (asset.folderId === folderId) {
          return asset;
        }

        moved = true;
        return {
          ...asset,
          folderId,
          updatedAt: now
        };
      })
    );

    setDraggingInspirationAssetId(null);
    if (blocked) {
      setToastMessage("回收站里的素材不能移动文件夹。");
      return;
    }

    if (!moved) {
      setToastMessage("素材已在当前文件夹");
      return;
    }

    setToastMessage(`已移动到「${getFolderDisplayName(folders, folderId)}」`);
    void updateInspirationAsset({
      assetId,
      patch: { folderId, updatedAt: now }
    }).then((result) => {
      if (!result.ok) {
        setToastMessage("移动已在本地完成，桌面同步暂不可用。");
      }
    });
  }

  async function handleRestoreCollectedAsset(assetId: string) {
    const targetAsset = assets.find((asset) => asset.id === assetId);
    if (!targetAsset) {
      return;
    }

    const fallbackFolderId = "all";
    const previousFolderId = targetAsset.previousFolderId;
    const previousFolderExists =
      typeof previousFolderId === "string" &&
      folders.some((folder) => folder.id === previousFolderId);
    const restoredFolderId = previousFolderExists
      ? previousFolderId
      : fallbackFolderId;
    const result = await restoreCollectedAsset({ assetId });
    if (!result.ok) {
      setToastMessage("恢复失败，请稍后重试");
      return;
    }

    setAssets((currentAssets) =>
      currentAssets.map((asset) =>
        asset.id === assetId
          ? {
              ...asset,
              status: "active",
              folderId: restoredFolderId,
              previousFolderId: null,
              deletedAt: undefined,
              updatedAt: new Date().toISOString()
            }
          : asset
      )
    );
    setToastMessage(`已恢复到 ${getFolderDisplayName(folders, restoredFolderId)}`);
  }

  function handleCanvasDocumentChange(
    updater: CanvasDocumentUpdater,
    options: CanvasDocumentChangeOptions = {}
  ) {
    const currentDocument = latestCanvasDocumentRef.current;
    if (!currentDocument) {
      return;
    }

    const nextDocument =
      typeof updater === "function" ? updater(currentDocument) : updater;
    const normalizedDocument = {
      ...nextDocument,
      updatedAt: nextDocument.updatedAt ?? new Date().toISOString()
    };

    const isTransientChange =
      options.history === "skip" && options.autosave === "skip";
    if (isTransientChange) {
      latestCanvasDocumentRef.current = normalizedDocument;
      setCanvasDocument(normalizedDocument);
      return;
    }

    const currentHistory = latestCanvasHistoryRef.current;
    const nextHistory =
      options.history === "skip"
        ? currentHistory
        : reduceCanvasHistoryAfterChange({
            history: currentHistory,
            before: options.historyBefore ?? currentDocument,
            after: normalizedDocument,
            label: options.historyLabel ?? "编辑画布"
          });

    commitCanvasSession(normalizedDocument, nextHistory, options.autosave);
  }

  function handleCanvasPaste(event: ClipboardEvent) {
    if (
      latestActiveRouteRef.current !== "canvas" ||
      isEditablePasteTarget(event.target) ||
      !latestCanvasDocumentRef.current
    ) {
      return;
    }

    const payload = extractCanvasClipboardPayload(event.clipboardData);
    if (payload.kind === "empty") {
      event.preventDefault();
      if (pasteInternalCanvasClipboardToCanvas()) {
        return;
      }
      void pasteSystemClipboardToCanvas(null).then((didPaste) => {
        if (!didPaste) {
          setToastMessage("剪贴板里没有可粘贴到画布的内容。");
        }
      });
      return;
    }

    event.preventDefault();
    if (payload.kind === "text") {
      pasteClipboardTextToCanvas(payload.text, payload.truncated);
      return;
    }

    void pasteClipboardMediaToCanvas(payload.files);
  }

  function pasteInternalCanvasClipboardToCanvas() {
    const currentDocument = latestCanvasDocumentRef.current;
    const payload = loadCanvasClipboardPayload();
    if (!currentDocument || !payload) {
      return false;
    }

    const result = pasteCanvasClipboardPayload({
      document: currentDocument,
      payload,
      insertionPoint: getVisibleCanvasInsertionPoint(currentDocument)
    });
    handleCanvasDocumentChange(result.document, {
      history: "record",
      historyLabel: "粘贴图片",
      autosave: "schedule"
    });
    setToastMessage("已粘贴图片。");
    return true;
  }

  function pasteClipboardTextToCanvas(
    text: string,
    truncated: boolean,
    insertionPoint: { x: number; y: number } | null = null
  ) {
    const currentDocument = latestCanvasDocumentRef.current;
    if (!currentDocument) {
      return false;
    }

    const now = new Date().toISOString();
    const textInsertionPoint =
      insertionPoint ?? getVisibleCanvasInsertionPoint(currentDocument);
    const node = createCanvasTextNodeFromClipboard({
      text,
      x: textInsertionPoint.x,
      y: textInsertionPoint.y
    });

    handleCanvasDocumentChange(
      {
        ...currentDocument,
        nodes: [...currentDocument.nodes, node],
        selectedNodeId: node.id,
        updatedAt: now
      },
      {
        history: "record",
        historyLabel: "粘贴文案",
        autosave: "schedule"
      }
    );
    setToastMessage(
      truncated
        ? "已从剪贴板粘贴前 4000 个字符到画布。"
        : "已从剪贴板粘贴文本到画布。"
    );
    return true;
  }

  async function pasteClipboardMediaToCanvas(
    files: File[],
    insertionPoint: { x: number; y: number } | null = null
  ) {
    const currentDocument = latestCanvasDocumentRef.current;
    if (!currentDocument) {
      return false;
    }

    const importableFiles = files
      .filter((file) => isClipboardMediaFile(file) && isSupportedLocalDropFile(file))
      .slice(0, CLIPBOARD_MEDIA_IMPORT_MAX_ASSETS);

    if (importableFiles.length === 0) {
      setToastMessage("图片或视频过大，无法粘贴。");
      return false;
    }

    try {
      setToastMessage("正在粘贴剪贴板里的图片和视频。");
      const fileContents = await Promise.all(
        importableFiles.map(async (file, index) => ({
          fileName: getClipboardFileName(file, index),
          mimeType: file.type || undefined,
          dataBase64: await readFileAsBase64(file),
          sourceType: "clipboard" as const
        }))
      );
      const result = await withCommandTimeout(
        importLocalMediaFileContents({
          files: fileContents,
          maxAssets: CLIPBOARD_MEDIA_IMPORT_MAX_ASSETS
        }),
        CLIPBOARD_MEDIA_IMPORT_TIMEOUT_MS,
        "剪贴板粘贴耗时过长，请重新粘贴。"
      );

      if (!result.ok) {
        setToastMessage(result.error.message);
        return false;
      }

      const importedAssets = normalizeImportedAssetsForInsert(result.data.assets);
      if (importedAssets.length === 0) {
        setToastMessage("暂不支持该剪贴板内容。");
        return false;
      }

      startTransition(() => {
        setAssets((currentAssets) =>
          sortAssetsNewestFirst([...importedAssets, ...currentAssets])
        );
        setManagedTags((currentTags) =>
          mergeManagedTagsFromAssets(currentTags, importedAssets)
        );
      });

      const now = new Date().toISOString();
      const canvasAssets = importedAssets.map((asset) =>
        createCanvasAssetFromInspirationAsset(asset, now, "clipboard")
      );
      const nextDocument = appendClipboardAssetsToCanvasDocument(
        latestCanvasDocumentRef.current ?? currentDocument,
        canvasAssets,
        now,
        insertionPoint
      );
      const historyLabel = getClipboardMediaHistoryLabel(canvasAssets);

      handleCanvasDocumentChange(nextDocument, {
        history: "record",
        historyLabel,
        autosave: "schedule"
      });
      setToastMessage(getClipboardMediaToastMessage(canvasAssets));
      return true;
    } catch (error) {
      setToastMessage(
        error instanceof Error ? error.message : "剪贴板粘贴失败，请重新试一次。"
      );
      return false;
    }
  }

  async function handlePasteSystemClipboardMediaToCanvas(
    files: File[],
    insertionPoint: { x: number; y: number } | null
  ) {
    return pasteClipboardMediaToCanvas(files, insertionPoint);
  }

  function handlePasteSystemClipboardTextToCanvas(
    text: string,
    truncated: boolean,
    insertionPoint: { x: number; y: number } | null
  ) {
    return pasteClipboardTextToCanvas(text, truncated, insertionPoint);
  }

  async function pasteSystemClipboardToCanvas(
    insertionPoint: { x: number; y: number } | null
  ) {
    const files = await readSystemClipboardMediaFiles();
    if (files.length > 0) {
      const didPasteMedia = await pasteClipboardMediaToCanvas(files, insertionPoint);
      if (didPasteMedia) {
        return true;
      }
      return true;
    }

    const textPayload = await readSystemClipboardText();
    if (textPayload.text) {
      return pasteClipboardTextToCanvas(
        textPayload.text,
        textPayload.truncated,
        insertionPoint
      );
    }

    return false;
  }

  useEffect(() => {
    pasteToCanvasRef.current = handleCanvasPaste;
  });

  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      pasteToCanvasRef.current(event);
    }

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  function handleRenameProject(projectId: string, nextName: string) {
    const normalizedName = nextName.trim().slice(0, 60);
    if (!normalizedName) {
      setProjectRenameErrorMessage("项目名称不能为空。");
      return;
    }

    const updatedAt = new Date().toISOString();
    setProjectRenameErrorMessage("");
    if (latestCanvasDocumentRef.current?.projectId === projectId) {
      handleCanvasDocumentChange(
        (currentDocument) => ({
          ...currentDocument,
          name: normalizedName,
          updatedAt
        }),
        { history: "record", historyLabel: "重命名项目" }
      );
      return;
    }

    commitProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? { ...project, name: normalizedName, updatedAt }
          : project
      )
    );
  }

  function handleSubmitProjectRename(projectId: string, nextName: string) {
    const normalizedName = nextName.trim().slice(0, 60);
    if (!normalizedName) {
      setProjectRenameErrorMessage("项目名称不能为空。");
      return;
    }

    handleRenameProject(projectId, normalizedName);
    setProjectRenameTargetId(null);
  }

  function handleOpenProjectRenameDialog(projectId: string) {
    setProjectRenameErrorMessage("");
    setProjectRenameTargetId(projectId);
  }

  function handleDeleteProject(projectId: string) {
    const project = latestProjectsRef.current.find(
      (item) => item.id === projectId && !item.deletedAt
    );
    if (!project) {
      return;
    }

    setProjectDeleteTargetId(projectId);
  }

  function handleConfirmDeleteProject(projectId: string) {
    const project = latestProjectsRef.current.find((item) => item.id === projectId);
    if (!project || project.deletedAt) {
      setProjectDeleteTargetId(null);
      return;
    }

    if (projectRenameTargetId === projectId) {
      setProjectRenameTargetId(null);
      setProjectRenameErrorMessage("");
    }
    setProjectDeleteTargetId(null);

    const deletedAt = new Date().toISOString();
    const nextProjects = latestProjectsRef.current.map((item) =>
      item.id === projectId
        ? {
            ...item,
            deletedAt,
            updatedAt: deletedAt
          }
        : item
    );
    commitProjects(nextProjects);

    if (lastOpenProjectId === projectId) {
      const nextProjectId = nextProjects.find((item) => !item.deletedAt)?.id ?? null;
      setLastOpenProjectId(nextProjectId);
      if (nextProjectId) {
        saveLastOpenProjectId(nextProjectId);
      } else {
        clearLastOpenProjectId();
      }
    }

    if (latestCanvasDocumentRef.current?.projectId === projectId) {
      latestCanvasDocumentRef.current = null;
      setCanvasDocument(null);
      resetCanvasHistory();
      setActiveRoute("project-trash");
    }

    setToastMessage("已移入项目回收站");
  }

  function handleRestoreProject(projectId: string) {
    const restoredAt = new Date().toISOString();
    commitProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? {
              ...project,
              deletedAt: undefined,
              updatedAt: restoredAt
            }
          : project
      )
    );
    setToastMessage("项目已恢复");
  }

  function handlePermanentlyDeleteProject(projectId: string) {
    const project = latestProjectsRef.current.find((item) => item.id === projectId);
    if (!project?.deletedAt) {
      return;
    }

    if (!window.confirm(`永久删除「${project.name}」吗？此操作不可恢复。`)) {
      return;
    }

    const nextProjects = latestProjectsRef.current.filter(
      (item) => item.id !== projectId
    );
    commitProjects(nextProjects);

    if (lastOpenProjectId === projectId) {
      const nextProjectId =
        nextProjects.find((item) => !item.deletedAt)?.id ?? null;
      setLastOpenProjectId(nextProjectId);
      if (nextProjectId) {
        saveLastOpenProjectId(nextProjectId);
      } else {
        clearLastOpenProjectId();
      }
    }

    setToastMessage("项目已永久删除");
  }

  function handleCreateFolder(name: string) {
    if (!name.trim()) {
      setFolderErrorMessage("文件夹名称不能为空。");
      return;
    }

    const exists = folders.some((folder) => folder.name === name.trim());
    if (exists) {
      setFolderErrorMessage("同级文件夹已存在。");
      return;
    }

    const now = new Date().toISOString();
    const id = `folder-${Date.now()}`;
    setFolders((current) => [
      ...current,
      {
        id,
        name: name.trim(),
        system: false,
        createdAt: now,
        updatedAt: now
      }
    ]);
    setActiveFolderId(id);
    setActiveRoute("inspiration");
    setFolderErrorMessage("");
    setFolderDialogOpen(false);
  }

  async function handleImportLocalFolder() {
    if (localImportStatus !== "idle") {
      setToastMessage("本地导入正在进行，请稍候。");
      return;
    }

    setLocalImportStatus("picking");
    try {
      const picked = await withCommandTimeout(
        pickLocalMediaFolder(),
        LOCAL_FOLDER_PICK_TIMEOUT_MS,
        "选择文件夹耗时过长，已恢复界面，请重新点击导入文件夹。"
      );
      if (!picked.ok) {
        setToastMessage(picked.error.message);
        return;
      }

      if (!picked.data) {
        setToastMessage("已取消导入。");
        return;
      }

      setLocalImportStatus("importing");
      setToastMessage("正在导入本地图片和视频。");

      const result = await importLocalMediaFolder({
        rootPath: picked.data,
        maxAssets: LOCAL_FOLDER_IMPORT_MAX_ASSETS,
        maxScannedFiles: LOCAL_FOLDER_IMPORT_MAX_SCANNED_FILES
      });
      applyLocalImportResultRef.current(result, "folder");
    } finally {
      setLocalImportStatus("idle");
    }
  }

  async function handleImportDroppedLocalFiles(input: LocalFileDropImportInput) {
    if (isEmptyLocalFileDropImportInput(input)) {
      setLocalFileDropStatus("idle");
      return;
    }

    if (localImportStatus !== "idle") {
      setToastMessage("本地导入正在进行，请稍候。");
      setLocalFileDropStatus("idle");
      return;
    }

    try {
      setToastMessage("正在导入拖入的图片和视频。");
      const result =
        input.kind === "paths"
          ? await withCommandTimeout(
              importLocalMediaFiles({
                paths: input.paths,
                maxAssets: LOCAL_FILE_DROP_IMPORT_MAX_ASSETS
              }),
              LOCAL_FILE_DROP_IMPORT_TIMEOUT_MS,
              "拖拽导入耗时过长，已恢复界面，请重新拖入素材。"
            )
          : await importDroppedFileContentsRef.current(input.files);
      applyLocalImportResultRef.current(result, "drop");
    } catch (error) {
      setToastMessage(
        error instanceof Error
          ? error.message
          : "拖拽导入失败，请重新拖入图片或视频。"
      );
    } finally {
      setLocalFileDropStatus("idle");
    }
  }

  function handleNativeLocalFileDrop(
    payload:
      | { type: "enter"; paths: string[] }
      | { type: "over" }
      | { type: "drop"; paths: string[] }
      | { type: "leave" }
  ) {
    if (payload.type === "enter" || payload.type === "over") {
      setLocalFileDropStatus((currentStatus) =>
        currentStatus === "importing" ? currentStatus : "hovering"
      );
      return;
    }

    if (payload.type === "leave") {
      setLocalFileDropStatus((currentStatus) =>
        currentStatus === "importing" ? currentStatus : "idle"
      );
      return;
    }

    queueDroppedLocalFilesRef.current({ kind: "paths", paths: payload.paths ?? [] });
  }

  function queueDroppedLocalFiles(input: LocalFileDropImportInput) {
    const signature = getLocalFileDropSignature(input);
    const now = Date.now();
    if (
      signature &&
      signature === lastLocalFileDropSignatureRef.current &&
      now - lastLocalFileDropAtRef.current < 1200
    ) {
      return;
    }

    lastLocalFileDropSignatureRef.current = signature;
    lastLocalFileDropAtRef.current = now;
    if (input.kind === "paths") {
      lastPathBasedLocalFileDropAtRef.current = now;
    }
    setLocalFileDropStatus("importing");
    importDroppedLocalFilesRef.current(input);
  }

  async function importDroppedFileContents(
    files: File[]
  ): Promise<CommandResult<ImportLocalMediaFolderResponse>> {
    const importableFiles = files
      .filter(isSupportedLocalDropFile)
      .slice(0, LOCAL_FILE_DROP_IMPORT_MAX_ASSETS);

    if (importableFiles.length === 0) {
      return {
        ok: true,
        data: {
          assets: [],
          skippedCount: files.length,
          scannedCount: files.length,
          partial: false
        }
      };
    }

    const fileContents = await Promise.all(
      importableFiles.map(async (file) => ({
        fileName: file.name || "拖入素材",
        mimeType: file.type || undefined,
        dataBase64: await readFileAsBase64(file)
      }))
    );

    return withCommandTimeout(
      importLocalMediaFileContents({
        files: fileContents,
        maxAssets: LOCAL_FILE_DROP_IMPORT_MAX_ASSETS
      }),
      LOCAL_FILE_DROP_IMPORT_TIMEOUT_MS,
      "拖拽导入耗时过长，已恢复界面，请重新拖入素材。"
    );
  }

  function applyLocalImportResult(
    result: Awaited<ReturnType<typeof importLocalMediaFolder>>,
    source: "folder" | "drop"
  ) {
    if (!result.ok) {
      setToastMessage(result.error.message);
      return;
    }

    const importedAssets = normalizeImportedAssetsForInsert(result.data.assets);
    const existingKeys = new Set(
      latestAssetsRef.current
        .map(getLocalImportedAssetKey)
        .filter((key): key is string => Boolean(key))
    );
    const uniqueAssets: InspirationAsset[] = [];

    for (const asset of importedAssets) {
      const key = getLocalImportedAssetKey(asset);
      if (key && existingKeys.has(key)) {
        continue;
      }

      if (key) {
        existingKeys.add(key);
      }
      uniqueAssets.push(asset);
    }

    if (uniqueAssets.length > 0) {
      startTransition(() => {
        setAssets((currentAssets) => sortAssetsNewestFirst([
          ...uniqueAssets,
          ...currentAssets
        ]));
        setManagedTags((currentTags) =>
          mergeManagedTagsFromAssets(currentTags, uniqueAssets)
        );
      });
    }

    setDuplicateScanAssetIds(null);
    setActiveFolderId("all");
    setHomeScreen("inspiration");
    setActiveRoute("inspiration");
    if (inspirationScrollRef.current) {
      inspirationScrollRef.current.scrollTo({ top: 0 });
    }

    if (uniqueAssets.length === 0) {
      const scannedText =
        result.data.scannedCount > 0 ? `，已扫描 ${result.data.scannedCount} 个文件` : "";
      setToastMessage(`没有导入新的图片或视频素材${scannedText}。`);
      return;
    }

    const skippedText =
      result.data.skippedCount > 0 ? `，已忽略 ${result.data.skippedCount} 个文件` : "";
    const partialText = result.data.partial
      ? source === "drop"
        ? "，已先导入部分拖入素材"
        : "，目录较大已先导入部分素材"
      : "";
    setToastMessage(`已导入 ${uniqueAssets.length} 个素材${skippedText}${partialText}`);
  }

  useEffect(() => {
    importDroppedLocalFilesRef.current = (input: LocalFileDropImportInput) => {
      void handleImportDroppedLocalFiles(input);
    };
    importDroppedFileContentsRef.current = importDroppedFileContents;
    applyLocalImportResultRef.current = applyLocalImportResult;
    handleNativeLocalFileDropRef.current = handleNativeLocalFileDrop;
    queueDroppedLocalFilesRef.current = queueDroppedLocalFiles;
  });

  function handleScanDuplicateAssets() {
    const duplicateIds = findDuplicateInspirationAssetIds(latestAssetsRef.current);
    setDuplicateScanAssetIds(duplicateIds);
    setActiveFolderId("all");
    setActiveRoute("inspiration");
    setToastMessage(
      duplicateIds.size > 0
        ? `发现 ${duplicateIds.size} 个疑似重复素材`
        : "未发现重复素材"
    );
  }

  function handleImportDocumentClick() {
    setToastMessage("导入文档将在后续版本开放。");
  }

  async function handleDownloadBrowserExtension() {
    if (browserPluginExporting) {
      return;
    }

    setBrowserPluginExporting(true);
    setBrowserPluginErrorMessage("");
    setToastMessage("正在准备浏览器采集插件...");
    const result = await exportBrowserCaptureExtension();
    setBrowserPluginExporting(false);

    if (!result.ok) {
      setBrowserPluginErrorMessage(result.error.message);
      setBrowserPluginGuideOpen(true);
      setToastMessage("插件下载失败，请稍后重试。");
      return;
    }

    const savedPath = result.data.path ?? "";
    setBrowserPluginSavedPath(savedPath);
    setBrowserPluginGuideOpen(true);
    setToastMessage("插件已保存到 Downloads。");
  }

  async function handleOpenBrowserExtensionDownloadLocation() {
    if (!browserPluginSavedPath) {
      return;
    }

    const result = await openPath({ path: browserPluginSavedPath });
    if (!result.ok) {
      setToastMessage(result.error.message);
    }
  }

  function handleCreateProject() {
    try {
      const now = new Date().toISOString();
      const projectId = createId("project");
      const canvasId = createId("canvas");
      const project = createBlankGeneratedProject({
        canvasId,
        now,
        projectId
      });
      const document = createBlankCanvasDocument({ project, now });
      const emptyHistory = createEmptyCanvasHistory();
      const projectWithCanvas = {
        ...project,
        canvasDocument: toProjectCanvasSnapshot(document, emptyHistory)
      };

      commitProjects((currentProjects) => [projectWithCanvas, ...currentProjects]);
      rememberLastOpenProject(project.id);
      latestCanvasDocumentRef.current = document;
      latestCanvasHistoryRef.current = emptyHistory;
      setCanvasDocument(document);
      setCanvasHistory(emptyHistory);
      setGenerationMessage("");
      setModelPickerOpen(false);
      setComposerResetKey((currentKey) => currentKey + 1);
      projectReturnTargetRef.current = getCurrentProjectOpenSource();
      startTransition(() => {
        setHomeScreen("generation");
        setActiveRoute("canvas");
      });
    } catch {
      setToastMessage("新建项目失败，请稍后重试");
    }
  }

  function getCurrentProjectOpenSource(): ProjectOpenSource {
    if (activeRoute === "new-project") {
      return { route: "new-project", homeScreen };
    }

    if (activeRoute === "all-projects") {
      return { route: "all-projects" };
    }

    if (activeRoute === "ai-generation-records") {
      return { route: "ai-generation-records" };
    }

    if (activeRoute === "inspiration") {
      return { route: "inspiration", activeFolderId };
    }

    if (activeRoute === "project-trash") {
      return { route: "project-trash" };
    }

    return { route: "new-project", homeScreen: "generation" };
  }

  function handleReturnFromCanvas() {
    flushProjectAutosave();
    const target = projectReturnTargetRef.current;

    if (target.route === "new-project") {
      setHomeScreen(target.homeScreen);
      setActiveRoute("new-project");
      return;
    }

    if (target.route === "inspiration") {
      setActiveFolderId(target.activeFolderId);
      setActiveRoute("inspiration");
      return;
    }

    setActiveRoute(target.route);
  }

  function handleOpenProject(projectId: string, source?: ProjectOpenSource) {
    void openProject(projectId, source);
  }

  async function openProject(projectId: string, source?: ProjectOpenSource) {
    const project = latestProjectsRef.current.find(
      (item) => item.id === projectId && !item.deletedAt
    );
    if (!project) {
      return;
    }

    flushProjectAutosave();
    projectReturnTargetRef.current = source ?? getCurrentProjectOpenSource();
    rememberLastOpenProject(projectId);
    const snapshot = await loadProjectCanvasSnapshot(project);
    const document = snapshot
      ? fromProjectCanvasSnapshot(snapshot, project)
      : createCanvasDocumentFromProject(project);
    const documentForSession = { ...document, selectedNodeId: null };
    const restoredHistory = restoreCanvasHistory(snapshot?.history);

    if (!snapshot) {
      commitProjects((currentProjects) =>
        currentProjects.map((item) =>
          item.id === project.id
            ? syncProjectFromCanvasDocument(
                item,
                documentForSession,
                restoredHistory
              )
            : item
        )
      );
    }

    lastCanvasHistorySignatureRef.current = "";
    latestCanvasDocumentRef.current = documentForSession;
    latestCanvasHistoryRef.current = restoredHistory;
    setCanvasDocument(documentForSession);
    setCanvasHistory(restoredHistory);
    setActiveRoute("canvas");
  }

  async function loadProjectCanvasSnapshot(
    project: GeneratedProject
  ): Promise<ProjectCanvasSnapshot | null> {
    if (project.canvasDocument) {
      return project.canvasDocument;
    }

    if (!isTauri()) {
      return null;
    }

    const result = await getProjectCanvas({ projectId: project.id });
    if (result.ok) {
      return result.data;
    }

    console.warn("[project-canvas] failed to load", result.error);
    return null;
  }

  function handleOpenProjectFromGenerationRecord(record: AiGenerationRecord) {
    if (!record.projectId) {
      setToastMessage("这条记录还没有来源项目。");
      return;
    }

    const project = latestProjectsRef.current.find(
      (item) => item.id === record.projectId
    );
    if (!project) {
      setToastMessage("来源项目已被永久删除。");
      return;
    }

    if (project.deletedAt) {
      setActiveRoute("project-trash");
      setToastMessage("来源项目在回收站，请先恢复后再打开。");
      return;
    }

    handleOpenProject(record.projectId, { route: "ai-generation-records" });
  }

  function handleLocateGenerationRecordResult(
    record: AiGenerationRecord,
    result: AiGenerationResultSnapshot | null
  ) {
    void locateGenerationRecordResult(record, result);
  }

  async function locateGenerationRecordResult(
    record: AiGenerationRecord,
    result: AiGenerationResultSnapshot | null
  ) {
    if (!record.projectId) {
      setToastMessage("这条记录还没有来源项目。");
      return;
    }

    const project = latestProjectsRef.current.find(
      (item) => item.id === record.projectId
    );
    if (!project || project.deletedAt) {
      handleOpenProjectFromGenerationRecord(record);
      return;
    }

    flushProjectAutosave();
    projectReturnTargetRef.current = { route: "ai-generation-records" };
    rememberLastOpenProject(record.projectId);
    const snapshot = await loadProjectCanvasSnapshot(project);
    const baseDocument = snapshot
      ? fromProjectCanvasSnapshot(snapshot, project)
      : createCanvasDocumentFromProject(project);
    const targetNodeId = result?.nodeId;
    const targetNode = targetNodeId
      ? baseDocument.nodes.find((node) => node.id === targetNodeId)
      : undefined;
    const documentForSession = targetNode
      ? {
          ...baseDocument,
          selectedNodeId: targetNode.id,
          viewport: createViewportForNode(targetNode)
        }
      : {
          ...baseDocument,
          selectedNodeId: null
        };
    const restoredHistory = restoreCanvasHistory(snapshot?.history);

    lastCanvasHistorySignatureRef.current = "";
    latestCanvasDocumentRef.current = documentForSession;
    latestCanvasHistoryRef.current = restoredHistory;
    setCanvasDocument(documentForSession);
    setCanvasHistory(restoredHistory);
    setActiveRoute("canvas");

    if (!targetNode) {
      setToastMessage("已打开项目，暂无画布定位信息。");
    }
  }

  function handleReuseGenerationRecordPrompt(record: AiGenerationRecord) {
    const attachments = record.references
      .filter((reference) => reference.assetId && reference.imageUrl)
      .map<ComposerAttachment>((reference) => ({
        id: reference.assetId ?? reference.id,
        name: reference.name ?? "参考图",
        previewUrl: reference.imageUrl
      }))
      .slice(0, 6);

    setGenerationDraft({
      id: createId("generation-draft"),
      prompt: record.prompt,
      attachmentIds: attachments.map((attachment) => attachment.id),
      attachments
    });
    setComposerResetKey((currentKey) => currentKey + 1);
    setGenerationMessage("");
    setHomeScreen("generation");
    setActiveRoute("new-project");
    setToastMessage("已将提示词和参考图带到新建项目。");
  }

  function handleCopyGenerationRecordPrompt(record: AiGenerationRecord) {
    void navigator.clipboard
      ?.writeText(record.prompt)
      .then(() => setToastMessage("提示词已复制"))
      .catch(() => setToastMessage("复制失败，请手动选择提示词复制。"));
  }

  function handleUseGenerationResultAsReference(
    record: AiGenerationRecord,
    result: AiGenerationResultSnapshot
  ) {
    const now = new Date().toISOString();
    const existingAsset = latestAssetsRef.current.find(
      (asset) => asset.id === result.assetId
    );
    const inspirationAsset =
      existingAsset ??
      createInspirationAssetFromGenerationResult({
        record,
        result,
        now
      });

    if (!existingAsset) {
      setAssets((currentAssets) => [inspirationAsset, ...currentAssets]);
      setManagedTags((currentTags) =>
        mergeManagedTagsFromAssets(currentTags, [inspirationAsset])
      );
    }

    setToastMessage("已加入灵感采集。");
  }

  function handleDeleteGenerationRecord(recordId: string) {
    setAiGenerationRecords((currentRecords) =>
      currentRecords.filter((record) => record.id !== recordId)
    );
    setToastMessage("已删除记录，项目和图片不受影响。");
  }

  function rememberLastOpenProject(projectId: string) {
    setLastOpenProjectId(projectId);
    saveLastOpenProjectId(projectId);
  }

  async function handleAddInspirationAssetToLastOpenProject(
    asset: InspirationAsset
  ) {
    const targetProjectId = lastOpenProjectId;
    if (!targetProjectId) {
      return {
        ok: false,
        message: "请先打开一个项目，再加入本次生成。"
      };
    }

    const targetProject = latestProjectsRef.current.find(
      (project) => project.id === targetProjectId && !project.deletedAt
    );
    if (!targetProject) {
      setLastOpenProjectId(null);
      clearLastOpenProjectId();
      return {
        ok: false,
        message: "最后打开的项目不存在，请重新打开一个项目。"
      };
    }

    const now = new Date().toISOString();
    const projectImage = createProjectImageFromInspirationAsset(asset, now);
    const targetCanvasSnapshot =
      latestCanvasDocumentRef.current?.projectId === targetProjectId
        ? null
        : await loadProjectCanvasSnapshot(targetProject);
    let nextCanvasDocumentForActiveProject: CanvasDocument | null = null;
    let nextCanvasHistoryForActiveProject: CanvasHistoryState | null = null;

    const nextProjects = latestProjectsRef.current.map((project) => {
      if (project.id !== targetProjectId) {
        return project;
      }

      const imageAlreadyExists = project.generatedImages.some(
        (image) => image.id === projectImage.id
      );
      const nextImages = imageAlreadyExists
        ? project.generatedImages
        : [projectImage, ...project.generatedImages];
      const projectWithImages = {
        ...project,
        generatedImages: nextImages
      };
      const baseDocument =
        latestCanvasDocumentRef.current?.projectId === project.id
          ? latestCanvasDocumentRef.current
          : targetCanvasSnapshot
            ? fromProjectCanvasSnapshot(targetCanvasSnapshot, projectWithImages)
            : createCanvasDocumentFromProject(projectWithImages);
      const nextCanvasDocument = appendInspirationAssetToCanvasDocument(
        baseDocument,
        asset,
        now
      );
      const baseHistory =
        latestCanvasDocumentRef.current?.projectId === project.id
          ? latestCanvasHistoryRef.current
          : restoreCanvasHistory(targetCanvasSnapshot?.history);
      const nextCanvasHistory = reduceCanvasHistoryAfterChange({
        history: baseHistory,
        before: baseDocument,
        after: nextCanvasDocument,
        label: "加入参考素材",
        updateSignature: latestCanvasDocumentRef.current?.projectId === project.id
      });

      if (latestCanvasDocumentRef.current?.projectId === project.id) {
        nextCanvasDocumentForActiveProject = nextCanvasDocument;
        nextCanvasHistoryForActiveProject = nextCanvasHistory;
      }

      return {
        ...project,
        generatedImages: nextImages,
        coverAssetIds: Array.from(
          new Set([projectImage.id, ...project.coverAssetIds])
        ).slice(0, 12),
        inspirationAssetIds: Array.from(
          new Set([asset.id, ...project.inspirationAssetIds])
        ),
        canvasDocument: toProjectCanvasSnapshot(nextCanvasDocument, nextCanvasHistory),
        updatedAt: now
      };
    });
    commitProjects(nextProjects);

    if (nextCanvasDocumentForActiveProject && nextCanvasHistoryForActiveProject) {
      latestCanvasDocumentRef.current = nextCanvasDocumentForActiveProject;
      latestCanvasHistoryRef.current = nextCanvasHistoryForActiveProject;
      setCanvasDocument(nextCanvasDocumentForActiveProject);
      setCanvasHistory(nextCanvasHistoryForActiveProject);
    }

    void addAssetToCurrentGeneration({ assetId: asset.id });

    const isCurrentProject =
      latestCanvasDocumentRef.current?.projectId === targetProject.id;
    return {
      ok: true,
      projectName: targetProject.name,
      message: isCurrentProject
        ? `已加入当前项目「${targetProject.name}」。`
        : `已加入「${targetProject.name}」，打开项目即可在画布中查看。`
    };
  }

  function commitProjects(
    updater:
      | GeneratedProject[]
      | ((currentProjects: GeneratedProject[]) => GeneratedProject[]),
    autosave: CanvasDocumentChangeOptions["autosave"] = "schedule"
  ) {
    setProjects((currentProjects) => {
      const nextProjects =
        typeof updater === "function" ? updater(currentProjects) : updater;
      latestProjectsRef.current = nextProjects;

      if (autosave !== "skip") {
        scheduleProjectAutosave(nextProjects);
      }

      return nextProjects;
    });
  }

  function scheduleProjectAutosave(projectsToSave: GeneratedProject[]) {
    pendingAutosaveProjectsRef.current = projectsToSave;
    setAutosaveStatus("saving");

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      const pendingProjects = pendingAutosaveProjectsRef.current;
      pendingAutosaveProjectsRef.current = null;
      if (!pendingProjects) {
        return;
      }

      void persistProjects(pendingProjects);
    }, 600);
  }

  function flushProjectAutosave() {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    const pendingProjects =
      pendingAutosaveProjectsRef.current ?? latestProjectsRef.current;
    pendingAutosaveProjectsRef.current = null;
    void persistProjects(pendingProjects);
  }

  function commitCanvasSession(
    nextDocument: CanvasDocument,
    nextHistory: CanvasHistoryState,
    autosave: CanvasDocumentChangeOptions["autosave"] = "schedule"
  ) {
    latestCanvasDocumentRef.current = nextDocument;
    latestCanvasHistoryRef.current = nextHistory;
    setCanvasDocument(nextDocument);
    setCanvasHistory(nextHistory);
    commitProjects(
      (currentProjects) =>
        currentProjects.map((project) =>
          project.id === nextDocument.projectId
            ? syncProjectFromCanvasDocument(project, nextDocument, nextHistory)
            : project
        ),
      autosave
    );
  }

  async function persistProjects(projectsToSave: GeneratedProject[]) {
    const autosaveSequence = autosaveSequenceRef.current + 1;
    autosaveSequenceRef.current = autosaveSequence;
    const runningInTauri = isTauri();
    const saved = saveStoredProjects(projectsToSave, {
      includeCanvasDocuments: !runningInTauri
    });
    let canvasSaved = true;
    if (runningInTauri) {
      const canvasSnapshotsByProjectId = new Map<string, ProjectCanvasSnapshot>();
      for (const project of projectsToSave) {
        if (project.canvasDocument) {
          canvasSnapshotsByProjectId.set(project.id, project.canvasDocument);
        }
      }

      const currentCanvasDocument = latestCanvasDocumentRef.current;
      if (currentCanvasDocument) {
        canvasSnapshotsByProjectId.set(
          currentCanvasDocument.projectId,
          toProjectCanvasSnapshot(
            currentCanvasDocument,
            latestCanvasHistoryRef.current
          )
        );
      }

      const results = await Promise.all(
        Array.from(canvasSnapshotsByProjectId, ([projectId, canvasDocument]) =>
          saveProjectCanvas({ projectId, canvasDocument })
        )
      );
      canvasSaved = results.every((result) => result.ok);
      for (const result of results) {
        if (!result.ok) {
          console.warn("[project-canvas] failed to save", result.error);
        }
      }
    }

    if (autosaveSequenceRef.current === autosaveSequence) {
      setAutosaveStatus(saved && canvasSaved ? "saved" : "error");
    }
  }

  function resetCanvasHistory() {
    const emptyHistory = createEmptyCanvasHistory();
    lastCanvasHistorySignatureRef.current = "";
    latestCanvasHistoryRef.current = emptyHistory;
    setCanvasHistory(emptyHistory);
  }

  function reduceCanvasHistoryAfterChange({
    history,
    before,
    after,
    label,
    updateSignature = true
  }: {
    history: CanvasHistoryState;
    before: CanvasDocument;
    after: CanvasDocument;
    label: string;
    updateSignature?: boolean;
  }): CanvasHistoryState {
    if (!hasMeaningfulCanvasChange(before, after)) {
      return history;
    }

    const signature = getCanvasHistorySignature(label, before, after);
    if (updateSignature) {
      if (lastCanvasHistorySignatureRef.current === signature) {
        return history;
      }

      lastCanvasHistorySignatureRef.current = signature;
    }
    const entry: CanvasHistoryEntry = {
      id: createId("history"),
      label,
      before,
      after,
      createdAt: new Date().toISOString()
    };

    return {
      past: [...history.past, entry].slice(-history.limit),
      future: [],
      limit: history.limit
    };
  }

  function handleUndoCanvas() {
    const nextSession = getUndoCanvasSession(latestCanvasHistoryRef.current);
    if (!nextSession) {
      return;
    }

    lastCanvasHistorySignatureRef.current = "";
    commitCanvasSession(nextSession.document, nextSession.history);
  }

  function handleRedoCanvas() {
    const nextSession = getRedoCanvasSession(latestCanvasHistoryRef.current);
    if (!nextSession) {
      return;
    }

    lastCanvasHistorySignatureRef.current = "";
    commitCanvasSession(nextSession.document, nextSession.history);
  }

  function handleJumpToCanvasHistoryStep(stepIndex: number) {
    const nextSession = getJumpCanvasSession(
      latestCanvasHistoryRef.current,
      stepIndex,
      latestCanvasDocumentRef.current
    );
    if (!nextSession) {
      return;
    }

    lastCanvasHistorySignatureRef.current = "";
    commitCanvasSession(nextSession.document, nextSession.history);
  }

  useEffect(() => {
    flushProjectAutosaveRef.current = flushProjectAutosave;
    undoCanvasRef.current = handleUndoCanvas;
    redoCanvasRef.current = handleRedoCanvas;
  });

  return (
    <AppProviders>
      <AppShell
        activeSidebarKey={
          activeRoute === "new-project" && homeScreen === "inspiration"
            ? "inspiration"
            : activeRoute
        }
        folders={folders}
        folderCounts={folderCounts}
        projectTrashCount={projectTrashCount}
        collectionTrashCount={collectionTrashCount}
        activeFolderId={activeFolderId}
        onRouteChange={handleRouteChange}
        onFolderSelect={handleFolderSelect}
        onImportLocalFolder={handleImportLocalFolder}
        localImportStatus={localImportStatus}
        onScanDuplicateAssets={handleScanDuplicateAssets}
        onImportDocumentClick={handleImportDocumentClick}
        onDownloadBrowserExtension={handleDownloadBrowserExtension}
        draggingInspirationAssetId={draggingInspirationAssetId}
        onDropInspirationAssetToFolder={handleDropInspirationAssetToFolder}
        appUpdater={appUpdater}
      >
        {activeRoute === "new-project" ? (
          <NewProjectPage
            assets={assets}
            folders={folders}
            managedTags={managedTags}
            projects={sortedProjects}
            providers={providers}
            selectedProviderId={selectedProviderId}
            activeFolderId={activeFolderId}
            homeScreen={homeScreen}
            unreadNotificationCount={unreadNotificationCount}
            modelPickerOpen={modelPickerOpen}
            isSubmitting={isSubmittingGeneration}
            generationMessage={generationMessage}
            composerResetKey={composerResetKey}
            generationDraft={generationDraft}
            onAssetsChange={setAssets}
            onManagedTagsChange={setManagedTags}
            onAddAssetToLastOpenProject={handleAddInspirationAssetToLastOpenProject}
            onDragStartAsset={setDraggingInspirationAssetId}
            onDragEndAsset={() => setDraggingInspirationAssetId(null)}
            onRouteChange={handleRouteChange}
            onHomeScreenChange={setHomeScreen}
            onCreateProject={handleCreateProject}
            onOpenProject={(projectId) =>
              handleOpenProject(projectId, { route: "new-project", homeScreen })
            }
            onRenameProjectRequest={handleOpenProjectRenameDialog}
            onDeleteProject={handleDeleteProject}
            onModelPickerOpenChange={handleModelPickerOpenChange}
            onSelectProvider={handleProviderSelect}
            onSubmitGeneration={handleSubmitGeneration}
            onStopGeneration={activeGenerationTask ? handleStopGeneration : undefined}
          />
        ) : null}
        {activeRoute === "all-projects" ? (
          <AllProjectsPage
            projects={sortedProjects}
            onOpenProject={(projectId) =>
              handleOpenProject(projectId, { route: "all-projects" })
            }
            onRenameProject={handleOpenProjectRenameDialog}
            onDeleteProject={handleDeleteProject}
          />
        ) : null}
        {activeRoute === "ai-generation-records" ? (
          <AiGenerationRecordConsolePage
            records={aiGenerationRecords}
            projects={projects}
            assets={assets}
            providers={providers}
            onOpenProject={handleOpenProjectFromGenerationRecord}
            onLocateResult={handleLocateGenerationRecordResult}
            onReusePrompt={handleReuseGenerationRecordPrompt}
            onCopyPrompt={handleCopyGenerationRecordPrompt}
            onUseResultAsReference={handleUseGenerationResultAsReference}
            onDeleteRecord={handleDeleteGenerationRecord}
          />
        ) : null}
        {activeRoute === "prompt-library" ? <PromptLibraryPage /> : null}
        {activeRoute === "inspiration" ? (
          <InspirationLibraryPage
            assets={assets}
            folders={folders}
            managedTags={managedTags}
            activeFolderId={activeFolderId}
            scrollRef={inspirationScrollRef}
            onAssetsChange={setAssets}
            onManagedTagsChange={setManagedTags}
            onAddAssetToLastOpenProject={handleAddInspirationAssetToLastOpenProject}
            duplicateAssetIds={duplicateScanAssetIds}
            onClearDuplicateScan={() => setDuplicateScanAssetIds(null)}
            onDragStartAsset={setDraggingInspirationAssetId}
            onDragEndAsset={() => setDraggingInspirationAssetId(null)}
          />
        ) : null}
        {activeRoute === "settings" ? (
          <AccountSettingsPage
            providers={providers}
            onProvidersChange={handleProvidersChange}
            onChangeProviderKey={handleOpenProviderKeyDialog}
          />
        ) : null}
        {activeRoute === "collection-trash" ? (
          <CollectionTrashPage
            assets={trashedCollectionAssets}
            onRestore={handleRestoreCollectedAsset}
          />
        ) : null}
        {activeRoute === "project-trash" ? (
          <ProjectTrashPage
            projects={trashedProjects}
            onRestore={handleRestoreProject}
            onDeletePermanently={handlePermanentlyDeleteProject}
          />
        ) : null}
        {activeRoute === "canvas" && canvasDocument ? (
          <CanvasWorkspacePage
            document={canvasDocument}
            historySteps={canvasHistorySteps}
            autosaveStatus={autosaveStatus}
            providers={providers}
            selectedProviderId={selectedProviderId}
            modelPickerOpen={modelPickerOpen}
            isSubmitting={isSubmittingGeneration}
            generationMessage={generationMessage}
            composerResetKey={composerResetKey}
            onBack={handleReturnFromCanvas}
            onModelPickerOpenChange={handleModelPickerOpenChange}
            onSelectProvider={handleProviderSelect}
            onSubmitGeneration={handleSubmitGeneration}
            onStopGeneration={activeGenerationTask ? handleStopGeneration : undefined}
            onRunCanvasAiAction={handleRunCanvasAiAction}
            onConfigureProviderKey={handleOpenProviderKeyDialog}
            canvasAiActionState={canvasAiActionState}
            canvasGenerationPreviews={canvasGenerationPreviews}
            aiGenerationRecords={aiGenerationRecords}
            onDocumentChange={handleCanvasDocumentChange}
            onPasteSystemClipboardMedia={handlePasteSystemClipboardMediaToCanvas}
            onPasteSystemClipboardText={handlePasteSystemClipboardTextToCanvas}
            onToast={setToastMessage}
            onRenameProject={handleRenameProject}
            onJumpToHistoryStep={handleJumpToCanvasHistoryStep}
          />
        ) : null}
      </AppShell>
      <ModelKeyDialog
        open={keyDialogIntent !== null}
        provider={keyDialogProvider}
        errorMessage={keyDialogError}
        isSubmitting={keyDialogSubmitting}
        onClose={() => {
          setKeyDialogIntent(null);
          setKeyDialogError("");
        }}
        onVerify={handleVerifyProviderKey}
      />
      <InspirationFolderCreateDialog
        open={folderDialogOpen}
        errorMessage={folderErrorMessage}
        onCreate={handleCreateFolder}
        onClose={() => {
          setFolderDialogOpen(false);
          setFolderErrorMessage("");
        }}
      />
      <ProjectRenameDialog
        project={projectRenameTarget}
        errorMessage={projectRenameErrorMessage}
        onRename={handleSubmitProjectRename}
        onClose={() => {
          setProjectRenameTargetId(null);
          setProjectRenameErrorMessage("");
        }}
      />
      <ProjectDeleteConfirmDialog
        project={projectDeleteTarget}
        onConfirm={handleConfirmDeleteProject}
        onClose={() => setProjectDeleteTargetId(null)}
      />
      <BrowserPluginInstallGuideDialog
        open={browserPluginGuideOpen}
        savedPath={browserPluginSavedPath}
        exporting={browserPluginExporting}
        errorMessage={browserPluginErrorMessage}
        onClose={() => setBrowserPluginGuideOpen(false)}
        onOpenDownloadLocation={handleOpenBrowserExtensionDownloadLocation}
        onRedownload={handleDownloadBrowserExtension}
      />
      {toastMessage ? (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-zinc-950 px-4 py-2 text-sm text-white shadow-[0_16px_50px_rgba(15,23,42,0.18)]">
          {toastMessage}
        </div>
      ) : null}
      <LocalFileDropOverlay status={localFileDropStatus} />
    </AppProviders>
  );
}

function LocalFileDropOverlay({ status }: { status: LocalFileDropStatus }) {
  if (status === "idle") {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-white/70 backdrop-blur-[2px]">
      <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-4 text-center shadow-[0_20px_80px_rgba(15,23,42,0.16)]">
        <div className="text-base font-semibold text-zinc-950">
          {status === "importing" ? "正在导入素材" : "松开导入到灵感采集"}
        </div>
        <div className="mt-1 text-sm text-zinc-500">支持图片和视频文件</div>
      </div>
    </div>
  );
}

type AllProjectsPageProps = {
  projects: GeneratedProject[];
  onOpenProject: (projectId: string) => void;
  onRenameProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
};

function AllProjectsPage({
  projects,
  onOpenProject,
  onRenameProject,
  onDeleteProject
}: AllProjectsPageProps) {
  return (
    <div className="scrollbar-subtle h-full overflow-y-auto px-12 py-16">
      <div className="mx-auto w-full max-w-[1180px]">
        <div className="mb-8">
          <div>
            <h1 className="text-[38px] font-semibold text-zinc-950">所有项目</h1>
            <p className="mt-2 text-lg text-zinc-500">
              统一查看生成历史、关联素材和后续画布入口。
            </p>
          </div>
        </div>
        {projects.length > 0 ? (
          <div className="grid grid-cols-3 gap-5">
            {projects.map((project) => (
              <ProjectPreviewCard
                key={project.id}
                project={project}
                onClick={() => onOpenProject(project.id)}
                onRename={onRenameProject}
                onDelete={onDeleteProject}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50 text-center">
            <div className="text-lg font-medium text-zinc-950">还没有生成项目</div>
            <div className="mt-2 text-sm text-zinc-500">
              完成一次生成后，项目会显示在这里。
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PromptLibraryPage() {
  return (
    <div className="h-full overflow-y-auto px-12 py-16">
      <div className="mx-auto w-full max-w-[1180px]">
        <h1 className="text-[38px] font-semibold text-zinc-950">
          提示词模板库
        </h1>
        <p className="mt-2 max-w-[720px] text-lg leading-7 text-zinc-500">
          模板分类、变量填写和一键套用会在下一阶段接入；当前先保留真实产品路由和布局位置。
        </p>
        <div className="mt-8 grid grid-cols-3 gap-5">
          {["品牌视觉", "电商海报", "UI 组件"].map((title) => (
            <button
              key={title}
              type="button"
              className="min-w-0 rounded-lg border border-zinc-200 bg-white p-5 text-left hover:bg-zinc-50"
            >
              <div className="truncate text-lg font-semibold text-zinc-950">
                {title}
              </div>
              <div className="mt-2 line-clamp-2 text-sm leading-6 text-zinc-500">
                包含风格、构图、材质和输出参数建议，后续可直接套用到首页输入框。
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function updateProviderKeyStatus(
  providers: ModelProvider[],
  providerId: string,
  keyStatus: ModelKeyStatus,
  maskedKey?: string,
  baseUrl?: string
) {
  const updatedAt = new Date().toISOString();
  return providers.map((provider) =>
    provider.id === providerId
      ? {
          ...provider,
          baseUrl: baseUrl ?? provider.baseUrl,
          keyStatus,
          maskedKey: maskedKey ?? provider.maskedKey,
          updatedAt
        }
      : provider
  );
}

function getFolderDisplayName(
  folders: InspirationFolder[],
  folderId: string
) {
  return folders.find((folder) => folder.id === folderId)?.name ?? "总采集";
}

function getGenerationRecordSource(route: AppRoute): AiGenerationRecordSource {
  if (route === "canvas") {
    return "canvas";
  }

  if (route === "new-project") {
    return "new-project";
  }

  if (route === "inspiration") {
    return "inspiration-detail";
  }

  return "unknown";
}

function createRunningAiGenerationRecord({
  id,
  source,
  providerId,
  modelId,
  request,
  projects,
  canvasDocument,
  inspirationAssets,
  now,
  estimatedDurationMs
}: {
  id: string;
  source: AiGenerationRecordSource;
  providerId: string;
  modelId: string;
  request: GenerationComposerSubmit;
  projects: GeneratedProject[];
  canvasDocument: CanvasDocument | null;
  inspirationAssets: InspirationAsset[];
  now: string;
  estimatedDurationMs: number;
}): AiGenerationRecord {
  const projectId =
    request.projectId ??
    (source === "canvas" ? canvasDocument?.projectId : null) ??
    null;
  const project = projectId
    ? projects.find((item) => item.id === projectId)
    : undefined;
  const projectNameSnapshot =
    project?.name ??
    (projectId ? canvasDocument?.name ?? null : getProjectNameFromPrompt(request.prompt));

  return {
    id,
    source,
    projectId,
    projectNameSnapshot,
    canvasDocumentId: request.canvasDocumentId ?? canvasDocument?.id ?? null,
    providerId,
    modelId,
    action: getGenerationRecordAction(request),
    sourceNodeId: request.selectedImage?.nodeId ?? request.referenceNodeId ?? undefined,
    sourceAssetId: request.selectedImage?.assetId ?? request.referenceAssetId ?? undefined,
    canvasContextSummary: request.canvasSelectionContext?.summary,
    prompt: request.prompt,
    thinkingEnabled: request.thinkingEnabled,
    status: "running",
    startedAt: now,
    estimatedDurationMs,
    progress: {
      phase: "generating",
      estimatedDurationMs,
      previewKind: "skeleton",
      lastEventAt: now
    },
    apiEndpoint: getGenerationApiEndpointForRequest(request),
    generationAttempts: [],
    references: createAiGenerationReferenceSnapshots({
      request,
      canvasDocument,
      inspirationAssets
    }),
    results: [],
    resultAssetIds: [],
    createdAt: now,
    updatedAt: now,
    aiGenerated: true
  };
}

function getGenerationRecordAction(
  request: GenerationComposerSubmit
): AiGenerationRecord["action"] {
  if (request.targetMediaType === "video") {
    return request.instructionMode === "image_to_video" ||
      hasGenerationReferenceContext(request)
      ? "image_to_video"
      : "text_to_video";
  }

  if (request.instructionMode === "multi_image_fusion" || request.canvasFusionPlan) {
    return "image_fusion";
  }

  if (request.instructionMode === "text_to_image") {
    return "text_to_image";
  }

  if (
    request.canvasSelectionContext ||
    hasAnnotationContext(request.canvasAnnotationContext)
  ) {
    return "annotated_image_edit";
  }

  return "image_to_image";
}

function createClarifiedGenerationRequest(
  originalRequest: GenerationComposerSubmit,
  clarificationRequest: GenerationComposerSubmit
): GenerationComposerSubmit {
  const mergedAttachments = mergeComposerAttachments(
    originalRequest.attachments,
    clarificationRequest.attachments
  );
  return {
    ...originalRequest,
    prompt: [
      `原始需求：${originalRequest.prompt.trim()}`,
      `用户补充：${clarificationRequest.prompt.trim()}`,
      "请结合补充说明理解原始需求，继续完成这次图片任务。"
    ].join("\n"),
    thinkingEnabled:
      originalRequest.thinkingEnabled || clarificationRequest.thinkingEnabled,
    attachmentIds: Array.from(
      new Set([
        ...originalRequest.attachmentIds,
        ...clarificationRequest.attachmentIds
      ])
    ),
    attachments: mergedAttachments.length > 0 ? mergedAttachments : undefined,
    instructionMode: "auto"
  };
}

type ThinkingGenerationTaskKind =
  | "text_to_image"
  | "image_to_image"
  | "multi_image_fusion"
  | "text_to_video"
  | "image_to_video";

type ThinkingGenerationPlan = {
  provider: ModelProvider;
  request: GenerationComposerSubmit;
  message: string | null;
  errorMessage: string | null;
};

function createThinkingGenerationPlan({
  request,
  providers,
  preferredProvider
}: {
  request: GenerationComposerSubmit;
  providers: ModelProvider[];
  preferredProvider: ModelProvider;
}): ThinkingGenerationPlan {
  const hasReferences = hasGenerationReferenceContext(request);
  const targetMediaType = inferThinkingTargetMediaType(request);
  const taskKind = inferThinkingTaskKind(request, targetMediaType, hasReferences);
  const provider = chooseThinkingProvider(providers, preferredProvider, taskKind);

  if (!provider) {
    return {
      provider: preferredProvider,
      request,
      message: null,
      errorMessage:
        targetMediaType === "video"
          ? "思考模式识别到这是视频生成任务，但当前没有启用且具备文生视频/图生视频能力的模型。请先在自定义模型中添加视频模型 key，并勾选对应视频能力。"
          : "思考模式没有找到能执行当前任务的已启用模型，请检查模型能力配置。"
    };
  }

  const plannedRequest =
    targetMediaType === "video"
      ? {
          ...request,
          targetMediaType,
          instructionMode:
            taskKind === "image_to_video"
              ? ("image_to_video" as const)
              : ("text_to_video" as const),
          replaceSelectedImage: false
        }
      : {
          ...request,
          targetMediaType: "image" as const
        };
  const modelChanged = provider.id !== preferredProvider.id;
  const taskLabel = getThinkingTaskLabel(taskKind);

  return {
    provider,
    request: plannedRequest,
    message: modelChanged
      ? `思考模式已识别为${taskLabel}，自动切换到「${provider.name}」。`
      : `思考模式已识别为${taskLabel}，将使用「${provider.name}」执行。`,
    errorMessage: null
  };
}

function inferThinkingTargetMediaType(
  request: GenerationComposerSubmit
): "image" | "video" {
  if (request.targetMediaType) {
    return request.targetMediaType;
  }

  return isVideoGenerationPrompt(request.prompt) ? "video" : "image";
}

function inferThinkingTaskKind(
  request: GenerationComposerSubmit,
  targetMediaType: "image" | "video",
  hasReferences: boolean
): ThinkingGenerationTaskKind {
  if (targetMediaType === "video") {
    return hasReferences ? "image_to_video" : "text_to_video";
  }

  if (request.instructionMode === "multi_image_fusion" || request.canvasFusionPlan) {
    return "multi_image_fusion";
  }

  return hasReferences && !isExplicitTextToImageRequest(request)
    ? "image_to_image"
    : "text_to_image";
}

function chooseThinkingProvider(
  providers: ModelProvider[],
  preferredProvider: ModelProvider,
  taskKind: ThinkingGenerationTaskKind
) {
  const supportedProviders = providers
    .filter((provider) => provider.enabled)
    .filter((provider) => providerSupportsThinkingTask(provider, taskKind));
  if (supportedProviders.length === 0) {
    return null;
  }

  if (
    preferredProvider.enabled &&
    providerSupportsThinkingTask(preferredProvider, taskKind)
  ) {
    return preferredProvider;
  }

  return (
    supportedProviders.find((provider) => provider.keyStatus === "valid") ??
    supportedProviders[0] ??
    null
  );
}

function providerSupportsThinkingTask(
  provider: ModelProvider,
  taskKind: ThinkingGenerationTaskKind
) {
  const capability = provider.capabilities;
  switch (taskKind) {
    case "text_to_video":
      return Boolean(capability?.textToVideo) || provider.protocol === "openai_videos";
    case "image_to_video":
      return Boolean(capability?.imageToVideo) || provider.protocol === "openai_videos";
    case "multi_image_fusion":
      return Boolean(
        capability?.multiReference || capability?.canvasAiActions?.fusion
      );
    case "image_to_image":
      return Boolean(capability?.imageToImage);
    case "text_to_image":
      return Boolean(capability?.textToImage);
  }
}

function hasGenerationReferenceContext(request: GenerationComposerSubmit) {
  return Boolean(
    request.selectedImage ||
      request.referenceAssetId ||
      request.referenceNodeId ||
      request.attachmentIds.length > 0 ||
      request.canvasSelectionContext?.imageNodes.length ||
      request.canvasFusionPlan?.images.length
  );
}

function isExplicitTextToImageRequest(request: GenerationComposerSubmit) {
  return (
    request.instructionMode === "text_to_image" ||
    request.targetMediaType === "image"
  );
}

const THINKING_VIDEO_INTENT_PATTERNS = [
  /视频/,
  /短片/,
  /动画/,
  /动起来/,
  /动态/,
  /运镜/,
  /镜头/,
  /分镜/,
  /转场/,
  /片头/,
  /片尾/,
  /生成\s*(?:mp4|mov|webm)/i,
  /\bvideo\b/i,
  /\banimation\b/i,
  /\banimate\b/i,
  /\bmotion\b/i,
  /\bcinematic\b/i,
  /\bclip\b/i,
  /\btrailer\b/i
];

function isVideoGenerationPrompt(prompt: string) {
  const normalized = prompt.trim();
  return (
    normalized.length > 0 &&
    THINKING_VIDEO_INTENT_PATTERNS.some((pattern) => pattern.test(normalized))
  );
}

function getThinkingTaskLabel(taskKind: ThinkingGenerationTaskKind) {
  switch (taskKind) {
    case "text_to_video":
      return "文生视频";
    case "image_to_video":
      return "图生视频";
    case "multi_image_fusion":
      return "多图融合";
    case "image_to_image":
      return "图生图";
    case "text_to_image":
      return "文生图";
  }
}

function mergeComposerAttachments(
  first: ComposerAttachment[] | undefined,
  second: ComposerAttachment[] | undefined
) {
  const attachmentsById = new Map<string, ComposerAttachment>();
  for (const attachment of [...(first ?? []), ...(second ?? [])]) {
    attachmentsById.set(attachment.id, attachment);
  }

  return Array.from(attachmentsById.values()).slice(0, 6);
}

function getGenerationApiEndpointForRequest(
  request: GenerationComposerSubmit
): GenerationApiEndpoint | undefined {
  if (request.targetMediaType === "video") {
    return "/videos";
  }

  if (!request.instructionMode || request.instructionMode === "auto") {
    return undefined;
  }

  if (request.instructionMode === "text_to_image") {
    return "/images/generations";
  }

  return "/images/edits";
}

function createGenerationResultSummary({
  prompt,
  action,
  script,
  apiEndpoint,
  references,
  generatedAssets,
  attempts,
  placement,
  canvasContextSummary
}: {
  prompt: string;
  action: AiGenerationRecord["action"];
  script: GenerationResponse["script"];
  apiEndpoint: GenerationApiEndpoint;
  references: AiGenerationReferenceSnapshot[];
  generatedAssets: GeneratedImageAsset[];
  attempts: GenerationAttemptSnapshot[];
  placement: string;
  canvasContextSummary?: string;
}) {
  const actionLabel = getGenerationSummaryActionLabel(action, script);
  const promptSummary = getCompactPromptSummary(prompt);
  const lines = [
    `完成了！已按「${promptSummary}」完成${actionLabel}：`,
    `• 执行脚本：${getGenerationScriptLabel(script)}，接口 ${apiEndpoint}`,
    `• 输出结果：${formatGeneratedAssetsCount(generatedAssets)}，${summarizeGeneratedAssetSizes(generatedAssets)}`,
    `• ${placement}`,
    `• ${summarizeGenerationAttempts(attempts)}`
  ];

  if (references.length > 0) {
    lines.splice(
      2,
      0,
      `• 参考输入：${summarizeReferenceInputs(references)}`
    );
  }

  if (canvasContextSummary) {
    lines.splice(3, 0, `• 画布上下文：${canvasContextSummary}`);
  }

  lines.push(
    "",
    `现在队列：${buildGenerationResultQueueLine(action, generatedAssets.length)}`,
    "",
    "这个效果怎么样？"
  );

  return lines.join("\n");
}

function createCanvasActionResultSummary({
  actionLabel,
  sourceAsset,
  processedAsset,
  writtenToCanvas,
  note
}: {
  actionLabel: string;
  sourceAsset: GeneratedImageAsset;
  processedAsset: GeneratedImageAsset;
  writtenToCanvas: boolean;
  note?: string;
}) {
  const lines = [
    `完成了！${actionLabel}已经处理完成：`,
    `• 输入图片：${getCompactPromptSummary(sourceAsset.prompt || "选中图片")}`,
    `• 输出结果：1 张图片，${processedAsset.width} × ${processedAsset.height}`,
    `• ${writtenToCanvas ? "结果已作为新图片放入当前画布，原图已保留" : note ?? "结果已生成，但未写入当前画布"}`,
    `• 生成资产：${processedAsset.id}`
  ];

  lines.push("", `现在队列：${actionLabel}结果已完成`, "", "这个效果怎么样？");

  return lines.join("\n");
}

function getGenerationPlacementSummary({
  isCanvasGeneration,
  instructionMode,
  projectName
}: {
  isCanvasGeneration: boolean;
  instructionMode: GenerationComposerSubmit["instructionMode"];
  projectName: string | null;
}) {
  if (!isCanvasGeneration) {
    return `结果已创建为新项目${projectName ? `「${projectName}」` : ""}，并进入画布`;
  }

  if (instructionMode === "text_to_video" || instructionMode === "image_to_video") {
    return "视频结果已作为新媒体添加到当前画布";
  }

  if (instructionMode === "multi_image_fusion") {
    return "多图融合结果已作为新图片放入当前画布";
  }

  return "结果已作为新图片添加到当前画布，未覆盖原参考图";
}

function getGenerationSummaryActionLabel(
  action: AiGenerationRecord["action"],
  script: GenerationResponse["script"]
) {
  if (action === "text_to_video" || script === "text_to_video") {
    return "文生视频";
  }
  if (action === "image_to_video" || script === "image_to_video") {
    return "图生视频";
  }
  if (action === "image_fusion") {
    return "多图融合";
  }
  if (action === "annotated_image_edit") {
    return "标注图生图";
  }
  if (action === "image_to_image" || script === "image_to_image") {
    return "图生图";
  }
  return "文生图";
}

function getGenerationScriptLabel(script: GenerationResponse["script"]) {
  switch (script) {
    case "text_to_video":
      return "文生视频";
    case "image_to_video":
      return "图生视频";
    case "image_to_image":
      return "图生图";
    case "text_to_image":
      return "文生图";
  }
}

function summarizeReferenceInputs(references: AiGenerationReferenceSnapshot[]) {
  const visibleNames = references
    .slice(0, 4)
    .map((reference, index) => reference.name?.trim() || `参考图 ${index + 1}`);
  const suffix =
    references.length > visibleNames.length
      ? `，另有 ${references.length - visibleNames.length} 张`
      : "";

  return `${references.length} 张参考图：${visibleNames.join("、")}${suffix}`;
}

function summarizeGeneratedAssetSizes(assets: GeneratedImageAsset[]) {
  const sizes = Array.from(
    new Set(assets.map((asset) => `${asset.width} × ${asset.height}`))
  );
  if (sizes.length === 0) {
    return "尺寸待记录";
  }
  if (sizes.length === 1) {
    return `尺寸 ${sizes[0]}`;
  }

  return `尺寸包括 ${sizes.join("、")}`;
}

function summarizeGenerationAttempts(attempts: GenerationAttemptSnapshot[]) {
  if (attempts.length === 0) {
    return "调用过程：已完成生成";
  }

  const lastAttempt = attempts.at(-1);
  const optimizedCount = attempts.filter(
    (attempt) => attempt.promptOptimizationStatus === "ai_optimized"
  ).length;
  const optimizationSummary =
    optimizedCount > 0 ? `，其中 ${optimizedCount} 次使用 AI 优化提示词` : "";

  return `调用过程：共 ${attempts.length} 次尝试，第 ${lastAttempt?.attempt ?? attempts.length} 次成功${optimizationSummary}`;
}

function buildGenerationResultQueueLine(
  action: AiGenerationRecord["action"],
  resultCount: number
) {
  const isVideoAction = action === "text_to_video" || action === "image_to_video";
  const actionLabel = isVideoAction
    ? action === "image_to_video"
      ? "图生视频"
      : "文生视频"
    : action === "image_fusion"
      ? "多图融合"
      : action === "annotated_image_edit" || action === "image_to_image"
        ? "图生图"
        : "文生图";

  return `${actionLabel}、${formatGeneratedAssetCount(
    resultCount,
    isVideoAction ? "video" : "image"
  )}已完成并进入生成记录`;
}

function formatGeneratedAssetsCount(assets: GeneratedImageAsset[]) {
  const hasVideo = assets.some((asset) => asset.mediaType === "video");
  return formatGeneratedAssetCount(assets.length, hasVideo ? "video" : "image");
}

function formatGeneratedAssetCount(count: number, mediaType: "image" | "video") {
  return `${Math.max(count, 0)} ${mediaType === "video" ? "条视频" : "张图片"}`;
}

function getCompactPromptSummary(prompt: string) {
  const normalized = prompt.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return "当前生成要求";
  }

  return normalized.length > 72 ? `${normalized.slice(0, 72)}...` : normalized;
}

function upsertGenerationAttempt(
  attempts: GenerationAttemptSnapshot[],
  nextAttempt: GenerationAttemptSnapshot
) {
  const index = attempts.findIndex(
    (attempt) => attempt.attempt === nextAttempt.attempt
  );
  if (index === -1) {
    return [...attempts, nextAttempt].sort((a, b) => a.attempt - b.attempt);
  }

  return attempts.map((attempt, attemptIndex) =>
    attemptIndex === index ? nextAttempt : attempt
  );
}

function createAiGenerationReferenceSnapshots({
  request,
  canvasDocument,
  inspirationAssets
}: {
  request: GenerationComposerSubmit;
  canvasDocument: CanvasDocument | null;
  inspirationAssets: InspirationAsset[];
}): AiGenerationReferenceSnapshot[] {
  const snapshots: AiGenerationReferenceSnapshot[] = [];
  const seenAssetIds = new Set<string>();
  const seenNodeIds = new Set<string>();
  const canvasAssetsById = new Map(
    canvasDocument?.assets.map((asset) => [asset.id, asset]) ?? []
  );
  const canvasNodesById = new Map(
    canvasDocument?.nodes.map((node) => [node.id, node]) ?? []
  );
  const inspirationAssetsById = new Map(
    inspirationAssets.map((asset) => [asset.id, asset])
  );
  const composerAttachmentsById = new Map(
    request.attachments?.map((attachment) => [attachment.id, attachment]) ?? []
  );

  function addSnapshot(snapshot: AiGenerationReferenceSnapshot) {
    if (snapshot.nodeId && seenNodeIds.has(snapshot.nodeId)) {
      return;
    }

    if (snapshot.assetId && seenAssetIds.has(snapshot.assetId)) {
      return;
    }

    if (snapshot.nodeId) {
      seenNodeIds.add(snapshot.nodeId);
    }

    if (snapshot.assetId) {
      seenAssetIds.add(snapshot.assetId);
    }

    snapshots.push(snapshot);
  }

  for (const fusionImage of request.canvasFusionPlan?.images ?? []) {
    const node = canvasNodesById.get(fusionImage.nodeId);
    const asset = canvasAssetsById.get(fusionImage.assetId);
    if (node && asset) {
      addSnapshot({
        id: `ref-fusion-node-${node.id}`,
        kind: "canvas-node",
        assetId: asset.id,
        nodeId: node.id,
        name: `图片 ${fusionImage.label} ${asset.prompt}`,
        imageUrl: asset.url,
        width: asset.width,
        height: asset.height
      });
    }
  }

  for (const selectedImage of request.canvasSelectionContext?.imageNodes ?? []) {
    const node = canvasNodesById.get(selectedImage.nodeId);
    const asset = canvasAssetsById.get(selectedImage.assetId);
    if (node && asset) {
      addSnapshot({
        id: `ref-selection-node-${node.id}`,
        kind: "canvas-node",
        assetId: asset.id,
        nodeId: node.id,
        name: asset.prompt,
        imageUrl: asset.url,
        width: asset.width,
        height: asset.height
      });
    }
  }

  if (request.referenceNodeId) {
    const node = canvasNodesById.get(request.referenceNodeId);
    const asset =
      node && isCanvasImageNode(node)
        ? canvasAssetsById.get(node.assetId)
        : undefined;
    if (node && asset) {
      addSnapshot({
        id: `ref-node-${node.id}`,
        kind: "canvas-node",
        assetId: asset.id,
        nodeId: node.id,
        name: asset.prompt,
        imageUrl: asset.url,
        width: asset.width,
        height: asset.height
      });
    }
  }

  if (request.referenceAssetId) {
    const canvasAsset = canvasAssetsById.get(request.referenceAssetId);
    const inspirationAsset = inspirationAssetsById.get(request.referenceAssetId);
    if (canvasAsset) {
      addSnapshot({
        id: `ref-canvas-asset-${canvasAsset.id}`,
        kind: "canvas-asset",
        assetId: canvasAsset.id,
        name: canvasAsset.prompt,
        imageUrl: canvasAsset.url,
        width: canvasAsset.width,
        height: canvasAsset.height
      });
    } else if (inspirationAsset) {
      addSnapshot(toInspirationReferenceSnapshot(inspirationAsset));
    }
  }

  for (const attachmentId of request.attachmentIds) {
    const canvasAsset = canvasAssetsById.get(attachmentId);
    if (canvasAsset) {
      addSnapshot({
        id: `ref-canvas-asset-${canvasAsset.id}`,
        kind: "canvas-asset",
        assetId: canvasAsset.id,
        name: canvasAsset.prompt,
        imageUrl: canvasAsset.url,
        width: canvasAsset.width,
        height: canvasAsset.height
      });
      continue;
    }

    const inspirationAsset = inspirationAssetsById.get(attachmentId);
    if (inspirationAsset) {
      addSnapshot(toInspirationReferenceSnapshot(inspirationAsset));
      continue;
    }

    const composerAttachment = composerAttachmentsById.get(attachmentId);
    if (composerAttachment) {
      addSnapshot({
        id: `ref-composer-${composerAttachment.id}`,
        kind: "composer-attachment",
        assetId: composerAttachment.id,
        name: composerAttachment.name,
        imageUrl: composerAttachment.previewUrl
      });
    }
  }

  return snapshots;
}

function toInspirationReferenceSnapshot(
  asset: InspirationAsset
): AiGenerationReferenceSnapshot {
  return {
    id: `ref-inspiration-${asset.id}`,
    kind: "inspiration-asset",
    assetId: asset.id,
    name: asset.title,
    imageUrl: asset.thumbnailUrl ?? asset.imageUrl,
    width: asset.width,
    height: asset.height
  };
}

function toCanvasAssetReferenceSnapshot(
  asset: GeneratedImageAsset,
  nodeId?: string
): AiGenerationReferenceSnapshot {
  return {
    id: `ref-canvas-asset-${asset.id}`,
    kind: "canvas-asset",
    assetId: asset.id,
    nodeId,
    name: asset.prompt,
    imageUrl: asset.url,
    width: asset.width,
    height: asset.height
  };
}

function toAiGenerationResultSnapshot(
  asset: GeneratedImageAsset,
  nodeId?: string
): AiGenerationResultSnapshot {
  return {
    assetId: asset.id,
    nodeId,
    imageUrl: asset.url,
    width: asset.width,
    height: asset.height
  };
}

function createViewportForNode(node: CanvasNode): CanvasViewportState {
  const zoom = 1;
  return {
    panX: Math.round(520 - (node.x + node.width / 2) * zoom),
    panY: Math.round(320 - (node.y + node.height / 2) * zoom),
    zoom
  };
}

function createInspirationAssetFromGenerationResult({
  record,
  result,
  now
}: {
  record: AiGenerationRecord;
  result: AiGenerationResultSnapshot;
  now: string;
}): InspirationAsset {
  const title = getProjectNameFromPrompt(record.prompt);
  return {
    id: result.assetId,
    mediaType: "image",
    title,
    imageUrl: result.imageUrl,
    thumbnailUrl: result.imageUrl,
    sourceUrl: "",
    sourceTitle: record.projectNameSnapshot ?? "AI 生成记录台",
    sourceSite: "Image2",
    sourceType: "generated",
    sourcePageTitle: record.projectNameSnapshot ?? undefined,
    sourceOrigin: "image2://ai-generation-records",
    originalImageUrl: result.imageUrl,
    width: result.width ?? 1024,
    height: result.height ?? 1024,
    dominantColors: ["#f4f4f5", "#18181b"],
    tags: [
      {
        id: "tag-ai-generated",
        label: "AI生成",
        source: "ai",
        color: "#111827"
      }
    ],
    folderId: "all",
    previousFolderId: null,
    status: "active",
    aiPromptTitle: title,
    aiPrompt: record.prompt,
    aiPromptKeywords: getGenerationPromptKeywords(record.prompt),
    embeddingStatus: "none",
    moderationStatus: "passed",
    capturedAt: now,
    updatedAt: now
  };
}

function getGenerationPromptKeywords(prompt: string) {
  const keywords = ["AI生成"];
  if (/ui|界面|dashboard|app|应用/i.test(prompt)) {
    keywords.push("UI设计");
  }
  if (/brand|品牌|logo|poster|海报/i.test(prompt)) {
    keywords.push("品牌视觉");
  }
  if (/product|商品|包装|电商/i.test(prompt)) {
    keywords.push("产品图");
  }
  if (/插画|illustration|角色|character/i.test(prompt)) {
    keywords.push("插画角色");
  }

  return Array.from(new Set(keywords)).slice(0, 5);
}

function createCanvasDocumentFromAssets(
  assets: GeneratedImageAsset[]
): CanvasDocument {
  const now = new Date().toISOString();
  return {
    id: `canvas-${Date.now()}`,
    name: "新项目系统名字",
    projectId: `project-${Date.now()}`,
    assets,
    nodes: createCanvasNodes(assets, 120, 120),
    selectedNodeId: null,
    viewport: createInitialCanvasViewport(),
    createdAt: now,
    updatedAt: now
  };
}

function createBlankGeneratedProject({
  canvasId,
  now,
  projectId
}: {
  canvasId: string;
  now: string;
  projectId: string;
}): GeneratedProject {
  return {
    id: projectId,
    name: "未命名项目",
    coverAssetIds: [],
    generationIds: [],
    inspirationAssetIds: [],
    canvasId,
    createdAt: now,
    updatedAt: now,
    generatedImages: []
  };
}

function createBlankCanvasDocument({
  project,
  now
}: {
  project: GeneratedProject;
  now: string;
}): CanvasDocument {
  return {
    id: project.canvasId ?? createId("canvas"),
    name: project.name,
    projectId: project.id,
    assets: [],
    nodes: [],
    selectedNodeId: null,
    viewport: {
      panX: 0,
      panY: 0,
      zoom: 1
    },
    createdAt: now,
    updatedAt: now
  };
}

function appendAssetsToCanvasDocument(
  document: CanvasDocument,
  assets: GeneratedImageAsset[],
  referenceNodeId: string | null = null
): CanvasDocument {
  const referenceNode = referenceNodeId
    ? document.nodes.find((node) => node.id === referenceNodeId)
    : undefined;
  const insertionStart = referenceNode
    ? {
        x: referenceNode.x + referenceNode.width + 48,
        y: referenceNode.y
      }
    : getVisibleCanvasInsertionPoint(document);
  const now = new Date().toISOString();
  const nextNodes = createCanvasNodes(assets, insertionStart.x, insertionStart.y);

  return {
    ...document,
    assets: [...document.assets, ...assets],
    nodes: [...document.nodes, ...nextNodes],
    selectedNodeId: nextNodes[0]?.id ?? document.selectedNodeId ?? null,
    selectedNodeIds:
      nextNodes.length > 0
        ? nextNodes.map((node) => node.id)
        : document.selectedNodeIds ?? [],
    updatedAt: now
  };
}

function appendAssetsToCanvasDocumentAtPoint(
  document: CanvasDocument,
  assets: GeneratedImageAsset[],
  insertionStart: { x: number; y: number }
): CanvasDocument {
  const now = new Date().toISOString();
  const nextNodes = createCanvasNodes(assets, insertionStart.x, insertionStart.y);

  return {
    ...document,
    assets: [...document.assets, ...assets],
    nodes: [...document.nodes, ...nextNodes],
    selectedNodeId: nextNodes[0]?.id ?? document.selectedNodeId ?? null,
    selectedNodeIds:
      nextNodes.length > 0
        ? nextNodes.map((node) => node.id)
        : document.selectedNodeIds ?? [],
    updatedAt: now
  };
}

function createCanvasImageNodeForProcessedAsset({
  node,
  sourceAsset,
  processedAsset,
  action,
  expand
}: {
  node: CanvasImageNode;
  sourceAsset: GeneratedImageAsset;
  processedAsset: GeneratedImageAsset;
  action: CanvasAiActionKind;
  expand?: CanvasImageExpandRequest;
}): CanvasImageNode {
  const sizedNode = getCanvasImageNodeWithProcessedAsset({
    node,
    sourceAsset,
    processedAsset,
    action,
    expand
  });

  return {
    ...sizedNode,
    id: `node-${processedAsset.id}`,
    name: getCanvasImageDefaultName(processedAsset),
    x: Math.round(node.x + node.width + 48)
  };
}

function getCanvasImageNodeWithProcessedAsset({
  node,
  sourceAsset,
  processedAsset,
  action,
  expand
}: {
  node: CanvasImageNode;
  sourceAsset: GeneratedImageAsset;
  processedAsset: GeneratedImageAsset;
  action: CanvasAiActionKind;
  expand?: CanvasImageExpandRequest;
}): CanvasImageNode {
  const nextNode = {
    ...node,
    assetId: processedAsset.id
  };

  if (action === "expand" && expand) {
    const pxPerWorldX = sourceAsset.width / Math.max(node.width, 1);
    const pxPerWorldY = sourceAsset.height / Math.max(node.height, 1);
    const leftWorld = expand.leftPx / Math.max(pxPerWorldX, 1);
    const rightWorld = expand.rightPx / Math.max(pxPerWorldX, 1);
    const topWorld = expand.topPx / Math.max(pxPerWorldY, 1);
    const bottomWorld = expand.bottomPx / Math.max(pxPerWorldY, 1);

    return {
      ...nextNode,
      x: Math.round(node.x - leftWorld),
      y: Math.round(node.y - topWorld),
      width: Math.max(1, Math.round(node.width + leftWorld + rightWorld)),
      height: Math.max(1, Math.round(node.height + topWorld + bottomWorld))
    };
  }

  if (action !== "upscale") {
    return nextNode;
  }

  const sourceWidth = sourceAsset.width;
  const sourceHeight = sourceAsset.height;
  const processedWidth = processedAsset.width;
  const processedHeight = processedAsset.height;
  if (
    sourceWidth <= 0 ||
    sourceHeight <= 0 ||
    processedWidth <= 0 ||
    processedHeight <= 0
  ) {
    return nextNode;
  }

  const widthScale = processedWidth / sourceWidth;
  const heightScale = processedHeight / sourceHeight;
  if (widthScale <= 1 && heightScale <= 1) {
    return nextNode;
  }

  const nextWidth = Math.max(1, Math.round(node.width * widthScale));
  const nextHeight = Math.max(1, Math.round(node.height * heightScale));
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;

  return {
    ...nextNode,
    x: Math.round(centerX - nextWidth / 2),
    y: Math.round(centerY - nextHeight / 2),
    width: nextWidth,
    height: nextHeight
  };
}

function upsertGeneratedAssets(
  currentAssets: GeneratedImageAsset[],
  nextAssets: GeneratedImageAsset[]
) {
  const assetsById = new Map(currentAssets.map((asset) => [asset.id, asset]));
  for (const asset of nextAssets) {
    assetsById.set(asset.id, asset);
  }

  return Array.from(assetsById.values());
}

function appendInspirationAssetToCanvasDocument(
  document: CanvasDocument,
  asset: InspirationAsset,
  now: string
): CanvasDocument {
  const canvasAsset = createCanvasAssetFromInspirationAsset(asset, now);
  const existingAsset = document.assets.some((item) => item.id === canvasAsset.id);
  const existingNode = document.nodes.some(
    (node) => isCanvasImageNode(node) && node.assetId === canvasAsset.id
  );
  const insertionPoint = getVisibleCanvasInsertionPoint(document);
  const node = createCanvasNodeForAsset(
    canvasAsset,
    insertionPoint.x,
    insertionPoint.y
  );

  return {
    ...document,
    assets: existingAsset ? document.assets : [canvasAsset, ...document.assets],
    nodes: existingNode ? document.nodes : [...document.nodes, node],
    selectedNodeId: existingNode ? document.selectedNodeId : node.id,
    updatedAt: now
  };
}

function appendClipboardAssetsToCanvasDocument(
  document: CanvasDocument,
  assets: GeneratedImageAsset[],
  now: string,
  insertionPoint: { x: number; y: number } | null = null
): CanvasDocument {
  const insertionStart = insertionPoint ?? getVisibleCanvasInsertionPoint(document);
  const existingAssetsById = new Map(document.assets.map((asset) => [asset.id, asset]));
  for (const asset of assets) {
    existingAssetsById.set(asset.id, asset);
  }

  const existingNodeAssetIds = new Set(
    document.nodes
      .filter(isCanvasImageNode)
      .map((node) => node.assetId)
  );
  const assetsNeedingNodes = assets.filter(
    (asset) => !existingNodeAssetIds.has(asset.id)
  );
  const nodes = createClipboardCanvasNodes({
    assets: assetsNeedingNodes,
    startX: insertionStart.x,
    startY: insertionStart.y
  });

  return {
    ...document,
    assets: Array.from(existingAssetsById.values()),
    nodes: [...document.nodes, ...nodes],
    selectedNodeId: nodes[0]?.id ?? document.selectedNodeId ?? null,
    updatedAt: now
  };
}

function getVisibleCanvasInsertionPoint(document: CanvasDocument) {
  const worldCenterX = (520 - document.viewport.panX) / document.viewport.zoom;
  const worldCenterY = (320 - document.viewport.panY) / document.viewport.zoom;

  return {
    x: Math.round(worldCenterX - 160),
    y: Math.round(worldCenterY - 120)
  };
}

function createCanvasGenerationPreview({
  recordId,
  clientTaskId,
  document,
  providerId,
  modelId,
  request,
  createdAt,
  estimatedDurationMs
}: {
  recordId: string;
  clientTaskId: string;
  document: CanvasDocument;
  providerId: string;
  modelId: string;
  request: GenerationComposerSubmit;
  createdAt: string;
  estimatedDurationMs: number;
}): CanvasGenerationPreview {
  const referenceNodeId =
    request.canvasFusionPlan?.targetImageNodeId ??
    request.referenceNodeId ??
    request.canvasSelectionContext?.primaryImageNodeId ??
    request.canvasSelectionContext?.imageNodes[0]?.nodeId;
  const referenceNode = referenceNodeId
    ? document.nodes.find((node) => node.id === referenceNodeId)
    : undefined;
  const action = getGenerationRecordAction(request);
  const insertionStart = referenceNode
    ? {
        x: referenceNode.x + referenceNode.width + 48,
        y: referenceNode.y
      }
    : getVisibleCanvasInsertionPoint(document);
  const size = request.size ?? "1024x1024";
  const { width, height } = getCanvasPreviewDisplaySize(size);
  const previewUrl =
    referenceNode && isCanvasImageNode(referenceNode)
      ? document.assets.find((asset) => asset.id === referenceNode.assetId)?.url
      : undefined;

  return {
    recordId,
    clientTaskId,
    canvasDocumentId: document.id,
    providerId,
    modelId,
    action,
    status: "running",
    phase: "generating",
    anchorNodeId: referenceNode?.id,
    placement: referenceNode ? "right" : "center",
    x: insertionStart.x,
    y: insertionStart.y,
    width,
    height,
    previewSize: getCanvasInlineProgressPreviewSize({
      action,
      width,
      height
    }),
    previewKind: previewUrl ? "reference-blur" : "skeleton",
    previewUrl,
    createdAt,
    estimatedDurationMs,
    prompt: request.prompt,
    title: getCanvasInlineProgressTitle(action),
    description: getCanvasGenerationPreviewDescription(request, referenceNodeId)
  };
}

function createCanvasAiActionGenerationPreview({
  recordId,
  clientTaskId,
  document,
  providerId,
  modelId,
  action,
  actionLabel,
  sourceNode,
  sourceAsset,
  previewUrl,
  prompt,
  createdAt,
  estimatedDurationMs
}: {
  recordId: string;
  clientTaskId: string;
  document: CanvasDocument;
  providerId: string;
  modelId: string;
  action: CanvasAiActionKind;
  actionLabel: string;
  sourceNode: CanvasImageNode;
  sourceAsset: GeneratedImageAsset;
  previewUrl?: string;
  prompt: string;
  createdAt: string;
  estimatedDurationMs: number;
}): CanvasGenerationPreview {
  return {
    recordId,
    clientTaskId,
    canvasDocumentId: document.id,
    providerId,
    modelId,
    action,
    status: "running",
    phase: "generating",
    anchorNodeId: sourceNode.id,
    placement: "right",
    x: sourceNode.x + sourceNode.width + 48,
    y: sourceNode.y,
    width: sourceNode.width,
    height: sourceNode.height,
    previewSize: getCanvasInlineProgressPreviewSize({
      action,
      width: sourceNode.width,
      height: sourceNode.height
    }),
    previewKind: previewUrl ? "reference-blur" : "skeleton",
    previewUrl,
    createdAt,
    estimatedDurationMs,
    prompt,
    title: getCanvasInlineProgressTitle(action),
    description: `${actionLabel} · ${sourceAsset.width} × ${sourceAsset.height}`
  };
}

function getCanvasGenerationPreviewDescription(
  request: GenerationComposerSubmit,
  referenceNodeId?: string
) {
  if (request.instructionMode === "multi_image_fusion" || request.canvasFusionPlan) {
    const materialCount = request.canvasFusionPlan?.images.length ?? 0;
    return `素材 ${Math.max(1, materialCount)} 张 · 目标背景 ${
      referenceNodeId ? "1 张" : "未指定"
    }`;
  }

  if (request.canvasSelectionContext?.imageNodes.length) {
    return `已框选 ${request.canvasSelectionContext.imageNodes.length} 张图片`;
  }

  if (referenceNodeId || request.selectedImage) {
    return "基于画布图片生成";
  }

  return "将结果添加到当前画布";
}

function getCanvasInlineProgressPreviewSize({
  action,
  width,
  height
}: {
  action?: AiGenerationRecord["action"];
  width: number;
  height: number;
}) {
  if (
    action === "remove_background" ||
    action === "upscale" ||
    action === "expand" ||
    action === "erase"
  ) {
    return { width: 160, height: 120 };
  }

  const ratio = width / Math.max(height, 1);
  if (ratio > 1.25) {
    return { width: 220, height: 150 };
  }
  if (ratio < 0.8) {
    return { width: 150, height: 220 };
  }

  return { width: 180, height: 180 };
}

function getCanvasInlineProgressTitle(action?: AiGenerationRecord["action"]) {
  if (action === "text_to_image") {
    return "生成中";
  }
  if (action === "image_to_image") {
    return "图片生成中";
  }
  if (action === "annotated_image_edit") {
    return "标注编辑中";
  }
  if (action === "image_fusion") {
    return "AI 融图生成中";
  }
  if (action === "remove_background") {
    return "去除背景处理中";
  }
  if (action === "upscale") {
    return "无损放大处理中";
  }
  if (action === "expand") {
    return "图片扩展处理中";
  }
  if (action === "erase") {
    return "AI 橡皮擦处理中";
  }
  if (action === "text_to_video" || action === "image_to_video") {
    return "视频生成中";
  }

  return "AI 处理中";
}

function getCanvasPreviewDisplaySize(size: GenerationComposerSubmit["size"]) {
  const normalized = size ?? "1024x1024";
  if (normalized === "1536x1024") {
    return { width: 320, height: 213 };
  }
  if (normalized === "1024x1536") {
    return { width: 260, height: 390 };
  }
  return { width: 260, height: 260 };
}

function estimateGenerationDurationMs({
  records,
  providerId,
  modelId,
  action,
  hasReferences
}: {
  records: AiGenerationRecord[];
  providerId: string;
  modelId: string;
  action: AiGenerationRecord["action"];
  hasReferences: boolean;
}) {
  const durations = records
    .filter(
      (record) =>
        record.status === "success" &&
        record.providerId === providerId &&
        (record.modelId ?? "") === modelId &&
        (record.action ?? "text_to_image") === (action ?? "text_to_image") &&
        record.completedAt
    )
    .slice(0, 10)
    .flatMap((record) => {
      const startedAt = Date.parse(record.startedAt ?? record.createdAt);
      const completedAt = Date.parse(record.completedAt ?? "");
      const duration = completedAt - startedAt;
      return duration >= 5_000 && duration <= 600_000 ? [duration] : [];
    })
    .sort((a, b) => a - b);

  if (durations.length > 0) {
    return durations[Math.floor(durations.length / 2)];
  }

  if (
    action === "remove_background" ||
    action === "upscale" ||
    action === "expand" ||
    action === "erase"
  ) {
    return DEFAULT_GENERATION_ESTIMATES.canvasEdit;
  }

  return hasReferences
    ? DEFAULT_GENERATION_ESTIMATES.imageToImage
    : DEFAULT_GENERATION_ESTIMATES.textToImage;
}

function createCanvasNodes(
  assets: GeneratedImageAsset[],
  startX: number,
  startY: number
): CanvasImageNode[] {
  let currentY = startY;

  return assets.map((asset) => {
    const maxWidth = 320;
    const ratio = asset.height / asset.width;
    const width = asset.width > asset.height ? maxWidth : 260;
    const height = Math.round(width * ratio);
    const y = currentY;
    currentY += height + 56;

    return {
      id: `node-${asset.id}`,
      type: "image",
      assetId: asset.id,
      name: getCanvasImageDefaultName(asset),
      x: startX,
      y,
      width,
      height
    };
  });
}

function createCanvasNodeForAsset(
  asset: GeneratedImageAsset,
  x: number,
  y: number
): CanvasImageNode {
  const maxWidth = 320;
  const ratio = asset.height / asset.width;
  const width = asset.width > asset.height ? maxWidth : 260;
  const height = Math.round(width * ratio);

  return {
    id: `node-${asset.id}`,
    type: "image",
    assetId: asset.id,
    name: getCanvasImageDefaultName(asset),
    x,
    y,
    width,
    height
  };
}

function getCanvasImageDefaultName(asset: GeneratedImageAsset) {
  const fallback = asset.mediaType === "video" ? "视频" : "图片";
  const normalized = asset.prompt
    .split(/[\n\r]/)[0]
    ?.replace(/^AI\s*(生成|融图|替换|扩展|橡皮擦|去除背景)?[:：]\s*/i, "")
    .trim();
  if (!normalized) {
    return fallback;
  }

  return normalized.length > 12 ? `${normalized.slice(0, 12)}...` : normalized;
}

function createCanvasAssetFromInspirationAsset(
  asset: InspirationAsset,
  createdAt: string,
  source: "inspiration" | "clipboard" = "inspiration"
): GeneratedImageAsset {
  const mediaType = asset.mediaType ?? "image";
  const sourceLabel =
    source === "clipboard"
      ? mediaType === "video"
        ? "剪贴板视频"
        : "剪贴板图片"
      : asset.aiPromptTitle || asset.title;

  return {
    id: getInspirationProjectAssetId(asset.id),
    url: asset.imageUrl,
    sourcePathOrUrl: getInspirationAssetSourcePathOrUrl(asset),
    mediaType,
    thumbnailUrl: asset.thumbnailUrl ?? (mediaType === "video" ? undefined : asset.imageUrl),
    width: asset.width,
    height: asset.height,
    prompt:
      source === "clipboard"
        ? `${sourceLabel}：${asset.title}`
        : asset.aiPromptTitle || asset.title,
    providerId: source === "clipboard" ? "clipboard" : "inspiration",
    modelId: source === "clipboard" ? "local-media" : "reference",
    createdAt,
    aiGenerated: true,
    moderationStatus: asset.moderationStatus === "blocked" ? "blocked" : "passed"
  };
}

function getInspirationAssetSourcePathOrUrl(asset: InspirationAsset) {
  const candidates = [
    getOriginalPathFromTauriAssetUrl(asset.imageUrl),
    asset.thumbnailPath,
    asset.thumbnailUrl
      ? getOriginalPathFromTauriAssetUrl(asset.thumbnailUrl)
      : undefined,
    asset.filePath,
    asset.thumbnailUrl,
    asset.originalImageUrl,
    asset.imageUrl
  ];

  return candidates.map((candidate) => candidate?.trim()).find(Boolean);
}

function createProjectImageFromInspirationAsset(
  asset: InspirationAsset,
  createdAt: string
): GeneratedProjectImage {
  const sourcePathOrUrl = getInspirationAssetSourcePathOrUrl(asset);

  return {
    id: getInspirationProjectAssetId(asset.id),
    url: asset.imageUrl,
    sourcePathOrUrl,
    mediaType: asset.mediaType ?? "image",
    thumbnailUrl: asset.thumbnailUrl,
    width: asset.width,
    height: asset.height,
    prompt: asset.aiPromptTitle || asset.title,
    providerId: "inspiration",
    modelId: "reference",
    createdAt,
    aiGenerated: true
  };
}

function getInspirationProjectAssetId(assetId: string) {
  return `inspiration-${assetId}`;
}

function createProjectFromGeneratedAssets({
  assets,
  canvasId,
  generationId,
  inspirationAssetIds,
  name,
  now,
  projectId
}: {
  assets: GeneratedImageAsset[];
  canvasId: string;
  generationId: string;
  inspirationAssetIds: string[];
  name: string;
  now: string;
  projectId: string;
}): GeneratedProject {
  return {
    id: projectId,
    name,
    coverAssetIds: assets.map((asset) => asset.id),
    generationIds: [generationId],
    inspirationAssetIds,
    canvasId,
    createdAt: now,
    updatedAt: now,
    generatedImages: assets.map(toProjectImage)
  };
}

function appendGeneratedImagesToProject(
  project: GeneratedProject,
  assets: GeneratedImageAsset[],
  generationId: string,
  updatedAt: string
): GeneratedProject {
  const nextImages = [...assets.map(toProjectImage), ...project.generatedImages];
  const uniqueImages = new Map(nextImages.map((image) => [image.id, image]));
  const nextCoverAssetIds = [
    ...assets.map((asset) => asset.id),
    ...project.coverAssetIds
  ];

  return {
    ...project,
    coverAssetIds: Array.from(new Set(nextCoverAssetIds)).slice(0, 12),
    generationIds: Array.from(new Set([generationId, ...project.generationIds])),
    generatedImages: Array.from(uniqueImages.values()),
    updatedAt
  };
}

function toProjectImage(asset: GeneratedImageAsset) {
  return {
    id: asset.id,
    url: asset.url,
    sourcePathOrUrl: getSourceImagePathOrUrl(asset),
    mediaType: asset.mediaType,
    thumbnailUrl: asset.thumbnailUrl,
    width: asset.width,
    height: asset.height,
    prompt: asset.prompt,
    providerId: asset.providerId,
    modelId: asset.modelId,
    createdAt: asset.createdAt,
    aiGenerated: asset.aiGenerated
  };
}

function normalizeGeneratedAssetUrl(asset: GeneratedImageAsset): GeneratedImageAsset {
  if (!isTauri()) {
    return asset;
  }

  const url = shouldUseUrlAsIs(asset.url) ? asset.url : convertFileSrc(asset.url);
  const thumbnailUrl =
    asset.thumbnailUrl && !shouldUseUrlAsIs(asset.thumbnailUrl)
      ? convertFileSrc(asset.thumbnailUrl)
      : asset.thumbnailUrl;

  return {
    ...asset,
    url,
    sourcePathOrUrl:
      asset.sourcePathOrUrl ?? (shouldUseUrlAsIs(asset.url) ? undefined : asset.url),
    thumbnailUrl
  };
}

function getCanvasAiActionLabel(action: CanvasAiActionKind) {
  if (action === "remove_background") {
    return "去除背景";
  }

  if (action === "upscale") {
    return "无损放大";
  }

  if (action === "expand") {
    return "图片扩展";
  }

  return "AI 橡皮擦";
}

function getCanvasAiActionHistoryLabel(
  action: CanvasAiActionKind,
  upscaleTarget?: CanvasUpscaleRequest,
  expand?: CanvasImageExpandRequest
) {
  if (action === "upscale" && upscaleTarget) {
    return `AI 无损放大至 ${getCanvasUpscaleLabel(upscaleTarget.target)}`;
  }

  if (action === "expand" && expand) {
    return `AI 图片扩展至 ${expand.targetWidth} × ${expand.targetHeight}`;
  }

  return `AI ${getCanvasAiActionLabel(action).replace(/^AI /, "")}`;
}

function normalizeLocalImportedAssetUrl(asset: InspirationAsset): InspirationAsset {
  if (!isTauri() || shouldUseUrlAsIs(asset.imageUrl)) {
    return asset;
  }

  const imageUrl = convertFileSrc(asset.imageUrl);
  const thumbnailUrl =
    asset.thumbnailUrl && !shouldUseUrlAsIs(asset.thumbnailUrl)
      ? convertFileSrc(asset.thumbnailUrl)
      : asset.thumbnailUrl;

  return {
    ...asset,
    imageUrl,
    thumbnailUrl: thumbnailUrl ?? imageUrl
  };
}

function normalizeImportedAssetsForInsert(assets: InspirationAsset[]) {
  const now = new Date().toISOString();
  return assets.map((asset, index) =>
    normalizeLocalImportedAssetUrl({
      ...asset,
      capturedAt: getSortableIsoTimestamp(asset.capturedAt, now, index),
      updatedAt: getSortableIsoTimestamp(asset.updatedAt, now, index)
    })
  );
}

function normalizeStoredInspirationAssetsForDisplay(assets: InspirationAsset[]) {
  return sortAssetsNewestFirst(
    assets.map((asset) => {
      if (asset.sourceType !== "local-upload" && asset.sourceType !== "clipboard") {
        return asset;
      }

      const normalizedCapturedAt = normalizeStoredIsoTimestamp(asset.capturedAt);
      const normalizedUpdatedAt = normalizeStoredIsoTimestamp(asset.updatedAt);

      return normalizeLocalImportedAssetUrl({
        ...asset,
        capturedAt: normalizedCapturedAt ?? asset.capturedAt,
        updatedAt:
          normalizedUpdatedAt ?? normalizedCapturedAt ?? asset.updatedAt
      });
    })
  );
}

function sortAssetsNewestFirst(assets: InspirationAsset[]) {
  return [...assets].sort((first, second) => {
    const dateCompare =
      Date.parse(second.capturedAt) - Date.parse(first.capturedAt);

    if (dateCompare !== 0 && Number.isFinite(dateCompare)) {
      return dateCompare;
    }

    return second.id.localeCompare(first.id);
  });
}

function getSortableIsoTimestamp(value: string | undefined, fallbackIso: string, index: number) {
  const normalized = normalizeStoredIsoTimestamp(value);
  if (normalized) {
    return normalized;
  }

  return new Date(Date.parse(fallbackIso) - index).toISOString();
}

function normalizeStoredIsoTimestamp(value: string | undefined) {
  if (!value) {
    return null;
  }

  const parsedTime = Date.parse(value);
  if (Number.isFinite(parsedTime)) {
    return new Date(parsedTime).toISOString();
  }

  const numericTime = Number(value.replace(/Z$/, ""));
  if (Number.isFinite(numericTime) && numericTime > 0) {
    return new Date(numericTime).toISOString();
  }

  return null;
}

function getLocalImportedAssetKey(asset: InspirationAsset) {
  return asset.filePath || asset.originalImageUrl || asset.sourceUrl || asset.imageUrl;
}

function getLocalFileDropSignature(input: LocalFileDropImportInput) {
  if (input.kind === "paths") {
    return [...input.paths].sort().join("\n");
  }

  return input.files
    .map((file) => `${file.name}:${file.size}:${file.lastModified}`)
    .sort()
    .join("\n");
}

function isEmptyLocalFileDropImportInput(input: LocalFileDropImportInput) {
  return input.kind === "paths" ? input.paths.length === 0 : input.files.length === 0;
}

function getTauriDragDropPayloadPaths(payload: TauriDragDropPayload) {
  if (payload.type === "enter" || payload.type === "drop") {
    return payload.paths ?? [];
  }

  return [];
}

function hasLocalDropFiles(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) {
    return false;
  }

  if (dataTransfer.files.length > 0) {
    return true;
  }

  return Array.from(dataTransfer.types).includes("Files");
}

function getDroppedLocalFilePaths(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) {
    return [];
  }

  return Array.from(dataTransfer.files)
    .map((file) => getDroppedFilePath(file))
    .filter((path): path is string => isAbsoluteLocalFilePath(path));
}

function getDroppedLocalFiles(dataTransfer: DataTransfer | null) {
  if (!dataTransfer) {
    return [];
  }

  const files = Array.from(dataTransfer.files);
  if (files.length > 0) {
    return files.filter(isSupportedLocalDropFile);
  }

  return Array.from(dataTransfer.items)
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))
    .filter(isSupportedLocalDropFile);
}

function getDroppedFilePath(file: File) {
  const candidate = file as File & {
    path?: string;
    webkitRelativePath?: string;
  };

  return candidate.path || "";
}

function isAbsoluteLocalFilePath(path: string) {
  return path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path);
}

function isSupportedLocalDropFile(file: File) {
  if (file.size > LOCAL_FILE_DROP_CONTENT_MAX_BYTES) {
    return false;
  }

  const mimeType = file.type.toLowerCase();
  if (mimeType.startsWith("image/") || mimeType.startsWith("video/")) {
    return true;
  }

  const extension = getFileNameExtension(file.name);
  return (
    SUPPORTED_LOCAL_DROP_IMAGE_EXTENSIONS.has(extension) ||
    SUPPORTED_LOCAL_DROP_VIDEO_EXTENSIONS.has(extension)
  );
}

function getFileNameExtension(fileName: string) {
  const extension = fileName.split(".").pop();
  return extension ? extension.toLowerCase() : "";
}

function readFileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const [, base64 = ""] = result.split(",");
      resolve(base64);
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("无法读取拖入文件。"));
    };
    reader.readAsDataURL(file);
  });
}

function getClipboardFileName(file: File, index: number) {
  if (file.name.trim()) {
    return file.name;
  }

  const extension = getClipboardFileExtension(file.type);
  const mediaLabel = file.type.startsWith("video/") ? "video" : "image";
  return `clipboard-${mediaLabel}-${index + 1}.${extension}`;
}

function getClipboardFileExtension(mimeType: string) {
  const normalizedType = mimeType.toLowerCase();
  if (normalizedType === "image/jpeg") {
    return "jpg";
  }

  const extension = normalizedType.split("/")[1]?.split(";")[0];
  return extension || "png";
}

function getClipboardMediaHistoryLabel(assets: GeneratedImageAsset[]) {
  const imageCount = assets.filter((asset) => asset.mediaType !== "video").length;
  const videoCount = assets.length - imageCount;
  if (imageCount > 0 && videoCount === 0) {
    return "粘贴图片";
  }

  if (videoCount > 0 && imageCount === 0) {
    return "粘贴视频";
  }

  return "粘贴媒体素材";
}

function getClipboardMediaToastMessage(assets: GeneratedImageAsset[]) {
  const imageCount = assets.filter((asset) => asset.mediaType !== "video").length;
  const videoCount = assets.length - imageCount;
  if (assets.length === 1 && imageCount === 1) {
    return "已粘贴 1 张图片到画布。";
  }

  if (assets.length === 1 && videoCount === 1) {
    return "已粘贴 1 个视频到画布。";
  }

  return `已粘贴 ${assets.length} 个媒体素材到画布。`;
}

function withCommandTimeout<T>(
  command: Promise<CommandResult<T>>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<CommandResult<T>> {
  let timeoutId: number | undefined;
  const timeoutResult = new Promise<CommandResult<T>>((resolve) => {
    timeoutId = window.setTimeout(() => {
      resolve({
        ok: false,
        error: {
          code: "TAURI_COMMAND_TIMEOUT",
          message: timeoutMessage,
          retryable: true
        }
      });
    }, timeoutMs);
  });

  return Promise.race([command, timeoutResult]).finally(() => {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  });
}

function shouldUseUrlAsIs(url: string) {
  return (
    url.startsWith("asset:") ||
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:") ||
    url.startsWith("blob:") ||
    isAppRelativeUrl(url)
  );
}

function isAppRelativeUrl(url: string) {
  return url.startsWith("/mock-") || url.startsWith("/assets/");
}

function createCanvasDocumentFromProject(project: GeneratedProject): CanvasDocument {
  const assets = project.generatedImages.map((image) =>
    createCanvasAssetFromProjectImage(image, project.name)
  );

  return {
    id: project.canvasId ?? `canvas-${project.id}`,
    name: project.name,
    projectId: project.id,
    assets,
    nodes: createCanvasNodes(assets, 120, 120),
    selectedNodeId: null,
    viewport: createInitialCanvasViewport(),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt
  };
}

function createCanvasAssetFromProjectImage(
  image: GeneratedProjectImage,
  projectName: string
): GeneratedImageAsset {
  return {
    id: image.id,
    url: image.url,
    sourcePathOrUrl: getImageSourcePathOrUrl(image),
    mediaType: image.mediaType,
    thumbnailUrl: image.thumbnailUrl,
    width: image.width,
    height: image.height,
    prompt: image.prompt ?? projectName,
    providerId: image.providerId ?? "unknown",
    modelId: image.modelId,
    createdAt: image.createdAt,
    aiGenerated: image.aiGenerated,
    moderationStatus: "passed"
  };
}

function createInitialCanvasViewport(): CanvasViewportState {
  return {
    panX: 260,
    panY: 140,
    zoom: 1
  };
}

function getProjectNameFromPrompt(prompt: string) {
  const normalized = prompt.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return "未命名生成项目";
  }

  return normalized.length > 18 ? `${normalized.slice(0, 18)}...` : normalized;
}

function createId(prefix: string) {
  const randomId =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  return `${prefix}-${randomId}`;
}

function getCanvasHistorySignature(
  label: string,
  before: CanvasDocument,
  after: CanvasDocument
) {
  return JSON.stringify({
    label,
    before: getCanvasHistoryComparableState(before),
    after: getCanvasHistoryComparableState(after)
  });
}

function getCanvasHistorySteps(
  history: CanvasHistoryState,
  currentDocument: CanvasDocument | null
): CanvasHistoryStep[] {
  if (!currentDocument) {
    return [];
  }

  const entries = [...history.past, ...history.future];
  const initialDocument = entries[0]?.before ?? currentDocument;
  const initialCreatedAt = entries[0]?.createdAt ?? currentDocument.updatedAt;
  const currentStepIndex = history.past.length;
  const steps: CanvasHistoryStep[] = [
    {
      id: "initial",
      label: "初始画布",
      document: initialDocument,
      createdAt: initialCreatedAt,
      kind: "initial",
      status: getHistoryStepStatus(0, currentStepIndex)
    }
  ];

  entries.forEach((entry, index) => {
    const stepIndex = index + 1;
    steps.push({
      id: entry.id,
      label: entry.label,
      document: entry.after,
      createdAt: entry.createdAt,
      kind: "change",
      status: getHistoryStepStatus(stepIndex, currentStepIndex)
    });
  });

  return steps;
}

function getUndoCanvasSession(
  history: CanvasHistoryState
): CanvasHistorySession | null {
  const entry = history.past.at(-1);
  if (!entry) {
    return null;
  }

  return {
    document: toCanvasHistorySessionDocument(entry.before),
    history: {
      past: history.past.slice(0, -1),
      future: [entry, ...history.future].slice(0, history.limit),
      limit: history.limit
    }
  };
}

function getRedoCanvasSession(
  history: CanvasHistoryState
): CanvasHistorySession | null {
  const entry = history.future[0];
  if (!entry) {
    return null;
  }

  return {
    document: toCanvasHistorySessionDocument(entry.after),
    history: {
      past: [...history.past, entry].slice(-history.limit),
      future: history.future.slice(1),
      limit: history.limit
    }
  };
}

function getJumpCanvasSession(
  history: CanvasHistoryState,
  stepIndex: number,
  currentDocument: CanvasDocument | null
): CanvasHistorySession | null {
  const currentStepIndex = history.past.length;
  if (stepIndex === currentStepIndex) {
    return null;
  }

  const entries = [...history.past, ...history.future];
  const initialDocument = entries[0]?.before ?? currentDocument;
  const targetDocument =
    stepIndex === 0 ? initialDocument : entries[stepIndex - 1]?.after;
  if (!targetDocument || stepIndex < 0 || stepIndex > entries.length) {
    return null;
  }

  return {
    document: toCanvasHistorySessionDocument(targetDocument),
    history: {
      past: entries.slice(0, stepIndex),
      future: entries.slice(stepIndex),
      limit: history.limit
    }
  };
}

type CanvasHistorySession = {
  document: CanvasDocument;
  history: CanvasHistoryState;
};

function toCanvasHistorySessionDocument(document: CanvasDocument): CanvasDocument {
  return {
    ...document,
    selectedNodeId: null
  };
}

function getHistoryStepStatus(
  stepIndex: number,
  currentStepIndex: number
): CanvasHistoryStep["status"] {
  if (stepIndex < currentStepIndex) {
    return "past";
  }
  if (stepIndex > currentStepIndex) {
    return "future";
  }
  return "current";
}

function getCanvasHistoryComparableState(document: CanvasDocument) {
  return {
    id: document.id,
    name: document.name,
    assets: document.assets.map((asset) => asset.id),
    nodes: document.nodes.map((node) => {
      const bounds = {
        id: node.id,
        type: node.type,
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
        rotation: node.rotation,
        locked: node.locked
      };

      if (isCanvasImageNode(node)) {
        return { ...bounds, assetId: node.assetId };
      }

      if (node.type === "text") {
        return {
          ...bounds,
          text: node.text,
          fontSize: node.fontSize,
          fontWeight: node.fontWeight,
          color: node.color,
          align: node.align
        };
      }

      if (node.type === "shape") {
        return {
          ...bounds,
          shape: node.shape,
          fill: node.fill,
          stroke: node.stroke,
          strokeWidth: node.strokeWidth
        };
      }

      if (node.type === "marker") {
        return {
          ...bounds,
          label: node.label,
          markerIndex: node.markerIndex,
          color: node.color,
          linkedImageNodeId: node.linkedImageNodeId,
          imageRelativePoint: node.imageRelativePoint
        };
      }

      if (node.type === "frame") {
        return {
          ...bounds,
          fill: node.fill,
          stroke: node.stroke,
          strokeWidth: node.strokeWidth,
          note: node.note
        };
      }

      return {
        ...bounds,
        points: node.points,
        stroke: node.stroke,
        strokeWidth: node.strokeWidth
      };
    })
  };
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

function createInspirationAssetFromBrowserCapture(
  pendingCapture: PendingBrowserCapture
): InspirationAsset {
  const capture = pendingCapture.capture;
  const metadataCapture = {
    ...capture,
    image: {
      ...capture.image,
      byteSize: pendingCapture.byteSize ?? capture.image.byteSize,
      mimeType: pendingCapture.mimeType ?? capture.image.mimeType,
      sha256: pendingCapture.sha256 ?? capture.image.sha256,
      captureFallback:
        capture.image.captureFallback ??
        (capture.image.dataUrl ? "original-bytes" : undefined)
    }
  };
  const title = getBrowserCaptureTitle(capture);
  const width =
    capture.image.naturalWidth ?? capture.image.renderedWidth ?? 900;
  const height =
    capture.image.naturalHeight ?? capture.image.renderedHeight ?? 600;
  const description = getBrowserCaptureDescription(capture);
  const keywords = getBrowserCaptureKeywords(capture);
  const imageUrl = getBrowserCaptureDisplayUrl(pendingCapture);
  const mediaType = getBrowserCaptureMediaType(pendingCapture);

  return {
    id: pendingCapture.assetId,
    mediaType,
    title,
    imageUrl,
    thumbnailUrl: imageUrl,
    filePath: pendingCapture.localPath ?? "",
    thumbnailPath: pendingCapture.localPath ?? imageUrl,
    sourceUrl: capture.page.url,
    sourceTitle: capture.page.title,
    sourceSite: capture.page.origin,
    sourceType: "browser-extension",
    sourcePageTitle: capture.page.title,
    sourceOrigin: capture.page.origin,
    originalImageUrl: capture.image.url,
    capturedMetadata: metadataCapture,
    width,
    height,
    dominantColors: ["#f4f4f5", "#d4d4d8", "#18181b"],
    tags: keywords.map((keyword) => ({
      id: `tag-capture-${keyword.toLowerCase().replace(/\s+/g, "-")}`,
      label: keyword,
      source: "ai"
    })),
    folderId: "all",
    status: "active",
    aiPromptTitle: title,
    aiPrompt: description,
    aiPromptKeywords: keywords,
    visualSearch: {
      caption: `${title}。${description}`,
      objects: [
        { label: "browser capture", confidence: 1 },
        { label: mediaType === "video" ? "web video" : "web image", confidence: 0.86 }
      ],
      sceneLabels: ["browser capture", mediaType === "video" ? "web video" : "web inspiration"],
      ocrText:
        capture.domContext.selectedText ??
        capture.domContext.nearestFigcaption ??
        capture.domContext.surroundingText ??
        "",
      semanticKeywords: [
        "浏览器采集",
        "网页灵感",
        ...keywords,
        capture.image.alt ?? "",
        capture.domContext.nearestFigcaption ?? ""
      ].filter(Boolean),
      indexedAt: pendingCapture.createdAt || capture.capturedAt,
      indexVersion: 1
    },
    embeddingStatus: "pending",
    moderationStatus: "pending",
    capturedAt: pendingCapture.createdAt || capture.capturedAt,
    updatedAt: pendingCapture.createdAt || capture.capturedAt
  };
}

function getBrowserCaptureDisplayUrl(pendingCapture: PendingBrowserCapture) {
  if (pendingCapture.localPath && isTauri()) {
    return convertFileSrc(pendingCapture.localPath);
  }

  return pendingCapture.capture.image.dataUrl ?? pendingCapture.capture.image.url;
}

function getBrowserCaptureMediaType(pendingCapture: PendingBrowserCapture) {
  const mimeType =
    pendingCapture.mimeType ?? pendingCapture.capture.image.mimeType ?? "";
  if (
    pendingCapture.capture.image.mediaType === "video" ||
    mimeType.startsWith("video/")
  ) {
    return "video";
  }

  return "image";
}

function getBrowserCaptureTitle(capture: Image2CaptureRequest) {
  const fallbackTitle =
    capture.image.mediaType === "video" ? "浏览器采集视频" : "浏览器采集图片";
  return (
    capture.image.title ||
    capture.image.alt ||
    capture.domContext.nearestFigcaption ||
    capture.page.title ||
    capture.image.fileName ||
    fallbackTitle
  ).slice(0, 80);
}

function getBrowserCaptureDescription(capture: Image2CaptureRequest) {
  const mediaLabel = capture.image.mediaType === "video" ? "视频" : "图片";
  const context = [
    capture.image.alt,
    capture.image.title,
    capture.domContext.nearestFigcaption,
    capture.domContext.surroundingText,
    capture.domContext.metaDescription,
    capture.page.title
  ]
    .filter(Boolean)
    .join("，");

  return context
    ? `这个${mediaLabel}来自 ${capture.page.title}，网页上下文包括：${context}。已进入待分析状态，后续会基于原素材补全更准确的 AI 标签和提示词。`
    : `这个${mediaLabel}来自浏览器采集，已进入待分析状态，后续会基于原素材补全 AI 标签和提示词。`;
}

function getBrowserCaptureKeywords(capture: Image2CaptureRequest) {
  const text = [
    capture.image.alt,
    capture.image.title,
    capture.domContext.nearestFigcaption,
    capture.domContext.surroundingText,
    capture.page.title
  ]
    .filter(Boolean)
    .join(" ");
  const keywords = ["浏览器采集"];
  if (capture.image.mediaType === "video") {
    keywords.push("视频素材");
  }

  if (/ui|界面|dashboard|app/i.test(text)) {
    keywords.push("UI灵感");
  }
  if (/brand|品牌|logo|poster|海报/i.test(text)) {
    keywords.push("品牌视觉");
  }
  if (/product|商品|包装|电商/i.test(text)) {
    keywords.push("产品图");
  }

  return Array.from(new Set(keywords)).slice(0, 4);
}
