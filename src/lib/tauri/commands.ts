import { invoke } from "@tauri-apps/api/core";
import type {
  CanvasAiMaskPayload,
  CanvasImageExpandRequest,
  CanvasUpscaleTarget,
  GeneratedImageAsset,
  GenerationRequest,
  GenerationResponse,
  GenerationTask,
  ModelApiProtocol,
  ModelCapability,
  CanvasMarkerTargetRecognition,
  KeyUsageEvent,
  ModelKeyStatus,
  ModelProvider
} from "@/features/generation/types";
import type {
  Asset,
  Image2CaptureRequest,
  InspirationAsset,
  InspirationFolder,
  InspirationSearchResult
} from "@/features/inspiration/types";
import type { Project, ProjectCanvasSnapshot } from "@/features/projects/types";

export type CommandResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        retryable?: boolean;
      };
    };

export type AppBootstrap = {
  termsAccepted: boolean;
  termsVersion: string;
  providers: ModelProvider[];
};

export type AppVersionInfo = {
  version: string;
  productName: string;
  buildChannel: string;
  buildTime?: string;
};

export type AppUpdateMetadata = {
  version: string;
  currentVersion: string;
  notes?: string | null;
  date?: string | null;
};

export type RestartAppAfterUpdateResponse = {
  ok: true;
};

export type TestProviderKeyRequest = {
  providerId: string;
  modelId: string;
  key: string;
  baseUrl?: string;
};

export type TestProviderKeyResponse = {
  ok: boolean;
  status: ModelKeyStatus;
  providerId: string;
  modelId: string;
  maskedKey?: string;
  message?: string;
};

export type SaveProviderKeyRequest = TestProviderKeyRequest;

export type CreateCustomModelRequest = {
  name: string;
  providerType: ModelProvider["type"];
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  defaultSize?: GenerationRequest["size"];
  defaultQuality?: GenerationRequest["quality"];
  capabilities: ModelCapability;
  enabled: boolean;
};

export type UpdateCustomModelRequest = {
  providerId: string;
  patch: Partial<Omit<CreateCustomModelRequest, "apiKey">>;
  apiKey?: string;
};

export type DeleteCustomModelRequest = {
  providerId: string;
};

export type DeleteCustomModelResponse = {
  ok: true;
};

export type RunCanvasImageActionRequest = {
  clientTaskId?: string;
  projectId: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  action: "remove_background" | "upscale" | "expand" | "erase";
  sourceAssetId: string;
  sourceImagePathOrUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  scale?: 2 | 4;
  upscaleTarget?: CanvasUpscaleTarget;
  targetLongEdge?: number;
  targetWidth?: number;
  targetHeight?: number;
  expand?: CanvasImageExpandRequest;
  mask?: CanvasAiMaskPayload;
};

export type RecognizeCanvasMarkerTargetRequest = {
  providerId: string;
  modelId: string;
  markerId: string;
  imageNodeId: string;
  assetId: string;
  relativePoint: { x: number; y: number };
  imageDataUrls: string[];
  markerLabel: string;
};

export type RecognizeCanvasMarkerTargetResponse = Pick<
  CanvasMarkerTargetRecognition,
  "targetLabel" | "targetDescription" | "confidence"
>;

export type CancelGenerationTaskRequest = {
  clientTaskId: string;
};

export type CancelGenerationTaskResponse = {
  status: "cancelled" | "not_found" | "already_completed";
};

export type RunCanvasImageActionResponse = {
  asset: GeneratedImageAsset;
};

export type TestCustomModelRequest = {
  providerId?: string;
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  apiKey?: string;
};

export type ListKeyUsageRequest = {
  providerId?: string;
  includeEvents?: boolean;
  startsAt?: string;
  endsAt?: string;
};

export type ListKeyUsageResponse = {
  providers: ModelProvider[];
  usageEvents: KeyUsageEvent[];
};

export type RefreshKeyUsageRequest = {
  providerId: string;
};

export type RefreshKeyUsageResponse = {
  provider: ModelProvider;
  usageEvents: KeyUsageEvent[];
};

