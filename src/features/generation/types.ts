export type ModelKeyStatus =
  | "missing"
  | "validating"
  | "valid"
  | "invalid"
  | "model_not_available"
  | "quota_exceeded"
  | "rate_limited"
  | "network_error";

export type KeyBillingMode =
  | "bring_your_own_key"
  | "subscription"
  | "credit_pack"
  | "usage_based"
  | "trial"
  | "team_shared"
  | "unknown";

export type ModelProviderSource = "builtin" | "user";

export type ModelApiProtocol =
  | "openai_images"
  | "openai_videos"
  | "openai_responses"
  | "image2_proxy"
  | "custom_http";

export type CanvasAiActionKind =
  | "remove_background"
  | "upscale"
  | "expand"
  | "erase";

export type CanvasUpscaleTarget =
  | "2k"
  | "3k"
  | "4k"
  | "5k"
  | "6k"
  | "7k"
  | "8k";

export type CanvasUpscaleRequest = {
  target: CanvasUpscaleTarget;
  targetLongEdge: number;
  targetWidth: number;
  targetHeight: number;
};

export type CanvasImageExpandRequest = {
  topPx: number;
  rightPx: number;
  bottomPx: number;
  leftPx: number;
  targetWidth: number;
  targetHeight: number;
  originalOffsetX: number;
  originalOffsetY: number;
  prompt?: string;
};

export type CanvasAiActionRunOptions = {
  upscale?: CanvasUpscaleRequest;
  expand?: CanvasImageExpandRequest;
};

export type CanvasAiActionCapability = {
  removeBackground: boolean;
  upscale: boolean;
  expand: boolean;
  erase: boolean;
  fusion: boolean;
  maxInputBytes?: number;
  maxMaskBytes?: number;
  maxExpandWidth?: number;
  maxExpandHeight?: number;
  maxFusionImages?: number;
  supportedInputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  supportedMaskFormats?: Array<"png">;
  supportedOutputFormats?: Array<"png" | "webp" | "jpg" | "jpeg">;
  upscaleScales?: Array<2 | 4>;
};

export type CanvasInstructionMode =
  | "auto"
  | "text_to_image"
  | "selected_image_edit"
  | "canvas_annotated_edit"
  | "multi_image_fusion"
  | "text_to_video"
  | "image_to_video";

export type CanvasSelectedImageInput = {
  nodeId: string;
  assetId: string;
  sourcePathOrUrl: string;
  width: number;
  height: number;
  canvasX: number;
  canvasY: number;
  canvasWidth: number;
  canvasHeight: number;
};

export type CanvasAnnotationContext = {
  imageNodeId: string;
  screenshotPathOrUrl?: string;
  textNotes: Array<{
    nodeId: string;
    text: string;
    x: number;
    y: number;
  }>;
  arrows: Array<{
    nodeId: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
    targetNodeId?: string;
    imageTarget?: { x: number; y: number };
    imageRelativeTarget?: { x: number; y: number };
  }>;
  brushMarks: Array<{
    nodeId: string;
    bounds: { x: number; y: number; width: number; height: number };
    pathPoints?: Array<{ x: number; y: number }>;
    imageBounds?: { x: number; y: number; width: number; height: number };
    imageRelativeBounds?: { x: number; y: number; width: number; height: number };
    color?: string;
    gestureKind?: CanvasAnnotationGestureKind;
    linkedImages?: CanvasImageLink[];
    arrowLike?: {
      from: { x: number; y: number };
      to: { x: number; y: number };
      confidence: number;
    };
  }>;
  markers: CanvasMarkerContext[];
};

export type CanvasAnnotationGestureKind =
  | "lasso"
  | "brush_arrow"
  | "underline"
  | "scribble"
  | "unknown";

export type CanvasImageLink = {
  imageNodeId: string;
  role: "source_subject" | "target_scene" | "reference" | "unknown";
  relativeBounds?: { x: number; y: number; width: number; height: number };
  relativePoint?: { x: number; y: number };
  confidence: number;
};

export type CanvasAnnotationIntent =
  | "image_fusion"
  | "erase_marked_area"
  | "edit_marked_area"
  | "add_object_to_marked_area"
  | "change_style"
  | "remove_background"
  | "upscale"
  | "unknown";