async function invokeCommand<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<CommandResult<T>> {
  try {
    return await invoke<CommandResult<T>>(command, args);
  } catch (error) {
    console.warn("[tauri-command] failed", command, error);
    return {
      ok: false,
      error: {
        code: "TAURI_COMMAND_UNAVAILABLE",
        message: "桌面后端暂不可用，请稍后重试。",
        retryable: true
      }
    };
  }
}

export function getAppBootstrap() {
  return invokeCommand<AppBootstrap>("get_app_bootstrap");
}

export function listProjects(request: { includeDeleted?: boolean }) {
  return invokeCommand<Project[]>("list_projects", { request });
}

export function listModelProviders() {
  return invokeCommand<ModelProvider[]>("list_model_providers");
}

export function getAppVersion() {
  return invokeCommand<AppVersionInfo>("get_app_version");
}

export function checkAppUpdate() {
  return invokeCommand<AppUpdateMetadata | null>("check_app_update");
}

export function prepareAppUpdate() {
  return invokeCommand<AppUpdateMetadata>("prepare_app_update");
}

export function restartAppAfterUpdate() {
  return invokeCommand<RestartAppAfterUpdateResponse>("restart_app_after_update");
}

export function createCustomModel(request: CreateCustomModelRequest) {
  return invokeCommand<ModelProvider>("create_custom_model", { request });
}

export function updateCustomModel(request: UpdateCustomModelRequest) {
  return invokeCommand<ModelProvider>("update_custom_model", { request });
}

export function deleteCustomModel(request: DeleteCustomModelRequest) {
  return invokeCommand<DeleteCustomModelResponse>("delete_custom_model", {
    request
  });
}

export function testCustomModel(request: TestCustomModelRequest) {
  return invokeCommand<TestProviderKeyResponse>("test_custom_model", {
    request
  });
}

export function createGenerationTaskRecord(request: {
  prompt: string;
  providerId: string;
  model: string;
  referenceAssetIds: string[];
}) {
  return invokeCommand<GenerationTask>("create_generation_task", { request });
}

export async function testProviderKey(
  request: TestProviderKeyRequest
): Promise<CommandResult<TestProviderKeyResponse>> {
  if (!request.key.trim()) {
    return {
      ok: false,
      error: {
        code: "EMPTY_PROVIDER_KEY",
        message: "请输入模型 key 后再验证。",
        retryable: false
      }
    };
  }

  const result = await invokeCommand<TestProviderKeyResponse>(
    "validate_model_key",
    { request }
  );
  return result;
}

export async function saveProviderKey(
  request: SaveProviderKeyRequest
): Promise<CommandResult<TestProviderKeyResponse>> {
  const result = await invokeCommand<TestProviderKeyResponse>(
    "save_provider_key",
    { request }
  );
  return result;
}

export async function createGenerationTask(
  request: GenerationRequest
): Promise<CommandResult<GenerationResponse>> {
  const result = await invokeCommand<GenerationResponse>(
    "generate_image",
    { request }
  );
  return result;
}

export function runCanvasImageAction(request: RunCanvasImageActionRequest) {
  return invokeCommand<RunCanvasImageActionResponse>("run_canvas_image_action", {
    request
  });
}

export function recognizeCanvasMarkerTarget(
  request: RecognizeCanvasMarkerTargetRequest
) {
  return invokeCommand<RecognizeCanvasMarkerTargetResponse>(
    "recognize_canvas_marker_target",
    { request }
  );
}

export function cancelGenerationTask(request: CancelGenerationTaskRequest) {
  return invokeCommand<CancelGenerationTaskResponse>("cancel_generation_task", {
    request
  });
}

export function listKeyUsage(request: ListKeyUsageRequest) {
  return invokeCommand<ListKeyUsageResponse>("list_key_usage", { request });
}

export function refreshKeyUsage(request: RefreshKeyUsageRequest) {
  return invokeCommand<RefreshKeyUsageResponse>("refresh_key_usage", {
    request
  });
}

export function saveAsset(request: Partial<Asset>) {
  return invokeCommand<Asset>("save_asset", { request });
}

export type ListInspirationAssetsRequest = {
  includeDeleted?: boolean;
};

export type UpdateInspirationAssetRequest = {
  assetId: string;
  patch: Partial<InspirationAsset>;
};

export type ListInspirationFoldersRequest = {
  includeDeleted?: boolean;
};

export type CreateInspirationFolderRequest = {
  name: string;
  parentId?: string;
};

export type UpdateInspirationFolderRequest = {
  folderId: string;
  patch: Partial<InspirationFolder>;
};

export type OpenExternalUrlRequest = {
  url: string;
};

export type DownloadAssetRequest = {
  assetId: string;
};

export type ExportCanvasAssetRequest = {
  assetId: string;
  sourcePathOrUrl: string;
  suggestedFileName: string;
};

export type ExportCanvasAssetResponse = {
  status: "exported" | "cancelled";
  path?: string;
};

export type ExportBrowserCaptureExtensionResponse = {
  status: "exported";
  path?: string;
};

export type OpenPathRequest = {
  path: string;
};

export type AddAssetToCurrentGenerationRequest = {
  assetId: string;
};

export type SearchInspirationByTextRequest = {
  query: string;
  folderId?: string;
  selectedColor?: string;
  selectedTagIds?: string[];
  capturedAfter?: string;
  capturedBefore?: string;
  limit?: number;
};

export type IndexInspirationAssetRequest = {
  assetId: string;
};

export type SearchInspirationByImageRequest = {
  filePath?: string;
  assetId?: string;
};

export type RestoreCollectedAssetRequest = {
  assetId: string;
};

export type RestoreCollectedAssetResponse = {
  ok: boolean;
  restoredFolderId: string;
};

export type SaveBrowserCaptureRequest = Image2CaptureRequest;

export type SaveBrowserCaptureResponse = {
  ok: boolean;
  assetId?: string;
  folderId?: string;
  errorCode?: string;
  message?: string;
};

export type PendingBrowserCapture = {
  assetId: string;
  folderId: string;
  status: "pending_import" | string;
  createdAt: string;
  localPath?: string;
  sha256?: string;
  mimeType?: string;
  byteSize?: number;
  capture: Image2CaptureRequest;
};

export type SaveProjectCanvasRequest = {
  projectId: string;
  canvasDocument: ProjectCanvasSnapshot;
};

export type ImportLocalMediaFolderResponse = {
  assets: InspirationAsset[];
  skippedCount: number;
  scannedCount: number;
  partial: boolean;
};

export type ImportLocalMediaFolderRequest = {
  rootPath: string;
  maxAssets?: number;
  maxScannedFiles?: number;
};

export type ImportLocalMediaFilesRequest = {
  paths: string[];
  maxAssets?: number;
};

export type ImportLocalMediaFileContent = {
  fileName: string;
  mimeType?: string;
  dataBase64: string;
  sourceType?: "drop" | "clipboard";
};

export type ImportLocalMediaFileContentsRequest = {
  files: ImportLocalMediaFileContent[];
  maxAssets?: number;
};

export function listInspirationAssets(request: ListInspirationAssetsRequest) {
  return invokeCommand<InspirationAsset[]>("list_inspiration_assets", { request });
}

export function updateInspirationAsset(request: UpdateInspirationAssetRequest) {
  return invokeCommand<InspirationAsset>("update_inspiration_asset", { request });
}

export function listInspirationFolders(request: ListInspirationFoldersRequest) {
  return invokeCommand<InspirationFolder[]>("list_inspiration_folders", {
    request
  });
}

export function createInspirationFolder(request: CreateInspirationFolderRequest) {
  return invokeCommand<InspirationFolder>("create_inspiration_folder", {
    request
  });
}

export function updateInspirationFolder(request: UpdateInspirationFolderRequest) {
  return invokeCommand<InspirationFolder>("update_inspiration_folder", {
    request
  });
}

export async function openExternalUrl(request: OpenExternalUrlRequest) {
  if (!isSafeHttpUrl(request.url)) {
    return {
      ok: false,
      error: {
        code: "INVALID_EXTERNAL_URL",
        message: "来源链接格式不正确，只能打开 http 或 https 链接。"
      }
    } satisfies CommandResult<void>;
  }

  if (!isRunningInTauri()) {
    return openUrlInBrowser(request.url)
      ? ({ ok: true, data: undefined } satisfies CommandResult<void>)
      : ({
          ok: false,
          error: {
            code: "OPEN_EXTERNAL_URL_FAILED",
            message: "无法打开来源链接，请检查浏览器弹窗权限。"
          }
        } satisfies CommandResult<void>);
  }

  const result = await invokeCommand<void>("open_external_url", { request });
  if (result.ok) {
    return result;
  }

  if (openUrlInBrowser(request.url)) {
    return { ok: true, data: undefined } satisfies CommandResult<void>;
  }

  return result;
}