export type CanvasSelectionContext = {
  primaryImageNodeId?: string;
  selectedNodeIds: string[];
  imageNodes: CanvasSelectedImageInput[];
  textNotes: CanvasAnnotationContext["textNotes"];
  arrows: CanvasAnnotationContext["arrows"];
  brushMarks: CanvasAnnotationContext["brushMarks"];
  markers: CanvasAnnotationContext["markers"];
  screenshotPathOrUrl?: string;
  intent?: CanvasAnnotationIntent;
  summary?: string;
};

export type CanvasMarkerContext = {
  nodeId: string;
  label: string;
  markerIndex: number;
  x: number;
  y: number;
  linkedImageNodeId?: string;
  imageTarget?: { x: number; y: number };
  imageRelativeTarget?: { x: number; y: number };
};

export type CanvasMarkerTargetRecognitionStatus =
  | "recognizing"
  | "recognized"
  | "failed";

export type CanvasMarkerTargetRecognition = {
  markerId: string;
  imageNodeId: string;
  assetId: string;
  relativePoint: { x: number; y: number };
  targetLabel: string;
  targetDescription?: string;
  confidence?: number;
  updatedAt: string;
};

export type CanvasAiMaskPayload = {
  dataBase64: string;
  width: number;
  height: number;
  mimeType: "image/png";
};

export type CanvasFusionImageRole =
  | "target_scene"
  | "source_subject"
  | "reference_context";

export type CanvasFusionImageInput = CanvasSelectedImageInput & {
  label: string;
  role: CanvasFusionImageRole;
  confidence: number;
  linkedAnnotationNodeIds: string[];
  subjectMask?: CanvasAiMaskPayload;
};

export type CanvasFusionPlacement = {
  sourceImageNodeId: string;
  targetImageNodeId: string;
  arrowNodeId?: string;
  sourceMarkerNodeId?: string;
  targetMarkerNodeId?: string;
  brushNodeIds: string[];
  targetPoint?: { x: number; y: number };
  targetRelativePoint?: { x: number; y: number };
  sourcePoint?: { x: number; y: number };
  sourceRelativePoint?: { x: number; y: number };
  description?: string;
  confidence: number;
};

export type CanvasFusionPlan = {
  mode: "multi_image_fusion";
  intent: "image_fusion";
  operation:
    | "insert_subject_into_scene"
    | "replace_region"
    | "style_blend"
    | "unknown";
  prompt: string;
  normalizedInstruction: string;
  targetImageNodeId?: string;
  sourceImageNodeIds: string[];
  images: CanvasFusionImageInput[];
  placements: CanvasFusionPlacement[];
  textDirectives: CanvasAnnotationContext["textNotes"];
  arrows: CanvasAnnotationContext["arrows"];
  brushMarks: CanvasAnnotationContext["brushMarks"];
  markers: CanvasAnnotationContext["markers"];
  sourceSubjectMasks?: Record<string, CanvasAiMaskPayload>;
  targetPlacementMasks?: Record<string, CanvasAiMaskPayload>;
  annotatedScreenshotPathOrUrl?: string;
  annotatedSelectionScreenshotPathOrUrl?: string;
  annotatedTargetScreenshotPathOrUrl?: string;
  roughCompositePathOrUrl?: string;
  promptForModel: string;
  negativePromptForModel: string;
  requiresUserConfirmation: boolean;
  confidence: number;
  warnings: string[];
};

export type ModelCapability = {
  textToImage: boolean;
  imageToImage: boolean;
  textToVideo?: boolean;
  imageToVideo?: boolean;
  multiReference: boolean;
  multiOutput: boolean;
  maskEdit: boolean;
  canvasAiActions?: CanvasAiActionCapability;
  supportedSizes: GenerationRequest["size"][];
  supportedQualities: NonNullable<GenerationRequest["quality"]>[];
};

export type CustomModelConfig = {
  protocol: ModelApiProtocol;
  baseUrl: string;
  modelId: string;
  displayName: string;
  description?: string;
  officialDocsUrl?: string;
  defaultSize?: GenerationRequest["size"];
  defaultQuality?: GenerationRequest["quality"];
};

export type KeyUsageDataSource =
  | "provider_api"
  | "image2_server"
  | "local_estimate"
  | "manual"
  | "unavailable";

export type KeyUsageRefreshStatus =
  | "idle"
  | "refreshing"
  | "success"
  | "failed";

export type KeyUsageWindow = {
  startsAt: string;
  endsAt?: string;
  label: string;
};

export type KeyUsageQuota = {
  unit: "request" | "image" | "credit" | "token" | "usd" | "cny";
  total?: number;
  used: number;
  remaining?: number;
  reserved?: number;
  resetAt?: string;
};

export type KeyBillingPlan = {
  mode: KeyBillingMode;
  planName?: string;
  purchaseId?: string;
  billingCycle?: "none" | "daily" | "weekly" | "monthly" | "yearly";
  startsAt?: string;
  expiresAt?: string;
  renewsAt?: string;
  autoRenew?: boolean;
  officialBillingUrl?: string;
};

export type KeyUsageWarning = {
  id: string;
  level: "info" | "warning" | "critical";
  code:
    | "expiring_soon"
    | "quota_low"
    | "quota_exceeded"
    | "rate_limited"
    | "provider_usage_unavailable"
    | "local_estimate_only";
  message: string;
  createdAt: string;
};

export type KeyUsageMetric = {
  providerId: string;
  modelId?: string;
  billingPlan: KeyBillingPlan;
  dataSource: KeyUsageDataSource;
  refreshStatus: KeyUsageRefreshStatus;
  refreshedAt?: string;
  quota: KeyUsageQuota[];
  today: KeyUsageQuota[];
  currentCycle: KeyUsageQuota[];
  lifetime: KeyUsageQuota[];
  estimatedCost?: {
    amount: number;
    currency: "USD" | "CNY";
    source: KeyUsageDataSource;
  };
  warnings: KeyUsageWarning[];
};

export type KeyUsageEventStatus =
  | "success"
  | "failed"
  | "cancelled";

export type KeyUsageEvent = {
  id: string;
  providerId: string;
  modelId: string;
  projectId?: string | null;
  generationRecordId?: string | null;
  status: KeyUsageEventStatus;
  promptPreview: string;
  imageCount: number;
  inputImageCount: number;
  units: KeyUsageQuota[];
  estimatedCost?: {
    amount: number;
    currency: "USD" | "CNY";
  };
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
};

export type ModelProvider = {
  id: string;
  name: string;
  type: "openai" | "nano-banana" | "midjourney" | "custom";
  source?: ModelProviderSource;
  enabled: boolean;
  baseUrl?: string;
  defaultModel: string;
  protocol?: ModelApiProtocol;
  capabilities?: ModelCapability;
  customConfig?: CustomModelConfig;
  keyStatus: ModelKeyStatus;
  maskedKey?: string;
  billingMode?: KeyBillingMode;
  usage?: KeyUsageMetric;
  createdAt: string;
  updatedAt: string;
};

export type ComposerToolMode =
  | "model"
  | "reference";

export type GenerationRequest = {
  clientTaskId?: string;
  projectId: string;
  canvasDocumentId?: string;
  providerId: string;
  modelId: string;
  prompt: string;
  thinkingEnabled: boolean;
  targetMediaType?: "image" | "video";
  attachmentIds: string[];
  referenceAssetId?: string | null;
  referenceNodeId?: string | null;
  instructionMode?: CanvasInstructionMode;
  selectedImage?: CanvasSelectedImageInput;
  canvasAnnotationContext?: CanvasAnnotationContext;
  canvasSelectionContext?: CanvasSelectionContext;
  canvasFusionPlan?: CanvasFusionPlan;
  replaceSelectedImage?: boolean;
  size?: "1024x1024" | "1024x1536" | "1536x1024";
  quality?: "low" | "medium" | "high";
};

export type GenerationApiEndpoint =
  | "/images/generations"
  | "/images/edits"
  | "/videos";

export type GenerationAttemptStatus =
  | "running"
  | "prompt_optimizing"
  | "success"
  | "failed";

export type GenerationPromptOptimizationStatus =
  | "not_needed"
  | "ai_optimized"
  | "fallback";

export type GenerationAttemptSnapshot = {
  attempt: number;
  endpoint: GenerationApiEndpoint;
  prompt: string;
  status: GenerationAttemptStatus;
  startedAt: string;
  completedAt?: string;
  errorCode?: string;
  errorMessage?: string;
  promptOptimizationStatus?: GenerationPromptOptimizationStatus;
  promptOptimizationMessage?: string;
};

export type GenerationResponse = {
  assets: GeneratedImageAsset[];
  attempts: GenerationAttemptSnapshot[];
  script:
    | "text_to_image"
    | "image_to_image"
    | "text_to_video"
    | "image_to_video";
  instructionMode: CanvasInstructionMode;
  apiEndpoint: GenerationApiEndpoint;
};