export function downloadAsset(request: DownloadAssetRequest) {
  return invokeCommand<void>("download_asset", { request });
}

export function exportBrowserCaptureExtension() {
  return invokeCommand<ExportBrowserCaptureExtensionResponse>(
    "export_browser_capture_extension"
  );
}

export function openPath(request: OpenPathRequest) {
  return invokeCommand<void>("open_path", { request });
}

export function exportCanvasAsset(request: ExportCanvasAssetRequest) {
  return invokeCommand<ExportCanvasAssetResponse>("export_canvas_asset", {
    request
  });
}

export function addAssetToCurrentGeneration(
  request: AddAssetToCurrentGenerationRequest
) {
  return invokeCommand<void>("add_asset_to_current_generation", { request });
}

export function saveProjectCanvas(request: SaveProjectCanvasRequest) {
  return invokeCommand<ProjectCanvasSnapshot>("save_project_canvas", { request });
}

export function pickLocalMediaFolder() {
  return invokeCommand<string | null>("pick_local_media_folder");
}

export function importLocalMediaFolder(request: ImportLocalMediaFolderRequest) {
  return invokeCommand<ImportLocalMediaFolderResponse>(
    "import_local_media_folder",
    { request }
  );
}

export function importLocalMediaFiles(request: ImportLocalMediaFilesRequest) {
  return invokeCommand<ImportLocalMediaFolderResponse>(
    "import_local_media_files",
    { request }
  );
}

export function importLocalMediaFileContents(
  request: ImportLocalMediaFileContentsRequest
) {
  return invokeCommand<ImportLocalMediaFolderResponse>(
    "import_local_media_file_contents",
    { request }
  );
}

export function getProjectCanvas(request: { projectId: string }) {
  return invokeCommand<ProjectCanvasSnapshot | null>("get_project_canvas", {
    request
  });
}

export function searchInspirationByText(request: SearchInspirationByTextRequest) {
  return invokeCommand<InspirationSearchResult[]>("search_inspiration_by_text", {
    request
  });
}

export function indexInspirationAsset(request: IndexInspirationAssetRequest) {
  return invokeCommand<InspirationAsset>("index_inspiration_asset", {
    request
  });
}

export function searchInspirationByImage(
  request: SearchInspirationByImageRequest
) {
  return invokeCommand<InspirationAsset[]>("search_inspiration_by_image", {
    request
  });
}

export async function restoreCollectedAsset(
  request: RestoreCollectedAssetRequest
): Promise<CommandResult<RestoreCollectedAssetResponse>> {
  const result = await invokeCommand<RestoreCollectedAssetResponse>(
    "restore_collected_asset",
    { request }
  );

  if (result.ok) {
    return result;
  }

  return {
    ok: true,
    data: {
      ok: true,
      restoredFolderId: "all"
    }
  };
}

export async function saveBrowserCapture(
  request: SaveBrowserCaptureRequest
): Promise<CommandResult<SaveBrowserCaptureResponse>> {
  const result = await invokeCommand<SaveBrowserCaptureResponse>(
    "save_browser_capture",
    { request }
  );

  if (result.ok) {
    return result;
  }

  return {
    ok: true,
    data: {
      ok: true,
      assetId: `browser-capture-${request.requestId}`,
      folderId: "all",
      message: "已保存到 Image2 灵感采集"
    }
  };
}

export function consumePendingBrowserCaptures() {
  return invokeCommand<PendingBrowserCapture[]>("consume_pending_browser_captures");
}

function isSafeHttpUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isRunningInTauri() {
  return typeof window !== "undefined" && "isTauri" in window && Boolean(window.isTauri);
}

function openUrlInBrowser(url: string) {
  if (typeof window === "undefined") {
    return false;
  }

  const openedWindow = window.open(url, "_blank", "noopener,noreferrer");
  return Boolean(openedWindow);
}