export type GeneratedImageAsset = {
  id: string;
  url: string;
  sourcePathOrUrl?: string;
  mediaType?: "image" | "video";
  thumbnailUrl?: string;
  width: number;
  height: number;
  prompt: string;
  providerId: string;
  modelId?: string;
  createdAt: string;
  aiGenerated: true;
  moderationStatus?: "not_required" | "pending" | "passed" | "warned" | "blocked";
};

export type AiGenerationRecordStatus =
  | "running"
  | "needs_clarification"
  | "success"
  | "failed"
  | "cancelled";

export type AiGenerationRecordSource =
  | "new-project"
  | "canvas"
  | "inspiration-detail"
  | "unknown";

export type AiGenerationRecordAction =
  | "text_to_image"
  | "image_to_image"
  | "text_to_video"
  | "image_to_video"
  | "annotated_image_edit"
  | "image_fusion"
  | "remove_background"
  | "upscale"
  | "expand"
  | "erase";

export type AiGenerationProgressPhase =
  | "queued"
  | "uploading"
  | "requesting"
  | "generating"
  | "receiving"
  | "saving"
  | "completed"
  | "failed";

export type AiGenerationPreviewKind =
  | "skeleton"
  | "reference-blur"
  | "provider-preview"
  | "final";

export type AiGenerationProgressSnapshot = {
  phase: AiGenerationProgressPhase;
  percent?: number;
  estimatedDurationMs?: number;
  previewKind: AiGenerationPreviewKind;
  previewUrl?: string;
  lastEventAt: string;
};

export type AiGenerationReferenceSnapshot = {
  id: string;
  kind:
    | "canvas-node"
    | "canvas-asset"
    | "composer-attachment"
    | "inspiration-asset";
  assetId?: string;
  nodeId?: string;
  name?: string;
  imageUrl: string;
  width?: number;
  height?: number;
};

export type AiGenerationResultSnapshot = {
  assetId: string;
  nodeId?: string;
  imageUrl: string;
  width?: number;
  height?: number;
};

export type AiGenerationRecord = {
  id: string;
  source: AiGenerationRecordSource;
  projectId: string | null;
  projectNameSnapshot: string | null;
  canvasDocumentId?: string | null;
  providerId: string;
  modelId?: string;
  action?: AiGenerationRecordAction;
  sourceNodeId?: string;
  sourceAssetId?: string;
  maskPreviewUrl?: string;
  canvasContextSummary?: string;
  prompt: string;
  negativePrompt?: string;
  thinkingEnabled: boolean;
  size?: GenerationRequest["size"];
  quality?: GenerationRequest["quality"];
  status: AiGenerationRecordStatus;
  startedAt?: string;
  estimatedDurationMs?: number;
  progress?: AiGenerationProgressSnapshot;
  apiEndpoint?: GenerationApiEndpoint;
  generationAttempts?: GenerationAttemptSnapshot[];
  resultSummary?: string;
  references: AiGenerationReferenceSnapshot[];
  results: AiGenerationResultSnapshot[];
  resultAssetIds: string[];
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
  updatedAt: string;
  aiGenerated: true;
};

export type CanvasGenerationPreview = {
  recordId: string;
  clientTaskId?: string;
  canvasDocumentId: string;
  providerId: string;
  modelId: string;
  action?: AiGenerationRecordAction;
  status: "running" | "success" | "failed" | "cancelled";
  phase: AiGenerationProgressPhase;
  anchorNodeId?: string;
  resultNodeId?: string;
  placement?: "right" | "left" | "bottom" | "top" | "center";
  x: number;
  y: number;
  width: number;
  height: number;
  previewSize?: { width: number; height: number };
  previewKind: AiGenerationPreviewKind;
  previewUrl?: string;
  createdAt: string;
  estimatedDurationMs: number;
  prompt: string;
  title?: string;
  description?: string;
  errorMessage?: string;
};

export type CanvasViewportState = {
  panX: number;
  panY: number;
  zoom: number;
};

export type CanvasNodeBase = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  locked?: boolean;
  frameId?: string | null;
};

export type CanvasFrameNode = CanvasNodeBase & {
  type: "frame";
  name?: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  note?: string;
};

export type CanvasImageNode = CanvasNodeBase & {
  type: "image";
  assetId: string;
  name?: string;
};

export type CanvasTextNode = CanvasNodeBase & {
  type: "text";
  text: string;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700;
  color: string;
  align: "left" | "center" | "right";
};

export type CanvasShapeKind =
  | "rectangle"
  | "line"
  | "arrow"
  | "ellipse"
  | "polygon"
  | "star";

export type CanvasShapeNode = CanvasNodeBase & {
  type: "shape";
  shape: CanvasShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  points?: CanvasBrushPoint[];
};

export type CanvasBrushPoint = {
  x: number;
  y: number;
};

export type CanvasBrushNode = CanvasNodeBase & {
  type: "brush";
  points: CanvasBrushPoint[];
  stroke: string;
  strokeWidth: number;
};

export type CanvasMarkerNode = CanvasNodeBase & {
  type: "marker";
  label: string;
  markerIndex: number;
  color: string;
  linkedImageNodeId?: string;
  imageRelativePoint?: { x: number; y: number };
};

export type CanvasNode =
  | CanvasFrameNode
  | CanvasImageNode
  | CanvasTextNode
  | CanvasShapeNode
  | CanvasBrushNode
  | CanvasMarkerNode;

export type CanvasNodePatch = Partial<CanvasNodeBase> &
  Partial<CanvasFrameNode> &
  Partial<CanvasImageNode> &
  Partial<CanvasTextNode> &
  Partial<CanvasShapeNode> &
  Partial<CanvasBrushNode> &
  Partial<CanvasMarkerNode>;

export type CanvasTool =
  | "select"
  | "hand"
  | "brush"
  | "text"
  | "marker"
  | "frame"
  | "shape";

export type CanvasDocument = {
  id: string;
  name: string;
  projectId: string;
  nodes: CanvasNode[];
  assets: GeneratedImageAsset[];
  selectedNodeId?: string | null;
  selectedNodeIds?: string[];
  viewport: CanvasViewportState;
  createdAt: string;
  updatedAt: string;
};

export type CanvasDocumentUpdater =
  | CanvasDocument
  | ((currentDocument: CanvasDocument) => CanvasDocument);

export type CanvasDocumentChangeOptions = {
  history?: "record" | "skip";
  historyLabel?: string;
  historyBefore?: CanvasDocument;
  autosave?: "schedule" | "skip";
};

export type CanvasGenerationRequest = {
  projectId: string;
  canvasDocumentId: string;
  prompt: string;
  providerId: string;
  referenceNodeId?: string | null;
  referenceAssetId?: string | null;
};

export type CanvasGenerationResult = {
  assets: GeneratedImageAsset[];
};

export type GenerationLogEntry = {
  id: string;
  providerId: string;
  prompt: string;
  createdAt: string;
  status: "success" | "failed";
  assetIds: string[];
  errorCode?: string;
  aiGenerated: true;
};

export type GenerationTask = {
  id: string;
  projectId: string;
  providerId: string;
  model: string;
  prompt: string;
  negativePrompt?: string;
  referenceAssetIds: string[];
  parameters: Record<string, unknown>;
  status:
    | "draft"
    | "queued"
    | "running"
    | "partial_success"
    | "success"
    | "failed"
    | "blocked"
    | "cancelled";
  resultAssetIds: string[];
  moderationStatus: "not_required" | "pending" | "passed" | "warned" | "blocked";
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
};

export type ComposerAttachment = {
  id: string;
  name: string;
  previewUrl: string;
};

export type GenerationDraft = {
  id: string;
  prompt: string;
  attachmentIds: string[];
  attachments?: ComposerAttachment[];
};

export type GenerationComposerSubmit = {
  clientTaskId?: string;
  prompt: string;
  thinkingEnabled: boolean;
  targetMediaType?: GenerationRequest["targetMediaType"];
  attachmentIds: string[];
  attachments?: ComposerAttachment[];
  size?: GenerationRequest["size"];
  quality?: GenerationRequest["quality"];
  projectId?: string;
  canvasDocumentId?: string;
  referenceNodeId?: string | null;
  referenceAssetId?: string | null;
  instructionMode?: CanvasInstructionMode;
  selectedImage?: CanvasSelectedImageInput;
  canvasAnnotationContext?: CanvasAnnotationContext;
  canvasSelectionContext?: CanvasSelectionContext;
  canvasFusionPlan?: CanvasFusionPlan;
  replaceSelectedImage?: boolean;
};
