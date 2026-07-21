use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, ErrorKind};
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex as StdMutex;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use chrono::Datelike;
use futures_util::future::{select, Either};
use reqwest::{multipart, StatusCode};
use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;
use tokio::sync::Mutex;
use tokio::sync::{oneshot, watch};
use tokio::time::{sleep, timeout};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CommandError {
    code: String,
    message: String,
    retryable: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CommandResult<T>
where
    T: Serialize,
{
    ok: bool,
    data: Option<T>,
    error: Option<CommandError>,
}

impl<T> CommandResult<T>
where
    T: Serialize,
{
    fn ok(data: T) -> Self {
        Self {
            ok: true,
            data: Some(data),
            error: None,
        }
    }

    fn err(code: &str, message: &str, retryable: bool) -> Self {
        Self {
            ok: false,
            data: None,
            error: Some(CommandError {
                code: code.to_string(),
                message: message.to_string(),
                retryable,
            }),
        }
    }
}

#[derive(Debug, Default)]
struct ProviderKeyStore {
    openai: Option<StoredProviderKey>,
    custom_keys: HashMap<String, StoredProviderKey>,
    custom_models: HashMap<String, StoredCustomModel>,
    loaded_from_disk: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredProviderKey {
    key: String,
    base_url: Option<String>,
    model_id: String,
}

type ProviderKeyState = Mutex<ProviderKeyStore>;
type GenerationTaskState = Mutex<HashMap<String, watch::Sender<bool>>>;

#[derive(Debug, Default)]
struct AppUpdateState {
    pending_update: StdMutex<Option<AppUpdateMetadata>>,
    prepared_update: StdMutex<Option<AppUpdateMetadata>>,
}

const KEY_USAGE_EVENTS_VERSION: u32 = 1;
const CUSTOM_MODEL_STORE_VERSION: u32 = 1;
const PROVIDER_KEY_STORE_VERSION: u32 = 1;
const OPENAI_OFFICIAL_BILLING_URL: &str = "https://platform.openai.com/usage";
const CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE: &str =
    "当前模型配置未开放图片编辑，请检查模型协议、Key 状态或功能开关。";
const CANVAS_IMAGE_EDIT_REQUEST_REJECTED_MESSAGE: &str =
    "当前图片编辑请求未被上游接受，请检查该模型/代理的图片编辑协议适配。";
const IMAGE2_USER_AGENT: &str = concat!("Image2/", env!("CARGO_PKG_VERSION"));
const MARKER_TARGET_RECOGNITION_PRIMARY_MODEL: &str = "gpt-4o";
const MARKER_TARGET_RECOGNITION_FALLBACK_MODEL: &str = "gpt-4o-mini";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ModelProvider {
    id: String,
    name: String,
    #[serde(rename = "type")]
    provider_type: String,
    source: Option<String>,
    enabled: bool,
    base_url: Option<String>,
    default_model: String,
    protocol: Option<String>,
    capabilities: Option<ModelCapability>,
    custom_config: Option<CustomModelConfig>,
    key_status: String,
    masked_key: Option<String>,
    billing_mode: Option<String>,
    usage: Option<KeyUsageMetric>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ModelCapability {
    text_to_image: bool,
    image_to_image: bool,
    #[serde(default)]
    text_to_video: bool,
    #[serde(default)]
    image_to_video: bool,
    multi_reference: bool,
    multi_output: bool,
    mask_edit: bool,
    canvas_ai_actions: Option<CanvasAiActionCapability>,
    supported_sizes: Vec<String>,
    supported_qualities: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAiActionCapability {
    #[serde(default)]
    remove_background: bool,
    #[serde(default)]
    upscale: bool,
    #[serde(default)]
    expand: bool,
    #[serde(default)]
    erase: bool,
    #[serde(default)]
    fusion: bool,
    max_input_bytes: Option<u64>,
    max_mask_bytes: Option<u64>,
    max_expand_width: Option<u32>,
    max_expand_height: Option<u32>,
    max_fusion_images: Option<u32>,
    supported_input_formats: Option<Vec<String>>,
    supported_mask_formats: Option<Vec<String>>,
    supported_output_formats: Option<Vec<String>>,
    upscale_scales: Option<Vec<u32>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CustomModelConfig {
    protocol: String,
    base_url: String,
    model_id: String,
    display_name: String,
    description: Option<String>,
    official_docs_url: Option<String>,
    default_size: Option<String>,
    default_quality: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredCustomModel {
    id: String,
    name: String,
    provider_type: String,
    protocol: String,
    base_url: String,
    model_id: String,
    default_size: Option<String>,
    default_quality: Option<String>,
    enabled: bool,
    capabilities: ModelCapability,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CustomModelStore {
    version: u32,
    custom_models: Vec<StoredCustomModel>,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ProviderKeyFileStore {
    version: u32,
    keys: Vec<StoredProviderKeyRecord>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct StoredProviderKeyRecord {
    provider_id: String,
    key: String,
    base_url: Option<String>,
    model_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListKeyUsageRequest {
    provider_id: Option<String>,
    include_events: Option<bool>,
    starts_at: Option<String>,
    ends_at: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RefreshKeyUsageRequest {
    provider_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ListKeyUsageResponse {
    providers: Vec<ModelProvider>,
    usage_events: Vec<KeyUsageEvent>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RefreshKeyUsageResponse {
    provider: ModelProvider,
    usage_events: Vec<KeyUsageEvent>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateCustomModelRequest {
    name: String,
    provider_type: String,
    protocol: String,
    base_url: String,
    model_id: String,
    api_key: String,
    default_size: Option<String>,
    default_quality: Option<String>,
    capabilities: ModelCapability,
    enabled: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCustomModelRequest {
    provider_id: String,
    patch: CustomModelPatch,
    api_key: Option<String>,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CustomModelPatch {
    name: Option<String>,
    provider_type: Option<String>,
    protocol: Option<String>,
    base_url: Option<String>,
    model_id: Option<String>,
    default_size: Option<String>,
    default_quality: Option<String>,
    capabilities: Option<ModelCapability>,
    enabled: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeleteCustomModelRequest {
    provider_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeleteCustomModelResponse {
    ok: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TestCustomModelRequest {
    provider_id: Option<String>,
    protocol: String,
    base_url: String,
    model_id: String,
    api_key: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppVersionInfo {
    version: String,
    product_name: String,
    build_channel: String,
    build_time: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppUpdateMetadata {
    version: String,
    current_version: String,
    notes: Option<String>,
    date: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RestartAppAfterUpdateResponse {
    ok: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageEvent {
    id: String,
    provider_id: String,
    model_id: String,
    project_id: Option<String>,
    generation_record_id: Option<String>,
    status: String,
    prompt_preview: String,
    image_count: u32,
    input_image_count: u32,
    units: Vec<KeyUsageQuota>,
    estimated_cost: Option<KeyUsageCost>,
    error_code: Option<String>,
    error_message: Option<String>,
    created_at: String,
    completed_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageMetric {
    provider_id: String,
    model_id: Option<String>,
    billing_plan: KeyBillingPlan,
    data_source: String,
    refresh_status: String,
    refreshed_at: Option<String>,
    quota: Vec<KeyUsageQuota>,
    today: Vec<KeyUsageQuota>,
    current_cycle: Vec<KeyUsageQuota>,
    lifetime: Vec<KeyUsageQuota>,
    estimated_cost: Option<KeyUsageCostWithSource>,
    warnings: Vec<KeyUsageWarning>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyBillingPlan {
    mode: String,
    plan_name: Option<String>,
    purchase_id: Option<String>,
    billing_cycle: Option<String>,
    starts_at: Option<String>,
    expires_at: Option<String>,
    renews_at: Option<String>,
    auto_renew: Option<bool>,
    official_billing_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageQuota {
    unit: String,
    total: Option<f64>,
    used: f64,
    remaining: Option<f64>,
    reserved: Option<f64>,
    reset_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageCost {
    amount: f64,
    currency: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageCostWithSource {
    amount: f64,
    currency: String,
    source: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct KeyUsageWarning {
    id: String,
    level: String,
    code: String,
    message: String,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct KeyUsageEventStore {
    version: u32,
    events: Vec<KeyUsageEvent>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidateModelKeyRequest {
    provider_id: String,
    model_id: String,
    key: String,
    base_url: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ValidateModelKeyResponse {
    ok: bool,
    status: String,
    provider_id: String,
    model_id: String,
    masked_key: Option<String>,
    message: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct GenerateImageRequest {
    client_task_id: Option<String>,
    project_id: String,
    canvas_document_id: Option<String>,
    provider_id: String,
    model_id: String,
    prompt: String,
    thinking_enabled: bool,
    target_media_type: Option<String>,
    attachment_ids: Vec<String>,
    reference_asset_id: Option<String>,
    reference_node_id: Option<String>,
    instruction_mode: Option<String>,
    selected_image: Option<CanvasSelectedImageInput>,
    canvas_annotation_context: Option<CanvasAnnotationContext>,
    canvas_selection_context: Option<CanvasSelectionContext>,
    canvas_fusion_plan: Option<CanvasFusionPlan>,
    replace_selected_image: Option<bool>,
    size: Option<String>,
    quality: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasSelectedImageInput {
    node_id: String,
    asset_id: String,
    source_path_or_url: String,
    width: u32,
    height: u32,
    canvas_x: f64,
    canvas_y: f64,
    canvas_width: f64,
    canvas_height: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAnnotationContext {
    image_node_id: String,
    screenshot_path_or_url: Option<String>,
    text_notes: Vec<CanvasAnnotationTextNote>,
    arrows: Vec<CanvasAnnotationArrow>,
    brush_marks: Vec<CanvasAnnotationBrushMark>,
    #[serde(default)]
    markers: Vec<CanvasAnnotationMarker>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasSelectionContext {
    primary_image_node_id: Option<String>,
    selected_node_ids: Vec<String>,
    image_nodes: Vec<CanvasSelectedImageInput>,
    text_notes: Vec<CanvasAnnotationTextNote>,
    arrows: Vec<CanvasAnnotationArrow>,
    brush_marks: Vec<CanvasAnnotationBrushMark>,
    #[serde(default)]
    markers: Vec<CanvasAnnotationMarker>,
    screenshot_path_or_url: Option<String>,
    summary: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasFusionPlan {
    mode: String,
    intent: String,
    operation: Option<String>,
    prompt: String,
    normalized_instruction: Option<String>,
    target_image_node_id: Option<String>,
    source_image_node_ids: Vec<String>,
    images: Vec<CanvasFusionImageInput>,
    placements: Vec<CanvasFusionPlacement>,
    text_directives: Vec<CanvasAnnotationTextNote>,
    arrows: Vec<CanvasAnnotationArrow>,
    brush_marks: Vec<CanvasAnnotationBrushMark>,
    #[serde(default)]
    markers: Vec<CanvasAnnotationMarker>,
    source_subject_masks: Option<HashMap<String, CanvasAiMaskPayload>>,
    target_placement_masks: Option<HashMap<String, CanvasAiMaskPayload>>,
    annotated_screenshot_path_or_url: Option<String>,
    annotated_selection_screenshot_path_or_url: Option<String>,
    annotated_target_screenshot_path_or_url: Option<String>,
    rough_composite_path_or_url: Option<String>,
    prompt_for_model: Option<String>,
    negative_prompt_for_model: Option<String>,
    requires_user_confirmation: bool,
    confidence: f64,
    warnings: Vec<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasFusionImageInput {
    node_id: String,
    asset_id: String,
    source_path_or_url: String,
    width: u32,
    height: u32,
    canvas_x: f64,
    canvas_y: f64,
    canvas_width: f64,
    canvas_height: f64,
    label: String,
    role: String,
    confidence: f64,
    linked_annotation_node_ids: Vec<String>,
    subject_mask: Option<CanvasAiMaskPayload>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasFusionPlacement {
    source_image_node_id: String,
    target_image_node_id: String,
    arrow_node_id: Option<String>,
    brush_node_ids: Vec<String>,
    target_point: Option<CanvasPoint>,
    target_relative_point: Option<CanvasPoint>,
    source_point: Option<CanvasPoint>,
    source_relative_point: Option<CanvasPoint>,
    description: Option<String>,
    confidence: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAnnotationTextNote {
    node_id: String,
    text: String,
    x: f64,
    y: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAnnotationArrow {
    node_id: String,
    from: CanvasPoint,
    to: CanvasPoint,
    target_node_id: Option<String>,
    image_target: Option<CanvasPoint>,
    image_relative_target: Option<CanvasPoint>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAnnotationBrushMark {
    node_id: String,
    bounds: CanvasBounds,
    path_points: Option<Vec<CanvasPoint>>,
    image_bounds: Option<CanvasBounds>,
    image_relative_bounds: Option<CanvasBounds>,
    color: Option<String>,
    gesture_kind: Option<String>,
    linked_images: Option<Vec<CanvasImageLink>>,
    arrow_like: Option<CanvasArrowLike>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAnnotationMarker {
    node_id: String,
    label: String,
    marker_index: u32,
    x: f64,
    y: f64,
    linked_image_node_id: Option<String>,
    image_target: Option<CanvasPoint>,
    image_relative_target: Option<CanvasPoint>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasImageLink {
    image_node_id: String,
    role: String,
    relative_bounds: Option<CanvasBounds>,
    relative_point: Option<CanvasPoint>,
    confidence: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasArrowLike {
    from: CanvasPoint,
    to: CanvasPoint,
    confidence: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasPoint {
    x: f64,
    y: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasBounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RunCanvasImageActionRequest {
    client_task_id: Option<String>,
    project_id: String,
    canvas_document_id: String,
    provider_id: String,
    model_id: String,
    action: String,
    source_asset_id: String,
    source_image_path_or_url: String,
    source_width: u32,
    source_height: u32,
    scale: Option<u32>,
    upscale_target: Option<String>,
    target_long_edge: Option<u32>,
    target_width: Option<u32>,
    target_height: Option<u32>,
    expand: Option<CanvasImageExpandRequest>,
    mask: Option<CanvasAiMaskPayload>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecognizeCanvasMarkerTargetRequest {
    provider_id: String,
    model_id: String,
    marker_id: String,
    image_node_id: String,
    asset_id: String,
    relative_point: CanvasPoint,
    image_data_url: Option<String>,
    image_data_urls: Option<Vec<String>>,
    marker_label: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RecognizeCanvasMarkerTargetResponse {
    target_label: String,
    target_description: Option<String>,
    confidence: Option<f64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MarkerRecognitionModelOutput {
    #[serde(alias = "label", alias = "target")]
    target_label: Option<String>,
    #[serde(alias = "description")]
    target_description: Option<String>,
    confidence: Option<f64>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasImageExpandRequest {
    top_px: u32,
    right_px: u32,
    bottom_px: u32,
    left_px: u32,
    target_width: u32,
    target_height: u32,
    original_offset_x: u32,
    original_offset_y: u32,
    prompt: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CancelGenerationTaskRequest {
    client_task_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CancelGenerationTaskResponse {
    status: String,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CanvasAiMaskPayload {
    data_base64: String,
    width: u32,
    height: u32,
    mime_type: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RunCanvasImageActionResponse {
    asset: GeneratedImageAsset,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GeneratedImageAsset {
    id: String,
    url: String,
    source_path_or_url: Option<String>,
    media_type: Option<String>,
    thumbnail_url: Option<String>,
    width: u32,
    height: u32,
    prompt: String,
    provider_id: String,
    model_id: String,
    created_at: String,
    ai_generated: bool,
    moderation_status: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerateImageResponse {
    assets: Vec<GeneratedImageAsset>,
    attempts: Vec<GenerationAttemptSnapshot>,
    script: String,
    instruction_mode: String,
    api_endpoint: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerationAttemptSnapshot {
    attempt: u8,
    endpoint: String,
    prompt: String,
    status: String,
    started_at: String,
    completed_at: Option<String>,
    error_code: Option<String>,
    error_message: Option<String>,
    prompt_optimization_status: Option<String>,
    prompt_optimization_message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GenerationAttemptEvent {
    client_task_id: Option<String>,
    attempt: GenerationAttemptSnapshot,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppBootstrap {
    terms_accepted: bool,
    terms_version: String,
    providers: Vec<ModelProvider>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListProjectsRequest {
    include_deleted: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenExternalUrlRequest {
    url: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AssetIdRequest {
    asset_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportCanvasAssetRequest {
    asset_id: String,
    source_path_or_url: String,
    suggested_file_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportCanvasAssetResponse {
    status: String,
    path: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportBrowserCaptureExtensionResponse {
    status: String,
    path: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenPathRequest {
    path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SearchTextRequest {
    query: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SearchImageRequest {
    file_path: Option<String>,
    asset_id: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveBrowserCaptureRequest {
    request_id: String,
    source: String,
    captured_at: String,
    extension_version: String,
    page: serde_json::Value,
    image: BrowserCaptureImage,
    dom_context: serde_json::Value,
    user_action: serde_json::Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BrowserCaptureImage {
    media_type: Option<String>,
    url: String,
    mime_type: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveBrowserCaptureResponse {
    ok: bool,
    asset_id: Option<String>,
    folder_id: Option<String>,
    error_code: Option<String>,
    message: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingBrowserCapture {
    asset_id: String,
    folder_id: String,
    status: String,
    created_at: String,
    local_path: Option<String>,
    sha256: Option<String>,
    mime_type: Option<String>,
    byte_size: Option<u64>,
    capture: serde_json::Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveProjectCanvasRequest {
    project_id: String,
    canvas_document: serde_json::Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GetProjectCanvasRequest {
    project_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFolderResponse {
    assets: Vec<InspirationAsset>,
    skipped_count: usize,
    scanned_count: usize,
    partial: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFolderRequest {
    root_path: String,
    max_assets: Option<usize>,
    max_scanned_files: Option<usize>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFilesRequest {
    paths: Vec<String>,
    max_assets: Option<usize>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFileContent {
    file_name: String,
    mime_type: Option<String>,
    data_base64: String,
    source_type: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportLocalMediaFileContentsRequest {
    files: Vec<ImportLocalMediaFileContent>,
    max_assets: Option<usize>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct InspirationAsset {
    id: String,
    media_type: String,
    title: String,
    image_url: String,
    thumbnail_url: Option<String>,
    file_path: String,
    thumbnail_path: Option<String>,
    source_url: String,
    source_title: String,
    source_site: String,
    source_type: String,
    original_image_url: String,
    width: u32,
    height: u32,
    dominant_colors: Vec<String>,
    tags: Vec<InspirationTag>,
    folder_id: String,
    status: String,
    ai_prompt_title: String,
    ai_prompt: String,
    ai_prompt_keywords: Vec<String>,
    embedding_status: String,
    moderation_status: String,
    captured_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct InspirationTag {
    id: String,
    label: String,
    source: String,
}

#[tauri::command]
async fn get_app_bootstrap(
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<AppBootstrap>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let events = read_key_usage_events();
    let providers = build_all_model_providers(&key_store, &events, "idle");
    Ok(CommandResult::ok(AppBootstrap {
        terms_accepted: false,
        terms_version: "2026-05-24".to_string(),
        providers,
    }))
}

#[tauri::command]
async fn validate_model_key(
    request: ValidateModelKeyRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ValidateModelKeyResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    Ok(CommandResult::ok(
        validate_provider_key(&request, &key_store).await,
    ))
}

#[tauri::command]
async fn save_provider_key(
    request: ValidateModelKeyRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ValidateModelKeyResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let validation = validate_provider_key(&request, &key_store).await;
    if !validation.ok || validation.status != "valid" {
        return Ok(CommandResult::ok(validation));
    }

    let stored_key = StoredProviderKey {
        key: request.key.trim().to_string(),
        base_url: request.base_url.clone(),
        model_id: request.model_id.clone(),
    };
    if request.provider_id == "openai-gpt-image2" {
        key_store.openai = Some(stored_key);
    } else if key_store.custom_models.contains_key(&request.provider_id) {
        key_store
            .custom_keys
            .insert(request.provider_id.clone(), stored_key);
    }
    if let Err(error) = write_provider_key_store(&key_store) {
        eprintln!("[provider-keys] failed to persist key: {error}");
        return Ok(CommandResult::err(
            "PROVIDER_KEY_SAVE_FAILED",
            "模型 key 保存失败，请检查磁盘权限。",
            true,
        ));
    }

    Ok(CommandResult::ok(validation))
}

#[tauri::command]
async fn list_model_providers(
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<Vec<ModelProvider>>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let events = read_key_usage_events();
    Ok(CommandResult::ok(build_all_model_providers(
        &key_store, &events, "idle",
    )))
}

#[tauri::command]
async fn test_custom_model(
    request: TestCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ValidateModelKeyResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let saved_key = request
        .provider_id
        .as_deref()
        .and_then(|provider_id| key_store.custom_keys.get(provider_id));
    let api_key = request
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| saved_key.map(|stored_key| stored_key.key.clone()));
    let validation_request = ValidateModelKeyRequest {
        provider_id: request
            .provider_id
            .clone()
            .unwrap_or_else(|| "custom-model-test".to_string()),
        model_id: request.model_id,
        key: api_key.unwrap_or_default(),
        base_url: Some(request.base_url),
    };

    if !matches!(request.protocol.as_str(), "openai_images" | "openai_videos") {
        return Ok(CommandResult::ok(model_key_response(
            &validation_request,
            false,
            "model_not_available",
            None,
            Some("当前版本仅支持 OpenAI Images 或 OpenAI Videos 兼容协议。"),
        )));
    }

    if validation_request.key.trim().is_empty() {
        return Ok(CommandResult::ok(model_key_response(
            &validation_request,
            false,
            "missing",
            None,
            Some("请输入 API key，或先保存一个可用 key 后再测试。"),
        )));
    }

    let validation_result = if request.protocol == "openai_videos" {
        validate_openai_model_access(&validation_request).await
    } else {
        validate_openai_key(&validation_request).await
    };

    Ok(CommandResult::ok(validation_result.map_or_else(
        |error| {
            model_key_response(
                &validation_request,
                false,
                error.code,
                None,
                Some(error.message.as_str()),
            )
        },
        |_| {
            model_key_response(
                &validation_request,
                true,
                "valid",
                Some(mask_provider_key(validation_request.key.trim())),
                Some("自定义模型连接成功。"),
            )
        },
    )))
}

#[tauri::command]
async fn create_custom_model(
    request: CreateCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ModelProvider>, String> {
    let validation_error = validate_custom_model_request(
        &request.name,
        &request.protocol,
        &request.base_url,
        &request.model_id,
        Some(&request.api_key),
    );
    if let Some((code, message)) = validation_error {
        return Ok(CommandResult::err(code, message, false));
    }

    let now = utc_timestamp_string();
    let id = format!(
        "custom-{}-{}",
        slugify_provider_id(&request.name),
        epoch_millis()
    );
    let model = StoredCustomModel {
        id: id.clone(),
        name: request.name.trim().to_string(),
        provider_type: request.provider_type,
        protocol: request.protocol,
        base_url: normalize_custom_base_url(&request.base_url),
        model_id: request.model_id.trim().to_string(),
        default_size: request.default_size,
        default_quality: request.default_quality,
        enabled: request.enabled,
        capabilities: request.capabilities,
        created_at: now.clone(),
        updated_at: now,
    };
    let stored_key = StoredProviderKey {
        key: request.api_key.trim().to_string(),
        base_url: Some(model.base_url.clone()),
        model_id: model.model_id.clone(),
    };

    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    key_store.custom_keys.insert(id.clone(), stored_key);
    key_store.custom_models.insert(id.clone(), model.clone());
    if let Err(error) = write_custom_model_store(&key_store.custom_models) {
        eprintln!("[custom-models] failed to persist store: {error}");
        return Ok(CommandResult::err(
            "CUSTOM_MODEL_SAVE_FAILED",
            "自定义模型保存失败，请检查磁盘权限。",
            true,
        ));
    }
    if let Err(error) = write_provider_key_store(&key_store) {
        eprintln!("[provider-keys] failed to persist custom key: {error}");
        return Ok(CommandResult::err(
            "PROVIDER_KEY_SAVE_FAILED",
            "模型 key 保存失败，请检查磁盘权限。",
            true,
        ));
    }

    let events = read_key_usage_events();
    Ok(CommandResult::ok(build_custom_model_provider(
        &model,
        key_store.custom_keys.get(&id),
        &events,
        "success",
    )))
}

#[tauri::command]
async fn update_custom_model(
    request: UpdateCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ModelProvider>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let Some(existing_model) = key_store.custom_models.get(&request.provider_id).cloned() else {
        return Ok(CommandResult::err(
            "CUSTOM_MODEL_NOT_FOUND",
            "自定义模型不存在或已删除。",
            false,
        ));
    };

    let next_name = request.patch.name.unwrap_or(existing_model.name);
    let next_protocol = request.patch.protocol.unwrap_or(existing_model.protocol);
    let next_base_url = request.patch.base_url.unwrap_or(existing_model.base_url);
    let next_model_id = request.patch.model_id.unwrap_or(existing_model.model_id);
    if let Some((code, message)) = validate_custom_model_request(
        &next_name,
        &next_protocol,
        &next_base_url,
        &next_model_id,
        request.api_key.as_deref(),
    ) {
        return Ok(CommandResult::err(code, message, false));
    }

    if let Some(api_key) = request
        .api_key
        .as_ref()
        .filter(|key| !key.trim().is_empty())
    {
        key_store.custom_keys.insert(
            request.provider_id.clone(),
            StoredProviderKey {
                key: api_key.trim().to_string(),
                base_url: Some(normalize_custom_base_url(&next_base_url)),
                model_id: next_model_id.clone(),
            },
        );
    } else if let Some(stored_key) = key_store.custom_keys.get_mut(&request.provider_id) {
        stored_key.base_url = Some(normalize_custom_base_url(&next_base_url));
        stored_key.model_id = next_model_id.clone();
    }

    let updated_model = StoredCustomModel {
        id: request.provider_id.clone(),
        name: next_name.trim().to_string(),
        provider_type: request
            .patch
            .provider_type
            .unwrap_or(existing_model.provider_type),
        protocol: next_protocol,
        base_url: normalize_custom_base_url(&next_base_url),
        model_id: next_model_id.trim().to_string(),
        default_size: request.patch.default_size.or(existing_model.default_size),
        default_quality: request
            .patch
            .default_quality
            .or(existing_model.default_quality),
        enabled: request.patch.enabled.unwrap_or(existing_model.enabled),
        capabilities: request
            .patch
            .capabilities
            .unwrap_or(existing_model.capabilities),
        created_at: existing_model.created_at,
        updated_at: utc_timestamp_string(),
    };
    key_store
        .custom_models
        .insert(request.provider_id.clone(), updated_model.clone());
    if let Err(error) = write_custom_model_store(&key_store.custom_models) {
        eprintln!("[custom-models] failed to persist update: {error}");
        return Ok(CommandResult::err(
            "CUSTOM_MODEL_SAVE_FAILED",
            "自定义模型保存失败，请检查磁盘权限。",
            true,
        ));
    }
    if let Err(error) = write_provider_key_store(&key_store) {
        eprintln!("[provider-keys] failed to persist custom key update: {error}");
        return Ok(CommandResult::err(
            "PROVIDER_KEY_SAVE_FAILED",
            "模型 key 保存失败，请检查磁盘权限。",
            true,
        ));
    }
    let events = read_key_usage_events();
    Ok(CommandResult::ok(build_custom_model_provider(
        &updated_model,
        key_store.custom_keys.get(&request.provider_id),
        &events,
        "success",
    )))
}

#[tauri::command]
async fn delete_custom_model(
    request: DeleteCustomModelRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<DeleteCustomModelResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    key_store.custom_models.remove(&request.provider_id);
    key_store.custom_keys.remove(&request.provider_id);
    if let Err(error) = write_custom_model_store(&key_store.custom_models) {
        eprintln!("[custom-models] failed to persist delete: {error}");
        return Ok(CommandResult::err(
            "CUSTOM_MODEL_SAVE_FAILED",
            "自定义模型删除失败，请检查磁盘权限。",
            true,
        ));
    }
    if let Err(error) = write_provider_key_store(&key_store) {
        eprintln!("[provider-keys] failed to persist key delete: {error}");
        return Ok(CommandResult::err(
            "PROVIDER_KEY_SAVE_FAILED",
            "模型 key 删除失败，请检查磁盘权限。",
            true,
        ));
    }

    Ok(CommandResult::ok(DeleteCustomModelResponse { ok: true }))
}

#[tauri::command]
fn get_app_version(app: tauri::AppHandle) -> CommandResult<AppVersionInfo> {
    CommandResult::ok(AppVersionInfo {
        version: app.package_info().version.to_string(),
        product_name: app.package_info().name.to_string(),
        build_channel: option_env!("IMAGE2_BUILD_CHANNEL")
            .unwrap_or("development")
            .to_string(),
        build_time: option_env!("IMAGE2_BUILD_TIME").map(str::to_string),
    })
}

fn app_update_metadata(update: &tauri_plugin_updater::Update) -> AppUpdateMetadata {
    AppUpdateMetadata {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        notes: update.body.clone(),
        date: update.date.map(|date| date.to_string()),
    }
}

fn app_update_error(
    code: &str,
    message: &str,
    retryable: bool,
) -> CommandResult<AppUpdateMetadata> {
    CommandResult::err(code, message, retryable)
}

fn classify_update_check_error(
    error: &tauri_plugin_updater::Error,
) -> CommandResult<Option<AppUpdateMetadata>> {
    let raw = error.to_string();
    let lowered = raw.to_lowercase();
    eprintln!("[app-updater] update check failed: {raw}");

    if lowered.contains("json")
        || lowered.contains("deserialize")
        || lowered.contains("manifest")
        || lowered.contains("target")
        || lowered.contains("signature")
    {
        return CommandResult::err(
            "APP_UPDATE_MANIFEST_INVALID",
            "更新信息格式不正确，已跳过本次更新检查。",
            false,
        );
    }

    CommandResult::err(
        "APP_UPDATE_CHECK_FAILED",
        "暂时无法检查新版本，稍后会自动重试。",
        true,
    )
}

fn classify_update_prepare_error(
    error: &tauri_plugin_updater::Error,
) -> CommandResult<AppUpdateMetadata> {
    let raw = error.to_string();
    let lowered = raw.to_lowercase();
    eprintln!("[app-updater] update prepare failed: {raw}");

    if lowered.contains("signature") || lowered.contains("verify") {
        return app_update_error(
            "APP_UPDATE_INSTALL_FAILED",
            "更新包签名校验失败，已取消本次更新。",
            false,
        );
    }

    if lowered.contains("install") || lowered.contains("extract") || lowered.contains("permission")
    {
        return app_update_error(
            "APP_UPDATE_INSTALL_FAILED",
            "新版本安装失败，请稍后重试或重新下载安装包。",
            true,
        );
    }

    app_update_error(
        "APP_UPDATE_DOWNLOAD_FAILED",
        "新版本下载失败，请检查网络后稍后重试。",
        true,
    )
}

#[tauri::command]
async fn check_app_update(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppUpdateState>,
) -> Result<CommandResult<Option<AppUpdateMetadata>>, String> {
    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(error) => return Ok(classify_update_check_error(&error)),
    };

    match updater.check().await {
        Ok(Some(update)) => {
            let metadata = app_update_metadata(&update);
            if let Ok(mut pending_update) = state.pending_update.lock() {
                *pending_update = Some(metadata.clone());
            }
            Ok(CommandResult::ok(Some(metadata)))
        }
        Ok(None) => {
            if let Ok(mut pending_update) = state.pending_update.lock() {
                *pending_update = None;
            }
            Ok(CommandResult::ok(None))
        }
        Err(error) => Ok(classify_update_check_error(&error)),
    }
}

#[tauri::command]
async fn prepare_app_update(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppUpdateState>,
) -> Result<CommandResult<AppUpdateMetadata>, String> {
    let has_pending_update = state
        .pending_update
        .lock()
        .ok()
        .and_then(|pending_update| pending_update.clone())
        .is_some();

    if !has_pending_update {
        return Ok(app_update_error(
            "APP_UPDATE_NOT_PENDING",
            "还没有检测到可准备的新版本。",
            true,
        ));
    }

    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(error) => return Ok(classify_update_prepare_error(&error)),
    };

    let update = match updater.check().await {
        Ok(Some(update)) => update,
        Ok(None) => {
            if let Ok(mut pending_update) = state.pending_update.lock() {
                *pending_update = None;
            }
            return Ok(app_update_error(
                "APP_UPDATE_NOT_PENDING",
                "当前没有可安装的新版本。",
                true,
            ));
        }
        Err(error) => return Ok(classify_update_prepare_error(&error)),
    };

    let metadata = app_update_metadata(&update);
    match update.download_and_install(|_, _| {}, || {}).await {
        Ok(()) => {
            if let Ok(mut prepared_update) = state.prepared_update.lock() {
                *prepared_update = Some(metadata.clone());
            }
            Ok(CommandResult::ok(metadata))
        }
        Err(error) => Ok(classify_update_prepare_error(&error)),
    }
}

#[tauri::command]
fn restart_app_after_update(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppUpdateState>,
) -> CommandResult<RestartAppAfterUpdateResponse> {
    let has_prepared_update = state
        .prepared_update
        .lock()
        .ok()
        .and_then(|prepared_update| prepared_update.clone())
        .is_some();

    if !has_prepared_update {
        return CommandResult::err("APP_UPDATE_NOT_READY", "新版本还没有准备完成。", true);
    }

    app.request_restart();
    CommandResult::ok(RestartAppAfterUpdateResponse { ok: true })
}

#[tauri::command]
async fn list_key_usage(
    request: ListKeyUsageRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<ListKeyUsageResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let events = read_key_usage_events()
        .into_iter()
        .filter(|event| is_key_usage_event_in_request_scope(event, &request))
        .collect::<Vec<_>>();
    let include_events = request.include_events.unwrap_or(false);
    let providers = build_usage_providers(&key_store, &events, "success");
    Ok(CommandResult::ok(ListKeyUsageResponse {
        providers,
        usage_events: if include_events { events } else { Vec::new() },
    }))
}

#[tauri::command]
async fn refresh_key_usage(
    request: RefreshKeyUsageRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<RefreshKeyUsageResponse>, String> {
    let mut key_store = state.lock().await;
    ensure_custom_models_loaded(&mut key_store);
    let events = read_key_usage_events()
        .into_iter()
        .filter(|event| event.provider_id == request.provider_id)
        .collect::<Vec<_>>();
    let providers = build_all_model_providers(&key_store, &events, "success");
    let provider = providers
        .into_iter()
        .find(|provider| provider.id == request.provider_id)
        .unwrap_or_else(|| {
            build_usage_provider(&request.provider_id, &key_store, &events, "success")
        });
    Ok(CommandResult::ok(RefreshKeyUsageResponse {
        provider,
        usage_events: events,
    }))
}

#[tauri::command]
async fn generate_image(
    request: GenerateImageRequest,
    app: tauri::AppHandle,
    state: tauri::State<'_, ProviderKeyState>,
    generation_tasks: tauri::State<'_, GenerationTaskState>,
) -> Result<CommandResult<GenerateImageResponse>, String> {
    let _request_context = (
        &request.client_task_id,
        &request.project_id,
        &request.canvas_document_id,
        request.thinking_enabled,
        &request.target_media_type,
        &request.attachment_ids,
        &request.reference_asset_id,
        &request.reference_node_id,
        &request.instruction_mode,
        &request.selected_image,
        &request.canvas_annotation_context,
        &request.canvas_fusion_plan,
        request.replace_selected_image,
        &request.size,
        &request.quality,
    );

    if request.prompt.trim().is_empty() {
        return Ok(CommandResult::err(
            "EMPTY_PROMPT",
            "请输入生成描述。",
            false,
        ));
    }

    let event_started_at = utc_timestamp_string();
    let (stored_key, provider_config) = {
        let mut key_store = state.lock().await;
        ensure_custom_models_loaded(&mut key_store);
        match resolve_provider_for_generation(&request.provider_id, &key_store).and_then(
            |resolved| {
                if should_run_multi_image_fusion(&request) {
                    ensure_provider_supports_multi_image_fusion(&request, &resolved.1, &key_store)?;
                }
                Ok(resolved)
            },
        ) {
            Ok(resolved) => resolved,
            Err(error) => {
                append_key_usage_event(create_key_usage_event(
                    &request,
                    "failed",
                    0,
                    Some(error.code),
                    Some(error.message.as_str()),
                    event_started_at,
                ));
                return Ok(CommandResult::err(
                    error.code,
                    error.message.as_str(),
                    error.retryable,
                ));
            }
        }
    };

    let task_id = normalize_client_task_id(request.client_task_id.as_deref());
    let mut cancel_rx =
        register_generation_task(generation_tasks.inner(), task_id.as_deref()).await;
    let generation_result = if let Some(cancel_rx) = cancel_rx.as_mut() {
        let generation_future = Box::pin(async {
            generate_image_with_visible_attempts(&app, &request, &stored_key, &provider_config)
                .await
        });
        let cancel_future = Box::pin(cancel_rx.changed());
        match select(generation_future, cancel_future).await {
            Either::Left((result, _)) => result,
            Either::Right((_cancelled, _)) => Err(generation_cancelled_error()),
        }
    } else {
        generate_image_with_visible_attempts(&app, &request, &stored_key, &provider_config).await
    };
    unregister_generation_task(generation_tasks.inner(), task_id.as_deref()).await;

    match generation_result {
        Ok(response) => {
            append_key_usage_event(create_key_usage_event(
                &request,
                "success",
                response.assets.len() as u32,
                None,
                None,
                event_started_at,
            ));
            Ok(CommandResult::ok(response))
        }
        Err(error) => {
            let usage_status = if error.code == "GENERATION_CANCELLED" {
                "cancelled"
            } else {
                "failed"
            };
            append_key_usage_event(create_key_usage_event(
                &request,
                usage_status,
                0,
                Some(error.code),
                Some(error.message.as_str()),
                event_started_at,
            ));
            Ok(CommandResult::err(
                error.code,
                error.message.as_str(),
                error.retryable,
            ))
        }
    }
}

const MAX_VISIBLE_GENERATION_ATTEMPTS: u8 = 3;
const PROMPT_OPTIMIZER_MODEL: &str = "gpt-4o-mini";
const VIDEO_GENERATION_MAX_POLLS: u8 = 90;

#[derive(Clone, Copy)]
enum GenerationImageRoute {
    TextToImage,
    SelectedImageEdit,
    MultiImageFusion,
    TextToVideo,
    ImageToVideo,
}

impl GenerationImageRoute {
    fn endpoint_path(self) -> &'static str {
        match self {
            Self::TextToImage => "/images/generations",
            Self::SelectedImageEdit | Self::MultiImageFusion => "/images/edits",
            Self::TextToVideo | Self::ImageToVideo => "/videos",
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::TextToImage => "text-to-image",
            Self::SelectedImageEdit => "selected-image-edit",
            Self::MultiImageFusion => "multi-image-edit",
            Self::TextToVideo => "text-to-video",
            Self::ImageToVideo => "image-to-video",
        }
    }

    fn script(self) -> &'static str {
        match self {
            Self::TextToImage => "text_to_image",
            Self::SelectedImageEdit | Self::MultiImageFusion => "image_to_image",
            Self::TextToVideo => "text_to_video",
            Self::ImageToVideo => "image_to_video",
        }
    }

    fn instruction_mode(self) -> &'static str {
        match self {
            Self::TextToImage => "text_to_image",
            Self::SelectedImageEdit => "selected_image_edit",
            Self::MultiImageFusion => "multi_image_fusion",
            Self::TextToVideo => "text_to_video",
            Self::ImageToVideo => "image_to_video",
        }
    }
}

struct PromptOptimizationResult {
    prompt: String,
    status: &'static str,
    message: String,
}

async fn generate_image_with_visible_attempts(
    app: &tauri::AppHandle,
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GenerateImageResponse, ProviderCallError> {
    let route = resolve_generation_image_route(request, stored_key, provider_config).await?;
    let endpoint = route.endpoint_path().to_string();
    let client_task_id = normalize_client_task_id(request.client_task_id.as_deref());
    let original_prompt = request.prompt.trim().to_string();
    let mut prompt = original_prompt.clone();
    let mut attempts = Vec::new();
    let mut next_optimization_status = "not_needed";
    let mut next_optimization_message: Option<String> = None;

    for attempt_number in 1..=MAX_VISIBLE_GENERATION_ATTEMPTS {
        let mut attempt = GenerationAttemptSnapshot {
            attempt: attempt_number,
            endpoint: endpoint.clone(),
            prompt: prompt.clone(),
            status: "running".to_string(),
            started_at: utc_timestamp_string(),
            completed_at: None,
            error_code: None,
            error_message: None,
            prompt_optimization_status: Some(next_optimization_status.to_string()),
            prompt_optimization_message: next_optimization_message.clone(),
        };
        emit_generation_attempt(app, client_task_id.as_deref(), &attempt);

        let mut attempt_request = request.clone();
        attempt_request.prompt = prompt.clone();
        match execute_generation_image_route(route, &attempt_request, stored_key, provider_config)
            .await
        {
            Ok(assets) => {
                attempt.status = "success".to_string();
                attempt.completed_at = Some(utc_timestamp_string());
                emit_generation_attempt(app, client_task_id.as_deref(), &attempt);
                attempts.push(attempt);
                return Ok(GenerateImageResponse {
                    assets,
                    attempts,
                    script: route.script().to_string(),
                    instruction_mode: route.instruction_mode().to_string(),
                    api_endpoint: route.endpoint_path().to_string(),
                });
            }
            Err(error) => {
                attempt.status = "failed".to_string();
                attempt.completed_at = Some(utc_timestamp_string());
                attempt.error_code = Some(error.code.to_string());
                attempt.error_message = Some(error.message.clone());
                emit_generation_attempt(app, client_task_id.as_deref(), &attempt);
                attempts.push(attempt);

                if attempt_number >= MAX_VISIBLE_GENERATION_ATTEMPTS
                    || !should_retry_generation_with_prompt_optimizer(&error)
                {
                    return Err(error);
                }

                let optimizing_attempt = GenerationAttemptSnapshot {
                    attempt: attempt_number + 1,
                    endpoint: endpoint.clone(),
                    prompt: prompt.clone(),
                    status: "prompt_optimizing".to_string(),
                    started_at: utc_timestamp_string(),
                    completed_at: None,
                    error_code: Some(error.code.to_string()),
                    error_message: Some(error.message.clone()),
                    prompt_optimization_status: Some("not_needed".to_string()),
                    prompt_optimization_message: Some(
                        "上游超时，正在调用 AI 优化提示词。".to_string(),
                    ),
                };
                emit_generation_attempt(app, client_task_id.as_deref(), &optimizing_attempt);

                let optimized = optimize_generation_prompt_for_retry(
                    &provider_config.base_url,
                    stored_key.key.trim(),
                    route,
                    &original_prompt,
                    &prompt,
                    &error,
                    attempt_number + 1,
                )
                .await;
                prompt = optimized.prompt;
                next_optimization_status = optimized.status;
                next_optimization_message = Some(optimized.message);
            }
        }
    }

    Err(ProviderCallError::new(
        "GENERATION_FAILED",
        "生成失败，请稍后重试。",
        true,
    ))
}

async fn resolve_generation_image_route(
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GenerationImageRoute, ProviderCallError> {
    if let Some(route) = resolve_explicit_generation_image_route(request) {
        return Ok(route);
    }

    let fallback_route = resolve_generation_image_route_by_local_rules(request);
    match request_openai_generation_intent_route(
        &provider_config.base_url,
        stored_key.key.trim(),
        request,
        fallback_route,
    )
    .await
    {
        Ok(intent) => map_generation_intent_to_route(request, intent, fallback_route),
        Err(error) => {
            eprintln!(
                "[generation-intent] router unavailable code={} message={}",
                error.code,
                truncate_error_message(&error.message, 220)
            );
            Ok(fallback_route)
        }
    }
}

fn resolve_explicit_generation_image_route(
    request: &GenerateImageRequest,
) -> Option<GenerationImageRoute> {
    match request.instruction_mode.as_deref() {
        Some("text_to_image") => Some(GenerationImageRoute::TextToImage),
        Some("text_to_video") => Some(GenerationImageRoute::TextToVideo),
        Some("image_to_video") => Some(GenerationImageRoute::ImageToVideo),
        Some("multi_image_fusion") => Some(GenerationImageRoute::MultiImageFusion),
        Some("selected_image_edit") | Some("canvas_annotated_edit") => {
            Some(GenerationImageRoute::SelectedImageEdit)
        }
        _ => None,
    }
}

fn resolve_generation_image_route_by_local_rules(
    request: &GenerateImageRequest,
) -> GenerationImageRoute {
    if request.target_media_type.as_deref() == Some("video") {
        return if should_have_selected_image_for_edit(request)
            || has_multi_image_generation_context(request)
            || count_generation_input_images(request) > 0
        {
            GenerationImageRoute::ImageToVideo
        } else {
            GenerationImageRoute::TextToVideo
        };
    }

    if should_run_multi_image_fusion(request) {
        GenerationImageRoute::MultiImageFusion
    } else if should_run_selected_image_edit(request) {
        GenerationImageRoute::SelectedImageEdit
    } else {
        GenerationImageRoute::TextToImage
    }
}

const GENERATION_INTENT_ROUTER_MODEL: &str = "gpt-4o-mini";
const GENERATION_INTENT_CONFIDENCE_THRESHOLD: f64 = 0.62;

#[derive(Debug)]
struct GenerationIntentRouteDecision {
    script: String,
    instruction_mode: String,
    confidence: f64,
    reason: String,
    confirmation_question: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GenerationIntentRoutePayload {
    script: Option<String>,
    instruction_mode: Option<String>,
    confidence: Option<f64>,
    reason: Option<String>,
    confirmation_question: Option<String>,
}

async fn request_openai_generation_intent_route(
    base_url: &str,
    api_key: &str,
    request: &GenerateImageRequest,
    fallback_route: GenerationImageRoute,
) -> Result<GenerationIntentRouteDecision, ProviderCallError> {
    let endpoint = openai_chat_completions_endpoint(base_url);
    let client = prompt_optimizer_http_client()?;
    let body = serde_json::json!({
        "model": GENERATION_INTENT_ROUTER_MODEL,
        "temperature": 0,
        "max_tokens": 260,
        "response_format": { "type": "json_object" },
        "messages": [
            {
                "role": "system",
                "content": "你是图片生成任务路由器。只返回 JSON，不要解释。根据用户提示词和画布上下文，判断应该执行 text_to_image 脚本还是 image_to_image 脚本。text_to_image 表示完全生成一张新图，不依赖输入图片；image_to_image 表示使用选中图片/框选图片做编辑、融合、改风格、去背景、重绘、参考生成。无法确定时 script 返回 unknown，并在 confirmation_question 中提出 1 到 3 个具体澄清问题，说明你哪里没理解，例如目标是哪张图、修改哪一部分、是局部替换还是整图替换、标注是否可见。不要要求用户说固定模式词。"
            },
            {
                "role": "user",
                "content": build_generation_intent_router_prompt(request, fallback_route)
            }
        ]
    });
    let response = client
        .post(endpoint)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|error| {
            provider_network_error("GENERATION_INTENT_ROUTER_NETWORK_ERROR", &error)
        })?;
    let status = response.status();
    let payload = response.text().await.map_err(|error| {
        provider_network_error("GENERATION_INTENT_ROUTER_RESPONSE_ERROR", &error)
    })?;
    if !status.is_success() {
        return Err(ProviderCallError::new(
            "GENERATION_INTENT_ROUTER_FAILED",
            upstream_status_message(
                "AI 意图判断失败",
                status,
                extract_openai_error_message(&payload),
            ),
            true,
        ));
    }

    let value = serde_json::from_str::<serde_json::Value>(&payload).map_err(|_| {
        ProviderCallError::new(
            "GENERATION_INTENT_ROUTER_RESPONSE_INVALID",
            "AI 意图判断返回格式无效。",
            true,
        )
    })?;
    let content = value
        .get("choices")
        .and_then(|choices| choices.as_array())
        .and_then(|choices| choices.first())
        .and_then(|choice| choice.get("message"))
        .and_then(|message| message.get("content"))
        .and_then(|content| content.as_str())
        .map(str::trim)
        .filter(|content| !content.is_empty())
        .ok_or_else(|| {
            ProviderCallError::new(
                "GENERATION_INTENT_ROUTER_RESPONSE_INVALID",
                "AI 意图判断返回为空。",
                true,
            )
        })?;
    let routed = serde_json::from_str::<GenerationIntentRoutePayload>(content).map_err(|_| {
        ProviderCallError::new(
            "GENERATION_INTENT_ROUTER_RESPONSE_INVALID",
            "AI 意图判断 JSON 无效。",
            true,
        )
    })?;

    Ok(GenerationIntentRouteDecision {
        script: routed.script.unwrap_or_else(|| "unknown".to_string()),
        instruction_mode: routed
            .instruction_mode
            .unwrap_or_else(|| fallback_route.instruction_mode().to_string()),
        confidence: routed.confidence.unwrap_or(0.0).clamp(0.0, 1.0),
        reason: routed.reason.unwrap_or_default(),
        confirmation_question: routed.confirmation_question,
    })
}

fn build_generation_intent_router_prompt(
    request: &GenerateImageRequest,
    fallback_route: GenerationImageRoute,
) -> String {
    let selected_image_count = request.selected_image.as_ref().map(|_| 1).unwrap_or(0);
    let selection_image_count = request
        .canvas_selection_context
        .as_ref()
        .map(|context| context.image_nodes.len())
        .unwrap_or(0);
    format!(
        concat!(
            "用户提示词：{prompt}\n",
            "请求模式：{mode}\n",
            "已有本地初判：{fallback_script}/{fallback_mode}\n",
            "是否有单张选中图片：{has_selected}\n",
            "框选图片数量：{selection_image_count}\n",
            "附件/参考 ID 数量：{reference_count}\n",
            "是否有画布标注：{has_annotation}\n",
            "是否希望替换选中图：{replace_selected}\n\n",
            "返回 JSON schema：",
            "{{\"script\":\"text_to_image|image_to_image|unknown\",",
            "\"instruction_mode\":\"text_to_image|selected_image_edit|canvas_annotated_edit|multi_image_fusion|auto\",",
            "\"confidence\":0.0,\"reason\":\"一句话原因\",",
            "\"confirmation_question\":\"不确定时询问用户的问题，否则为空字符串\"}}\n",
            "规则：没有可用图片上下文时优先 text_to_image；用户要求改图、用这张、参考这张、换背景、去背景、融合、保持主体、重绘局部时用 image_to_image；用户明确说不要使用当前图、另外生成、重新生成一张独立新图时用 text_to_image；如果图片上下文存在但用户指代了不可见或不明确的标注、圈选、箭头、目标对象、左右顺序，就返回 unknown 并问具体缺失信息。"
        ),
        prompt = request.prompt.trim(),
        mode = request.instruction_mode.as_deref().unwrap_or("auto"),
        fallback_script = fallback_route.script(),
        fallback_mode = fallback_route.instruction_mode(),
        has_selected = selected_image_count > 0,
        selection_image_count = selection_image_count,
        reference_count = count_generation_input_images(request),
        has_annotation = request.canvas_annotation_context.is_some()
            || request
                .canvas_selection_context
                .as_ref()
                .is_some_and(|context| {
                    !context.text_notes.is_empty()
                        || !context.arrows.is_empty()
                        || !context.brush_marks.is_empty()
                        || !context.markers.is_empty()
                }),
        replace_selected = request.replace_selected_image.unwrap_or(false),
    )
}

fn map_generation_intent_to_route(
    request: &GenerateImageRequest,
    intent: GenerationIntentRouteDecision,
    fallback_route: GenerationImageRoute,
) -> Result<GenerationImageRoute, ProviderCallError> {
    let script = intent.script.trim().to_lowercase();
    let instruction_mode = intent.instruction_mode.trim().to_lowercase();
    if script == "unknown" || intent.confidence < GENERATION_INTENT_CONFIDENCE_THRESHOLD {
        return Err(generation_intent_confirmation_error(
            &intent,
            fallback_route,
        ));
    }

    if script == "text_to_image" {
        return Ok(GenerationImageRoute::TextToImage);
    }

    if script != "image_to_image" {
        return Err(generation_intent_confirmation_error(
            &intent,
            fallback_route,
        ));
    }

    if instruction_mode == "multi_image_fusion" || has_multi_image_generation_context(request) {
        return Ok(GenerationImageRoute::MultiImageFusion);
    }

    if should_have_selected_image_for_edit(request) {
        return Ok(GenerationImageRoute::SelectedImageEdit);
    }

    Err(ProviderCallError::new(
        "GENERATION_INTENT_CONFIRMATION_REQUIRED",
        "AI 判断你想做图生图，但当前没有可用的选中图片。请先选中参考图，或确认要直接文生图。",
        false,
    ))
}

fn has_multi_image_generation_context(request: &GenerateImageRequest) -> bool {
    request
        .canvas_selection_context
        .as_ref()
        .is_some_and(|context| context.image_nodes.len() >= 2)
        || request
            .canvas_fusion_plan
            .as_ref()
            .is_some_and(|plan| plan.images.len() >= 2)
}

fn should_have_selected_image_for_edit(request: &GenerateImageRequest) -> bool {
    request
        .selected_image
        .as_ref()
        .is_some_and(|image| !image.source_path_or_url.trim().is_empty())
}

fn generation_intent_confirmation_error(
    intent: &GenerationIntentRouteDecision,
    fallback_route: GenerationImageRoute,
) -> ProviderCallError {
    let question = intent
        .confirmation_question
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| build_default_generation_clarification_question(fallback_route));
    let reason = intent.reason.trim();
    let message = if reason.is_empty() {
        question
    } else {
        format!("{question}\n\n我不确定的点：{reason}")
    };
    ProviderCallError::new("GENERATION_INTENT_CONFIRMATION_REQUIRED", message, false)
}

fn build_default_generation_clarification_question(fallback_route: GenerationImageRoute) -> String {
    match fallback_route {
        GenerationImageRoute::MultiImageFusion => {
            "我还没法确定多图编辑的目标关系。请告诉我：要修改哪一张图？哪些图只作为参考？是替换局部，还是融合成一张新图？".to_string()
        }
        GenerationImageRoute::SelectedImageEdit => {
            "我还没法确定要编辑选中图片的哪一部分。请告诉我：目标位置在哪里？是只改局部，还是整张图都要按参考重新生成？".to_string()
        }
        GenerationImageRoute::TextToImage => {
            "我还没法确定你的生成意图。请补充要生成的主体、风格、画面内容，或者说明是否要基于当前图片继续编辑。".to_string()
        }
        GenerationImageRoute::TextToVideo => {
            "我还没法确定视频内容。请补充视频主体、动作、镜头运动、时长或画面风格。".to_string()
        }
        GenerationImageRoute::ImageToVideo => {
            "我还没法确定图生视频的动作方向。请说明参考图中哪个主体要动起来、动作是什么、镜头如何运动。".to_string()
        }
    }
}

async fn execute_generation_image_route(
    route: GenerationImageRoute,
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<Vec<GeneratedImageAsset>, ProviderCallError> {
    match route {
        GenerationImageRoute::MultiImageFusion => {
            generate_openai_multi_image_fusion(request, stored_key, provider_config)
                .await
                .map(|asset| vec![asset])
        }
        GenerationImageRoute::SelectedImageEdit => {
            generate_openai_selected_image_edit(request, stored_key, provider_config)
                .await
                .map(|asset| vec![asset])
        }
        GenerationImageRoute::TextToImage => {
            generate_openai_image(request, stored_key, provider_config).await
        }
        GenerationImageRoute::TextToVideo | GenerationImageRoute::ImageToVideo => {
            generate_openai_video(route, request, stored_key, provider_config)
                .await
                .map(|asset| vec![asset])
        }
    }
}

async fn generate_openai_video(
    route: GenerationImageRoute,
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GeneratedImageAsset, ProviderCallError> {
    if provider_config.protocol != "openai_videos" {
        return Err(ProviderCallError::new(
            "VIDEO_PROVIDER_NOT_IMPLEMENTED",
            "思考模式已识别为视频任务，但当前模型不是 OpenAI Videos 兼容协议。请在自定义模型中配置视频模型 key。",
            false,
        ));
    }

    let base_url = get_openai_base_url(Some(&provider_config.base_url));
    let client = http_client()?;
    let model_id = if request.model_id.trim().is_empty() {
        provider_config.model_id.as_str()
    } else {
        request.model_id.trim()
    };
    let endpoint = openai_videos_endpoint(&base_url);
    let prompt = request.prompt.trim();
    let response = match route {
        GenerationImageRoute::ImageToVideo => {
            let reference = load_video_reference_image(request).await?;
            let image_part = multipart::Part::bytes(reference.bytes)
                .file_name(reference.file_name)
                .mime_str(&reference.mime_type)
                .map_err(|_| {
                    ProviderCallError::new(
                        "VIDEO_REFERENCE_IMAGE_UNSUPPORTED",
                        "视频参考图格式暂不支持。",
                        false,
                    )
                })?;
            let form = multipart::Form::new()
                .text("model", model_id.to_string())
                .text("prompt", prompt.to_string())
                .part("image", image_part);
            client
                .post(endpoint)
                .bearer_auth(stored_key.key.trim())
                .multipart(form)
                .send()
                .await
        }
        _ => {
            let body = serde_json::json!({
                "model": model_id,
                "prompt": prompt
            });
            client
                .post(endpoint)
                .bearer_auth(stored_key.key.trim())
                .json(&body)
                .send()
                .await
        }
    }
    .map_err(|error| provider_network_error("VIDEO_GENERATION_NETWORK_ERROR", &error))?;

    let status = response.status();
    let payload_text = response
        .text()
        .await
        .map_err(|error| provider_network_error("VIDEO_GENERATION_RESPONSE_ERROR", &error))?;
    if !status.is_success() {
        return Err(map_openai_video_generation_error(
            status,
            Some(payload_text.as_str()),
        ));
    }
    let create_payload =
        serde_json::from_str::<serde_json::Value>(&payload_text).map_err(|_| {
            ProviderCallError::new(
                "VIDEO_GENERATION_RESPONSE_INVALID",
                "视频生成任务返回格式无效。",
                true,
            )
        })?;
    let task_id = extract_openai_video_task_id(&create_payload).ok_or_else(|| {
        ProviderCallError::new(
            "VIDEO_GENERATION_RESPONSE_INVALID",
            "视频生成任务缺少任务 ID。",
            true,
        )
    })?;
    let completed_payload = poll_openai_video_task(
        &client,
        &base_url,
        stored_key.key.trim(),
        &task_id,
        create_payload,
    )
    .await?;
    let video_bytes = download_openai_video_result(
        &client,
        &base_url,
        stored_key.key.trim(),
        &task_id,
        &completed_payload,
    )
    .await?;

    let asset_id = format!("generated-video-{}", epoch_millis());
    let video_path = generated_asset_path_with_extension(&asset_id, "mp4")?;
    fs::write(&video_path, video_bytes).map_err(|_| {
        ProviderCallError::new("ASSET_WRITE_FAILED", "视频结果保存失败，请稍后重试。", true)
    })?;
    let created_at = utc_timestamp_string();
    let (width, height) = request
        .size
        .as_deref()
        .or(provider_config.default_size.as_deref())
        .map(parse_image_size)
        .unwrap_or((1024, 1024));
    let path = video_path.to_string_lossy().to_string();

    Ok(GeneratedImageAsset {
        id: asset_id,
        url: path.clone(),
        source_path_or_url: Some(path),
        media_type: Some("video".to_string()),
        thumbnail_url: None,
        width,
        height,
        prompt: prompt.to_string(),
        provider_id: request.provider_id.clone(),
        model_id: model_id.to_string(),
        created_at,
        ai_generated: true,
        moderation_status: "passed".to_string(),
    })
}

async fn load_video_reference_image(
    request: &GenerateImageRequest,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    if let Some(selected_image) = request.selected_image.as_ref() {
        if !selected_image.source_path_or_url.trim().is_empty() {
            return load_canvas_action_source_image(&selected_image.source_path_or_url).await;
        }
    }

    if let Some(selection) = request.canvas_selection_context.as_ref() {
        if let Some(image) = selection
            .image_nodes
            .iter()
            .find(|image| !image.source_path_or_url.trim().is_empty())
        {
            return load_canvas_action_source_image(&image.source_path_or_url).await;
        }
    }

    Err(ProviderCallError::new(
        "VIDEO_REFERENCE_IMAGE_MISSING",
        "图生视频需要先选中一张可读取的参考图。",
        false,
    ))
}

async fn poll_openai_video_task(
    client: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    task_id: &str,
    initial_payload: serde_json::Value,
) -> Result<serde_json::Value, ProviderCallError> {
    if is_openai_video_task_completed(&initial_payload) {
        return Ok(initial_payload);
    }

    for _ in 0..VIDEO_GENERATION_MAX_POLLS {
        sleep(Duration::from_secs(2)).await;
        let response = client
            .get(format!("{}/{}", openai_videos_endpoint(base_url), task_id))
            .bearer_auth(api_key)
            .send()
            .await
            .map_err(|error| {
                provider_network_error("VIDEO_GENERATION_POLL_NETWORK_ERROR", &error)
            })?;
        let status = response.status();
        let payload_text = response.text().await.map_err(|error| {
            provider_network_error("VIDEO_GENERATION_POLL_RESPONSE_ERROR", &error)
        })?;
        if !status.is_success() {
            return Err(map_openai_video_generation_error(
                status,
                Some(payload_text.as_str()),
            ));
        }
        let payload = serde_json::from_str::<serde_json::Value>(&payload_text).map_err(|_| {
            ProviderCallError::new(
                "VIDEO_GENERATION_RESPONSE_INVALID",
                "视频生成任务状态返回格式无效。",
                true,
            )
        })?;
        if is_openai_video_task_failed(&payload) {
            return Err(ProviderCallError::new(
                "VIDEO_GENERATION_FAILED",
                extract_openai_error_message(&payload_text)
                    .unwrap_or_else(|| "视频生成失败，请检查提示词或模型额度。".to_string()),
                true,
            ));
        }
        if is_openai_video_task_completed(&payload) {
            return Ok(payload);
        }
    }

    Err(ProviderCallError::new(
        "VIDEO_GENERATION_TIMEOUT",
        "视频生成仍在处理中，请稍后重试。",
        true,
    ))
}

async fn download_openai_video_result(
    client: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    task_id: &str,
    payload: &serde_json::Value,
) -> Result<Vec<u8>, ProviderCallError> {
    if let Some(url) = extract_openai_video_result_url(payload) {
        return download_remote_video_bytes(client, api_key, &url).await;
    }

    let response = client
        .get(format!(
            "{}/{}/content",
            openai_videos_endpoint(base_url),
            task_id
        ))
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|error| provider_network_error("VIDEO_DOWNLOAD_NETWORK_ERROR", &error))?;
    let status = response.status();
    if !status.is_success() {
        let payload = response.text().await.ok();
        return Err(map_openai_video_generation_error(
            status,
            payload.as_deref(),
        ));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| provider_network_error("VIDEO_DOWNLOAD_RESPONSE_ERROR", &error))?;
    if bytes.is_empty() {
        return Err(ProviderCallError::new(
            "VIDEO_DOWNLOAD_EMPTY",
            "视频结果为空，请稍后重试。",
            true,
        ));
    }
    Ok(bytes.to_vec())
}

async fn download_remote_video_bytes(
    client: &reqwest::Client,
    api_key: &str,
    url: &str,
) -> Result<Vec<u8>, ProviderCallError> {
    let mut request = client.get(url);
    if url.contains("api.openai.com") {
        request = request.bearer_auth(api_key);
    }
    let response = request
        .send()
        .await
        .map_err(|error| provider_network_error("VIDEO_DOWNLOAD_NETWORK_ERROR", &error))?;
    let status = response.status();
    if !status.is_success() {
        let payload = response.text().await.ok();
        return Err(map_openai_video_generation_error(
            status,
            payload.as_deref(),
        ));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| provider_network_error("VIDEO_DOWNLOAD_RESPONSE_ERROR", &error))?;
    if bytes.is_empty() {
        return Err(ProviderCallError::new(
            "VIDEO_DOWNLOAD_EMPTY",
            "视频结果为空，请稍后重试。",
            true,
        ));
    }
    Ok(bytes.to_vec())
}

fn extract_openai_video_task_id(payload: &serde_json::Value) -> Option<String> {
    payload
        .get("id")
        .and_then(|value| value.as_str())
        .or_else(|| payload.pointer("/data/id").and_then(|value| value.as_str()))
        .or_else(|| {
            payload
                .pointer("/video/id")
                .and_then(|value| value.as_str())
        })
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn extract_openai_video_status(payload: &serde_json::Value) -> Option<String> {
    payload
        .get("status")
        .and_then(|value| value.as_str())
        .or_else(|| {
            payload
                .pointer("/data/status")
                .and_then(|value| value.as_str())
        })
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
}

fn is_openai_video_task_completed(payload: &serde_json::Value) -> bool {
    extract_openai_video_status(payload).is_some_and(|status| {
        matches!(
            status.as_str(),
            "completed" | "succeeded" | "done" | "ready"
        )
    }) || extract_openai_video_result_url(payload).is_some()
}

fn is_openai_video_task_failed(payload: &serde_json::Value) -> bool {
    extract_openai_video_status(payload).is_some_and(|status| {
        matches!(
            status.as_str(),
            "failed" | "cancelled" | "canceled" | "expired"
        )
    })
}

fn extract_openai_video_result_url(payload: &serde_json::Value) -> Option<String> {
    payload
        .get("url")
        .and_then(|value| value.as_str())
        .or_else(|| payload.get("content_url").and_then(|value| value.as_str()))
        .or_else(|| {
            payload
                .pointer("/data/url")
                .and_then(|value| value.as_str())
        })
        .or_else(|| {
            payload
                .pointer("/data/0/url")
                .and_then(|value| value.as_str())
        })
        .or_else(|| {
            payload
                .pointer("/output/0/url")
                .and_then(|value| value.as_str())
        })
        .or_else(|| {
            payload
                .pointer("/video/url")
                .and_then(|value| value.as_str())
        })
        .map(str::trim)
        .filter(|value| value.starts_with("http://") || value.starts_with("https://"))
        .map(str::to_string)
}

fn map_openai_video_generation_error(
    status: StatusCode,
    payload: Option<&str>,
) -> ProviderCallError {
    let message = extract_openai_error_message(payload.unwrap_or_default());
    match status {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => ProviderCallError::new(
            "INVALID_PROVIDER_KEY",
            "视频模型 key 无效，请检查后重试。",
            false,
        ),
        StatusCode::NOT_FOUND => ProviderCallError::new(
            "VIDEO_MODEL_NOT_AVAILABLE",
            "视频模型或 Base URL 不可用。",
            false,
        ),
        StatusCode::PAYMENT_REQUIRED => {
            ProviderCallError::new("VIDEO_QUOTA_EXCEEDED", "当前视频模型 key 额度不足。", false)
        }
        StatusCode::TOO_MANY_REQUESTS => ProviderCallError::new(
            "VIDEO_RATE_LIMITED",
            "视频模型请求过于频繁，请稍后重试。",
            true,
        ),
        status if status.is_server_error() => ProviderCallError::new(
            "VIDEO_UPSTREAM_UNAVAILABLE",
            "视频生成上游服务暂时不可用，请稍后重试。",
            true,
        ),
        _ => ProviderCallError::new(
            "VIDEO_GENERATION_FAILED",
            message
                .as_deref()
                .unwrap_or("视频生成失败，请检查模型、提示词或 Base URL。"),
            true,
        ),
    }
}

fn emit_generation_attempt(
    app: &tauri::AppHandle,
    client_task_id: Option<&str>,
    attempt: &GenerationAttemptSnapshot,
) {
    let payload = GenerationAttemptEvent {
        client_task_id: client_task_id.map(str::to_string),
        attempt: attempt.clone(),
    };
    let _ = app.emit("image2://generation-attempt", payload);
}

fn should_retry_generation_with_prompt_optimizer(error: &ProviderCallError) -> bool {
    if matches!(
        error.code,
        "UPSTREAM_TIMEOUT" | "NETWORK_ERROR" | "UPSTREAM_BAD_GATEWAY" | "UPSTREAM_UNAVAILABLE"
    ) {
        return true;
    }

    let normalized = error.message.to_ascii_lowercase();
    normalized.contains("timeout") || normalized.contains("超时")
}

async fn optimize_generation_prompt_for_retry(
    base_url: &str,
    api_key: &str,
    route: GenerationImageRoute,
    original_prompt: &str,
    failed_prompt: &str,
    error: &ProviderCallError,
    next_attempt: u8,
) -> PromptOptimizationResult {
    match request_openai_prompt_optimization(
        base_url,
        api_key,
        route,
        original_prompt,
        failed_prompt,
        error,
        next_attempt,
    )
    .await
    {
        Ok(prompt) if !prompt.trim().is_empty() => PromptOptimizationResult {
            prompt,
            status: "ai_optimized",
            message: format!("AI 已优化提示词，准备第 {next_attempt} 次尝试。"),
        },
        Ok(_) => fallback_prompt_optimization(failed_prompt, route, next_attempt, None),
        Err(error) => fallback_prompt_optimization(
            failed_prompt,
            route,
            next_attempt,
            Some(error.message.as_str()),
        ),
    }
}

fn fallback_prompt_optimization(
    failed_prompt: &str,
    route: GenerationImageRoute,
    next_attempt: u8,
    optimizer_error: Option<&str>,
) -> PromptOptimizationResult {
    let mut prompt = String::new();
    prompt.push_str(failed_prompt.trim());
    prompt.push_str("\n\n为避免上游再次超时，请降低单次推理复杂度，优先完成用户最核心的视觉改动，输出一张自然完整的最终图片。");
    if matches!(
        route,
        GenerationImageRoute::SelectedImageEdit | GenerationImageRoute::MultiImageFusion
    ) {
        prompt.push_str("保持输入图片的主体、构图、透视和未要求修改区域稳定；不要做拼贴，不要输出标注线或说明文字。");
    }

    PromptOptimizationResult {
        prompt,
        status: "fallback",
        message: optimizer_error
            .map(|message| {
                format!(
                    "AI 优化提示词调用失败，已使用本地降复杂度提示词进入第 {next_attempt} 次尝试：{}",
                    truncate_error_message(message, 120)
                )
            })
            .unwrap_or_else(|| {
                format!("AI 优化结果为空，已使用本地降复杂度提示词进入第 {next_attempt} 次尝试。")
            }),
    }
}

async fn request_openai_prompt_optimization(
    base_url: &str,
    api_key: &str,
    route: GenerationImageRoute,
    original_prompt: &str,
    failed_prompt: &str,
    error: &ProviderCallError,
    next_attempt: u8,
) -> Result<String, ProviderCallError> {
    let endpoint = openai_chat_completions_endpoint(base_url);
    let client = prompt_optimizer_http_client()?;
    let body = serde_json::json!({
        "model": PROMPT_OPTIMIZER_MODEL,
        "temperature": 0.2,
        "max_tokens": 700,
        "messages": [
            {
                "role": "system",
                "content": "你是图片生成/图片编辑提示词优化器。只输出改写后的提示词，不要解释。目标是降低超时概率，同时保留用户核心意图。"
            },
            {
                "role": "user",
                "content": format!(
                    "接口：{}\n任务类型：{}\n下一次尝试：{}\n原始提示词：{}\n失败提示词：{}\n失败原因：{} {}\n请改写为更清晰、更紧凑、更容易执行的图片生成提示词。不要删掉关键主体、风格、构图、文字要求或多图参考关系。",
                    route.endpoint_path(),
                    route.label(),
                    next_attempt,
                    original_prompt,
                    failed_prompt,
                    error.code,
                    error.message
                )
            }
        ]
    });
    let response = client
        .post(endpoint)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|error| provider_network_error("PROMPT_OPTIMIZER_NETWORK_ERROR", &error))?;
    let status = response.status();
    let payload = response
        .text()
        .await
        .map_err(|error| provider_network_error("PROMPT_OPTIMIZER_RESPONSE_ERROR", &error))?;
    if !status.is_success() {
        return Err(ProviderCallError::new(
            "PROMPT_OPTIMIZER_FAILED",
            upstream_status_message(
                "AI 优化提示词失败",
                status,
                extract_openai_error_message(&payload),
            ),
            true,
        ));
    }

    let value = serde_json::from_str::<serde_json::Value>(&payload).map_err(|_| {
        ProviderCallError::new(
            "PROMPT_OPTIMIZER_RESPONSE_INVALID",
            "AI 优化提示词返回格式无效。",
            true,
        )
    })?;
    let content = value
        .get("choices")
        .and_then(|choices| choices.as_array())
        .and_then(|choices| choices.first())
        .and_then(|choice| choice.get("message"))
        .and_then(|message| message.get("content"))
        .and_then(|content| content.as_str())
        .map(str::trim)
        .filter(|content| !content.is_empty())
        .ok_or_else(|| {
            ProviderCallError::new(
                "PROMPT_OPTIMIZER_RESPONSE_INVALID",
                "AI 优化提示词返回为空。",
                true,
            )
        })?;

    Ok(content.trim_matches('"').trim().to_string())
}

#[tauri::command]
async fn recognize_canvas_marker_target(
    request: RecognizeCanvasMarkerTargetRequest,
    state: tauri::State<'_, ProviderKeyState>,
) -> Result<CommandResult<RecognizeCanvasMarkerTargetResponse>, String> {
    let _request_context = (
        &request.marker_id,
        &request.image_node_id,
        &request.asset_id,
        request.relative_point.x,
        request.relative_point.y,
    );
    let image_data_urls = marker_recognition_image_data_urls(&request);
    if image_data_urls.is_empty() {
        return Ok(CommandResult::err(
            "MARKER_TARGET_IMAGE_MISSING",
            "标记区域截图无效，请重新选择标记。",
            false,
        ));
    }

    let (stored_key, provider_config) = {
        let mut key_store = state.lock().await;
        ensure_custom_models_loaded(&mut key_store);
        match resolve_provider_for_generation(&request.provider_id, &key_store) {
            Ok(resolved) => resolved,
            Err(error) => {
                return Ok(CommandResult::err(
                    error.code,
                    error.message.as_str(),
                    error.retryable,
                ));
            }
        }
    };

    let recognition_model_ids = marker_recognition_model_ids(&request.model_id, &provider_config);
    let mut last_error = ProviderCallError::new(
        "MARKER_TARGET_RECOGNITION_FAILED",
        "标记对象识别失败，请稍后重试。",
        true,
    );
    for recognition_model_id in recognition_model_ids {
        match request_openai_marker_target_recognition(
            &provider_config.base_url,
            &stored_key.key,
            &recognition_model_id,
            &image_data_urls,
            &request.marker_label,
            true,
        )
        .await
        {
            Ok(response) => return Ok(CommandResult::ok(response)),
            Err(error) if should_retry_marker_recognition_without_json_mode(&error) => {
                match request_openai_marker_target_recognition(
                    &provider_config.base_url,
                    &stored_key.key,
                    &recognition_model_id,
                    &image_data_urls,
                    &request.marker_label,
                    false,
                )
                .await
                {
                    Ok(response) => return Ok(CommandResult::ok(response)),
                    Err(next_error) => {
                        last_error = next_error;
                    }
                }
            }
            Err(error) => {
                last_error = error;
            }
        }

        if !should_try_next_marker_recognition_model(&last_error) {
            break;
        }
    }

    Ok(CommandResult::err(
        last_error.code,
        last_error.message.as_str(),
        last_error.retryable,
    ))
}

fn marker_recognition_image_data_urls(request: &RecognizeCanvasMarkerTargetRequest) -> Vec<String> {
    request
        .image_data_urls
        .clone()
        .unwrap_or_else(|| {
            request
                .image_data_url
                .clone()
                .into_iter()
                .collect::<Vec<_>>()
        })
        .into_iter()
        .map(|value| value.trim().to_string())
        .filter(|value| value.starts_with("data:image/"))
        .take(3)
        .collect::<Vec<_>>()
}

fn should_retry_marker_recognition_without_json_mode(error: &ProviderCallError) -> bool {
    matches!(
        error.code,
        "MARKER_TARGET_RECOGNITION_REQUEST_REJECTED" | "MARKER_TARGET_RECOGNITION_FAILED"
    )
}

fn should_try_next_marker_recognition_model(error: &ProviderCallError) -> bool {
    matches!(
        error.code,
        "MARKER_TARGET_RECOGNITION_MODEL_UNAVAILABLE"
            | "MARKER_TARGET_RECOGNITION_REQUEST_REJECTED"
            | "MARKER_TARGET_RECOGNITION_NETWORK_ERROR"
            | "MARKER_TARGET_RECOGNITION_FAILED"
    ) || error.retryable
}

fn map_marker_recognition_status_error(status: StatusCode, payload: &str) -> ProviderCallError {
    let message = upstream_status_message(
        "标记对象识别失败",
        status,
        extract_openai_error_message(payload),
    );
    match status {
        StatusCode::BAD_REQUEST => {
            ProviderCallError::new("MARKER_TARGET_RECOGNITION_REQUEST_REJECTED", message, true)
        }
        StatusCode::NOT_FOUND => {
            ProviderCallError::new("MARKER_TARGET_RECOGNITION_MODEL_UNAVAILABLE", message, true)
        }
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            ProviderCallError::new("INVALID_PROVIDER_KEY", message, false)
        }
        StatusCode::PAYMENT_REQUIRED => {
            ProviderCallError::new("PROVIDER_QUOTA_EXCEEDED", message, false)
        }
        StatusCode::TOO_MANY_REQUESTS => {
            ProviderCallError::new("PROVIDER_RATE_LIMITED", message, true)
        }
        status if is_retryable_openai_status(status) => {
            ProviderCallError::new("MARKER_TARGET_RECOGNITION_FAILED", message, true)
        }
        _ => ProviderCallError::new("MARKER_TARGET_RECOGNITION_FAILED", message, false),
    }
}

async fn request_openai_marker_target_recognition(
    base_url: &str,
    api_key: &str,
    model_id: &str,
    image_data_urls: &[String],
    marker_label: &str,
    use_json_response_format: bool,
) -> Result<RecognizeCanvasMarkerTargetResponse, ProviderCallError> {
    let endpoint = openai_chat_completions_endpoint(base_url);
    let client = prompt_optimizer_http_client()?;
    let mut user_content = vec![serde_json::json!({
        "type": "text",
        "text": format!(
            "这些图片是同一个用户标记点的近景、中景、广景裁剪图，每张图里红色靶心中心就是用户标记点。请只识别红色靶心中心压住、接触或最近的具体对象/区域，不要回答整张图的主角。若中心在物体边缘或轮廓上，也返回该物体。{} 是 UI 标记编号，不是对象名。返回 JSON：{{\"targetLabel\":\"简短中文名词\",\"targetDescription\":\"一句话说明识别依据\",\"confidence\":0.0到1.0}}。",
            marker_label.trim()
        )
    })];
    for image_data_url in image_data_urls.iter().take(3) {
        user_content.push(serde_json::json!({
            "type": "image_url",
            "image_url": {
                "url": image_data_url,
                "detail": "high"
            }
        }));
    }

    let mut body = serde_json::json!({
        "model": model_id,
        "temperature": 0.0,
        "max_tokens": 180,
        "messages": [
            {
                "role": "system",
                "content": "你是严格的图片局部主体识别器。用户提供的图里有红色靶心，靶心中心就是目标点。你必须识别靶心中心所在或直接接触的对象/区域，而不是整张图最显眼的物体。targetLabel 用简短中文名词，例如“狗”“人物”“红色汽车”“鞋带”“天空区域”。如果实在无法识别，targetLabel 返回“未识别”。只返回 JSON，不要解释。"
            },
            {
                "role": "user",
                "content": user_content
            }
        ]
    });
    if use_json_response_format {
        if let Some(object) = body.as_object_mut() {
            object.insert(
                "response_format".to_string(),
                serde_json::json!({ "type": "json_object" }),
            );
        }
    }

    let response = client
        .post(endpoint)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|error| {
            provider_network_error("MARKER_TARGET_RECOGNITION_NETWORK_ERROR", &error)
        })?;
    let status = response.status();
    let payload = response.text().await.map_err(|error| {
        provider_network_error("MARKER_TARGET_RECOGNITION_RESPONSE_ERROR", &error)
    })?;
    if !status.is_success() {
        return Err(map_marker_recognition_status_error(status, &payload));
    }

    parse_marker_target_recognition_response(&payload)
}

fn parse_marker_target_recognition_response(
    payload: &str,
) -> Result<RecognizeCanvasMarkerTargetResponse, ProviderCallError> {
    let value = serde_json::from_str::<serde_json::Value>(payload).map_err(|_| {
        ProviderCallError::new(
            "MARKER_TARGET_RECOGNITION_RESPONSE_INVALID",
            "标记对象识别返回格式无效。",
            true,
        )
    })?;
    let content = value
        .get("choices")
        .and_then(|choices| choices.as_array())
        .and_then(|choices| choices.first())
        .and_then(|choice| choice.get("message"))
        .and_then(|message| message.get("content"))
        .and_then(|content| content.as_str())
        .map(str::trim)
        .filter(|content| !content.is_empty())
        .ok_or_else(|| {
            ProviderCallError::new(
                "MARKER_TARGET_RECOGNITION_RESPONSE_INVALID",
                "标记对象识别返回为空。",
                true,
            )
        })?;

    let normalized_content = strip_json_code_fence(content);
    let json_content =
        extract_json_object_text(&normalized_content).unwrap_or_else(|| normalized_content.clone());
    let parsed = serde_json::from_str::<MarkerRecognitionModelOutput>(&json_content).ok();
    let target_label = parsed
        .as_ref()
        .and_then(|output| output.target_label.as_deref())
        .and_then(normalize_marker_target_label)
        .or_else(|| normalize_marker_target_label(&normalized_content))
        .ok_or_else(|| {
            ProviderCallError::new(
                "MARKER_TARGET_NOT_RECOGNIZED",
                "暂未识别到具体对象。",
                false,
            )
        })?;
    let target_description = parsed
        .as_ref()
        .and_then(|output| output.target_description.as_deref())
        .and_then(normalize_marker_target_description);
    let confidence = parsed
        .and_then(|output| output.confidence)
        .map(|value| value.clamp(0.0, 1.0));

    Ok(RecognizeCanvasMarkerTargetResponse {
        target_label,
        target_description,
        confidence,
    })
}

fn marker_recognition_model_ids(
    requested_model_id: &str,
    provider_config: &ResolvedProviderConfig,
) -> Vec<String> {
    let candidate = if requested_model_id.trim().is_empty() {
        provider_config.model_id.as_str()
    } else {
        requested_model_id.trim()
    };
    let lower = candidate.to_ascii_lowercase();
    let likely_vision_chat_model = lower.starts_with("gpt-4o")
        || lower.starts_with("gpt-4.1")
        || lower.starts_with("gpt-5")
        || lower.contains("vision")
        || lower.contains("vl")
        || lower.contains("gemini");

    let mut model_ids = Vec::new();
    if likely_vision_chat_model {
        model_ids.push(candidate.to_string());
    }
    model_ids.push(MARKER_TARGET_RECOGNITION_PRIMARY_MODEL.to_string());
    model_ids.push(MARKER_TARGET_RECOGNITION_FALLBACK_MODEL.to_string());
    dedupe_strings(model_ids)
}

fn strip_json_code_fence(content: &str) -> String {
    let trimmed = content.trim();
    if !trimmed.starts_with("```") {
        return trimmed.to_string();
    }

    let mut lines = trimmed.lines();
    let _opening = lines.next();
    let body = lines
        .take_while(|line| !line.trim_start().starts_with("```"))
        .collect::<Vec<_>>()
        .join("\n");
    body.trim().to_string()
}

fn extract_json_object_text(content: &str) -> Option<String> {
    let start = content.find('{')?;
    let end = content.rfind('}')?;
    if end <= start {
        return None;
    }

    Some(content[start..=end].trim().to_string())
}

fn dedupe_strings(values: Vec<String>) -> Vec<String> {
    let mut unique = Vec::new();
    for value in values {
        if value.trim().is_empty() || unique.iter().any(|item| item == &value) {
            continue;
        }

        unique.push(value);
    }

    unique
}

fn normalize_marker_target_label(label: &str) -> Option<String> {
    let trimmed = label
        .trim()
        .trim_matches(|value: char| {
            matches!(
                value,
                '"' | '\'' | '`' | '。' | '.' | '，' | ',' | ':' | '：' | ' ' | '\n' | '\t'
            )
        })
        .trim();
    if trimmed.is_empty() {
        return None;
    }

    let lower = trimmed.to_ascii_lowercase();
    if lower == "unknown"
        || lower == "none"
        || trimmed.contains("未识别")
        || trimmed.contains("无法识别")
        || trimmed.contains("不确定")
    {
        return None;
    }

    Some(trimmed.chars().take(18).collect::<String>())
}

fn normalize_marker_target_description(description: &str) -> Option<String> {
    let trimmed = description.trim();
    if trimmed.is_empty() {
        return None;
    }

    Some(trimmed.chars().take(80).collect::<String>())
}

#[tauri::command]
async fn run_canvas_image_action(
    request: RunCanvasImageActionRequest,
    state: tauri::State<'_, ProviderKeyState>,
    generation_tasks: tauri::State<'_, GenerationTaskState>,
) -> Result<CommandResult<RunCanvasImageActionResponse>, String> {
    if request.project_id.trim().is_empty()
        || request.canvas_document_id.trim().is_empty()
        || request.source_asset_id.trim().is_empty()
    {
        return Ok(CommandResult::err(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "请选择一张图片后再使用。",
            false,
        ));
    }

    let action = match CanvasImageAction::from_str(&request.action) {
        Some(action) => action,
        None => {
            return Ok(CommandResult::err(
                "CANVAS_IMAGE_ACTION_NOT_SUPPORTED",
                "当前模型不支持该功能。",
                false,
            ));
        }
    };

    let event_started_at = utc_timestamp_string();
    let (stored_key, provider_config) = {
        let mut key_store = state.lock().await;
        ensure_custom_models_loaded(&mut key_store);
        match resolve_provider_for_canvas_image_action(&request, action, &key_store) {
            Ok(resolved) => resolved,
            Err(error) => {
                append_key_usage_event(create_canvas_action_key_usage_event(
                    &request,
                    "failed",
                    0,
                    Some(error.code),
                    Some(error.message.as_str()),
                    event_started_at,
                ));
                return Ok(CommandResult::err(
                    error.code,
                    error.message.as_str(),
                    error.retryable,
                ));
            }
        }
    };

    let task_id = normalize_client_task_id(request.client_task_id.as_deref());
    let mut cancel_rx =
        register_generation_task(generation_tasks.inner(), task_id.as_deref()).await;
    let action_result = if let Some(cancel_rx) = cancel_rx.as_mut() {
        let action_future = Box::pin(run_openai_canvas_image_action(
            &request,
            action,
            &stored_key,
            &provider_config,
        ));
        let cancel_future = Box::pin(cancel_rx.changed());
        match select(action_future, cancel_future).await {
            Either::Left((result, _)) => result,
            Either::Right((_cancelled, _)) => Err(generation_cancelled_error()),
        }
    } else {
        run_openai_canvas_image_action(&request, action, &stored_key, &provider_config).await
    };
    unregister_generation_task(generation_tasks.inner(), task_id.as_deref()).await;

    match action_result {
        Ok(asset) => {
            append_key_usage_event(create_canvas_action_key_usage_event(
                &request,
                "success",
                1,
                None,
                None,
                event_started_at,
            ));
            Ok(CommandResult::ok(RunCanvasImageActionResponse { asset }))
        }
        Err(error) => {
            let usage_status = if error.code == "GENERATION_CANCELLED" {
                "cancelled"
            } else {
                "failed"
            };
            append_key_usage_event(create_canvas_action_key_usage_event(
                &request,
                usage_status,
                0,
                Some(error.code),
                Some(error.message.as_str()),
                event_started_at,
            ));
            Ok(CommandResult::err(
                error.code,
                error.message.as_str(),
                error.retryable,
            ))
        }
    }
}

#[tauri::command]
async fn cancel_generation_task(
    request: CancelGenerationTaskRequest,
    generation_tasks: tauri::State<'_, GenerationTaskState>,
) -> Result<CommandResult<CancelGenerationTaskResponse>, String> {
    let Some(client_task_id) = normalize_client_task_id(Some(request.client_task_id.as_str()))
    else {
        return Ok(CommandResult::err(
            "GENERATION_TASK_ID_MISSING",
            "没有找到可停止的生成任务。",
            false,
        ));
    };

    let tasks = generation_tasks.lock().await;
    let Some(sender) = tasks.get(&client_task_id) else {
        return Ok(CommandResult::ok(CancelGenerationTaskResponse {
            status: "not_found".to_string(),
        }));
    };

    if *sender.borrow() {
        return Ok(CommandResult::ok(CancelGenerationTaskResponse {
            status: "already_completed".to_string(),
        }));
    }

    let status = if sender.send(true).is_ok() {
        "cancelled"
    } else {
        "already_completed"
    };
    Ok(CommandResult::ok(CancelGenerationTaskResponse {
        status: status.to_string(),
    }))
}

#[tauri::command]
fn list_projects(request: ListProjectsRequest) -> CommandResult<Vec<serde_json::Value>> {
    let _include_deleted = request.include_deleted.unwrap_or(false);
    CommandResult::ok(Vec::new())
}

#[tauri::command]
fn open_external_url(request: OpenExternalUrlRequest) -> CommandResult<()> {
    let is_safe = request.url.starts_with("https://") || request.url.starts_with("http://");
    if !is_safe {
        return CommandResult::err(
            "INVALID_EXTERNAL_URL",
            "来源链接格式不正确，只能打开 http 或 https 链接。",
            false,
        );
    }

    match open_url_with_system_browser(&request.url) {
        Ok(()) => CommandResult::ok(()),
        Err(_) => CommandResult::err(
            "OPEN_EXTERNAL_URL_FAILED",
            "无法打开来源链接，请稍后重试。",
            true,
        ),
    }
}

#[tauri::command]
fn download_asset(request: AssetIdRequest) -> CommandResult<()> {
    let _asset_id = request.asset_id;
    CommandResult::ok(())
}

#[tauri::command]
fn export_browser_capture_extension(
    app: tauri::AppHandle,
) -> CommandResult<ExportBrowserCaptureExtensionResponse> {
    let Some(source_path) = resolve_browser_capture_extension_zip(&app) else {
        return CommandResult::err(
            "BROWSER_EXTENSION_RESOURCE_MISSING",
            "没有找到浏览器采集插件包，请重新安装 Image2 后再试。",
            false,
        );
    };

    let downloads_dir = match app.path().download_dir() {
        Ok(path) => path,
        Err(_) => match std::env::var_os("HOME") {
            Some(home) => PathBuf::from(home).join("Downloads"),
            None => std::env::temp_dir(),
        },
    };

    if let Err(error) = fs::create_dir_all(&downloads_dir) {
        eprintln!("[browser-extension] failed to create downloads dir: {error}");
        return CommandResult::err(
            "BROWSER_EXTENSION_EXPORT_FAILED",
            "无法写入下载目录，请检查磁盘权限。",
            true,
        );
    }

    let target_path =
        next_available_download_path(downloads_dir.join("Image2-Chrome-Capture-Extension.zip"));
    match fs::copy(&source_path, &target_path) {
        Ok(_) => CommandResult::ok(ExportBrowserCaptureExtensionResponse {
            status: "exported".to_string(),
            path: Some(target_path.to_string_lossy().to_string()),
        }),
        Err(error) => {
            eprintln!(
                "[browser-extension] failed to copy {:?} to {:?}: {error}",
                source_path, target_path
            );
            CommandResult::err(
                "BROWSER_EXTENSION_EXPORT_FAILED",
                "插件保存失败，请稍后重试。",
                true,
            )
        }
    }
}

#[tauri::command]
fn open_path(request: OpenPathRequest) -> CommandResult<()> {
    let path = PathBuf::from(request.path.trim());
    if path.as_os_str().is_empty() {
        return CommandResult::err("OPEN_PATH_INVALID", "路径为空，无法打开。", false);
    }

    let target = if path.is_file() {
        path.parent().map(PathBuf::from).unwrap_or(path)
    } else {
        path
    };

    match open_path_with_system(&target) {
        Ok(()) => CommandResult::ok(()),
        Err(error) => {
            eprintln!("[open-path] failed to open {:?}: {error}", target);
            CommandResult::err("OPEN_PATH_FAILED", "无法打开该位置。", true)
        }
    }
}

#[tauri::command]
async fn export_canvas_asset(
    app: tauri::AppHandle,
    request: ExportCanvasAssetRequest,
) -> CommandResult<ExportCanvasAssetResponse> {
    if request.asset_id.trim().is_empty() {
        return CommandResult::err("ASSET_ID_MISSING", "请选择图片后再导出。", false);
    }

    let file_name =
        normalize_export_file_name(&request.suggested_file_name, &request.source_path_or_url);
    let save_path = match app
        .dialog()
        .file()
        .set_title("导出图片")
        .set_file_name(file_name)
        .add_filter(
            "媒体文件",
            &["png", "jpg", "jpeg", "webp", "gif", "mp4", "webm", "mov"],
        )
        .blocking_save_file()
        .and_then(|path| path.into_path().ok())
    {
        Some(path) => path,
        None => {
            return CommandResult::ok(ExportCanvasAssetResponse {
                status: "cancelled".to_string(),
                path: None,
            });
        }
    };

    match write_export_asset_to_path(&request.source_path_or_url, &save_path).await {
        Ok(()) => CommandResult::ok(ExportCanvasAssetResponse {
            status: "exported".to_string(),
            path: Some(save_path.to_string_lossy().to_string()),
        }),
        Err(error) => CommandResult::err(&error.code, &error.message, error.retryable),
    }
}

#[tauri::command]
fn add_asset_to_current_generation(request: AssetIdRequest) -> CommandResult<()> {
    let _asset_id = request.asset_id;
    CommandResult::ok(())
}

#[tauri::command]
fn list_inspiration_assets() -> CommandResult<Vec<serde_json::Value>> {
    CommandResult::ok(Vec::new())
}

#[tauri::command]
fn update_inspiration_asset(request: serde_json::Value) -> CommandResult<serde_json::Value> {
    CommandResult::ok(request)
}

#[tauri::command]
fn list_inspiration_folders(request: serde_json::Value) -> CommandResult<Vec<serde_json::Value>> {
    let _request = request;
    CommandResult::ok(Vec::new())
}

#[tauri::command]
fn create_inspiration_folder(request: serde_json::Value) -> CommandResult<serde_json::Value> {
    CommandResult::ok(request)
}

#[tauri::command]
fn update_inspiration_folder(request: serde_json::Value) -> CommandResult<serde_json::Value> {
    CommandResult::ok(request)
}

#[tauri::command]
fn search_inspiration_by_text(request: SearchTextRequest) -> CommandResult<Vec<serde_json::Value>> {
    let _query = request.query;
    CommandResult::ok(Vec::new())
}

#[tauri::command]
fn search_inspiration_by_image(
    request: SearchImageRequest,
) -> CommandResult<Vec<serde_json::Value>> {
    let _file_path = request.file_path;
    let _asset_id = request.asset_id;
    CommandResult::ok(Vec::new())
}

#[tauri::command]
fn save_browser_capture(
    request: SaveBrowserCaptureRequest,
) -> CommandResult<SaveBrowserCaptureResponse> {
    let source_is_valid = request.source == "browser-extension";
    let url_is_valid = request.image.url.starts_with("https://")
        || request.image.url.starts_with("http://")
        || request.image.url.starts_with("data:")
        || request.image.url.starts_with("blob:");

    if !source_is_valid || !url_is_valid {
        return CommandResult::ok(SaveBrowserCaptureResponse {
            ok: false,
            asset_id: None,
            folder_id: None,
            error_code: Some("INVALID_PAYLOAD".to_string()),
            message: Some("浏览器采集数据不完整。".to_string()),
        });
    }

    let _captured_at = request.captured_at;
    let _extension_version = request.extension_version;
    let _page = request.page;
    let _dom_context = request.dom_context;
    let _user_action = request.user_action;
    let _media_type = request.image.media_type;
    let _mime_type = request.image.mime_type;

    CommandResult::ok(SaveBrowserCaptureResponse {
        ok: true,
        asset_id: Some(format!("browser-capture-{}", request.request_id)),
        folder_id: Some("all".to_string()),
        error_code: None,
        message: Some("已保存到 Image2 灵感采集".to_string()),
    })
}

#[tauri::command]
fn consume_pending_browser_captures() -> CommandResult<Vec<PendingBrowserCapture>> {
    let queue_path = browser_capture_queue_path();
    if !queue_path.exists() {
        return CommandResult::ok(Vec::new());
    }

    let queue_content = match fs::read_to_string(&queue_path) {
        Ok(content) => content,
        Err(_) => return CommandResult::ok(Vec::new()),
    };

    let captures = queue_content
        .lines()
        .filter_map(|line| serde_json::from_str::<PendingBrowserCapture>(line).ok())
        .collect::<Vec<_>>();

    let _ = fs::remove_file(queue_path);
    CommandResult::ok(captures)
}

#[tauri::command]
fn save_project_canvas(request: SaveProjectCanvasRequest) -> CommandResult<serde_json::Value> {
    let project_id = request.project_id.trim();
    if project_id.is_empty() {
        return CommandResult::err(
            "PROJECT_CANVAS_SAVE_INVALID",
            "项目 ID 为空，无法保存画布。",
            false,
        );
    }

    let Some(document_project_id) = request
        .canvas_document
        .get("projectId")
        .and_then(|value| value.as_str())
    else {
        return CommandResult::err(
            "PROJECT_CANVAS_SAVE_INVALID",
            "画布快照缺少项目 ID。",
            false,
        );
    };
    if document_project_id != project_id {
        return CommandResult::err(
            "PROJECT_CANVAS_SAVE_INVALID",
            "画布快照和当前项目不匹配。",
            false,
        );
    }

    let root = app_support_path()
        .join("projects")
        .join(sanitize_storage_key(project_id));
    if let Err(error) = fs::create_dir_all(&root) {
        eprintln!("[project-canvas] failed to create project dir: {error}");
        return CommandResult::err(
            "PROJECT_CANVAS_SAVE_FAILED",
            "画布保存失败，请检查磁盘权限。",
            true,
        );
    }

    let path = root.join("canvas.json");
    let payload = match serde_json::to_vec_pretty(&request.canvas_document) {
        Ok(payload) => payload,
        Err(error) => {
            eprintln!("[project-canvas] failed to serialize canvas: {error}");
            return CommandResult::err(
                "PROJECT_CANVAS_SAVE_FAILED",
                "画布快照序列化失败，请稍后重试。",
                true,
            );
        }
    };
    if let Err(error) = fs::write(&path, payload) {
        eprintln!("[project-canvas] failed to write canvas: {error}");
        return CommandResult::err(
            "PROJECT_CANVAS_SAVE_FAILED",
            "画布保存失败，请检查磁盘权限。",
            true,
        );
    }

    CommandResult::ok(request.canvas_document)
}

#[tauri::command]
fn get_project_canvas(
    request: GetProjectCanvasRequest,
) -> CommandResult<Option<serde_json::Value>> {
    let project_id = request.project_id.trim();
    if project_id.is_empty() {
        return CommandResult::err(
            "PROJECT_CANVAS_LOAD_INVALID",
            "项目 ID 为空，无法读取画布。",
            false,
        );
    }

    let path = app_support_path()
        .join("projects")
        .join(sanitize_storage_key(project_id))
        .join("canvas.json");
    let content = match fs::read_to_string(&path) {
        Ok(content) => content,
        Err(error) if error.kind() == ErrorKind::NotFound => return CommandResult::ok(None),
        Err(error) => {
            eprintln!("[project-canvas] failed to read canvas: {error}");
            return CommandResult::err(
                "PROJECT_CANVAS_LOAD_FAILED",
                "画布读取失败，请检查磁盘权限。",
                true,
            );
        }
    };

    let canvas_document = match serde_json::from_str::<serde_json::Value>(&content) {
        Ok(value) => value,
        Err(error) => {
            eprintln!("[project-canvas] failed to parse canvas: {error}");
            return CommandResult::err(
                "PROJECT_CANVAS_LOAD_FAILED",
                "画布文件解析失败，请稍后重试。",
                true,
            );
        }
    };

    CommandResult::ok(Some(canvas_document))
}

const LOCAL_IMPORT_MAX_DEPTH: usize = 8;
const LOCAL_IMPORT_MAX_FILE_BYTES: u64 = 200 * 1024 * 1024;
const LOCAL_IMPORT_MAX_DURATION: Duration = Duration::from_secs(12);

#[tauri::command]
async fn pick_local_media_folder(app: tauri::AppHandle) -> CommandResult<Option<String>> {
    let (sender, receiver) = oneshot::channel();
    app.dialog()
        .file()
        .set_title("选择要导入 Image2 的本地文件夹")
        .pick_folder(move |folder_path| {
            let result = folder_path
                .map(PathBuf::try_from)
                .transpose()
                .map(|path| path.map(|value| value.to_string_lossy().to_string()));
            let _ = sender.send(result);
        });

    match timeout(Duration::from_secs(120), receiver).await {
        Ok(Ok(Ok(path))) => CommandResult::ok(path),
        Ok(Ok(Err(_))) => CommandResult::err(
            "INVALID_LOCAL_FOLDER",
            "无法读取所选文件夹，请重新选择。",
            false,
        ),
        Ok(Err(_)) => CommandResult::err(
            "LOCAL_FOLDER_PICKER_CLOSED",
            "文件夹选择器已关闭，请重新选择。",
            true,
        ),
        Err(_) => CommandResult::err(
            "LOCAL_FOLDER_PICKER_TIMEOUT",
            "选择文件夹耗时过长，请重新打开导入窗口。",
            true,
        ),
    }
}

#[tauri::command]
async fn import_local_media_folder(
    request: ImportLocalMediaFolderRequest,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    let root = PathBuf::from(request.root_path);
    let max_assets = request.max_assets.unwrap_or(500).min(1000);
    let max_scanned_files = request.max_scanned_files.unwrap_or(5000).min(20_000);

    match tauri::async_runtime::spawn_blocking(move || {
        import_local_media_folder_from_path(root, max_assets, max_scanned_files)
    })
    .await
    {
        Ok(result) => result,
        Err(_) => CommandResult::err("LOCAL_IMPORT_FAILED", "导入任务异常中断，请重试。", true),
    }
}

#[tauri::command]
async fn import_local_media_files(
    request: ImportLocalMediaFilesRequest,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    let paths = request
        .paths
        .into_iter()
        .map(PathBuf::from)
        .collect::<Vec<_>>();
    let max_assets = request.max_assets.unwrap_or(120).min(500);

    match tauri::async_runtime::spawn_blocking(move || {
        import_local_media_files_from_paths(paths, max_assets)
    })
    .await
    {
        Ok(result) => result,
        Err(_) => CommandResult::err("LOCAL_IMPORT_FAILED", "导入任务异常中断，请重试。", true),
    }
}

#[tauri::command]
async fn import_local_media_file_contents(
    request: ImportLocalMediaFileContentsRequest,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    let files = request.files;
    let max_assets = request.max_assets.unwrap_or(120).min(500);

    match tauri::async_runtime::spawn_blocking(move || {
        import_local_media_file_contents_from_payloads(files, max_assets)
    })
    .await
    {
        Ok(result) => result,
        Err(_) => CommandResult::err("LOCAL_IMPORT_FAILED", "导入任务异常中断，请重试。", true),
    }
}

fn import_local_media_folder_from_path(
    root: PathBuf,
    max_assets: usize,
    max_scanned_files: usize,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    if !root.is_dir() {
        return CommandResult::err(
            "INVALID_LOCAL_FOLDER",
            "所选路径不是文件夹，请重新选择。",
            false,
        );
    }

    let mut state = LocalImportScanState {
        assets: Vec::new(),
        skipped_count: 0,
        scanned_count: 0,
        max_assets,
        max_scanned_files,
        started_at: Instant::now(),
        partial: false,
    };
    collect_local_media_assets(&root, 0, &mut state);
    CommandResult::ok(ImportLocalMediaFolderResponse {
        assets: state.assets,
        skipped_count: state.skipped_count,
        scanned_count: state.scanned_count,
        partial: state.partial,
    })
}

fn import_local_media_files_from_paths(
    paths: Vec<PathBuf>,
    max_assets: usize,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    if paths.is_empty() {
        return CommandResult::ok(ImportLocalMediaFolderResponse {
            assets: Vec::new(),
            skipped_count: 0,
            scanned_count: 0,
            partial: false,
        });
    }

    let mut state = LocalImportScanState {
        assets: Vec::new(),
        skipped_count: 0,
        scanned_count: 0,
        max_assets,
        max_scanned_files: paths.len().max(max_assets),
        started_at: Instant::now(),
        partial: false,
    };

    for path in paths {
        if state.assets.len() >= state.max_assets
            || state.started_at.elapsed() >= LOCAL_IMPORT_MAX_DURATION
        {
            state.partial = true;
            break;
        }

        if path.is_dir() {
            collect_local_media_assets(&path, 0, &mut state);
            continue;
        }

        if !path.is_file() {
            state.skipped_count += 1;
            continue;
        }

        state.scanned_count += 1;
        match create_local_media_asset(&path, state.assets.len()) {
            Some(asset) => state.assets.push(asset),
            None => state.skipped_count += 1,
        }
    }

    CommandResult::ok(ImportLocalMediaFolderResponse {
        assets: state.assets,
        skipped_count: state.skipped_count,
        scanned_count: state.scanned_count,
        partial: state.partial,
    })
}

fn import_local_media_file_contents_from_payloads(
    files: Vec<ImportLocalMediaFileContent>,
    max_assets: usize,
) -> CommandResult<ImportLocalMediaFolderResponse> {
    if files.is_empty() {
        return CommandResult::ok(ImportLocalMediaFolderResponse {
            assets: Vec::new(),
            skipped_count: 0,
            scanned_count: 0,
            partial: false,
        });
    }

    let mut assets = Vec::new();
    let mut skipped_count = 0;
    let mut scanned_count = 0;
    let mut partial = false;
    let storage_root = app_support_path().join("assets").join("local-imports");
    if fs::create_dir_all(&storage_root).is_err() {
        return CommandResult::err(
            "LOCAL_IMPORT_STORAGE_UNAVAILABLE",
            "无法创建本地素材目录，请检查磁盘权限。",
            true,
        );
    }

    for file in files {
        if assets.len() >= max_assets {
            partial = true;
            break;
        }

        scanned_count += 1;
        match create_local_media_asset_from_content(&file, assets.len(), &storage_root) {
            Some(asset) => assets.push(asset),
            None => skipped_count += 1,
        }
    }

    CommandResult::ok(ImportLocalMediaFolderResponse {
        assets,
        skipped_count,
        scanned_count,
        partial,
    })
}

struct LocalImportScanState {
    assets: Vec<InspirationAsset>,
    skipped_count: usize,
    scanned_count: usize,
    max_assets: usize,
    max_scanned_files: usize,
    started_at: Instant,
    partial: bool,
}

fn collect_local_media_assets(root: &PathBuf, depth: usize, state: &mut LocalImportScanState) {
    if depth > LOCAL_IMPORT_MAX_DEPTH
        || state.assets.len() >= state.max_assets
        || state.scanned_count >= state.max_scanned_files
        || state.started_at.elapsed() >= LOCAL_IMPORT_MAX_DURATION
    {
        state.partial = true;
        return;
    }

    let Ok(entries) = fs::read_dir(root) else {
        state.skipped_count += 1;
        return;
    };

    for entry in entries.flatten() {
        if state.assets.len() >= state.max_assets || state.scanned_count >= state.max_scanned_files
        {
            state.partial = true;
            break;
        }

        let Ok(file_type) = entry.file_type() else {
            state.skipped_count += 1;
            continue;
        };

        if file_type.is_symlink() {
            state.skipped_count += 1;
            continue;
        }

        let path = entry.path();
        if file_type.is_dir() {
            if should_skip_local_import_dir(&path) {
                state.skipped_count += 1;
                continue;
            }
            collect_local_media_assets(&path, depth + 1, state);
            continue;
        }

        if !file_type.is_file() {
            state.skipped_count += 1;
            continue;
        }

        state.scanned_count += 1;
        match create_local_media_asset(&path, state.assets.len()) {
            Some(asset) => state.assets.push(asset),
            None => state.skipped_count += 1,
        }
    }
}

fn should_skip_local_import_dir(path: &PathBuf) -> bool {
    let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
        return false;
    };

    name.starts_with('.')
        || matches!(
            name,
            "node_modules"
                | "Library"
                | "System"
                | "Caches"
                | "DerivedData"
                | "target"
                | "dist"
                | "build"
        )
        || path
            .extension()
            .and_then(|value| value.to_str())
            .is_some_and(|extension| {
                matches!(
                    extension,
                    "app" | "bundle" | "framework" | "pkg" | "photoslibrary"
                )
            })
}

fn create_local_media_asset(path: &PathBuf, index: usize) -> Option<InspirationAsset> {
    let extension = path.extension()?.to_string_lossy().to_lowercase();
    let media_type = get_local_media_type(&extension)?;
    let metadata = fs::metadata(path).ok()?;
    if metadata.len() > LOCAL_IMPORT_MAX_FILE_BYTES {
        return None;
    }
    let now = utc_timestamp_string();
    let title = path
        .file_stem()
        .or_else(|| path.file_name())
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "本地导入素材".to_string());
    let file_name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| title.clone());
    let id = format!("local-{}-{}", epoch_millis(), index);
    let storage_root = app_support_path().join("assets").join("local-imports");
    if fs::create_dir_all(&storage_root).is_err() {
        return None;
    }
    let stored_path = storage_root.join(format!("{id}.{extension}"));
    if fs::copy(path, &stored_path).is_err() {
        return None;
    }
    let original_path_string = path.to_string_lossy().to_string();
    let stored_path_string = stored_path.to_string_lossy().to_string();
    let (width, height) = if media_type == "video" {
        (1280, 720)
    } else if matches!(
        extension.as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "gif" | "avif" | "bmp" | "tiff" | "tif"
    ) {
        (1200, 800)
    } else {
        (1200, 800)
    };

    Some(InspirationAsset {
        id,
        media_type: media_type.to_string(),
        title: file_name.clone(),
        image_url: stored_path_string.clone(),
        thumbnail_url: if media_type == "video" {
            None
        } else {
            Some(stored_path_string.clone())
        },
        file_path: original_path_string.clone(),
        thumbnail_path: if media_type == "video" {
            None
        } else {
            Some(stored_path_string)
        },
        source_url: original_path_string.clone(),
        source_title: file_name,
        source_site: "本地文件".to_string(),
        source_type: "local-upload".to_string(),
        original_image_url: original_path_string,
        width,
        height,
        dominant_colors: vec![
            "#f4f4f5".to_string(),
            "#d4d4d8".to_string(),
            "#71717a".to_string(),
        ],
        tags: vec![InspirationTag {
            id: "tag-local-upload".to_string(),
            label: "本地导入".to_string(),
            source: "ai".to_string(),
        }],
        folder_id: "all".to_string(),
        status: "active".to_string(),
        ai_prompt_title: "本地导入素材".to_string(),
        ai_prompt: format!(
            "从本地文件夹导入的{}素材：{}。",
            if media_type == "video" {
                "视频"
            } else {
                "图片"
            },
            title
        ),
        ai_prompt_keywords: vec![
            "本地导入".to_string(),
            if media_type == "video" {
                "视频".to_string()
            } else {
                "图片".to_string()
            },
        ],
        embedding_status: "none".to_string(),
        moderation_status: "not_required".to_string(),
        captured_at: now.clone(),
        updated_at: now,
    })
}

fn create_local_media_asset_from_content(
    file: &ImportLocalMediaFileContent,
    index: usize,
    storage_root: &PathBuf,
) -> Option<InspirationAsset> {
    let safe_file_name = sanitize_local_import_file_name(&file.file_name);
    let extension = get_local_media_extension_from_name(&safe_file_name)
        .or_else(|| get_local_media_extension_from_mime(file.mime_type.as_deref()))?;
    let media_type = get_local_media_type(&extension)?;
    let bytes = BASE64_STANDARD.decode(file.data_base64.as_bytes()).ok()?;
    if bytes.is_empty() || bytes.len() as u64 > LOCAL_IMPORT_MAX_FILE_BYTES {
        return None;
    }

    let id = format!("local-{}-{}", epoch_millis(), index);
    let stored_path = storage_root.join(format!("{id}.{extension}"));
    if fs::write(&stored_path, bytes).is_err() {
        return None;
    }

    Some(build_local_media_asset(
        id,
        safe_file_name,
        stored_path,
        None,
        media_type,
        normalize_local_media_content_source_type(file.source_type.as_deref()),
        index,
    ))
}

fn normalize_local_media_content_source_type(source_type: Option<&str>) -> &str {
    match source_type {
        Some("clipboard") => "clipboard",
        _ => "local-upload",
    }
}

fn build_local_media_asset(
    id: String,
    file_name: String,
    stored_path: PathBuf,
    original_path: Option<&PathBuf>,
    media_type: &str,
    source_type: &str,
    _index: usize,
) -> InspirationAsset {
    let now = utc_timestamp_string();
    let file_name_path = PathBuf::from(&file_name);
    let title = file_name_path
        .file_stem()
        .or_else(|| file_name_path.file_name())
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "本地导入素材".to_string());
    let stored_path_string = stored_path.to_string_lossy().to_string();
    let original_path_string = original_path
        .map(|path| path.to_string_lossy().to_string())
        .unwrap_or_else(|| stored_path_string.clone());
    let (width, height) = if media_type == "video" {
        (1280, 720)
    } else {
        (1200, 800)
    };

    InspirationAsset {
        id,
        media_type: media_type.to_string(),
        title: file_name.clone(),
        image_url: stored_path_string.clone(),
        thumbnail_url: if media_type == "video" {
            None
        } else {
            Some(stored_path_string.clone())
        },
        file_path: original_path_string.clone(),
        thumbnail_path: if media_type == "video" {
            None
        } else {
            Some(stored_path_string)
        },
        source_url: original_path_string.clone(),
        source_title: file_name,
        source_site: "本地文件".to_string(),
        source_type: source_type.to_string(),
        original_image_url: original_path_string,
        width,
        height,
        dominant_colors: vec![
            "#f4f4f5".to_string(),
            "#d4d4d8".to_string(),
            "#71717a".to_string(),
        ],
        tags: vec![InspirationTag {
            id: if source_type == "clipboard" {
                "tag-clipboard".to_string()
            } else {
                "tag-local-upload".to_string()
            },
            label: if source_type == "clipboard" {
                "剪贴板".to_string()
            } else {
                "本地导入".to_string()
            },
            source: "ai".to_string(),
        }],
        folder_id: "all".to_string(),
        status: "active".to_string(),
        ai_prompt_title: if source_type == "clipboard" {
            "剪贴板素材".to_string()
        } else {
            "本地导入素材".to_string()
        },
        ai_prompt: format!(
            "从{}导入的{}素材：{}。",
            if source_type == "clipboard" {
                "剪贴板"
            } else {
                "本地文件"
            },
            if media_type == "video" {
                "视频"
            } else {
                "图片"
            },
            title
        ),
        ai_prompt_keywords: vec![
            if source_type == "clipboard" {
                "剪贴板".to_string()
            } else {
                "本地导入".to_string()
            },
            if media_type == "video" {
                "视频".to_string()
            } else {
                "图片".to_string()
            },
        ],
        embedding_status: "none".to_string(),
        moderation_status: "not_required".to_string(),
        captured_at: now.clone(),
        updated_at: now,
    }
}

fn get_local_media_type(extension: &str) -> Option<&'static str> {
    match extension {
        "jpg" | "jpeg" | "png" | "webp" | "gif" | "avif" | "bmp" | "tiff" | "tif" => Some("image"),
        "mp4" | "webm" | "mov" | "m4v" | "avi" | "mkv" => Some("video"),
        _ => None,
    }
}

fn get_local_media_extension_from_name(file_name: &str) -> Option<String> {
    let extension = PathBuf::from(file_name)
        .extension()
        .and_then(|value| value.to_str())?
        .to_lowercase();
    get_local_media_type(&extension)?;
    Some(extension)
}

fn get_local_media_extension_from_mime(mime_type: Option<&str>) -> Option<String> {
    match mime_type.unwrap_or("").to_lowercase().as_str() {
        "image/jpeg" => Some("jpg".to_string()),
        "image/png" => Some("png".to_string()),
        "image/webp" => Some("webp".to_string()),
        "image/gif" => Some("gif".to_string()),
        "image/avif" => Some("avif".to_string()),
        "image/bmp" => Some("bmp".to_string()),
        "image/tiff" => Some("tiff".to_string()),
        "video/mp4" => Some("mp4".to_string()),
        "video/webm" => Some("webm".to_string()),
        "video/quicktime" => Some("mov".to_string()),
        "video/x-m4v" => Some("m4v".to_string()),
        "video/x-msvideo" => Some("avi".to_string()),
        "video/x-matroska" => Some("mkv".to_string()),
        _ => None,
    }
}

fn sanitize_local_import_file_name(file_name: &str) -> String {
    let file_name_path = PathBuf::from(file_name);
    let name = file_name_path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("拖入素材");
    let sanitized = name
        .chars()
        .map(|character| match character {
            '/' | '\\' | ':' | '\0' => '_',
            _ => character,
        })
        .collect::<String>();

    if sanitized.trim().is_empty() {
        "拖入素材".to_string()
    } else {
        sanitized
    }
}

fn build_usage_providers(
    key_store: &ProviderKeyStore,
    events: &[KeyUsageEvent],
    refresh_status: &str,
) -> Vec<ModelProvider> {
    build_all_model_providers(key_store, events, refresh_status)
}

fn build_all_model_providers(
    key_store: &ProviderKeyStore,
    events: &[KeyUsageEvent],
    refresh_status: &str,
) -> Vec<ModelProvider> {
    let mut providers = vec![
        build_usage_provider("openai-gpt-image2", key_store, events, refresh_status),
        build_usage_provider("nano-banana-pro", key_store, events, refresh_status),
    ];
    let mut custom_models = key_store
        .custom_models
        .values()
        .cloned()
        .collect::<Vec<_>>();
    custom_models.sort_by(|first, second| first.created_at.cmp(&second.created_at));
    providers.extend(custom_models.iter().map(|model| {
        build_custom_model_provider(
            model,
            key_store.custom_keys.get(&model.id),
            events,
            refresh_status,
        )
    }));
    providers
}

fn build_usage_provider(
    provider_id: &str,
    key_store: &ProviderKeyStore,
    events: &[KeyUsageEvent],
    refresh_status: &str,
) -> ModelProvider {
    let (name, provider_type, default_model, stored_key, billing_mode) = match provider_id {
        "openai-gpt-image2" => (
            "GPT image2",
            "openai",
            "gpt-image-2",
            key_store.openai.as_ref(),
            "bring_your_own_key",
        ),
        "nano-banana-pro" => (
            "Nano Banana Pro",
            "nano-banana",
            "nano-banana-pro",
            None,
            "unknown",
        ),
        _ => ("未知 Provider", "custom", provider_id, None, "unknown"),
    };
    let key_status = if provider_id == "openai-gpt-image2" && stored_key.is_some() {
        "valid"
    } else {
        "missing"
    };
    let masked_key = stored_key.map(|value| mask_provider_key(&value.key));

    ModelProvider {
        id: provider_id.to_string(),
        name: name.to_string(),
        provider_type: provider_type.to_string(),
        source: Some("builtin".to_string()),
        enabled: true,
        base_url: stored_key.and_then(|value| value.base_url.clone()),
        default_model: default_model.to_string(),
        protocol: Some(if provider_id == "openai-gpt-image2" {
            "openai_images".to_string()
        } else {
            "image2_proxy".to_string()
        }),
        capabilities: Some(default_model_capability()),
        custom_config: None,
        key_status: key_status.to_string(),
        masked_key,
        billing_mode: Some(billing_mode.to_string()),
        usage: Some(build_provider_usage_metric(
            provider_id,
            default_model,
            events,
            Some(utc_timestamp_string()),
            refresh_status,
        )),
        created_at: "2026-05-24T00:00:00.000Z".to_string(),
        updated_at: utc_timestamp_string(),
    }
}

fn build_custom_model_provider(
    model: &StoredCustomModel,
    stored_key: Option<&StoredProviderKey>,
    events: &[KeyUsageEvent],
    refresh_status: &str,
) -> ModelProvider {
    let capabilities = runtime_custom_model_capability(model);
    ModelProvider {
        id: model.id.clone(),
        name: model.name.clone(),
        provider_type: model.provider_type.clone(),
        source: Some("user".to_string()),
        enabled: model.enabled,
        base_url: Some(model.base_url.clone()),
        default_model: model.model_id.clone(),
        protocol: Some(model.protocol.clone()),
        capabilities: Some(capabilities),
        custom_config: Some(CustomModelConfig {
            protocol: model.protocol.clone(),
            base_url: model.base_url.clone(),
            model_id: model.model_id.clone(),
            display_name: model.name.clone(),
            description: None,
            official_docs_url: None,
            default_size: model.default_size.clone(),
            default_quality: model.default_quality.clone(),
        }),
        key_status: if stored_key.is_some() {
            "valid".to_string()
        } else {
            "missing".to_string()
        },
        masked_key: stored_key.map(|value| mask_provider_key(&value.key)),
        billing_mode: Some("bring_your_own_key".to_string()),
        usage: Some(build_provider_usage_metric(
            &model.id,
            &model.model_id,
            events,
            Some(utc_timestamp_string()),
            refresh_status,
        )),
        created_at: model.created_at.clone(),
        updated_at: model.updated_at.clone(),
    }
}

fn default_model_capability() -> ModelCapability {
    ModelCapability {
        text_to_image: true,
        image_to_image: true,
        text_to_video: false,
        image_to_video: false,
        multi_reference: true,
        multi_output: false,
        mask_edit: true,
        canvas_ai_actions: Some(default_canvas_ai_action_capability()),
        supported_sizes: vec![
            "1024x1024".to_string(),
            "1024x1536".to_string(),
            "1536x1024".to_string(),
        ],
        supported_qualities: vec!["low".to_string(), "medium".to_string(), "high".to_string()],
    }
}

fn default_canvas_ai_action_capability() -> CanvasAiActionCapability {
    CanvasAiActionCapability {
        remove_background: true,
        upscale: true,
        expand: true,
        erase: true,
        fusion: true,
        max_input_bytes: Some(50 * 1024 * 1024),
        max_mask_bytes: Some(10 * 1024 * 1024),
        max_expand_width: Some(4096),
        max_expand_height: Some(4096),
        max_fusion_images: Some(8),
        supported_input_formats: Some(vec![
            "png".to_string(),
            "webp".to_string(),
            "jpg".to_string(),
            "jpeg".to_string(),
        ]),
        supported_mask_formats: Some(vec!["png".to_string()]),
        supported_output_formats: Some(vec!["png".to_string(), "webp".to_string()]),
        upscale_scales: Some(vec![2, 4]),
    }
}

fn runtime_custom_model_capability(model: &StoredCustomModel) -> ModelCapability {
    let mut capability = model.capabilities.clone();
    if model.protocol == "openai_images" && capability.canvas_ai_actions.is_none() {
        capability.image_to_image = true;
        capability.multi_reference = true;
        capability.mask_edit = true;
        capability.canvas_ai_actions = Some(default_canvas_ai_action_capability());
    }
    capability
}

fn ensure_custom_models_loaded(key_store: &mut ProviderKeyStore) {
    if key_store.loaded_from_disk {
        return;
    }

    let model_store = read_custom_model_store();
    key_store.custom_models = model_store
        .custom_models
        .into_iter()
        .map(|model| (model.id.clone(), model))
        .collect();

    let key_file_store = read_provider_key_file_store();
    key_store.openai = None;
    key_store.custom_keys.clear();
    for record in key_file_store.keys {
        let stored_key = StoredProviderKey {
            key: record.key,
            base_url: record.base_url,
            model_id: record.model_id,
        };
        if record.provider_id == "openai-gpt-image2" {
            key_store.openai = Some(stored_key);
        } else {
            key_store.custom_keys.insert(record.provider_id, stored_key);
        }
    }

    key_store.loaded_from_disk = true;
}

fn read_custom_model_store() -> CustomModelStore {
    let path = custom_model_store_path();
    let Ok(content) = fs::read_to_string(path) else {
        return CustomModelStore {
            version: CUSTOM_MODEL_STORE_VERSION,
            custom_models: Vec::new(),
        };
    };

    serde_json::from_str::<CustomModelStore>(&content).unwrap_or(CustomModelStore {
        version: CUSTOM_MODEL_STORE_VERSION,
        custom_models: Vec::new(),
    })
}

fn write_custom_model_store(
    custom_models: &HashMap<String, StoredCustomModel>,
) -> std::io::Result<()> {
    let mut models = custom_models.values().cloned().collect::<Vec<_>>();
    models.sort_by(|first, second| first.created_at.cmp(&second.created_at));
    let store = CustomModelStore {
        version: CUSTOM_MODEL_STORE_VERSION,
        custom_models: models,
    };
    let path = custom_model_store_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_string_pretty(&store)?)
}

fn custom_model_store_path() -> PathBuf {
    app_support_path().join("custom-models.json")
}

fn read_provider_key_file_store() -> ProviderKeyFileStore {
    let path = provider_key_store_path();
    let Ok(content) = fs::read_to_string(path) else {
        return ProviderKeyFileStore {
            version: PROVIDER_KEY_STORE_VERSION,
            keys: Vec::new(),
        };
    };

    serde_json::from_str::<ProviderKeyFileStore>(&content).unwrap_or(ProviderKeyFileStore {
        version: PROVIDER_KEY_STORE_VERSION,
        keys: Vec::new(),
    })
}

fn write_provider_key_store(key_store: &ProviderKeyStore) -> std::io::Result<()> {
    let mut keys = Vec::new();
    if let Some(openai_key) = key_store.openai.as_ref() {
        keys.push(StoredProviderKeyRecord {
            provider_id: "openai-gpt-image2".to_string(),
            key: openai_key.key.clone(),
            base_url: openai_key.base_url.clone(),
            model_id: openai_key.model_id.clone(),
        });
    }

    let mut custom_provider_ids = key_store.custom_keys.keys().cloned().collect::<Vec<_>>();
    custom_provider_ids.sort();
    for provider_id in custom_provider_ids {
        let Some(stored_key) = key_store.custom_keys.get(&provider_id) else {
            continue;
        };
        keys.push(StoredProviderKeyRecord {
            provider_id,
            key: stored_key.key.clone(),
            base_url: stored_key.base_url.clone(),
            model_id: stored_key.model_id.clone(),
        });
    }

    let store = ProviderKeyFileStore {
        version: PROVIDER_KEY_STORE_VERSION,
        keys,
    };
    let path = provider_key_store_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_string_pretty(&store)?)
}

fn provider_key_store_path() -> PathBuf {
    app_support_path().join("provider-keys.json")
}

fn validate_custom_model_request(
    name: &str,
    protocol: &str,
    base_url: &str,
    model_id: &str,
    api_key: Option<&str>,
) -> Option<(&'static str, &'static str)> {
    if name.trim().is_empty() {
        return Some(("CUSTOM_MODEL_NAME_REQUIRED", "请输入自定义模型名称。"));
    }

    if !matches!(
        protocol,
        "openai_images" | "openai_videos" | "openai_responses" | "image2_proxy" | "custom_http"
    ) {
        return Some(("CUSTOM_MODEL_PROTOCOL_INVALID", "协议类型不受支持。"));
    }

    if !matches!(protocol, "openai_images" | "openai_videos") {
        return Some((
            "CUSTOM_MODEL_PROTOCOL_UNSUPPORTED",
            "当前版本仅支持 OpenAI Images 或 OpenAI Videos 兼容协议真实生成。",
        ));
    }

    if !is_valid_custom_base_url(base_url) {
        return Some(("CUSTOM_MODEL_BASE_URL_INVALID", "Base URL 格式不正确。"));
    }

    if model_id.trim().is_empty() {
        return Some(("CUSTOM_MODEL_ID_REQUIRED", "请输入模型 ID。"));
    }

    if api_key.is_some_and(|key| key.trim().is_empty()) {
        return Some(("CUSTOM_MODEL_KEY_REQUIRED", "请输入 API key。"));
    }

    None
}

fn is_valid_custom_base_url(base_url: &str) -> bool {
    let normalized = base_url.trim();
    if normalized.is_empty() {
        return false;
    }

    let Ok(parsed) = reqwest::Url::parse(normalized) else {
        return false;
    };
    match parsed.scheme() {
        "https" => true,
        "http" => parsed
            .host_str()
            .is_some_and(|host| matches!(host, "localhost" | "127.0.0.1" | "::1")),
        _ => false,
    }
}

fn normalize_custom_base_url(base_url: &str) -> String {
    base_url.trim().trim_end_matches('/').to_string()
}

fn slugify_provider_id(name: &str) -> String {
    let slug = name
        .chars()
        .flat_map(char::to_lowercase)
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-");

    if slug.is_empty() {
        "model".to_string()
    } else {
        slug.chars().take(40).collect()
    }
}

fn build_provider_usage_metric(
    provider_id: &str,
    model_id: &str,
    events: &[KeyUsageEvent],
    refreshed_at: Option<String>,
    refresh_status: &str,
) -> KeyUsageMetric {
    let provider_events = events
        .iter()
        .filter(|event| event.provider_id == provider_id)
        .cloned()
        .collect::<Vec<_>>();
    let today_start = chrono::Utc::now()
        .date_naive()
        .and_hms_opt(0, 0, 0)
        .map(|value| chrono::DateTime::<chrono::Utc>::from_naive_utc_and_offset(value, chrono::Utc))
        .unwrap_or_else(chrono::Utc::now);
    let month_start = chrono::Utc::now()
        .date_naive()
        .with_day(1)
        .and_then(|value| value.and_hms_opt(0, 0, 0))
        .map(|value| chrono::DateTime::<chrono::Utc>::from_naive_utc_and_offset(value, chrono::Utc))
        .unwrap_or_else(chrono::Utc::now);
    let today_events = provider_events
        .iter()
        .filter(|event| {
            parse_utc_datetime(&event.created_at).is_some_and(|time| time >= today_start)
        })
        .cloned()
        .collect::<Vec<_>>();
    let cycle_events = provider_events
        .iter()
        .filter(|event| {
            parse_utc_datetime(&event.created_at).is_some_and(|time| time >= month_start)
        })
        .cloned()
        .collect::<Vec<_>>();
    let lifetime = summarize_key_usage_events(&provider_events);
    let current_cycle = summarize_key_usage_events(&cycle_events);
    let today = summarize_key_usage_events(&today_events);
    let cost_amount = provider_events
        .iter()
        .filter_map(|event| event.estimated_cost.as_ref().map(|cost| cost.amount))
        .sum::<f64>();
    let now = utc_timestamp_string();

    KeyUsageMetric {
        provider_id: provider_id.to_string(),
        model_id: Some(model_id.to_string()),
        billing_plan: KeyBillingPlan {
            mode: if provider_id == "openai-gpt-image2" || provider_id.starts_with("custom-") {
                "bring_your_own_key".to_string()
            } else {
                "unknown".to_string()
            },
            plan_name: if provider_id == "openai-gpt-image2" || provider_id.starts_with("custom-") {
                Some("自带 Provider Key".to_string())
            } else {
                Some("平台未返回".to_string())
            },
            purchase_id: None,
            billing_cycle: Some("none".to_string()),
            starts_at: None,
            expires_at: None,
            renews_at: None,
            auto_renew: None,
            official_billing_url: if provider_id == "openai-gpt-image2" {
                Some(OPENAI_OFFICIAL_BILLING_URL.to_string())
            } else {
                None
            },
        },
        data_source: if provider_events.is_empty() {
            "unavailable".to_string()
        } else {
            "local_estimate".to_string()
        },
        refresh_status: refresh_status.to_string(),
        refreshed_at,
        quota: lifetime.clone(),
        today,
        current_cycle,
        lifetime,
        estimated_cost: Some(KeyUsageCostWithSource {
            amount: round_to_cents(cost_amount),
            currency: "USD".to_string(),
            source: "local_estimate".to_string(),
        }),
        warnings: vec![
            KeyUsageWarning {
                id: format!("{provider_id}-usage-unavailable"),
                level: "info".to_string(),
                code: "provider_usage_unavailable".to_string(),
                message: "平台未返回真实余额，当前展示本机记录和估算。".to_string(),
                created_at: now.clone(),
            },
            KeyUsageWarning {
                id: format!("{provider_id}-local-estimate"),
                level: "info".to_string(),
                code: "local_estimate_only".to_string(),
                message: "本机统计不等于官方账单，请以 provider 后台为准。".to_string(),
                created_at: now,
            },
        ],
    }
}

fn summarize_key_usage_events(events: &[KeyUsageEvent]) -> Vec<KeyUsageQuota> {
    let request_count = events.len() as f64;
    let image_count = events
        .iter()
        .map(|event| event.image_count as f64)
        .sum::<f64>();
    let credit_count = events
        .iter()
        .flat_map(|event| event.units.iter())
        .filter(|unit| unit.unit == "credit")
        .map(|unit| unit.used)
        .sum::<f64>();

    vec![
        KeyUsageQuota {
            unit: "request".to_string(),
            total: None,
            used: request_count,
            remaining: None,
            reserved: None,
            reset_at: None,
        },
        KeyUsageQuota {
            unit: "image".to_string(),
            total: None,
            used: image_count,
            remaining: None,
            reserved: None,
            reset_at: None,
        },
        KeyUsageQuota {
            unit: "credit".to_string(),
            total: None,
            used: credit_count,
            remaining: None,
            reserved: None,
            reset_at: None,
        },
    ]
}

fn create_key_usage_event(
    request: &GenerateImageRequest,
    status: &str,
    image_count: u32,
    error_code: Option<&'static str>,
    error_message: Option<&str>,
    created_at: String,
) -> KeyUsageEvent {
    let completed_at = utc_timestamp_string();
    let estimated_cost = estimate_generation_cost(image_count, status);
    KeyUsageEvent {
        id: format!("key-usage-{}-{}", epoch_millis(), request.provider_id),
        provider_id: request.provider_id.clone(),
        model_id: request.model_id.clone(),
        project_id: if request.project_id.is_empty() {
            None
        } else {
            Some(request.project_id.clone())
        },
        generation_record_id: None,
        status: status.to_string(),
        prompt_preview: truncate_prompt_preview(&request.prompt),
        image_count,
        input_image_count: count_generation_input_images(request),
        units: vec![
            KeyUsageQuota {
                unit: "request".to_string(),
                total: None,
                used: 1.0,
                remaining: None,
                reserved: None,
                reset_at: None,
            },
            KeyUsageQuota {
                unit: "image".to_string(),
                total: None,
                used: image_count as f64,
                remaining: None,
                reserved: None,
                reset_at: None,
            },
            KeyUsageQuota {
                unit: "credit".to_string(),
                total: None,
                used: estimate_generation_credits(image_count, status),
                remaining: None,
                reserved: None,
                reset_at: None,
            },
        ],
        estimated_cost,
        error_code: error_code.map(str::to_string),
        error_message: error_message.map(str::to_string),
        created_at,
        completed_at: Some(completed_at),
    }
}

fn create_canvas_action_key_usage_event(
    request: &RunCanvasImageActionRequest,
    status: &str,
    image_count: u32,
    error_code: Option<&'static str>,
    error_message: Option<&str>,
    created_at: String,
) -> KeyUsageEvent {
    let completed_at = utc_timestamp_string();
    let estimated_cost = estimate_generation_cost(image_count, status);
    KeyUsageEvent {
        id: format!("key-usage-{}-{}", epoch_millis(), request.provider_id),
        provider_id: request.provider_id.clone(),
        model_id: request.model_id.clone(),
        project_id: Some(request.project_id.clone()),
        generation_record_id: None,
        status: status.to_string(),
        prompt_preview: truncate_prompt_preview(match request.action.as_str() {
            "remove_background" => "AI 去除背景",
            "upscale" => "AI 无损放大",
            "erase" => "AI 橡皮擦",
            _ => "AI 图片处理",
        }),
        image_count,
        input_image_count: 1,
        units: vec![
            KeyUsageQuota {
                unit: "request".to_string(),
                total: None,
                used: 1.0,
                remaining: None,
                reserved: None,
                reset_at: None,
            },
            KeyUsageQuota {
                unit: "image".to_string(),
                total: None,
                used: image_count as f64,
                remaining: None,
                reserved: None,
                reset_at: None,
            },
            KeyUsageQuota {
                unit: "credit".to_string(),
                total: None,
                used: estimate_generation_credits(image_count, status),
                remaining: None,
                reserved: None,
                reset_at: None,
            },
        ],
        estimated_cost,
        error_code: error_code.map(str::to_string),
        error_message: error_message.map(str::to_string),
        created_at,
        completed_at: Some(completed_at),
    }
}

fn append_key_usage_event(event: KeyUsageEvent) {
    let mut store = read_key_usage_event_store();
    store.events.push(event);
    if store.events.len() > 1000 {
        let start = store.events.len() - 1000;
        store.events = store.events.split_off(start);
    }
    let _ = write_key_usage_event_store(&store);
}

fn read_key_usage_events() -> Vec<KeyUsageEvent> {
    read_key_usage_event_store().events
}

fn read_key_usage_event_store() -> KeyUsageEventStore {
    let path = key_usage_events_path();
    let Ok(content) = fs::read_to_string(path) else {
        return KeyUsageEventStore {
            version: KEY_USAGE_EVENTS_VERSION,
            events: Vec::new(),
        };
    };

    serde_json::from_str::<KeyUsageEventStore>(&content).unwrap_or(KeyUsageEventStore {
        version: KEY_USAGE_EVENTS_VERSION,
        events: Vec::new(),
    })
}

fn write_key_usage_event_store(store: &KeyUsageEventStore) -> std::io::Result<()> {
    let path = key_usage_events_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let content = serde_json::to_string_pretty(store)?;
    fs::write(path, content)
}

fn key_usage_events_path() -> PathBuf {
    app_support_path().join("key-usage-events.json")
}

fn is_key_usage_event_in_request_scope(
    event: &KeyUsageEvent,
    request: &ListKeyUsageRequest,
) -> bool {
    if request
        .provider_id
        .as_ref()
        .is_some_and(|provider_id| provider_id != &event.provider_id)
    {
        return false;
    }

    if request
        .starts_at
        .as_ref()
        .zip(parse_utc_datetime(&event.created_at))
        .and_then(|(starts_at, event_time)| {
            parse_utc_datetime(starts_at).map(|starts_at| event_time < starts_at)
        })
        .unwrap_or(false)
    {
        return false;
    }

    if request
        .ends_at
        .as_ref()
        .zip(parse_utc_datetime(&event.created_at))
        .and_then(|(ends_at, event_time)| {
            parse_utc_datetime(ends_at).map(|ends_at| event_time > ends_at)
        })
        .unwrap_or(false)
    {
        return false;
    }

    true
}

fn parse_utc_datetime(value: &str) -> Option<chrono::DateTime<chrono::Utc>> {
    chrono::DateTime::parse_from_rfc3339(value)
        .map(|time| time.with_timezone(&chrono::Utc))
        .ok()
}

fn estimate_generation_cost(image_count: u32, status: &str) -> Option<KeyUsageCost> {
    if status != "success" || image_count == 0 {
        return None;
    }

    Some(KeyUsageCost {
        amount: round_to_cents(image_count as f64 * 0.04),
        currency: "USD".to_string(),
    })
}

fn estimate_generation_credits(image_count: u32, status: &str) -> f64 {
    if status != "success" {
        return 0.0;
    }

    image_count as f64
}

fn count_generation_input_images(request: &GenerateImageRequest) -> u32 {
    let mut input_ids = HashSet::new();
    for attachment_id in &request.attachment_ids {
        input_ids.insert(attachment_id.as_str());
    }
    if let Some(reference_asset_id) = request.reference_asset_id.as_deref() {
        input_ids.insert(reference_asset_id);
    }
    if let Some(selected_image) = request.selected_image.as_ref() {
        input_ids.insert(selected_image.asset_id.as_str());
    }
    if let Some(plan) = request.canvas_fusion_plan.as_ref() {
        for image in &plan.images {
            input_ids.insert(image.asset_id.as_str());
        }
    }

    input_ids.len() as u32
}

fn truncate_prompt_preview(prompt: &str) -> String {
    let normalized = prompt.split_whitespace().collect::<Vec<_>>().join(" ");
    normalized.chars().take(80).collect()
}

fn round_to_cents(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn browser_capture_queue_path() -> PathBuf {
    if let Some(home_dir) = std::env::var_os("HOME") {
        return PathBuf::from(home_dir)
            .join("Library")
            .join("Application Support")
            .join("Image2")
            .join("browser-captures")
            .join("pending-captures.jsonl");
    }

    std::env::temp_dir()
        .join("Image2")
        .join("browser-captures")
        .join("pending-captures.jsonl")
}

#[derive(Debug)]
struct ProviderCallError {
    code: &'static str,
    message: String,
    retryable: bool,
}

impl ProviderCallError {
    fn new(code: &'static str, message: impl Into<String>, retryable: bool) -> Self {
        Self {
            code,
            message: message.into(),
            retryable,
        }
    }
}

fn generation_cancelled_error() -> ProviderCallError {
    ProviderCallError::new("GENERATION_CANCELLED", "已停止生成。", false)
}

fn normalize_client_task_id(client_task_id: Option<&str>) -> Option<String> {
    client_task_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

async fn register_generation_task(
    generation_tasks: &GenerationTaskState,
    client_task_id: Option<&str>,
) -> Option<watch::Receiver<bool>> {
    let client_task_id = normalize_client_task_id(client_task_id)?;
    let (sender, receiver) = watch::channel(false);
    generation_tasks.lock().await.insert(client_task_id, sender);
    Some(receiver)
}

async fn unregister_generation_task(
    generation_tasks: &GenerationTaskState,
    client_task_id: Option<&str>,
) {
    let Some(client_task_id) = normalize_client_task_id(client_task_id) else {
        return;
    };
    generation_tasks.lock().await.remove(&client_task_id);
}

#[derive(Debug, Clone)]
struct ResolvedProviderConfig {
    protocol: String,
    base_url: String,
    model_id: String,
    default_size: Option<String>,
    default_quality: Option<String>,
}

async fn validate_provider_key(
    request: &ValidateModelKeyRequest,
    key_store: &ProviderKeyStore,
) -> ValidateModelKeyResponse {
    let normalized_key = request.key.trim();
    if normalized_key.is_empty() {
        return model_key_response(
            request,
            false,
            "invalid",
            None,
            Some("Key 无效，请检查后重试。"),
        );
    }

    let custom_protocol = key_store
        .custom_models
        .get(&request.provider_id)
        .map(|model| model.protocol.as_str());
    let is_supported_generation_provider = request.provider_id == "openai-gpt-image2"
        || request.provider_id == "custom-model-test"
        || custom_protocol
            .is_some_and(|protocol| matches!(protocol, "openai_images" | "openai_videos"));
    if !is_supported_generation_provider {
        return model_key_response(
            request,
            false,
            "model_not_available",
            None,
            Some("该模型暂未接入真实生成接口。"),
        );
    }

    let validation_result = if custom_protocol == Some("openai_videos") {
        validate_openai_model_access(request).await
    } else {
        validate_openai_key(request).await
    };

    match validation_result {
        Ok(()) => model_key_response(
            request,
            true,
            "valid",
            Some(mask_provider_key(normalized_key)),
            Some("key 已验证并保存到本机。"),
        ),
        Err(error) => model_key_response(
            request,
            false,
            error.code,
            None,
            Some(error.message.as_str()),
        ),
    }
}

fn resolve_provider_for_generation(
    provider_id: &str,
    key_store: &ProviderKeyStore,
) -> Result<(StoredProviderKey, ResolvedProviderConfig), ProviderCallError> {
    if provider_id == "openai-gpt-image2" {
        let Some(stored_key) = key_store.openai.clone() else {
            return Err(ProviderCallError::new(
                "INVALID_PROVIDER_KEY",
                "请先完成模型 key 校验。",
                false,
            ));
        };
        let config = ResolvedProviderConfig {
            protocol: "openai_images".to_string(),
            base_url: stored_key
                .base_url
                .clone()
                .unwrap_or_else(|| "https://api.openai.com/v1".to_string()),
            model_id: if stored_key.model_id.trim().is_empty() {
                "gpt-image-2".to_string()
            } else {
                stored_key.model_id.clone()
            },
            default_size: Some("1024x1024".to_string()),
            default_quality: Some("medium".to_string()),
        };
        return Ok((stored_key, config));
    }

    let Some(custom_model) = key_store.custom_models.get(provider_id) else {
        return Err(ProviderCallError::new(
            "PROVIDER_NOT_IMPLEMENTED",
            "该模型暂未接入真实生成接口。",
            false,
        ));
    };

    if !custom_model.enabled {
        return Err(ProviderCallError::new(
            "PROVIDER_DISABLED",
            "该模型已禁用，请在设置中启用。",
            false,
        ));
    }

    if !matches!(
        custom_model.protocol.as_str(),
        "openai_images" | "openai_videos"
    ) {
        return Err(ProviderCallError::new(
            "PROVIDER_NOT_IMPLEMENTED",
            "该自定义模型协议暂未支持真实生成。",
            false,
        ));
    }

    let Some(stored_key) = key_store.custom_keys.get(provider_id).cloned() else {
        return Err(ProviderCallError::new(
            "INVALID_PROVIDER_KEY",
            "请先完成模型 key 校验。",
            false,
        ));
    };

    Ok((
        stored_key,
        ResolvedProviderConfig {
            protocol: custom_model.protocol.clone(),
            base_url: custom_model.base_url.clone(),
            model_id: custom_model.model_id.clone(),
            default_size: custom_model.default_size.clone(),
            default_quality: custom_model.default_quality.clone(),
        },
    ))
}

fn ensure_provider_supports_multi_image_fusion(
    _request: &GenerateImageRequest,
    provider_config: &ResolvedProviderConfig,
    _key_store: &ProviderKeyStore,
) -> Result<(), ProviderCallError> {
    if provider_config.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_FUSION_NOT_SUPPORTED",
            "当前模型协议暂未接入多图输入请求，请将模型配置为 OpenAI Images 兼容协议，或使用已适配的模型通道。",
            false,
        ));
    }

    Ok(())
}

#[derive(Clone, Copy, Debug)]
enum CanvasImageAction {
    RemoveBackground,
    Upscale,
    Expand,
    Erase,
}

#[derive(Clone, Debug)]
struct ValidatedUpscaleTarget {
    label: String,
    long_edge: u32,
    width: u32,
    height: u32,
}

#[derive(Clone, Debug)]
struct ValidatedExpandRequest {
    top_px: u32,
    right_px: u32,
    bottom_px: u32,
    left_px: u32,
    target_width: u32,
    target_height: u32,
    original_offset_x: u32,
    original_offset_y: u32,
    prompt: Option<String>,
}

const UPSCALE_TARGET_LONG_EDGES: [u32; 7] = [2048, 3072, 4096, 5120, 6144, 7168, 8192];
const DEFAULT_MAX_EXPAND_WIDTH: u32 = 4096;
const DEFAULT_MAX_EXPAND_HEIGHT: u32 = 4096;

impl CanvasImageAction {
    fn from_str(value: &str) -> Option<Self> {
        match value {
            "remove_background" => Some(Self::RemoveBackground),
            "upscale" => Some(Self::Upscale),
            "expand" => Some(Self::Expand),
            "erase" => Some(Self::Erase),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::RemoveBackground => "remove_background",
            Self::Upscale => "upscale",
            Self::Expand => "expand",
            Self::Erase => "erase",
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::RemoveBackground => "去除背景",
            Self::Upscale => "无损放大",
            Self::Expand => "图片扩展",
            Self::Erase => "AI 橡皮擦",
        }
    }
}

fn resolve_provider_for_canvas_image_action(
    request: &RunCanvasImageActionRequest,
    action: CanvasImageAction,
    key_store: &ProviderKeyStore,
) -> Result<(StoredProviderKey, ResolvedProviderConfig), ProviderCallError> {
    if matches!(action, CanvasImageAction::Upscale)
        && request.target_long_edge.is_none()
        && !matches!(request.scale.unwrap_or(2), 2 | 4)
    {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_ACTION_NOT_SUPPORTED",
            "无损放大仅支持 2x 或 4x。",
            false,
        ));
    }

    if request.provider_id == "openai-gpt-image2" {
        let Some(stored_key) = key_store.openai.clone() else {
            return Err(ProviderCallError::new(
                "MISSING_PROVIDER_KEY",
                "配置模型 key 后可使用 AI 图片工具。",
                false,
            ));
        };
        let capability = default_canvas_ai_action_capability();
        ensure_canvas_ai_capability(action, &capability)?;
        if matches!(action, CanvasImageAction::Expand) {
            validate_canvas_expand_request_with_capability(request, &capability)?;
        }
        return Ok((
            stored_key.clone(),
            ResolvedProviderConfig {
                protocol: "openai_images".to_string(),
                base_url: stored_key
                    .base_url
                    .clone()
                    .unwrap_or_else(|| "https://api.openai.com/v1".to_string()),
                model_id: if request.model_id.trim().is_empty() {
                    stored_key.model_id.clone()
                } else {
                    request.model_id.clone()
                },
                default_size: Some("1024x1024".to_string()),
                default_quality: Some("high".to_string()),
            },
        ));
    }

    let Some(custom_model) = key_store.custom_models.get(&request.provider_id) else {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
            CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
            false,
        ));
    };

    if !custom_model.enabled {
        return Err(ProviderCallError::new(
            "PROVIDER_DISABLED",
            "该模型已禁用，请在设置中启用。",
            false,
        ));
    }

    if custom_model.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
            CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
            false,
        ));
    }

    let runtime_capability = runtime_custom_model_capability(custom_model);
    let Some(actions) = runtime_capability.canvas_ai_actions.as_ref() else {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
            CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
            false,
        ));
    };
    ensure_canvas_ai_capability(action, actions)?;
    if matches!(action, CanvasImageAction::Expand) {
        validate_canvas_expand_request_with_capability(request, actions)?;
    }

    let Some(stored_key) = key_store.custom_keys.get(&request.provider_id).cloned() else {
        return Err(ProviderCallError::new(
            "MISSING_PROVIDER_KEY",
            "配置模型 key 后可使用 AI 图片工具。",
            false,
        ));
    };

    Ok((
        stored_key,
        ResolvedProviderConfig {
            protocol: custom_model.protocol.clone(),
            base_url: custom_model.base_url.clone(),
            model_id: custom_model.model_id.clone(),
            default_size: custom_model.default_size.clone(),
            default_quality: custom_model.default_quality.clone(),
        },
    ))
}

fn ensure_canvas_ai_capability(
    action: CanvasImageAction,
    capability: &CanvasAiActionCapability,
) -> Result<(), ProviderCallError> {
    let supported = match action {
        CanvasImageAction::RemoveBackground => capability.remove_background,
        CanvasImageAction::Upscale => capability.upscale,
        CanvasImageAction::Expand => capability.expand,
        CanvasImageAction::Erase => capability.erase,
    };

    if supported {
        return Ok(());
    }

    Err(ProviderCallError::new(
        "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
        CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
        false,
    ))
}

async fn validate_openai_key(request: &ValidateModelKeyRequest) -> Result<(), ProviderCallError> {
    let base_url = get_openai_base_url(request.base_url.as_deref());
    if is_custom_generation_probe(request) {
        return validate_openai_images_generation(request, &base_url).await;
    }

    validate_openai_model_access(request).await
}

async fn validate_openai_model_access(
    request: &ValidateModelKeyRequest,
) -> Result<(), ProviderCallError> {
    let base_url = get_openai_base_url(request.base_url.as_deref());
    let client = http_client()?;
    let response = client
        .get(format!("{base_url}/models/{}", request.model_id))
        .bearer_auth(request.key.trim())
        .send()
        .await
        .map_err(|error| provider_network_error("network_error", &error))?;

    match response.status() {
        StatusCode::OK => Ok(()),
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => Err(ProviderCallError::new(
            "invalid",
            "Key 无效，请检查后重试。",
            false,
        )),
        StatusCode::NOT_FOUND => Err(ProviderCallError::new(
            "model_not_available",
            "该 key 无法使用当前模型。",
            false,
        )),
        StatusCode::TOO_MANY_REQUESTS => Err(ProviderCallError::new(
            "rate_limited",
            "请求过于频繁，请稍后重试。",
            true,
        )),
        status if status.is_server_error() => Err(ProviderCallError::new(
            "network_error",
            "网络异常，请稍后重试。",
            true,
        )),
        _ => Err(ProviderCallError::new(
            "model_not_available",
            "该 key 无法使用当前模型。",
            false,
        )),
    }
}

fn is_custom_generation_probe(request: &ValidateModelKeyRequest) -> bool {
    request.provider_id == "custom-model-test" || request.base_url.is_some()
}

async fn validate_openai_images_generation(
    request: &ValidateModelKeyRequest,
    base_url: &str,
) -> Result<(), ProviderCallError> {
    let client = http_client()?;
    let endpoint = openai_images_generation_endpoint(base_url);
    let body = serde_json::json!({
        "model": request.model_id.trim(),
        "prompt": "connection test",
        "n": 1,
        "size": "1024x1024"
    });
    let response = client
        .post(endpoint)
        .bearer_auth(request.key.trim())
        .json(&body)
        .send()
        .await
        .map_err(|error| provider_network_error("network_error", &error))?;

    if response.status().is_success() {
        let payload = response.json::<serde_json::Value>().await.map_err(|_| {
            ProviderCallError::new(
                "model_not_available",
                "模型返回格式不兼容，请检查 Base URL 或模型 ID。",
                false,
            )
        })?;
        let has_b64_json = payload
            .get("data")
            .and_then(|value| value.as_array())
            .and_then(|items| items.first())
            .and_then(|item| item.get("b64_json"))
            .and_then(|value| value.as_str())
            .is_some_and(|value| !value.trim().is_empty());
        if has_b64_json {
            return Ok(());
        }

        return Err(ProviderCallError::new(
            "model_not_available",
            "模型返回格式不兼容，请确认上游返回 data[0].b64_json。",
            false,
        ));
    }

    match response.status() {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => Err(ProviderCallError::new(
            "invalid",
            "Key 无效，请检查后重试。",
            false,
        )),
        StatusCode::NOT_FOUND => Err(ProviderCallError::new(
            "model_not_available",
            "Base URL 或模型 ID 不可用。",
            false,
        )),
        StatusCode::PAYMENT_REQUIRED => Err(ProviderCallError::new(
            "quota_exceeded",
            "当前 key 额度不足。",
            false,
        )),
        StatusCode::TOO_MANY_REQUESTS => Err(ProviderCallError::new(
            "rate_limited",
            "请求过于频繁，请稍后重试。",
            true,
        )),
        status if status.is_server_error() => Err(ProviderCallError::new(
            "network_error",
            "上游服务暂时不可用，请稍后重试。",
            true,
        )),
        _ => Err(ProviderCallError::new(
            "model_not_available",
            "该 key 无法使用当前模型。",
            false,
        )),
    }
}

async fn generate_openai_image(
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<Vec<GeneratedImageAsset>, ProviderCallError> {
    if provider_config.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "PROVIDER_NOT_IMPLEMENTED",
            "该自定义模型协议暂未支持真实生成。",
            false,
        ));
    }

    let base_url = get_openai_base_url(Some(&provider_config.base_url));
    let endpoint = openai_images_generation_endpoint(&base_url);
    let client = http_client()?;
    let model_id = if request.model_id.trim().is_empty() {
        provider_config.model_id.as_str()
    } else {
        request.model_id.trim()
    };
    let size = request
        .size
        .as_deref()
        .or(provider_config.default_size.as_deref())
        .unwrap_or("1024x1024");
    let _quality = request
        .quality
        .as_deref()
        .or(provider_config.default_quality.as_deref());
    let body = serde_json::json!({
        "model": model_id,
        "prompt": request.prompt.trim(),
        "n": 1,
        "size": size
    });

    let mut response = None;
    for attempt in 0..=1 {
        let next_response = match client
            .post(endpoint.clone())
            .bearer_auth(stored_key.key.trim())
            .json(&body)
            .send()
            .await
        {
            Ok(response) => response,
            Err(error) if attempt == 0 && is_retryable_reqwest_error(&error) => {
                eprintln!(
                    "[image-generation] transient network error={} retrying once",
                    truncate_error_message(&error.to_string(), 220)
                );
                sleep(openai_retry_delay(attempt)).await;
                continue;
            }
            Err(error) => return Err(provider_network_error("NETWORK_ERROR", &error)),
        };
        let status = next_response.status();
        if attempt == 0 && is_retryable_openai_status(status) {
            let payload = next_response.text().await.ok();
            eprintln!(
                "[image-generation] transient status={} message={}",
                status.as_u16(),
                truncate_error_message(
                    &payload
                        .as_deref()
                        .and_then(extract_openai_error_message)
                        .unwrap_or_else(|| "retrying once".to_string()),
                    220,
                )
            );
            sleep(openai_retry_delay(attempt)).await;
            continue;
        }

        response = Some(next_response);
        break;
    }
    let response = response
        .ok_or_else(|| ProviderCallError::new("NETWORK_ERROR", "网络异常，请稍后重试。", true))?;

    let status = response.status();
    if !status.is_success() {
        let payload = response.text().await.ok();
        return Err(map_openai_generation_error(status, payload.as_deref()));
    }

    let payload = response.json::<serde_json::Value>().await.map_err(|_| {
        ProviderCallError::new("PROVIDER_RESPONSE_INVALID", "生成失败，请稍后重试。", true)
    })?;
    let data = payload
        .get("data")
        .and_then(|value| value.as_array())
        .ok_or_else(|| {
            ProviderCallError::new(
                "CUSTOM_MODEL_RESPONSE_INVALID",
                "自定义模型返回格式不兼容，请检查协议类型或 Base URL。",
                true,
            )
        })?;

    let created_at = utc_timestamp_string();
    let dimensions = parse_image_size(size);
    let mut assets = Vec::new();
    for (index, item) in data.iter().enumerate() {
        let b64_json = item
            .get("b64_json")
            .and_then(|value| value.as_str())
            .ok_or_else(|| {
                ProviderCallError::new(
                    "CUSTOM_MODEL_RESPONSE_INVALID",
                    "自定义模型返回格式不兼容，请检查协议类型或 Base URL。",
                    true,
                )
            })?;
        let image_bytes = BASE64_STANDARD.decode(b64_json).map_err(|_| {
            ProviderCallError::new(
                "CUSTOM_MODEL_RESPONSE_INVALID",
                "自定义模型返回格式不兼容，请检查协议类型或 Base URL。",
                true,
            )
        })?;
        let asset_id = format!("generated-{}-{}", epoch_millis(), index);
        let image_path = generated_asset_path(&asset_id)?;
        fs::write(&image_path, image_bytes).map_err(|_| {
            ProviderCallError::new("ASSET_WRITE_FAILED", "生成结果保存失败，请稍后重试。", true)
        })?;

        assets.push(GeneratedImageAsset {
            id: asset_id,
            url: image_path.to_string_lossy().to_string(),
            source_path_or_url: None,
            media_type: None,
            thumbnail_url: None,
            width: dimensions.0,
            height: dimensions.1,
            prompt: request.prompt.trim().to_string(),
            provider_id: request.provider_id.clone(),
            model_id: model_id.to_string(),
            created_at: created_at.clone(),
            ai_generated: true,
            moderation_status: "passed".to_string(),
        });
    }

    Ok(assets)
}

async fn generate_openai_selected_image_edit(
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GeneratedImageAsset, ProviderCallError> {
    if provider_config.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
            "当前模型协议暂未接入编辑选中图片，请检查模型配置。",
            false,
        ));
    }

    let selected_image = request.selected_image.as_ref().ok_or_else(|| {
        ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "请先选中要编辑的图片。",
            false,
        )
    })?;
    let source = load_canvas_action_source_image(&selected_image.source_path_or_url).await?;
    if source.bytes.len() as u64 > 50 * 1024 * 1024 {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_INPUT_TOO_LARGE",
            "输入图片过大，当前模型无法处理。",
            false,
        ));
    }

    let base_url = get_openai_base_url(Some(&provider_config.base_url));
    let model_id = if request.model_id.trim().is_empty() {
        provider_config.model_id.trim()
    } else {
        request.model_id.trim()
    };

    let prompt = build_selected_image_edit_prompt(request);
    let annotation_reference =
        match load_selected_image_annotation_reference(request.canvas_annotation_context.as_ref())
            .await
        {
            Ok(reference) => reference,
            Err(error) => {
                eprintln!(
                    "[image-edit] annotation reference ignored code={} message={}",
                    error.code, error.message
                );
                None
            }
        };
    let size = request
        .size
        .as_deref()
        .or(provider_config.default_size.as_deref())
        .map(str::to_string)
        .unwrap_or_else(|| {
            select_canvas_action_output_size(
                CanvasImageAction::RemoveBackground,
                selected_image.width,
                selected_image.height,
                2,
            )
        });
    let quality = request
        .quality
        .as_deref()
        .or(provider_config.default_quality.as_deref())
        .map(str::to_string);
    let payload = request_openai_image_edit_with_strategies(
        &base_url,
        stored_key.key.trim(),
        model_id,
        &prompt,
        &source,
        annotation_reference.as_ref(),
        None,
        &size,
        quality.as_deref(),
        is_background_removal_prompt(&request.prompt),
        true,
    )
    .await?;
    let image_bytes =
        extract_openai_image_result_bytes(&payload, "AI 图片处理结果无效，请稍后重试。").await?;

    let inspection = inspect_generated_image(&image_bytes)?;
    let created_at = utc_timestamp_string();
    let asset_id = format!("selected-image-edit-{}", epoch_millis());
    let image_path = generated_asset_path(&asset_id)?;
    fs::write(&image_path, &image_bytes).map_err(|_| {
        ProviderCallError::new("ASSET_WRITE_FAILED", "生成结果保存失败，请稍后重试。", true)
    })?;

    Ok(GeneratedImageAsset {
        id: asset_id,
        url: image_path.to_string_lossy().to_string(),
        source_path_or_url: None,
        media_type: None,
        thumbnail_url: None,
        width: inspection.width,
        height: inspection.height,
        prompt: request.prompt.trim().to_string(),
        provider_id: request.provider_id.clone(),
        model_id: model_id.to_string(),
        created_at,
        ai_generated: true,
        moderation_status: "passed".to_string(),
    })
}

async fn generate_openai_multi_image_fusion(
    request: &GenerateImageRequest,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GeneratedImageAsset, ProviderCallError> {
    if provider_config.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_FUSION_NOT_SUPPORTED",
            "当前模型协议暂未接入多图语义编辑，请切换支持多参考图编辑的模型。",
            false,
        ));
    }

    let (source, references, prompt) = if let Some(plan) = request.canvas_fusion_plan.as_ref() {
        load_plan_backed_multi_image_fusion_inputs(request, plan).await?
    } else {
        load_selection_backed_multi_image_fusion_inputs(request).await?
    };
    if references.is_empty() {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "素材/参考图读取失败，请重新选择图片后再生成。",
            false,
        ));
    }

    validate_fusion_input_size(&source)?;
    for reference in &references {
        validate_fusion_input_size(reference)?;
    }

    let base_url = get_openai_base_url(Some(&provider_config.base_url));
    let model_id = if request.model_id.trim().is_empty() {
        provider_config.model_id.trim()
    } else {
        request.model_id.trim()
    };

    let size = request
        .size
        .as_deref()
        .or(provider_config.default_size.as_deref())
        .map(str::to_string)
        .unwrap_or_else(|| "1024x1024".to_string());
    let quality = request
        .quality
        .as_deref()
        .or(provider_config.default_quality.as_deref())
        .map(str::to_string);
    let payload = request_openai_multi_reference_image_edit(
        &base_url,
        stored_key.key.trim(),
        model_id,
        &prompt,
        &source,
        &references,
        &size,
        quality.as_deref(),
    )
    .await?;
    let image_bytes =
        extract_openai_image_result_bytes(&payload, "多图编辑结果无效，未覆盖原图。").await?;
    let inspection = inspect_generated_image(&image_bytes)?;
    validate_fusion_result(&image_bytes, &source, &references, &inspection)?;
    let created_at = utc_timestamp_string();
    let asset_id = format!("canvas-ai-fusion-{}", epoch_millis());
    let image_path = generated_asset_path(&asset_id)?;
    fs::write(&image_path, &image_bytes).map_err(|_| {
        ProviderCallError::new("ASSET_WRITE_FAILED", "生成结果保存失败，请稍后重试。", true)
    })?;

    Ok(GeneratedImageAsset {
        id: asset_id,
        url: image_path.to_string_lossy().to_string(),
        source_path_or_url: None,
        media_type: None,
        thumbnail_url: None,
        width: inspection.width,
        height: inspection.height,
        prompt: format!("AI 多图编辑：{}", request.prompt.trim()),
        provider_id: request.provider_id.clone(),
        model_id: model_id.to_string(),
        created_at,
        ai_generated: true,
        moderation_status: "passed".to_string(),
    })
}

async fn load_plan_backed_multi_image_fusion_inputs(
    request: &GenerateImageRequest,
    plan: &CanvasFusionPlan,
) -> Result<
    (
        CanvasActionSourceImage,
        Vec<CanvasActionSourceImage>,
        String,
    ),
    ProviderCallError,
> {
    let target_node_id = plan
        .target_image_node_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_FUSION_TARGET_MISSING",
                "还不能明确目标图，请重新框选图片后再生成。",
                false,
            )
        })?;
    if plan.source_image_node_ids.is_empty() || plan.images.len() < 2 {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "需要至少 2 张参与编辑的图片才能生成。",
            false,
        ));
    }

    let target_image = plan
        .images
        .iter()
        .find(|image| image.node_id == target_node_id)
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_FUSION_TARGET_MISSING",
                "目标图不在当前多图编辑上下文中，请重新框选。",
                false,
            )
        })?;
    let source_node_ids = plan
        .source_image_node_ids
        .iter()
        .map(|value| value.as_str())
        .collect::<HashSet<_>>();
    let source_images = plan
        .images
        .iter()
        .filter(|image| source_node_ids.contains(image.node_id.as_str()))
        .collect::<Vec<_>>();
    if source_images.is_empty() {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "需要至少 1 张素材/参考图才能生成。",
            false,
        ));
    }

    let source = load_canvas_action_source_image(&target_image.source_path_or_url).await?;
    let mut references = Vec::new();
    for image in source_images {
        if image.source_path_or_url.trim().is_empty() {
            continue;
        }
        references.push(load_canvas_action_source_image(&image.source_path_or_url).await?);
    }
    if let Some(annotation_reference) = load_fusion_annotation_reference(plan).await? {
        references.push(annotation_reference);
    }
    if let Some(rough_composite) = load_fusion_rough_composite_reference(plan).await? {
        references.push(rough_composite);
    }

    Ok((
        source,
        references,
        build_canvas_fusion_prompt(request, plan),
    ))
}

async fn load_selection_backed_multi_image_fusion_inputs(
    request: &GenerateImageRequest,
) -> Result<
    (
        CanvasActionSourceImage,
        Vec<CanvasActionSourceImage>,
        String,
    ),
    ProviderCallError,
> {
    let context = request.canvas_selection_context.as_ref().ok_or_else(|| {
        ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "需要先在画布中框选至少 2 张图片。",
            false,
        )
    })?;
    if context.image_nodes.len() < 2 {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "需要先在画布中框选至少 2 张图片。",
            false,
        ));
    }

    let target_image = context
        .primary_image_node_id
        .as_ref()
        .and_then(|node_id| {
            context
                .image_nodes
                .iter()
                .find(|image| image.node_id == *node_id)
        })
        .unwrap_or(&context.image_nodes[0]);
    let source = load_canvas_action_source_image(&target_image.source_path_or_url).await?;
    let mut references = Vec::new();
    for image in &context.image_nodes {
        if image.node_id == target_image.node_id || image.source_path_or_url.trim().is_empty() {
            continue;
        }
        references.push(load_canvas_action_source_image(&image.source_path_or_url).await?);
    }
    if let Some(annotation_reference) = load_selection_annotation_reference(context).await? {
        references.push(annotation_reference);
    }

    Ok((
        source,
        references,
        build_canvas_selection_multi_image_prompt(request, context),
    ))
}

async fn run_openai_canvas_image_action(
    request: &RunCanvasImageActionRequest,
    action: CanvasImageAction,
    stored_key: &StoredProviderKey,
    provider_config: &ResolvedProviderConfig,
) -> Result<GeneratedImageAsset, ProviderCallError> {
    if provider_config.protocol != "openai_images" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_NOT_SUPPORTED",
            CANVAS_IMAGE_EDIT_UNSUPPORTED_MESSAGE,
            false,
        ));
    }

    let source = load_canvas_action_source_image(&request.source_image_path_or_url).await?;
    if source.bytes.len() as u64 > 50 * 1024 * 1024 {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_INPUT_TOO_LARGE",
            "输入图片过大，当前模型无法处理。",
            false,
        ));
    }
    let mask = if matches!(action, CanvasImageAction::Erase) {
        Some(validate_canvas_ai_mask_payload(
            request.mask.as_ref(),
            request.source_width,
            request.source_height,
        )?)
    } else {
        None
    };
    let upscale_target = if matches!(action, CanvasImageAction::Upscale) {
        validate_canvas_upscale_target(request)?
    } else {
        None
    };
    let expand_request = if matches!(action, CanvasImageAction::Expand) {
        Some(validate_canvas_expand_request(request)?)
    } else {
        None
    };
    let expand_inputs = if let Some(expand) = expand_request.as_ref() {
        Some(create_canvas_expand_edit_inputs(&source, expand)?)
    } else {
        None
    };
    let edit_source = expand_inputs
        .as_ref()
        .map(|inputs| &inputs.source)
        .unwrap_or(&source);
    let edit_mask = expand_inputs
        .as_ref()
        .map(|inputs| &inputs.mask)
        .or(mask.as_ref());

    let size = select_canvas_action_output_size(
        action,
        expand_request
            .as_ref()
            .map(|expand| expand.target_width)
            .unwrap_or(request.source_width),
        expand_request
            .as_ref()
            .map(|expand| expand.target_height)
            .unwrap_or(request.source_height),
        request.scale.unwrap_or(2),
    );
    let prompt = get_canvas_action_prompt(
        action,
        request.scale.unwrap_or(2),
        upscale_target.as_ref(),
        expand_request.as_ref(),
    );
    let base_url = get_openai_base_url(Some(&provider_config.base_url));
    let model_id = if request.model_id.trim().is_empty() {
        provider_config.model_id.trim()
    } else {
        request.model_id.trim()
    };
    let payload = request_openai_image_edit_with_strategies(
        &base_url,
        stored_key.key.trim(),
        model_id,
        &prompt,
        edit_source,
        None,
        edit_mask,
        &size,
        Some(if matches!(action, CanvasImageAction::Erase) {
            "medium"
        } else {
            "high"
        }),
        matches!(action, CanvasImageAction::RemoveBackground),
        false,
    )
    .await?;
    let mut image_bytes =
        extract_openai_image_result_bytes(&payload, "AI 图片处理结果无效，请稍后重试。").await?;

    let mut inspection = inspect_generated_image(&image_bytes)?;
    if matches!(action, CanvasImageAction::RemoveBackground) && !inspection.has_transparent_pixel {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "去除背景结果没有生成透明背景，请稍后重试。",
            true,
        ));
    }
    if matches!(action, CanvasImageAction::Upscale)
        && !is_upscale_result_larger(
            (inspection.width, inspection.height),
            (request.source_width, request.source_height),
        )
    {
        eprintln!(
            "[canvas-ai] upscale result was not larger than source: source={}x{}, result={}x{}",
            request.source_width, request.source_height, inspection.width, inspection.height
        );
    }
    if let Some(target) = upscale_target.as_ref() {
        if inspection.width != target.width || inspection.height != target.height {
            image_bytes = resize_image_to_png(&image_bytes, target.width, target.height)?;
            inspection = inspect_generated_image(&image_bytes)?;
        }

        let result_long_edge = inspection.width.max(inspection.height);
        if result_long_edge.saturating_mul(10) < target.long_edge.saturating_mul(9) {
            return Err(ProviderCallError::new(
                "UPSCALE_TARGET_NOT_REACHED",
                "当前模型没有生成目标尺寸，请选择较低档位或切换模型。",
                true,
            ));
        }
    }
    if let Some(expand) = expand_request.as_ref() {
        if inspection.width != expand.target_width || inspection.height != expand.target_height {
            image_bytes =
                resize_image_to_png(&image_bytes, expand.target_width, expand.target_height)?;
        }
        image_bytes = composite_source_image_into_expand_result(&image_bytes, &source, expand)?;
        inspection = inspect_generated_image(&image_bytes)?;
    }

    let created_at = utc_timestamp_string();
    let asset_id = format!("canvas-ai-{}-{}", action.as_str(), epoch_millis());
    let action_detail = upscale_target
        .as_ref()
        .map(|target| format!("至 {}", target.label))
        .or_else(|| {
            expand_request
                .as_ref()
                .map(|expand| format!("至 {}x{}", expand.target_width, expand.target_height))
        })
        .unwrap_or_default();
    let image_path = generated_asset_path(&asset_id)?;
    fs::write(&image_path, &image_bytes).map_err(|_| {
        ProviderCallError::new("ASSET_WRITE_FAILED", "生成结果保存失败，请稍后重试。", true)
    })?;

    Ok(GeneratedImageAsset {
        id: asset_id,
        url: image_path.to_string_lossy().to_string(),
        source_path_or_url: None,
        media_type: None,
        thumbnail_url: None,
        width: inspection.width,
        height: inspection.height,
        prompt: format!(
            "{}{}：{}",
            action.label(),
            action_detail,
            request.source_asset_id
        ),
        provider_id: request.provider_id.clone(),
        model_id: model_id.to_string(),
        created_at,
        ai_generated: true,
        moderation_status: "passed".to_string(),
    })
}

#[derive(Clone, Copy, Debug)]
enum OpenAiImageEditStrategy {
    StandardMultipart,
    LeanMultipart,
    ArrayImageMultipart,
    EditJsonImage,
    EditJsonImages,
    GenerationJsonImage,
    GenerationJsonImages,
}

impl OpenAiImageEditStrategy {
    fn label(self) -> &'static str {
        match self {
            Self::StandardMultipart => "edits multipart standard",
            Self::LeanMultipart => "edits multipart lean",
            Self::ArrayImageMultipart => "edits multipart image[]",
            Self::EditJsonImage => "edits json image",
            Self::EditJsonImages => "edits json images",
            Self::GenerationJsonImage => "generations json image",
            Self::GenerationJsonImages => "generations json images",
        }
    }

    fn uses_generation_endpoint(self) -> bool {
        matches!(self, Self::GenerationJsonImage | Self::GenerationJsonImages)
    }

    fn uses_multipart(self) -> bool {
        matches!(
            self,
            Self::StandardMultipart | Self::LeanMultipart | Self::ArrayImageMultipart
        )
    }

    fn image_field_name(self) -> &'static str {
        match self {
            Self::ArrayImageMultipart => "image[]",
            _ => "image",
        }
    }

    fn uses_images_array(self) -> bool {
        matches!(self, Self::EditJsonImages | Self::GenerationJsonImages)
    }
}

struct OpenAiImageEditAttemptFailure {
    strategy: OpenAiImageEditStrategy,
    status: StatusCode,
    code: &'static str,
    message: String,
}

#[allow(clippy::too_many_arguments)]
async fn request_openai_image_edit_with_strategies(
    base_url: &str,
    api_key: &str,
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    annotation_reference: Option<&CanvasActionSourceImage>,
    mask: Option<&ValidatedCanvasAiMask>,
    size: &str,
    quality: Option<&str>,
    transparent_background: bool,
    allow_generation_fallback: bool,
) -> Result<serde_json::Value, ProviderCallError> {
    let client = http_client()?;
    let mut strategies = if mask.is_some() {
        vec![
            OpenAiImageEditStrategy::StandardMultipart,
            OpenAiImageEditStrategy::LeanMultipart,
            OpenAiImageEditStrategy::ArrayImageMultipart,
        ]
    } else if annotation_reference.is_some() {
        vec![
            OpenAiImageEditStrategy::ArrayImageMultipart,
            OpenAiImageEditStrategy::EditJsonImages,
            OpenAiImageEditStrategy::StandardMultipart,
            OpenAiImageEditStrategy::LeanMultipart,
            OpenAiImageEditStrategy::EditJsonImage,
        ]
    } else {
        vec![
            OpenAiImageEditStrategy::StandardMultipart,
            OpenAiImageEditStrategy::LeanMultipart,
            OpenAiImageEditStrategy::ArrayImageMultipart,
            OpenAiImageEditStrategy::EditJsonImage,
            OpenAiImageEditStrategy::EditJsonImages,
        ]
    };
    if allow_generation_fallback && mask.is_none() {
        strategies.push(OpenAiImageEditStrategy::GenerationJsonImages);
        strategies.push(OpenAiImageEditStrategy::GenerationJsonImage);
    }

    let mut failures = Vec::new();
    for strategy in strategies {
        let endpoint = if strategy.uses_generation_endpoint() {
            openai_images_generation_endpoint(base_url)
        } else {
            openai_images_edit_endpoint(base_url)
        };

        let mut response = None;
        for attempt in 0..=1 {
            let next_response = match if strategy.uses_multipart() {
                let form = build_openai_image_edit_multipart_form(
                    strategy,
                    model_id,
                    prompt,
                    source,
                    annotation_reference,
                    mask,
                    size,
                    quality,
                    transparent_background,
                )?;
                client
                    .post(endpoint.clone())
                    .bearer_auth(api_key)
                    .multipart(form)
                    .send()
                    .await
            } else {
                let body = build_openai_image_edit_json_body(
                    strategy,
                    model_id,
                    prompt,
                    source,
                    annotation_reference,
                    size,
                );
                client
                    .post(endpoint.clone())
                    .bearer_auth(api_key)
                    .json(&body)
                    .send()
                    .await
            } {
                Ok(response) => response,
                Err(error) if attempt == 0 && is_retryable_reqwest_error(&error) => {
                    eprintln!(
                        "[image-edit] strategy={} transient network error={} retrying once",
                        strategy.label(),
                        truncate_error_message(&error.to_string(), 220)
                    );
                    sleep(openai_retry_delay(attempt)).await;
                    continue;
                }
                Err(error) => return Err(provider_network_error("NETWORK_ERROR", &error)),
            };

            let status = next_response.status();
            if attempt == 0 && is_retryable_openai_status(status) {
                let payload = next_response.text().await.ok();
                eprintln!(
                    "[image-edit] strategy={} transient status={} message={}",
                    strategy.label(),
                    status.as_u16(),
                    truncate_error_message(
                        &payload
                            .as_deref()
                            .and_then(extract_openai_error_message)
                            .unwrap_or_else(|| "retrying once".to_string()),
                        220,
                    )
                );
                sleep(openai_retry_delay(attempt)).await;
                continue;
            }

            response = Some(next_response);
            break;
        }
        let response = response.ok_or_else(|| {
            ProviderCallError::new("NETWORK_ERROR", "网络异常，请稍后重试。", true)
        })?;

        let status = response.status();
        if status.is_success() {
            return response.json::<serde_json::Value>().await.map_err(|_| {
                ProviderCallError::new(
                    "CANVAS_IMAGE_RESULT_INVALID",
                    "AI 图片处理结果无效，请稍后重试。",
                    true,
                )
            });
        }

        let payload = response.text().await.ok();
        let mapped = map_openai_canvas_image_action_error(status, payload.as_deref());
        log_openai_image_edit_attempt_failure(strategy, status, payload.as_deref(), &mapped);
        if !can_try_next_openai_image_edit_strategy(&mapped) {
            return Err(mapped);
        }
        failures.push(OpenAiImageEditAttemptFailure {
            strategy,
            status,
            code: mapped.code,
            message: mapped.message,
        });
    }

    Err(build_openai_image_edit_strategies_failed_error(&failures))
}

async fn request_openai_multi_reference_image_edit(
    base_url: &str,
    api_key: &str,
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    references: &[CanvasActionSourceImage],
    size: &str,
    quality: Option<&str>,
) -> Result<serde_json::Value, ProviderCallError> {
    if references.is_empty() {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_SOURCES_MISSING",
            "多图编辑至少需要一张素材/参考图。",
            false,
        ));
    }

    let client = http_client()?;
    let strategies = [
        OpenAiImageEditStrategy::ArrayImageMultipart,
        OpenAiImageEditStrategy::EditJsonImages,
    ];
    let mut failures = Vec::new();

    for strategy in strategies {
        let endpoint = openai_images_edit_endpoint(base_url);
        let mut response = None;
        for attempt in 0..=1 {
            let next_response = match if strategy.uses_multipart() {
                let form = build_openai_multi_reference_image_edit_multipart_form(
                    model_id, prompt, source, references, size, quality,
                )?;
                client
                    .post(endpoint.clone())
                    .bearer_auth(api_key)
                    .multipart(form)
                    .send()
                    .await
            } else {
                let body = build_openai_multi_reference_image_edit_json_body(
                    model_id, prompt, source, references, size,
                );
                client
                    .post(endpoint.clone())
                    .bearer_auth(api_key)
                    .json(&body)
                    .send()
                    .await
            } {
                Ok(response) => response,
                Err(error) if attempt == 0 && is_retryable_reqwest_error(&error) => {
                    eprintln!(
                        "[image-fusion] strategy={} transient network error={} retrying once",
                        strategy.label(),
                        truncate_error_message(&error.to_string(), 220)
                    );
                    sleep(openai_retry_delay(attempt)).await;
                    continue;
                }
                Err(error) => return Err(provider_network_error("NETWORK_ERROR", &error)),
            };

            let status = next_response.status();
            if attempt == 0 && is_retryable_openai_status(status) {
                let payload = next_response.text().await.ok();
                eprintln!(
                    "[image-fusion] strategy={} transient status={} message={}",
                    strategy.label(),
                    status.as_u16(),
                    truncate_error_message(
                        &payload
                            .as_deref()
                            .and_then(extract_openai_error_message)
                            .unwrap_or_else(|| "retrying once".to_string()),
                        220,
                    )
                );
                sleep(openai_retry_delay(attempt)).await;
                continue;
            }

            response = Some(next_response);
            break;
        }

        let response = response.ok_or_else(|| {
            ProviderCallError::new("NETWORK_ERROR", "网络异常，请稍后重试。", true)
        })?;
        let status = response.status();
        if status.is_success() {
            return response.json::<serde_json::Value>().await.map_err(|_| {
                ProviderCallError::new(
                    "CANVAS_IMAGE_RESULT_INVALID",
                    "多图编辑结果无效，未覆盖原图。",
                    true,
                )
            });
        }

        let payload = response.text().await.ok();
        let mapped = map_openai_canvas_image_action_error(status, payload.as_deref());
        log_openai_image_edit_attempt_failure(strategy, status, payload.as_deref(), &mapped);
        if !can_try_next_openai_image_edit_strategy(&mapped) {
            return Err(mapped);
        }
        failures.push(OpenAiImageEditAttemptFailure {
            strategy,
            status,
            code: mapped.code,
            message: mapped.message,
        });
    }

    Err(build_openai_image_edit_strategies_failed_error(&failures))
}

async fn extract_openai_image_result_bytes(
    payload: &serde_json::Value,
    fallback_message: &'static str,
) -> Result<Vec<u8>, ProviderCallError> {
    let item = payload
        .get("data")
        .and_then(|value| value.as_array())
        .and_then(|items| items.first())
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                format!("{fallback_message} 上游返回成功，但响应里没有 data[0]。"),
                true,
            )
        })?;

    if let Some(b64_json) = item
        .get("b64_json")
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let bytes = BASE64_STANDARD.decode(b64_json.as_bytes()).map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                format!("{fallback_message} 上游返回的 data[0].b64_json 无法解码。"),
                true,
            )
        })?;
        return normalize_generated_result_bytes_to_png(bytes, fallback_message);
    }

    if let Some(url) = item
        .get("url")
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let source = if url.starts_with("data:") {
            load_data_url_canvas_action_source_image(url, "image2-result.png")?
        } else if url.starts_with("http://") || url.starts_with("https://") {
            load_remote_canvas_action_source_image(url).await?
        } else {
            return Err(ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                format!("{fallback_message} 上游返回的 data[0].url 不是可读取的图片地址。"),
                true,
            ));
        };
        return normalize_generated_result_bytes_to_png(source.bytes, fallback_message);
    }

    Err(ProviderCallError::new(
        "CANVAS_IMAGE_RESULT_INVALID",
        format!(
            "{fallback_message} 上游返回成功，但没有 data[0].b64_json 或 data[0].url，请检查代理的 Images API 返回格式。"
        ),
        true,
    ))
}

fn normalize_generated_result_bytes_to_png(
    bytes: Vec<u8>,
    fallback_message: &'static str,
) -> Result<Vec<u8>, ProviderCallError> {
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Ok(bytes);
    }

    let image = image::load_from_memory(&bytes).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            format!("{fallback_message} 上游返回的图片不是可解码格式。"),
            true,
        )
    })?;
    encode_rgba_image_to_png(&image.to_rgba8())
}

#[allow(clippy::too_many_arguments)]
fn build_openai_image_edit_multipart_form(
    strategy: OpenAiImageEditStrategy,
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    annotation_reference: Option<&CanvasActionSourceImage>,
    mask: Option<&ValidatedCanvasAiMask>,
    size: &str,
    quality: Option<&str>,
    transparent_background: bool,
) -> Result<multipart::Form, ProviderCallError> {
    let file_part = multipart::Part::bytes(source.bytes.clone())
        .file_name(source.file_name.clone())
        .mime_str(&source.mime_type)
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
                "输入图片格式暂不支持。",
                false,
            )
        })?;
    let mut form = multipart::Form::new()
        .text("model", model_id.to_string())
        .text("prompt", prompt.to_string())
        .part(strategy.image_field_name(), file_part)
        .text("size", size.to_string());

    if matches!(strategy, OpenAiImageEditStrategy::ArrayImageMultipart) {
        if let Some(reference) = annotation_reference {
            let reference_part = multipart::Part::bytes(reference.bytes.clone())
                .file_name(reference.file_name.clone())
                .mime_str(&reference.mime_type)
                .map_err(|_| {
                    ProviderCallError::new(
                        "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
                        "标注参考图格式暂不支持。",
                        false,
                    )
                })?;
            form = form.part(strategy.image_field_name(), reference_part);
        }
    }

    if matches!(strategy, OpenAiImageEditStrategy::StandardMultipart) {
        if let Some(quality) = quality.filter(|value| !value.trim().is_empty()) {
            form = form.text("quality", quality.to_string());
        }
        form = form
            .text("response_format", "b64_json")
            .text("output_format", "png");
        if quality.is_some_and(|value| value.trim() == "high") {
            form = form.text("input_fidelity", "high");
        }
        if transparent_background {
            form = form.text("background", "transparent");
        }
    }

    if let Some(mask) = mask {
        let mask_part = multipart::Part::bytes(mask.bytes.clone())
            .file_name("image2-erase-mask.png")
            .mime_str("image/png")
            .map_err(|_| {
                ProviderCallError::new(
                    "CANVAS_AI_MASK_REQUIRED",
                    "涂抹区域格式无效，请重新涂抹。",
                    false,
                )
            })?;
        form = form.part("mask", mask_part);
    }

    Ok(form)
}

fn build_openai_multi_reference_image_edit_multipart_form(
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    references: &[CanvasActionSourceImage],
    size: &str,
    quality: Option<&str>,
) -> Result<multipart::Form, ProviderCallError> {
    let mut form = multipart::Form::new()
        .text("model", model_id.to_string())
        .text("prompt", prompt.to_string())
        .text("size", size.to_string())
        .text("response_format", "b64_json")
        .text("output_format", "png");
    if let Some(quality) = quality.filter(|value| !value.trim().is_empty()) {
        form = form.text("quality", quality.to_string());
        if quality.trim() == "high" {
            form = form.text("input_fidelity", "high");
        }
    }
    form = form.part(
        "image[]",
        canvas_action_image_part(source, "目标图格式暂不支持。")?,
    );
    for reference in references {
        form = form.part(
            "image[]",
            canvas_action_image_part(reference, "素材参考图格式暂不支持。")?,
        );
    }

    Ok(form)
}

fn build_openai_image_edit_json_body(
    strategy: OpenAiImageEditStrategy,
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    annotation_reference: Option<&CanvasActionSourceImage>,
    size: &str,
) -> serde_json::Value {
    let data_url = format!(
        "data:{};base64,{}",
        source.mime_type,
        BASE64_STANDARD.encode(&source.bytes)
    );
    let annotation_data_url = annotation_reference.map(|reference| {
        format!(
            "data:{};base64,{}",
            reference.mime_type,
            BASE64_STANDARD.encode(&reference.bytes)
        )
    });
    let prompt = if strategy.uses_generation_endpoint() {
        format!(
            "请严格基于随请求提供的参考图片进行编辑，不要忽略参考图，不要重新生成无关图片。\n{}",
            prompt
        )
    } else {
        prompt.to_string()
    };
    let mut body = serde_json::json!({
        "model": model_id,
        "prompt": prompt,
        "n": 1,
        "size": size
    });
    if strategy.uses_images_array() {
        let images = annotation_data_url
            .map(|reference| vec![data_url.clone(), reference])
            .unwrap_or_else(|| vec![data_url.clone()]);
        body["images"] = serde_json::json!(images);
    } else {
        body["image"] = serde_json::json!(data_url);
    }
    body
}

fn build_openai_multi_reference_image_edit_json_body(
    model_id: &str,
    prompt: &str,
    source: &CanvasActionSourceImage,
    references: &[CanvasActionSourceImage],
    size: &str,
) -> serde_json::Value {
    let mut images = Vec::with_capacity(references.len() + 1);
    images.push(canvas_action_image_data_url(source));
    images.extend(references.iter().map(canvas_action_image_data_url));

    serde_json::json!({
        "model": model_id,
        "prompt": prompt,
        "n": 1,
        "size": size,
        "images": images
    })
}

fn canvas_action_image_part(
    source: &CanvasActionSourceImage,
    error_message: &'static str,
) -> Result<multipart::Part, ProviderCallError> {
    multipart::Part::bytes(source.bytes.clone())
        .file_name(source.file_name.clone())
        .mime_str(&source.mime_type)
        .map_err(|_| {
            ProviderCallError::new("CANVAS_IMAGE_FORMAT_UNSUPPORTED", error_message, false)
        })
}

fn canvas_action_image_data_url(source: &CanvasActionSourceImage) -> String {
    format!(
        "data:{};base64,{}",
        source.mime_type,
        BASE64_STANDARD.encode(&source.bytes)
    )
}

fn can_try_next_openai_image_edit_strategy(error: &ProviderCallError) -> bool {
    matches!(
        error.code,
        "CANVAS_IMAGE_EDIT_REQUEST_REJECTED"
            | "CANVAS_IMAGE_ACTION_FAILED"
            | "UPSTREAM_TIMEOUT"
            | "UPSTREAM_BAD_GATEWAY"
            | "UPSTREAM_UNAVAILABLE"
    )
}

fn log_openai_image_edit_attempt_failure(
    strategy: OpenAiImageEditStrategy,
    status: StatusCode,
    payload: Option<&str>,
    error: &ProviderCallError,
) {
    let upstream = payload
        .and_then(extract_openai_error_message)
        .unwrap_or_else(|| error.message.clone());
    eprintln!(
        "[image-edit] strategy={} status={} code={} message={}",
        strategy.label(),
        status.as_u16(),
        error.code,
        truncate_error_message(&upstream, 220)
    );
}

fn build_openai_image_edit_strategies_failed_error(
    failures: &[OpenAiImageEditAttemptFailure],
) -> ProviderCallError {
    if failures.is_empty() {
        return ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_REQUEST_REJECTED",
            CANVAS_IMAGE_EDIT_REQUEST_REJECTED_MESSAGE,
            true,
        );
    }

    if failures
        .iter()
        .any(|failure| failure.code == "UPSTREAM_TIMEOUT")
    {
        return ProviderCallError::new(
            "UPSTREAM_TIMEOUT",
            "上游模型服务处理超时，已自动尝试轻量图片编辑策略但仍未返回结果。请直接重试一次，或切换到更稳定的模型/代理。",
            true,
        );
    }

    let details = failures
        .iter()
        .take(3)
        .map(|failure| {
            format!(
                "{} HTTP {}：{}",
                failure.strategy.label(),
                failure.status.as_u16(),
                truncate_error_message(&failure.message, 120)
            )
        })
        .collect::<Vec<_>>()
        .join("；");
    ProviderCallError::new(
        "CANVAS_IMAGE_EDIT_REQUEST_REJECTED",
        &format!("{CANVAS_IMAGE_EDIT_REQUEST_REJECTED_MESSAGE} 已尝试：{details}"),
        true,
    )
}

#[derive(Clone)]
struct CanvasActionSourceImage {
    bytes: Vec<u8>,
    file_name: String,
    mime_type: String,
}

struct ValidatedCanvasAiMask {
    bytes: Vec<u8>,
}

struct CanvasExpandEditInputs {
    source: CanvasActionSourceImage,
    mask: ValidatedCanvasAiMask,
}

fn create_canvas_expand_edit_inputs(
    source: &CanvasActionSourceImage,
    expand: &ValidatedExpandRequest,
) -> Result<CanvasExpandEditInputs, ProviderCallError> {
    let image = image::load_from_memory(&source.bytes).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "输入图片格式暂不支持。",
            false,
        )
    })?;
    let source_rgba = image.to_rgba8();
    let source_width = source_rgba.width();
    let source_height = source_rgba.height();
    let mut expanded = image::RgbaImage::from_pixel(
        expand.target_width,
        expand.target_height,
        image::Rgba([0, 0, 0, 0]),
    );
    image::imageops::overlay(
        &mut expanded,
        &source_rgba,
        i64::from(expand.original_offset_x),
        i64::from(expand.original_offset_y),
    );

    let mut mask = image::RgbaImage::from_pixel(
        expand.target_width,
        expand.target_height,
        image::Rgba([0, 0, 0, 0]),
    );
    for y in expand.original_offset_y..expand.original_offset_y.saturating_add(source_height) {
        for x in expand.original_offset_x..expand.original_offset_x.saturating_add(source_width) {
            if x < expand.target_width && y < expand.target_height {
                mask.put_pixel(x, y, image::Rgba([255, 255, 255, 255]));
            }
        }
    }

    Ok(CanvasExpandEditInputs {
        source: CanvasActionSourceImage {
            bytes: encode_rgba_image_to_png(&expanded)?,
            file_name: "image2-expand-source.png".to_string(),
            mime_type: "image/png".to_string(),
        },
        mask: ValidatedCanvasAiMask {
            bytes: encode_rgba_image_to_png(&mask)?,
        },
    })
}

fn composite_source_image_into_expand_result(
    result_bytes: &[u8],
    source: &CanvasActionSourceImage,
    expand: &ValidatedExpandRequest,
) -> Result<Vec<u8>, ProviderCallError> {
    let mut result = image::load_from_memory(result_bytes)
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                "AI 图片处理结果无效，请稍后重试。",
                true,
            )
        })?
        .to_rgba8();
    let source_rgba = image::load_from_memory(&source.bytes)
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
                "输入图片格式暂不支持。",
                false,
            )
        })?
        .to_rgba8();
    image::imageops::overlay(
        &mut result,
        &source_rgba,
        i64::from(expand.original_offset_x),
        i64::from(expand.original_offset_y),
    );

    encode_rgba_image_to_png(&result)
}

fn encode_rgba_image_to_png(image: &image::RgbaImage) -> Result<Vec<u8>, ProviderCallError> {
    let mut output = Cursor::new(Vec::new());
    image
        .write_to(&mut output, image::ImageFormat::Png)
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                "图片处理结果编码失败，请稍后重试。",
                true,
            )
        })?;
    Ok(output.into_inner())
}

fn validate_canvas_ai_mask_payload(
    mask: Option<&CanvasAiMaskPayload>,
    source_width: u32,
    source_height: u32,
) -> Result<ValidatedCanvasAiMask, ProviderCallError> {
    let Some(mask) = mask else {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "请先涂抹要清除的区域。",
            false,
        ));
    };

    if mask.mime_type != "image/png" {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "涂抹区域格式无效，请重新涂抹。",
            false,
        ));
    }

    if mask.width != source_width || mask.height != source_height {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_SIZE_MISMATCH",
            "涂抹区域和图片尺寸不匹配，请重新涂抹。",
            false,
        ));
    }

    let bytes = BASE64_STANDARD
        .decode(mask.data_base64.as_bytes())
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_AI_MASK_REQUIRED",
                "涂抹区域格式无效，请重新涂抹。",
                false,
            )
        })?;
    if bytes.is_empty() || bytes.len() as u64 > 10 * 1024 * 1024 {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "涂抹区域过大，请缩小后重试。",
            false,
        ));
    }

    let alpha_state = inspect_png_alpha_mask(&bytes)?;
    if alpha_state.width != source_width || alpha_state.height != source_height {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_SIZE_MISMATCH",
            "涂抹区域和图片尺寸不匹配，请重新涂抹。",
            false,
        ));
    }

    if !alpha_state.has_transparent_pixel {
        return Err(ProviderCallError::new(
            "CANVAS_AI_MASK_EMPTY",
            "请先涂抹要清除的区域。",
            false,
        ));
    }

    Ok(ValidatedCanvasAiMask { bytes })
}

struct PngAlphaMaskState {
    width: u32,
    height: u32,
    has_transparent_pixel: bool,
}

fn inspect_png_alpha_mask(bytes: &[u8]) -> Result<PngAlphaMaskState, ProviderCallError> {
    let decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    let mut reader = decoder.read_info().map_err(|_| {
        ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "涂抹区域格式无效，请重新涂抹。",
            false,
        )
    })?;
    let output_buffer_size = reader.output_buffer_size().ok_or_else(|| {
        ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "涂抹区域格式无效，请重新涂抹。",
            false,
        )
    })?;
    let mut buffer = vec![0; output_buffer_size];
    let info = reader.next_frame(&mut buffer).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_AI_MASK_REQUIRED",
            "涂抹区域格式无效，请重新涂抹。",
            false,
        )
    })?;
    let bytes = &buffer[..info.buffer_size()];
    let has_transparent_pixel = match info.color_type {
        png::ColorType::Rgba => bytes.chunks_exact(4).any(|pixel| pixel[3] < 255),
        png::ColorType::GrayscaleAlpha => bytes.chunks_exact(2).any(|pixel| pixel[1] < 255),
        _ => false,
    };

    Ok(PngAlphaMaskState {
        width: info.width,
        height: info.height,
        has_transparent_pixel,
    })
}

async fn load_canvas_action_source_image(
    source: &str,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    let normalized = source.trim();
    if normalized.is_empty() {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "请选择一张图片后再使用。",
            false,
        ));
    }

    if normalized.starts_with("data:") {
        return load_data_url_canvas_action_source_image(normalized, "image2-source.png");
    }

    if normalized.starts_with("blob:") {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "输入图片仍是临时预览地址，请重新插入或等待图片保存完成后再试。",
            false,
        ));
    }

    if let Some(path) = resolve_tauri_asset_source_path(normalized) {
        return load_canvas_action_source_image_from_path(path);
    }

    if let Some(path) = resolve_file_url_source_path(normalized) {
        return load_canvas_action_source_image_from_path(path);
    }

    if normalized.starts_with("http://") || normalized.starts_with("https://") {
        return load_remote_canvas_action_source_image(normalized).await;
    }

    load_canvas_action_source_image_from_path(PathBuf::from(normalized))
}

fn load_canvas_action_source_image_from_path(
    path: PathBuf,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    if !is_allowed_canvas_action_source_path(&path) {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "输入图片文件不可读取。",
            false,
        ));
    }

    let extension = match get_supported_image_extension(&path) {
        Some(extension) => extension,
        None => return load_canvas_action_source_image_as_png(&path),
    };
    let bytes = fs::read(&path).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "输入图片文件不可读取。",
            true,
        )
    })?;
    Ok(CanvasActionSourceImage {
        bytes,
        file_name: path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("image2-source.png")
            .to_string(),
        mime_type: get_image_mime_type(extension),
    })
}

fn load_canvas_action_source_image_as_png(
    path: &PathBuf,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    let image = image::open(path).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "输入图片格式暂不支持。",
            false,
        )
    })?;
    let bytes = encode_rgba_image_to_png(&image.to_rgba8())?;
    let file_name = path
        .file_stem()
        .and_then(|value| value.to_str())
        .map(|value| format!("{value}.png"))
        .unwrap_or_else(|| "image2-source.png".to_string());

    Ok(CanvasActionSourceImage {
        bytes,
        file_name,
        mime_type: "image/png".to_string(),
    })
}

fn resolve_tauri_asset_source_path(source: &str) -> Option<PathBuf> {
    if source.starts_with("asset:") {
        if let Some(path) = extract_query_path_param(source) {
            return Some(PathBuf::from(path));
        }

        if let Some(without_scheme) = source.strip_prefix("asset://") {
            let path = without_scheme
                .strip_prefix("localhost/")
                .or_else(|| without_scheme.strip_prefix("asset.localhost/"))
                .unwrap_or(without_scheme);
            return Some(asset_url_path_to_path_buf(path));
        }
    }

    if source.starts_with("http://asset.localhost") || source.starts_with("https://asset.localhost")
    {
        if let Some(path) = extract_query_path_param(source) {
            return Some(PathBuf::from(path));
        }

        if let Some(path) = extract_url_path_after_host(source) {
            return Some(path);
        }
    }

    None
}

fn resolve_file_url_source_path(source: &str) -> Option<PathBuf> {
    let path = source.strip_prefix("file://")?;
    if path.is_empty() {
        return None;
    }

    Some(PathBuf::from(percent_decode_url_path(path)))
}

fn extract_url_path_after_host(source: &str) -> Option<PathBuf> {
    let after_scheme = source.split_once("://")?.1;
    let path_start = after_scheme.find('/')?;
    let raw_path = after_scheme[path_start..]
        .split('?')
        .next()
        .unwrap_or("")
        .split('#')
        .next()
        .unwrap_or("");
    if raw_path.is_empty() || raw_path == "/" {
        return None;
    }

    Some(asset_url_path_to_path_buf(raw_path))
}

fn asset_url_path_to_path_buf(path: &str) -> PathBuf {
    let normalized = path
        .strip_prefix("/%2F")
        .or_else(|| path.strip_prefix("/%2f"))
        .map(|value| format!("%2F{value}"))
        .unwrap_or_else(|| path.to_string());
    let decoded = percent_decode_url_path(&normalized);
    if decoded.starts_with('/') || looks_like_windows_absolute_path(&decoded) {
        return PathBuf::from(decoded);
    }

    PathBuf::from(format!("/{decoded}"))
}

fn looks_like_windows_absolute_path(path: &str) -> bool {
    let bytes = path.as_bytes();
    bytes.len() >= 3 && bytes[1] == b':' && (bytes[2] == b'/' || bytes[2] == b'\\')
}

fn extract_query_path_param(source: &str) -> Option<String> {
    let query = source.split_once('?')?.1.split('#').next().unwrap_or("");
    for part in query.split('&') {
        let (key, value) = part.split_once('=')?;
        if key == "path" {
            return Some(percent_decode_url_path(value));
        }
    }
    None
}

fn percent_decode_url_path(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut output = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            if let (Some(high), Some(low)) = (
                char::from(bytes[index + 1]).to_digit(16),
                char::from(bytes[index + 2]).to_digit(16),
            ) {
                output.push(((high << 4) + low) as u8);
                index += 3;
                continue;
            }
        }

        output.push(if bytes[index] == b'+' {
            b' '
        } else {
            bytes[index]
        });
        index += 1;
    }

    String::from_utf8_lossy(&output).to_string()
}

fn load_data_url_canvas_action_source_image(
    source: &str,
    file_name: &str,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    let Some((metadata, payload)) = source.split_once(',') else {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "标注参考图格式暂不支持。",
            false,
        ));
    };
    let mime_type = metadata
        .strip_prefix("data:")
        .and_then(|value| value.split(';').next())
        .and_then(normalize_supported_image_mime_type)
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
                "标注参考图格式暂不支持。",
                false,
            )
        })?;
    if !metadata.contains(";base64") {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "标注参考图格式暂不支持。",
            false,
        ));
    }

    let bytes = BASE64_STANDARD.decode(payload.as_bytes()).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "标注参考图格式暂不支持。",
            false,
        )
    })?;
    if bytes.len() as u64 > 10 * 1024 * 1024 {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_INPUT_TOO_LARGE",
            "标注参考图过大，当前模型无法处理。",
            false,
        ));
    }

    Ok(CanvasActionSourceImage {
        bytes,
        file_name: file_name.to_string(),
        mime_type: mime_type.to_string(),
    })
}

async fn load_remote_canvas_action_source_image(
    source: &str,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    let response = http_client()?
        .get(source)
        .send()
        .await
        .map_err(|error| provider_network_error("NETWORK_ERROR", &error))?;
    if !response.status().is_success() {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "输入图片文件不可读取。",
            true,
        ));
    }

    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let supported_mime_type = normalize_supported_image_mime_type(content_type);
    let bytes = response.bytes().await.map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_SOURCE_MISSING",
            "输入图片文件不可读取。",
            true,
        )
    })?;
    let bytes = bytes.to_vec();
    let Some(mime_type) = supported_mime_type else {
        return load_canvas_action_source_image_bytes_as_png(&bytes, "image2-source.png");
    };

    Ok(CanvasActionSourceImage {
        bytes,
        file_name: format!(
            "image2-source.{}",
            mime_type.rsplit('/').next().unwrap_or("png")
        ),
        mime_type: mime_type.to_string(),
    })
}

fn load_canvas_action_source_image_bytes_as_png(
    bytes: &[u8],
    file_name: &str,
) -> Result<CanvasActionSourceImage, ProviderCallError> {
    let image = image::load_from_memory(bytes).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_FORMAT_UNSUPPORTED",
            "输入图片格式暂不支持。",
            false,
        )
    })?;
    Ok(CanvasActionSourceImage {
        bytes: encode_rgba_image_to_png(&image.to_rgba8())?,
        file_name: ensure_png_file_name(file_name),
        mime_type: "image/png".to_string(),
    })
}

fn ensure_png_file_name(file_name: &str) -> String {
    let stem = PathBuf::from(file_name)
        .file_stem()
        .and_then(|value| value.to_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("image2-source")
        .to_string();
    format!("{stem}.png")
}

fn is_allowed_canvas_action_source_path(path: &PathBuf) -> bool {
    let Ok(canonical) = path.canonicalize() else {
        return false;
    };
    let app_support = app_support_path()
        .canonicalize()
        .unwrap_or_else(|_| app_support_path());
    canonical.starts_with(app_support) || canonical.starts_with(std::env::temp_dir())
}

async fn write_export_asset_to_path(source: &str, save_path: &PathBuf) -> Result<(), CommandError> {
    let normalized = source.trim();
    if normalized.is_empty() {
        return Err(CommandError {
            code: "EXPORT_SOURCE_MISSING".to_string(),
            message: "没有找到可导出的原文件。".to_string(),
            retryable: false,
        });
    }

    if normalized.starts_with("http://") || normalized.starts_with("https://") {
        let response = reqwest::Client::builder()
            .timeout(Duration::from_secs(120))
            .build()
            .map_err(|_| export_error("NETWORK_ERROR", "网络异常，请稍后重试。", true))?
            .get(normalized)
            .send()
            .await
            .map_err(|_| export_error("NETWORK_ERROR", "网络异常，请稍后重试。", true))?;
        if !response.status().is_success() {
            return Err(export_error(
                "EXPORT_SOURCE_UNAVAILABLE",
                "原文件不可读取，请稍后重试。",
                true,
            ));
        }

        let bytes = response.bytes().await.map_err(|_| {
            export_error(
                "EXPORT_SOURCE_UNAVAILABLE",
                "原文件不可读取，请稍后重试。",
                true,
            )
        })?;
        fs::write(save_path, bytes)
            .map_err(|_| export_error("EXPORT_WRITE_FAILED", "导出失败，请稍后重试。", true))?;
        return Ok(());
    }

    let source_path = PathBuf::from(normalized);
    if !source_path.exists() {
        return Err(export_error(
            "EXPORT_SOURCE_UNAVAILABLE",
            "原文件不可读取，请稍后重试。",
            true,
        ));
    }

    fs::copy(source_path, save_path)
        .map(|_| ())
        .map_err(|_| export_error("EXPORT_WRITE_FAILED", "导出失败，请稍后重试。", true))
}

fn export_error(code: &str, message: &str, retryable: bool) -> CommandError {
    CommandError {
        code: code.to_string(),
        message: message.to_string(),
        retryable,
    }
}

fn normalize_export_file_name(suggested_file_name: &str, source: &str) -> String {
    let cleaned = sanitize_export_file_name(suggested_file_name);
    let fallback = "image2-export".to_string();
    let mut file_name = if cleaned.is_empty() {
        fallback
    } else {
        cleaned
    };

    if PathBuf::from(&file_name).extension().is_none() {
        file_name.push('.');
        file_name.push_str(infer_export_extension(source));
    }

    file_name
}

fn sanitize_export_file_name(value: &str) -> String {
    value
        .chars()
        .map(|character| match character {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            _ if character.is_control() => '-',
            _ => character,
        })
        .collect::<String>()
        .trim_matches([' ', '.'])
        .chars()
        .take(80)
        .collect()
}

fn infer_export_extension(source: &str) -> &'static str {
    let source_without_query = source.split('?').next().unwrap_or(source);
    let source_path = PathBuf::from(source_without_query);
    let path_extension = source_path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());

    match path_extension.as_deref() {
        Some("jpg") | Some("jpeg") => "jpg",
        Some("webp") => "webp",
        Some("gif") => "gif",
        Some("mp4") => "mp4",
        Some("webm") => "webm",
        Some("mov") => "mov",
        _ => "png",
    }
}

fn get_supported_image_extension(path: &PathBuf) -> Option<&'static str> {
    let extension = path.extension()?.to_str()?.to_ascii_lowercase();
    match extension.as_str() {
        "png" => Some("png"),
        "webp" => Some("webp"),
        "jpg" => Some("jpg"),
        "jpeg" => Some("jpeg"),
        _ => None,
    }
}

fn get_image_mime_type(extension: &str) -> String {
    match extension {
        "jpg" | "jpeg" => "image/jpeg".to_string(),
        "webp" => "image/webp".to_string(),
        _ => "image/png".to_string(),
    }
}

fn normalize_supported_image_mime_type(mime_type: &str) -> Option<&'static str> {
    let normalized = mime_type.split(';').next()?.trim().to_ascii_lowercase();
    match normalized.as_str() {
        "image/png" => Some("image/png"),
        "image/webp" => Some("image/webp"),
        "image/jpg" | "image/jpeg" => Some("image/jpeg"),
        _ => None,
    }
}

fn select_canvas_action_output_size(
    action: CanvasImageAction,
    width: u32,
    height: u32,
    _scale: u32,
) -> String {
    if matches!(action, CanvasImageAction::Upscale) {
        if width > height.saturating_mul(11) / 10 {
            return "1536x1024".to_string();
        }
        if height > width.saturating_mul(11) / 10 {
            return "1024x1536".to_string();
        }
    } else if width > height.saturating_mul(11) / 10 {
        return "1536x1024".to_string();
    } else if height > width.saturating_mul(11) / 10 {
        return "1024x1536".to_string();
    }

    "1024x1024".to_string()
}

fn validate_canvas_upscale_target(
    request: &RunCanvasImageActionRequest,
) -> Result<Option<ValidatedUpscaleTarget>, ProviderCallError> {
    let has_any_target = request.upscale_target.is_some()
        || request.target_long_edge.is_some()
        || request.target_width.is_some()
        || request.target_height.is_some();
    if !has_any_target {
        return Ok(None);
    }

    let (Some(long_edge), Some(width), Some(height)) = (
        request.target_long_edge,
        request.target_width,
        request.target_height,
    ) else {
        return Err(ProviderCallError::new(
            "UPSCALE_TARGET_UNSUPPORTED",
            "无损放大目标尺寸不完整，请重新选择分辨率。",
            false,
        ));
    };

    if !UPSCALE_TARGET_LONG_EDGES.contains(&long_edge) || width > 8192 || height > 8192 {
        return Err(ProviderCallError::new(
            "UPSCALE_TARGET_UNSUPPORTED",
            "当前模型不支持该无损放大尺寸，请选择 2K 到 8K。",
            false,
        ));
    }

    if width <= request.source_width || height <= request.source_height {
        return Err(ProviderCallError::new(
            "UPSCALE_TARGET_UNSUPPORTED",
            "目标尺寸不高于原图，请选择更高的无损放大档位。",
            false,
        ));
    }

    Ok(Some(ValidatedUpscaleTarget {
        label: upscale_target_label(long_edge),
        long_edge,
        width,
        height,
    }))
}

fn validate_canvas_expand_request_with_capability(
    request: &RunCanvasImageActionRequest,
    capability: &CanvasAiActionCapability,
) -> Result<ValidatedExpandRequest, ProviderCallError> {
    let expand = validate_canvas_expand_request(request)?;
    let max_width = capability
        .max_expand_width
        .unwrap_or(DEFAULT_MAX_EXPAND_WIDTH);
    let max_height = capability
        .max_expand_height
        .unwrap_or(DEFAULT_MAX_EXPAND_HEIGHT);
    if expand.target_width > max_width || expand.target_height > max_height {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_TARGET_TOO_LARGE",
            &format!(
                "当前模型最多支持扩展到 {} × {}，请缩小扩展范围。",
                max_width, max_height
            ),
            false,
        ));
    }

    Ok(expand)
}

fn validate_canvas_expand_request(
    request: &RunCanvasImageActionRequest,
) -> Result<ValidatedExpandRequest, ProviderCallError> {
    let Some(expand) = request.expand.as_ref() else {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_REQUEST_MISSING",
            "请先设置图片扩展范围。",
            false,
        ));
    };

    if expand.top_px == 0 && expand.right_px == 0 && expand.bottom_px == 0 && expand.left_px == 0 {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_REQUEST_EMPTY",
            "请先向至少一个方向扩展图片。",
            false,
        ));
    }

    let expected_width = request
        .source_width
        .checked_add(expand.left_px)
        .and_then(|value| value.checked_add(expand.right_px))
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_EXPAND_TARGET_TOO_LARGE",
                "扩展尺寸过大，请缩小扩展范围。",
                false,
            )
        })?;
    let expected_height = request
        .source_height
        .checked_add(expand.top_px)
        .and_then(|value| value.checked_add(expand.bottom_px))
        .ok_or_else(|| {
            ProviderCallError::new(
                "CANVAS_EXPAND_TARGET_TOO_LARGE",
                "扩展尺寸过大，请缩小扩展范围。",
                false,
            )
        })?;

    if expand.target_width != expected_width || expand.target_height != expected_height {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_TARGET_INVALID",
            "图片扩展尺寸不一致，请重新调整扩展范围。",
            false,
        ));
    }

    if expand.original_offset_x != expand.left_px || expand.original_offset_y != expand.top_px {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_OFFSET_INVALID",
            "图片扩展位置不一致，请重新调整扩展范围。",
            false,
        ));
    }

    if expand.target_width < 64 || expand.target_height < 64 {
        return Err(ProviderCallError::new(
            "CANVAS_EXPAND_TARGET_INVALID",
            "扩展后图片尺寸过小，请重新调整。",
            false,
        ));
    }

    Ok(ValidatedExpandRequest {
        top_px: expand.top_px,
        right_px: expand.right_px,
        bottom_px: expand.bottom_px,
        left_px: expand.left_px,
        target_width: expand.target_width,
        target_height: expand.target_height,
        original_offset_x: expand.original_offset_x,
        original_offset_y: expand.original_offset_y,
        prompt: expand.prompt.clone(),
    })
}

fn upscale_target_label(long_edge: u32) -> String {
    format!("{}K", long_edge / 1024)
}

fn get_canvas_action_prompt(
    action: CanvasImageAction,
    scale: u32,
    upscale_target: Option<&ValidatedUpscaleTarget>,
    expand: Option<&ValidatedExpandRequest>,
) -> String {
    match action {
        CanvasImageAction::RemoveBackground => {
            "去除背景，只保留主体。保持主体边缘、纹理、比例和颜色，不添加新物体。输出透明背景 PNG。"
                .to_string()
        }
        CanvasImageAction::Upscale => {
            if let Some(target) = upscale_target {
                return format!(
                    "将输入图片进行 AI 无损放大增强，目标输出为 {}（{}x{}）。保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。",
                    target.label, target.width, target.height
                );
            }
            if scale == 4 {
                "将输入图片以 4x 尺寸高保真放大，保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。"
                    .to_string()
            } else {
                "将输入图片以 2x 尺寸高保真放大，保持原始构图、主体、颜色、文字、logo、边缘和材质，不添加新元素，不改变风格。"
                    .to_string()
            }
        }
        CanvasImageAction::Expand => {
            let Some(expand) = expand else {
                return "自然延展图片到透明扩展区域。保持原图内容不变，只补全透明区域，不添加文字、水印、边框或 UI 元素。"
                    .to_string();
            };
            let mut prompt = format!(
                "Extend the image naturally into the transparent areas. Keep the original image content unchanged. Only generate plausible continuation for the expanded canvas. Do not add text, watermark, border, or UI elements. Target canvas: {}x{}. Original image offset: ({}, {}). Expanded pixels: top +{}, right +{}, bottom +{}, left +{}.",
                expand.target_width,
                expand.target_height,
                expand.original_offset_x,
                expand.original_offset_y,
                expand.top_px,
                expand.right_px,
                expand.bottom_px,
                expand.left_px
            );
            if let Some(user_prompt) = expand
                .prompt
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
            {
                prompt.push_str("\nUser requirement: ");
                prompt.push_str(user_prompt);
            }
            prompt
        }
        CanvasImageAction::Erase => {
            "清除 mask 透明区域中的物体、文字或瑕疵，使用周围背景自然补全。保持未涂抹区域完全不变，不添加新元素，不改变构图、色彩和风格。"
                .to_string()
        }
    }
}

fn should_run_selected_image_edit(request: &GenerateImageRequest) -> bool {
    let Some(selected_image) = request.selected_image.as_ref() else {
        return false;
    };
    if selected_image.source_path_or_url.trim().is_empty() {
        return false;
    }

    match request.instruction_mode.as_deref() {
        Some("text_to_image") => false,
        Some("selected_image_edit") | Some("canvas_annotated_edit") => true,
        _ => !is_force_text_to_image_prompt(&request.prompt),
    }
}

fn should_run_multi_image_fusion(request: &GenerateImageRequest) -> bool {
    if !matches!(
        request.instruction_mode.as_deref(),
        Some("multi_image_fusion")
    ) {
        return false;
    }

    if let Some(plan) = request.canvas_fusion_plan.as_ref() {
        return plan
            .target_image_node_id
            .as_deref()
            .is_some_and(|value| !value.trim().is_empty())
            && plan.source_image_node_ids.len() >= 1
            && plan.images.len() >= 2;
    }

    request
        .canvas_selection_context
        .as_ref()
        .is_some_and(|context| context.image_nodes.len() >= 2)
}

fn build_selected_image_edit_prompt(request: &GenerateImageRequest) -> String {
    let selected_context = request
        .selected_image
        .as_ref()
        .map(|image| {
            format!(
                "当前选中图片：节点 {}，素材 {}，原始尺寸 {}x{}，画布位置 ({:.0}, {:.0})，画布显示尺寸 {:.0}x{:.0}。",
                image.node_id,
                image.asset_id,
                image.width,
                image.height,
                image.canvas_x,
                image.canvas_y,
                image.canvas_width,
                image.canvas_height
            )
        })
        .unwrap_or_default();

    if is_background_removal_prompt(&request.prompt) {
        return format!(
            "{}\n请移除输入图片背景，只保留当前图片中的主体，输出透明背景 PNG。保持主体外观、姿态、比例、纹理和颜色，不要生成无关新图片。",
            selected_context
        );
    }

    let mut prompt = format!(
        "{}\n请基于第一张输入图片进行编辑，保持主体身份、构图和未要求修改的区域一致。\n用户指令：{}\n如果用户指令只提到“这个/这里/它”，默认指当前输入图片或标注指向区域。若请求包含第二张标注参考图，第二张图只用于定位用户画笔圈选、箭头指向和文字标注的位置；标注本身不要出现在最终图片中。不要生成无关新图片。",
        selected_context,
        request.prompt.trim()
    );

    if let Some(context) = request.canvas_annotation_context.as_ref() {
        let annotation_prompt = build_canvas_annotation_prompt(context);
        if !annotation_prompt.is_empty() {
            prompt.push_str("\n\n");
            prompt.push_str(&annotation_prompt);
        }
    }

    if let Some(context) = request.canvas_selection_context.as_ref() {
        let selection_prompt = build_canvas_selection_context_prompt(context);
        if !selection_prompt.is_empty() {
            prompt.push_str("\n\n");
            prompt.push_str(&selection_prompt);
        }
    }

    prompt
}

async fn load_selected_image_annotation_reference(
    context: Option<&CanvasAnnotationContext>,
) -> Result<Option<CanvasActionSourceImage>, ProviderCallError> {
    let Some(reference) = context
        .and_then(|context| context.screenshot_path_or_url.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };

    if reference.starts_with("data:") {
        return load_data_url_canvas_action_source_image(
            reference,
            "image2-annotated-reference.png",
        )
        .map(Some);
    }

    load_canvas_action_source_image(reference).await.map(Some)
}

async fn load_fusion_annotation_reference(
    plan: &CanvasFusionPlan,
) -> Result<Option<CanvasActionSourceImage>, ProviderCallError> {
    let Some(reference) = plan
        .annotated_screenshot_path_or_url
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };

    if reference.starts_with("data:") {
        return load_data_url_canvas_action_source_image(
            reference,
            "image2-fusion-annotation-reference.png",
        )
        .map(Some);
    }

    load_canvas_action_source_image(reference).await.map(Some)
}

async fn load_fusion_rough_composite_reference(
    plan: &CanvasFusionPlan,
) -> Result<Option<CanvasActionSourceImage>, ProviderCallError> {
    let Some(reference) = plan
        .rough_composite_path_or_url
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };

    if reference.starts_with("data:") {
        return load_data_url_canvas_action_source_image(
            reference,
            "image2-fusion-rough-composite.png",
        )
        .map(Some);
    }

    load_canvas_action_source_image(reference).await.map(Some)
}

async fn load_selection_annotation_reference(
    context: &CanvasSelectionContext,
) -> Result<Option<CanvasActionSourceImage>, ProviderCallError> {
    let Some(reference) = context
        .screenshot_path_or_url
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };

    if reference.starts_with("data:") {
        return load_data_url_canvas_action_source_image(
            reference,
            "image2-selection-annotation-reference.png",
        )
        .map(Some);
    }

    load_canvas_action_source_image(reference).await.map(Some)
}

fn validate_fusion_input_size(source: &CanvasActionSourceImage) -> Result<(), ProviderCallError> {
    if source.bytes.len() as u64 <= 50 * 1024 * 1024 {
        return Ok(());
    }

    Err(ProviderCallError::new(
        "CANVAS_IMAGE_INPUT_TOO_LARGE",
        "融图输入图片过大，当前模型无法处理。",
        false,
    ))
}

fn validate_fusion_result(
    image_bytes: &[u8],
    target: &CanvasActionSourceImage,
    references: &[CanvasActionSourceImage],
    inspection: &GeneratedImageInspection,
) -> Result<(), ProviderCallError> {
    if inspection.width < 32 || inspection.height < 32 {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "融图失败：返回结果尺寸异常，原图未被覆盖。",
            true,
        ));
    }
    if is_probably_same_image_bytes(image_bytes, &target.bytes)
        || references
            .iter()
            .any(|reference| is_probably_same_image_bytes(image_bytes, &reference.bytes))
    {
        return Err(ProviderCallError::new(
            "CANVAS_FUSION_RESULT_UNCHANGED",
            "融图失败：模型没有完成融合，原图未被覆盖。",
            true,
        ));
    }

    Ok(())
}

fn is_probably_same_image_bytes(first: &[u8], second: &[u8]) -> bool {
    if first.is_empty() || second.is_empty() {
        return false;
    }
    if first.len() != second.len() {
        return false;
    }

    let sample_len = first.len().min(4096);
    first[..sample_len] == second[..sample_len]
}

fn build_canvas_fusion_prompt(request: &GenerateImageRequest, plan: &CanvasFusionPlan) -> String {
    let mut lines = Vec::new();
    if let Some(prompt_for_model) = plan
        .prompt_for_model
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        lines.push(prompt_for_model.to_string());
    }
    lines.push("请执行真实多图语义编辑。先理解用户原始指令，再结合结构化计划、图一图二等指代、画布标注、箭头、画笔圈选和图片内容判断哪些是目标图，哪些是素材/产品/方案/风格参考。不要把任务降级成只识别一个箭头或一个固定动词。不要做简单拼贴，不要忽略任何与用户意图相关的参考图片。".to_string());
    lines.push(format!("用户指令：{}", request.prompt.trim()));
    if !plan.prompt.trim().is_empty() && plan.prompt.trim() != request.prompt.trim() {
        lines.push(format!("计划原始指令：{}", plan.prompt.trim()));
    }
    lines.push("输出只包含自然编辑后的目标图，不要把画笔线、箭头、文字标注或 UI 边框画进最终图。保持目标图的构图、光影、透视和未修改区域稳定。".to_string());
    lines.push(format!(
        "融合计划：mode={} intent={} operation={} 置信度 {:.0}%。{}",
        plan.mode,
        plan.intent,
        plan.operation.as_deref().unwrap_or("unknown"),
        plan.confidence * 100.0,
        if plan.requires_user_confirmation {
            "用户已确认该计划。"
        } else {
            ""
        }
    ));

    if let Some(target_node_id) = plan.target_image_node_id.as_ref() {
        lines.push(format!("- 目标图节点：{}", target_node_id));
    }
    if !plan.source_image_node_ids.is_empty() {
        lines.push(format!(
            "- 素材/参考图节点：{}",
            plan.source_image_node_ids.join(", ")
        ));
    }
    if matches!(plan.operation.as_deref(), Some("replace_region")) {
        lines.push("替换任务约束：用素材/参考图替换目标图中的对应元素、素材、产品、主体或方案，只移除用户要求替换的部分；保持目标图背景、构图、未替换区域、光影和透视稳定。不要生成一张新的无关图片，不要只把素材图贴在旁边。".to_string());
    } else {
        lines.push("多图编辑约束：对于海报、电商、品牌、包装、产品图、模特图或方案设计，按用户语义判断参考图的用途，可能是素材、产品、模特、背景、版式、风格或品牌方案，并把所有相关参考自然应用到目标图。".to_string());
    }
    if let Some(normalized) = plan
        .normalized_instruction
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        lines.push(format!("结构化理解：\n{}", normalized));
    }
    if let Some(masks) = plan.source_subject_masks.as_ref() {
        if !masks.is_empty() {
            lines.push(format!(
                "- 已提供素材/参考内容 mask：{}",
                masks.keys().cloned().collect::<Vec<_>>().join(", ")
            ));
        }
    }
    if let Some(masks) = plan.target_placement_masks.as_ref() {
        if !masks.is_empty() {
            lines.push(format!(
                "- 已提供目标放置 mask：{}",
                masks.keys().cloned().collect::<Vec<_>>().join(", ")
            ));
        }
    }
    if plan.annotated_selection_screenshot_path_or_url.is_some() {
        lines.push("- 已提供框选区域标注截图。".to_string());
    }
    if plan.annotated_target_screenshot_path_or_url.is_some() {
        lines.push("- 已提供目标图标注截图。".to_string());
    }
    if plan.rough_composite_path_or_url.is_some() {
        lines.push(
            "- 已提供 rough composite 作为视觉 grounding，仅作构图参考，不是最终效果。".to_string(),
        );
    }
    for image in &plan.images {
        lines.push(format!(
            "- 图片 {}：节点 {}，素材 {}，角色 {}，原图 {}x{}，画布位置 ({:.0}, {:.0})，显示尺寸 {:.0}x{:.0}，相关标注 {} 个，置信度 {:.0}%。",
            image.label,
            image.node_id,
            image.asset_id,
            image.role,
            image.width,
            image.height,
            image.canvas_x,
            image.canvas_y,
            image.canvas_width,
            image.canvas_height,
            image.linked_annotation_node_ids.len(),
            image.confidence * 100.0
        ));
        if image.subject_mask.is_some() {
            lines.push(format!(
                "  图片 {} 带有主体 mask，优先使用 mask 内主体作为融合素材。",
                image.label
            ));
        }
    }
    for placement in &plan.placements {
        let mut details = Vec::new();
        if let Some(point) = placement.target_point.as_ref() {
            details.push(format!("目标像素点约 ({:.0}, {:.0})", point.x, point.y));
        }
        if let Some(point) = placement.target_relative_point.as_ref() {
            details.push(format!("目标相对位置约 ({:.3}, {:.3})", point.x, point.y));
        }
        if let Some(point) = placement.source_point.as_ref() {
            details.push(format!("素材画布起点约 ({:.0}, {:.0})", point.x, point.y));
        }
        if let Some(point) = placement.source_relative_point.as_ref() {
            details.push(format!("素材相对起点约 ({:.3}, {:.3})", point.x, point.y));
        }
        if !placement.brush_node_ids.is_empty() {
            details.push(format!("关联画笔 {}", placement.brush_node_ids.join(", ")));
        }
        lines.push(format!(
            "- 放置关系：素材节点 {} 融入目标节点 {}{}，置信度 {:.0}%。{}",
            placement.source_image_node_id,
            placement.target_image_node_id,
            placement
                .arrow_node_id
                .as_ref()
                .map(|node_id| format!("，由箭头 {} 指向", node_id))
                .unwrap_or_default(),
            placement.confidence * 100.0,
            if details.is_empty() {
                placement.description.clone().unwrap_or_default()
            } else {
                details.join("；")
            }
        ));
    }
    let brush_grounding = build_brush_grounding_prompt(&plan.brush_marks);
    if !brush_grounding.is_empty() {
        lines.push(brush_grounding);
    }

    let annotation_context = CanvasAnnotationContext {
        image_node_id: plan
            .target_image_node_id
            .clone()
            .unwrap_or_else(|| "unknown".to_string()),
        screenshot_path_or_url: plan.annotated_screenshot_path_or_url.clone(),
        text_notes: plan.text_directives.clone(),
        arrows: plan.arrows.clone(),
        brush_marks: plan.brush_marks.clone(),
        markers: plan.markers.clone(),
    };
    let annotation_prompt = build_canvas_annotation_prompt(&annotation_context);
    if !annotation_prompt.is_empty() {
        lines.push(annotation_prompt);
    }
    if !plan.warnings.is_empty() {
        lines.push(format!("计划提示：{}", plan.warnings.join("；")));
    }
    if let Some(negative) = plan
        .negative_prompt_for_model
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        lines.push(format!("Negative constraints:\n{}", negative));
    }

    lines.push(
        "重要：画布标注只用于理解位置、主体和操作意图，最终图中不要保留任何标注痕迹。".to_string(),
    );
    lines.join("\n")
}

fn build_canvas_selection_multi_image_prompt(
    request: &GenerateImageRequest,
    context: &CanvasSelectionContext,
) -> String {
    let mut lines = Vec::new();
    lines.push("请执行真实多图语义编辑。输入图片均来自用户在画布上的框选；不要依赖前端预判目标/素材角色。请直接阅读用户原始指令、所有输入图片内容、画布标注、箭头、画笔圈选和文字说明，自行判断最终应编辑哪张图、哪些图作为素材/产品/人物/风格/版式/背景参考。".to_string());
    lines.push(format!("用户原始指令：{}", request.prompt.trim()));
    lines.push("输出只包含自然编辑后的目标图，不要输出拼贴图、说明文字、箭头、画笔痕迹或 UI 边框。若用户要求替换、放入、融合、换方案或应用参考，请保持目标图未要求修改的构图、光影、透视和背景稳定。".to_string());
    lines.push(format!(
        "框选图片数量：{}。第一张输入图只是请求载体，不代表前端已经替用户决定了目标；如用户文字或图片内容表明另一张图才是目标，请按用户意图处理。",
        context.image_nodes.len()
    ));
    for (index, image) in context.image_nodes.iter().enumerate() {
        lines.push(format!(
            "- 输入图 {}：节点 {}，素材 {}，原图 {}x{}，画布位置 ({:.0}, {:.0})，显示尺寸 {:.0}x{:.0}",
            index + 1,
            image.node_id,
            image.asset_id,
            image.width,
            image.height,
            image.canvas_x,
            image.canvas_y,
            image.canvas_width,
            image.canvas_height
        ));
    }

    let selection_prompt = build_canvas_selection_context_prompt(context);
    if !selection_prompt.is_empty() {
        lines.push(selection_prompt);
    }

    lines.join("\n")
}

fn build_brush_grounding_prompt(brush_marks: &[CanvasAnnotationBrushMark]) -> String {
    let mut lines = Vec::new();
    for mark in brush_marks {
        let mut parts = Vec::new();
        if let Some(kind) = mark.gesture_kind.as_deref() {
            parts.push(format!("gesture={}", kind));
        }
        if let Some(points) = mark.path_points.as_ref() {
            parts.push(format!("path_points={}", points.len()));
        }
        if let Some(arrow) = mark.arrow_like.as_ref() {
            parts.push(format!(
                "brush_arrow from ({:.0}, {:.0}) to ({:.0}, {:.0}) confidence {:.0}%",
                arrow.from.x,
                arrow.from.y,
                arrow.to.x,
                arrow.to.y,
                arrow.confidence * 100.0
            ));
        }
        if let Some(links) = mark.linked_images.as_ref() {
            for link in links {
                let mut link_details = format!(
                    "image={} role={} confidence {:.0}%",
                    link.image_node_id,
                    link.role,
                    link.confidence * 100.0
                );
                if let Some(point) = link.relative_point.as_ref() {
                    link_details
                        .push_str(&format!(" relative_point=({:.3}, {:.3})", point.x, point.y));
                }
                if let Some(bounds) = link.relative_bounds.as_ref() {
                    link_details.push_str(&format!(
                        " relative_bounds=({:.3}, {:.3}, {:.3}, {:.3})",
                        bounds.x, bounds.y, bounds.width, bounds.height
                    ));
                }
                parts.push(link_details);
            }
        }
        if !parts.is_empty() {
            lines.push(format!("- 画笔 {}：{}", mark.node_id, parts.join("；")));
        }
    }

    if lines.is_empty() {
        return String::new();
    }

    let mut prompt = vec!["画笔 grounding：".to_string()];
    prompt.extend(lines);
    prompt.join("\n")
}

fn build_canvas_selection_context_prompt(context: &CanvasSelectionContext) -> String {
    let mut lines = Vec::new();
    lines.push("框选标注意图上下文：".to_string());
    if let Some(summary) = context
        .summary
        .as_ref()
        .filter(|value| !value.trim().is_empty())
    {
        lines.push(format!("- 框选摘要：{}", summary.trim()));
    }
    if let Some(primary) = context
        .primary_image_node_id
        .as_ref()
        .filter(|value| !value.trim().is_empty())
    {
        lines.push(format!("- 主目标图片节点：{}", primary.trim()));
    }
    if !context.selected_node_ids.is_empty() {
        lines.push(format!(
            "- 框选节点：{}",
            context.selected_node_ids.join(", ")
        ));
    }
    for image in &context.image_nodes {
        lines.push(format!(
            "- 框选图片 {} 素材 {}，原始尺寸 {}x{}，画布位置 ({:.0}, {:.0})，显示尺寸 {:.0}x{:.0}",
            image.node_id,
            image.asset_id,
            image.width,
            image.height,
            image.canvas_x,
            image.canvas_y,
            image.canvas_width,
            image.canvas_height
        ));
    }

    let annotation_context = CanvasAnnotationContext {
        image_node_id: context
            .primary_image_node_id
            .clone()
            .unwrap_or_else(|| "unknown".to_string()),
        screenshot_path_or_url: context.screenshot_path_or_url.clone(),
        text_notes: context.text_notes.clone(),
        arrows: context.arrows.clone(),
        brush_marks: context.brush_marks.clone(),
        markers: context.markers.clone(),
    };
    let annotation_prompt = build_canvas_annotation_prompt(&annotation_context);
    if !annotation_prompt.is_empty() {
        lines.push(annotation_prompt);
    }

    lines.push(
        "蓝色/红色画笔、箭头、文字节点和记号都是用户的编辑指示，不应出现在最终图片中。请按用户文字指令处理标注指向、圈选或记号定位的区域，未标注区域尽量保持不变。"
            .to_string(),
    );

    lines.join("\n")
}

fn build_canvas_annotation_prompt(context: &CanvasAnnotationContext) -> String {
    let mut lines = Vec::new();
    lines.push(format!(
        "画布标注上下文，目标图片节点：{}",
        context.image_node_id
    ));

    for note in &context.text_notes {
        let text = note.text.trim();
        if text.is_empty() {
            continue;
        }
        lines.push(format!(
            "- 文本节点 {} 位于 ({:.0}, {:.0})，内容：{}",
            note.node_id,
            note.x,
            note.y,
            truncate_prompt_preview(text)
        ));
    }

    for arrow in &context.arrows {
        let mut details = Vec::new();
        if let Some(target) = arrow.image_target.as_ref() {
            details.push(format!(
                "图片内像素目标约 ({:.0}, {:.0})",
                target.x, target.y
            ));
        }
        if let Some(target) = arrow.image_relative_target.as_ref() {
            details.push(format!("图片相对目标约 ({:.3}, {:.3})", target.x, target.y));
        }
        lines.push(format!(
            "- 箭头 {} 从画布 ({:.0}, {:.0}) 指向画布 ({:.0}, {:.0}){}{}",
            arrow.node_id,
            arrow.from.x,
            arrow.from.y,
            arrow.to.x,
            arrow.to.y,
            arrow
                .target_node_id
                .as_ref()
                .map(|target| format!("，目标节点 {}", target))
                .unwrap_or_default(),
            if details.is_empty() {
                String::new()
            } else {
                format!("，{}", details.join("，"))
            }
        ));
    }

    for mark in &context.brush_marks {
        let mut details = Vec::new();
        if let Some(bounds) = mark.image_bounds.as_ref() {
            details.push(format!(
                "图片内像素区域约 ({:.0}, {:.0}, {:.0}, {:.0})",
                bounds.x, bounds.y, bounds.width, bounds.height
            ));
        }
        if let Some(bounds) = mark.image_relative_bounds.as_ref() {
            details.push(format!(
                "图片相对区域约 ({:.3}, {:.3}, {:.3}, {:.3})",
                bounds.x, bounds.y, bounds.width, bounds.height
            ));
        }
        lines.push(format!(
            "- 画笔标注 {} 圈住画布区域 ({:.0}, {:.0}, {:.0}, {:.0}){}{}",
            mark.node_id,
            mark.bounds.x,
            mark.bounds.y,
            mark.bounds.width,
            mark.bounds.height,
            mark.color
                .as_ref()
                .map(|color| format!("，颜色 {}", color))
                .unwrap_or_default(),
            if details.is_empty() {
                String::new()
            } else {
                format!("，{}", details.join("，"))
            }
        ));
    }

    for marker in &context.markers {
        let mut details = Vec::new();
        if let Some(target) = marker.image_target.as_ref() {
            details.push(format!("图片内像素点约 ({:.0}, {:.0})", target.x, target.y));
        }
        if let Some(target) = marker.image_relative_target.as_ref() {
            details.push(format!("图片相对点约 ({:.3}, {:.3})", target.x, target.y));
        }
        lines.push(format!(
            "- 记号 {}（节点 {}，序号 {}）位于画布 ({:.0}, {:.0}){}{}",
            marker.label.trim(),
            marker.node_id,
            marker.marker_index,
            marker.x,
            marker.y,
            marker
                .linked_image_node_id
                .as_ref()
                .map(|target| format!("，绑定图片节点 {}", target))
                .unwrap_or_default(),
            if details.is_empty() {
                String::new()
            } else {
                format!("，{}", details.join("，"))
            }
        ));
    }

    if let Some(screenshot) = context.screenshot_path_or_url.as_ref() {
        if !screenshot.trim().is_empty() {
            lines.push("已附加一张带画笔/箭头/文字/记号叠加的标注参考图，供模型精确识别被圈选、指向或记号定位的图片内容。".to_string());
            if !screenshot.starts_with("data:") {
                lines.push(format!("上下文截图：{}", screenshot.trim()));
            }
        }
    }

    if lines.len() <= 1 {
        return String::new();
    }

    lines.push(
        "当用户提到“记号 1 / 标记 2 / marker 3”等记号时，必须把它理解为上述精确坐标锚点。Markers are visual instructions and coordinate anchors only. Do not render marker labels, marker dots, outlines, UI, arrows, or annotation graphics in the final generated image unless explicitly requested."
            .to_string(),
    );

    lines.join("\n")
}

fn is_background_removal_prompt(prompt: &str) -> bool {
    let normalized = prompt.trim();
    [
        "去背景",
        "去除背景",
        "抠图",
        "透明背景",
        "背景去掉",
        "不要背景",
        "移除背景",
    ]
    .iter()
    .any(|keyword| normalized.contains(keyword))
}

fn is_force_text_to_image_prompt(prompt: &str) -> bool {
    let normalized = prompt.trim();
    [
        "重新生成",
        "另外生成",
        "重新做",
        "新生成",
        "不要用这张",
        "不要参考这张",
        "不参考这张",
        "不用这张",
    ]
    .iter()
    .any(|keyword| normalized.contains(keyword))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct GeneratedImageInspection {
    width: u32,
    height: u32,
    has_transparent_pixel: bool,
}

fn inspect_generated_image(bytes: &[u8]) -> Result<GeneratedImageInspection, ProviderCallError> {
    if bytes.len() < 8 || &bytes[0..8] != b"\x89PNG\r\n\x1a\n" {
        return Err(ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "AI 图片处理结果不是可用的 PNG，请稍后重试。",
            true,
        ));
    }

    inspect_png_image(bytes)
}

fn inspect_png_image(bytes: &[u8]) -> Result<GeneratedImageInspection, ProviderCallError> {
    let decoder = png::Decoder::new(Cursor::new(bytes));
    let mut reader = decoder.read_info().map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "AI 图片处理结果无效，请稍后重试。",
            true,
        )
    })?;
    let output_buffer_size = reader.output_buffer_size().ok_or_else(|| {
        ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "AI 图片处理结果无效，请稍后重试。",
            true,
        )
    })?;
    let mut buffer = vec![0; output_buffer_size];
    let info = reader.next_frame(&mut buffer).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "AI 图片处理结果无效，请稍后重试。",
            true,
        )
    })?;
    let frame = &buffer[..info.buffer_size()];
    let has_transparent_pixel = match info.color_type {
        png::ColorType::Rgba => frame.chunks_exact(4).any(|pixel| pixel[3] < 255),
        png::ColorType::GrayscaleAlpha => frame.chunks_exact(2).any(|pixel| pixel[1] < 255),
        _ => false,
    };

    Ok(GeneratedImageInspection {
        width: info.width,
        height: info.height,
        has_transparent_pixel,
    })
}

fn is_upscale_result_larger(result: (u32, u32), source: (u32, u32)) -> bool {
    result.0 > source.0 || result.1 > source.1
}

fn resize_image_to_png(
    image_bytes: &[u8],
    width: u32,
    height: u32,
) -> Result<Vec<u8>, ProviderCallError> {
    let image = image::load_from_memory(image_bytes).map_err(|_| {
        ProviderCallError::new(
            "CANVAS_IMAGE_RESULT_INVALID",
            "AI 图片处理结果无效，请稍后重试。",
            true,
        )
    })?;
    let resized = image.resize_exact(width, height, image::imageops::FilterType::Lanczos3);
    let mut output = Cursor::new(Vec::new());
    resized
        .write_to(&mut output, image::ImageFormat::Png)
        .map_err(|_| {
            ProviderCallError::new(
                "CANVAS_IMAGE_RESULT_INVALID",
                "AI 图片处理结果保存为目标尺寸失败，请稍后重试。",
                true,
            )
        })?;
    Ok(output.into_inner())
}

fn map_openai_generation_error(status: StatusCode, payload: Option<&str>) -> ProviderCallError {
    let upstream_message = payload.and_then(extract_openai_error_message);
    match status {
        StatusCode::FORBIDDEN if is_likely_edge_block_error(&upstream_message) => {
            ProviderCallError::new(
                "UPSTREAM_FORBIDDEN",
                upstream_status_message(
                    "上游边缘服务拒绝了请求，请稍后重试或检查代理访问策略",
                    status,
                    upstream_message,
                ),
                true,
            )
        }
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => ProviderCallError::new(
            "INVALID_PROVIDER_KEY",
            upstream_message.unwrap_or_else(|| "Key 无效，请检查后重试。".to_string()),
            false,
        ),
        StatusCode::NOT_FOUND => ProviderCallError::new(
            "MODEL_NOT_AVAILABLE",
            upstream_message.unwrap_or_else(|| "该 key 无法使用当前模型。".to_string()),
            false,
        ),
        StatusCode::PAYMENT_REQUIRED => ProviderCallError::new(
            "QUOTA_EXCEEDED",
            upstream_message.unwrap_or_else(|| "当前 key 额度不足。".to_string()),
            false,
        ),
        StatusCode::TOO_MANY_REQUESTS => ProviderCallError::new(
            "RATE_LIMITED",
            upstream_message.unwrap_or_else(|| "请求过于频繁，请稍后重试。".to_string()),
            true,
        ),
        status if status == StatusCode::GATEWAY_TIMEOUT || status.as_u16() == 524 => {
            ProviderCallError::new(
                "UPSTREAM_TIMEOUT",
                upstream_timeout_message(upstream_message),
                true,
            )
        }
        StatusCode::BAD_GATEWAY => ProviderCallError::new(
            "UPSTREAM_BAD_GATEWAY",
            upstream_message
                .unwrap_or_else(|| "上游模型服务网关异常，请稍后重试或切换模型。".to_string()),
            true,
        ),
        StatusCode::SERVICE_UNAVAILABLE => ProviderCallError::new(
            "UPSTREAM_UNAVAILABLE",
            upstream_message
                .unwrap_or_else(|| "上游模型服务暂不可用，请稍后重试或切换模型。".to_string()),
            true,
        ),
        status if status.is_server_error() => ProviderCallError::new(
            "NETWORK_ERROR",
            upstream_message.unwrap_or_else(|| "网络异常，请稍后重试。".to_string()),
            true,
        ),
        _ => ProviderCallError::new(
            "GENERATION_FAILED",
            upstream_message
                .unwrap_or_else(|| "生成失败，请检查模型 key、额度或稍后重试。".to_string()),
            true,
        ),
    }
}

fn map_openai_canvas_image_action_error(
    status: StatusCode,
    payload: Option<&str>,
) -> ProviderCallError {
    let upstream_message = payload.and_then(extract_openai_error_message);

    match status {
        StatusCode::FORBIDDEN if is_likely_edge_block_error(&upstream_message) => {
            ProviderCallError::new(
                "UPSTREAM_FORBIDDEN",
                upstream_status_message(
                    "上游边缘服务拒绝了图片编辑请求，请稍后重试或检查代理访问策略",
                    status,
                    upstream_message,
                ),
                true,
            )
        }
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => ProviderCallError::new(
            "INVALID_PROVIDER_KEY",
            upstream_message.unwrap_or_else(|| "Key 无效，请检查后重试。".to_string()),
            false,
        ),
        StatusCode::PAYMENT_REQUIRED => ProviderCallError::new(
            "QUOTA_EXCEEDED",
            upstream_message.unwrap_or_else(|| "当前 key 额度不足。".to_string()),
            false,
        ),
        StatusCode::TOO_MANY_REQUESTS => ProviderCallError::new(
            "RATE_LIMITED",
            upstream_message.unwrap_or_else(|| "请求过于频繁，请稍后重试。".to_string()),
            true,
        ),
        status if status == StatusCode::GATEWAY_TIMEOUT || status.as_u16() == 524 => {
            ProviderCallError::new(
                "UPSTREAM_TIMEOUT",
                upstream_timeout_message(upstream_message),
                true,
            )
        }
        StatusCode::BAD_REQUEST
        | StatusCode::NOT_FOUND
        | StatusCode::METHOD_NOT_ALLOWED
        | StatusCode::NOT_IMPLEMENTED
        | StatusCode::BAD_GATEWAY => ProviderCallError::new(
            "CANVAS_IMAGE_EDIT_REQUEST_REJECTED",
            upstream_status_message(
                CANVAS_IMAGE_EDIT_REQUEST_REJECTED_MESSAGE,
                status,
                upstream_message,
            ),
            true,
        ),
        StatusCode::SERVICE_UNAVAILABLE => ProviderCallError::new(
            "UPSTREAM_UNAVAILABLE",
            upstream_message
                .unwrap_or_else(|| "上游模型服务暂不可用，请稍后重试或切换模型。".to_string()),
            true,
        ),
        status if status.is_server_error() => ProviderCallError::new(
            "NETWORK_ERROR",
            upstream_message.unwrap_or_else(|| "网络异常，请稍后重试。".to_string()),
            true,
        ),
        _ => ProviderCallError::new(
            "CANVAS_IMAGE_ACTION_FAILED",
            upstream_message.unwrap_or_else(|| "图片处理失败，请稍后重试。".to_string()),
            true,
        ),
    }
}

fn is_likely_edge_block_error(message: &Option<String>) -> bool {
    let Some(message) = message.as_deref() else {
        return false;
    };
    let normalized = message.to_ascii_lowercase();
    normalized.contains("error code: 1010")
        || normalized.contains("error code: 1020")
        || normalized.contains("cloudflare")
        || normalized.contains("access denied")
}

fn upstream_timeout_message(upstream_message: Option<String>) -> String {
    const DEFAULT_MESSAGE: &str =
        "上游模型服务处理超时，请直接重试一次，或切换到更稳定的模型/代理。该问题通常不是 key 未保存。";
    let Some(message) = upstream_message else {
        return DEFAULT_MESSAGE.to_string();
    };

    let normalized = message.to_ascii_lowercase();
    if normalized.contains("error code: 524")
        || normalized.contains("gateway timeout")
        || normalized.contains("a timeout occurred")
    {
        return DEFAULT_MESSAGE.to_string();
    }

    format!("{DEFAULT_MESSAGE} {}", message)
}

fn upstream_status_message(
    default_message: &str,
    status: StatusCode,
    upstream_message: Option<String>,
) -> String {
    match upstream_message {
        Some(message) => format!("{default_message}（HTTP {}）。{message}", status.as_u16()),
        None => format!("{default_message}（HTTP {}）。", status.as_u16()),
    }
}

fn extract_openai_error_message(payload: &str) -> Option<String> {
    let trimmed = payload.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Ok(value) = serde_json::from_str::<serde_json::Value>(trimmed) {
        let message = value
            .get("error")
            .and_then(|error| error.get("message"))
            .or_else(|| value.get("message"))
            .and_then(|item| item.as_str())
            .map(str::trim)
            .filter(|item| !item.is_empty());

        if let Some(message) = message {
            return Some(format!(
                "上游返回：{}",
                truncate_error_message(message, 180)
            ));
        }
    }

    Some(format!(
        "上游返回：{}",
        truncate_error_message(trimmed, 180)
    ))
}

fn truncate_error_message(message: &str, max_chars: usize) -> String {
    message.chars().take(max_chars).collect()
}

fn provider_network_error(code: &'static str, error: &reqwest::Error) -> ProviderCallError {
    let mut reason = if error.is_timeout() {
        "请求上游超时".to_string()
    } else if error.is_connect() {
        "无法连接上游服务".to_string()
    } else if error.is_body() || error.is_decode() {
        "上游响应读取失败".to_string()
    } else if error.is_request() {
        "请求上游失败".to_string()
    } else {
        "网络异常".to_string()
    };

    let raw = error.to_string();
    if !raw.trim().is_empty() {
        reason.push_str("：");
        reason.push_str(&truncate_error_message(&raw, 180));
    }

    ProviderCallError::new(code, reason, true)
}

fn model_key_response(
    request: &ValidateModelKeyRequest,
    ok: bool,
    status: &str,
    masked_key: Option<String>,
    message: Option<&str>,
) -> ValidateModelKeyResponse {
    ValidateModelKeyResponse {
        ok,
        status: status.to_string(),
        provider_id: request.provider_id.clone(),
        model_id: request.model_id.clone(),
        masked_key,
        message: message.map(str::to_string),
    }
}

fn get_openai_base_url(base_url: Option<&str>) -> String {
    base_url
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("https://api.openai.com/v1")
        .trim_end_matches('/')
        .to_string()
}

fn openai_images_generation_endpoint(base_url: &str) -> String {
    let normalized = get_openai_base_url(Some(base_url));
    if normalized.ends_with("/images/generations") {
        normalized
    } else if normalized.ends_with("/images/edits") {
        normalized.replace("/images/edits", "/images/generations")
    } else {
        format!("{normalized}/images/generations")
    }
}

fn openai_images_edit_endpoint(base_url: &str) -> String {
    let normalized = get_openai_base_url(Some(base_url));
    if normalized.ends_with("/images/edits") {
        normalized
    } else if normalized.ends_with("/images/generations") {
        normalized.replace("/images/generations", "/images/edits")
    } else {
        format!("{normalized}/images/edits")
    }
}

fn openai_videos_endpoint(base_url: &str) -> String {
    let normalized = get_openai_base_url(Some(base_url));
    if normalized.ends_with("/videos") {
        normalized
    } else if normalized.ends_with("/videos/generations") {
        normalized.replace("/videos/generations", "/videos")
    } else {
        format!("{normalized}/videos")
    }
}

fn openai_chat_completions_endpoint(base_url: &str) -> String {
    let normalized = get_openai_base_url(Some(base_url));
    if normalized.ends_with("/chat/completions") {
        normalized
    } else if normalized.ends_with("/images/generations") {
        normalized.replace("/images/generations", "/chat/completions")
    } else if normalized.ends_with("/images/edits") {
        normalized.replace("/images/edits", "/chat/completions")
    } else {
        format!("{normalized}/chat/completions")
    }
}

fn is_retryable_openai_status(status: StatusCode) -> bool {
    status == StatusCode::INTERNAL_SERVER_ERROR
        || status == StatusCode::BAD_GATEWAY
        || status == StatusCode::SERVICE_UNAVAILABLE
        || status == StatusCode::GATEWAY_TIMEOUT
        || status.as_u16() == 524
}

fn is_retryable_reqwest_error(error: &reqwest::Error) -> bool {
    error.is_timeout() || error.is_connect() || error.is_body() || error.is_decode()
}

fn openai_retry_delay(attempt: usize) -> Duration {
    Duration::from_millis(650 + attempt as u64 * 850)
}

fn http_client() -> Result<reqwest::Client, ProviderCallError> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent(IMAGE2_USER_AGENT)
        .build()
        .map_err(|_| ProviderCallError::new("NETWORK_ERROR", "网络异常，请稍后重试。", true))
}

fn prompt_optimizer_http_client() -> Result<reqwest::Client, ProviderCallError> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .user_agent(IMAGE2_USER_AGENT)
        .build()
        .map_err(|_| ProviderCallError::new("NETWORK_ERROR", "网络异常，请稍后重试。", true))
}

fn mask_provider_key(key: &str) -> String {
    let normalized = key.trim();
    let head_len = normalized.len().min(3);
    let tail_len = normalized.len().min(4);
    let head = &normalized[..head_len];
    let tail = &normalized[normalized.len() - tail_len..];
    format!("{head}-****{tail}")
}

fn parse_image_size(size: &str) -> (u32, u32) {
    let Some((width, height)) = size.split_once('x') else {
        return (1024, 1024);
    };

    (
        width.parse::<u32>().unwrap_or(1024),
        height.parse::<u32>().unwrap_or(1024),
    )
}

fn generated_asset_path(asset_id: &str) -> Result<PathBuf, ProviderCallError> {
    generated_asset_path_with_extension(asset_id, "png")
}

fn generated_asset_path_with_extension(
    asset_id: &str,
    extension: &str,
) -> Result<PathBuf, ProviderCallError> {
    let root = app_support_path().join("assets").join("generated");
    fs::create_dir_all(&root).map_err(|_| {
        ProviderCallError::new("ASSET_WRITE_FAILED", "生成结果保存失败，请稍后重试。", true)
    })?;
    let safe_extension = extension.trim().trim_start_matches('.');
    let extension = if safe_extension.is_empty() {
        "bin"
    } else {
        safe_extension
    };
    Ok(root.join(format!("{asset_id}.{extension}")))
}

fn app_support_path() -> PathBuf {
    #[cfg(test)]
    if let Some(test_support_dir) = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR") {
        return PathBuf::from(test_support_dir);
    }

    if let Some(home_dir) = std::env::var_os("HOME") {
        return PathBuf::from(home_dir)
            .join("Library")
            .join("Application Support")
            .join("Image2");
    }

    std::env::temp_dir().join("Image2")
}

fn sanitize_storage_key(value: &str) -> String {
    let sanitized = value
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '-' | '_') {
                character
            } else {
                '_'
            }
        })
        .collect::<String>();

    if sanitized.is_empty() {
        "unknown".to_string()
    } else {
        sanitized
    }
}

fn epoch_millis() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0)
}

fn utc_timestamp_string() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

fn open_url_with_system_browser(url: &str) -> std::io::Result<()> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg(url).spawn()?.wait()?;
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()?
            .wait()?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open").arg(url).spawn()?.wait()?;
        return Ok(());
    }
}

fn open_path_with_system(path: &PathBuf) -> std::io::Result<()> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg(path).spawn()?.wait()?;
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer").arg(path).spawn()?.wait()?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open").arg(path).spawn()?.wait()?;
        return Ok(());
    }
}

fn resolve_browser_capture_extension_zip(app: &tauri::AppHandle) -> Option<PathBuf> {
    let resource_name = "image2_chrome_capture_extension.zip";
    if let Ok(resource_dir) = app.path().resource_dir() {
        for resource_path in [
            resource_dir.join(resource_name),
            resource_dir.join("resources").join(resource_name),
        ] {
            if resource_path.exists() {
                return Some(resource_path);
            }
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let repo_release_path = manifest_dir
        .parent()
        .map(|repo_root| {
            repo_root
                .join("release")
                .join("Image2-Chrome-Capture-Extension-v0.1.31-v1.4.5-lovart-pointer-fix.zip")
        })
        .filter(|path| path.exists());

    repo_release_path
}

fn next_available_download_path(path: PathBuf) -> PathBuf {
    if !path.exists() {
        return path;
    }

    let parent = path
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("Image2-Chrome-Capture-Extension");
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("zip");

    for index in 2..=99 {
        let candidate = parent.join(format!("{stem}-{index}.{extension}"));
        if !candidate.exists() {
            return candidate;
        }
    }

    parent.join(format!("{stem}-{}.{}", epoch_millis(), extension))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static TEST_SUPPORT_DIR_ENV_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn local_folder_import_respects_limits_and_returns_partial_result() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let root = unique_temp_path("local-import-root");
        let support = unique_temp_path("local-import-support");
        fs::create_dir_all(&root).expect("create import root");
        fs::create_dir_all(&support).expect("create support root");

        for index in 0..5 {
            fs::write(root.join(format!("asset-{index}.png")), b"fake-image")
                .expect("write local asset");
        }

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let result = import_local_media_folder_from_path(root.clone(), 2, 3);

        restore_test_support_dir(previous_support_dir);
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&support);

        assert!(result.ok);
        let response = result.data.expect("local import response");
        assert_eq!(response.assets.len(), 2);
        assert!(response.partial);
        assert!(response.scanned_count <= 3);
    }

    #[test]
    fn local_file_import_accepts_dragged_image_and_video_paths() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let root = unique_temp_path("local-file-import-root");
        let support = unique_temp_path("local-file-import-support");
        fs::create_dir_all(&root).expect("create import root");
        fs::create_dir_all(&support).expect("create support root");

        let image_path = root.join("dragged-image.jpg");
        let video_path = root.join("dragged-video.mp4");
        fs::write(&image_path, b"fake-image").expect("write local image");
        fs::write(&video_path, b"fake-video").expect("write local video");

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let result =
            import_local_media_files_from_paths(vec![image_path.clone(), video_path.clone()], 10);

        restore_test_support_dir(previous_support_dir);
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&support);

        assert!(result.ok);
        let response = result.data.expect("local file import response");
        assert_eq!(response.assets.len(), 2);
        assert_eq!(response.assets[0].media_type, "image");
        assert_eq!(response.assets[1].media_type, "video");
        assert!(response.assets[0].captured_at.starts_with("20"));
    }

    #[test]
    fn local_file_content_import_accepts_dragged_image_without_path() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let support = unique_temp_path("local-content-import-support");
        fs::create_dir_all(&support).expect("create support root");

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let result = import_local_media_file_contents_from_payloads(
            vec![ImportLocalMediaFileContent {
                file_name: "dragged-content.png".to_string(),
                mime_type: Some("image/png".to_string()),
                data_base64: BASE64_STANDARD.encode(b"fake-image-content"),
                source_type: None,
            }],
            10,
        );

        restore_test_support_dir(previous_support_dir);
        let _ = fs::remove_dir_all(&support);

        assert!(result.ok);
        let response = result.data.expect("local content import response");
        assert_eq!(response.assets.len(), 1);
        assert_eq!(response.assets[0].media_type, "image");
        assert_eq!(response.assets[0].source_type, "local-upload");
        assert!(response.assets[0].image_url.ends_with(".png"));
    }

    #[test]
    fn local_file_content_import_marks_clipboard_source() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let support = unique_temp_path("clipboard-content-import-support");
        fs::create_dir_all(&support).expect("create support root");

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let result = import_local_media_file_contents_from_payloads(
            vec![ImportLocalMediaFileContent {
                file_name: "clipboard-image.png".to_string(),
                mime_type: Some("image/png".to_string()),
                data_base64: BASE64_STANDARD.encode(b"fake-clipboard-image"),
                source_type: Some("clipboard".to_string()),
            }],
            10,
        );

        restore_test_support_dir(previous_support_dir);
        let _ = fs::remove_dir_all(&support);

        assert!(result.ok);
        let response = result.data.expect("clipboard import response");
        assert_eq!(response.assets.len(), 1);
        assert_eq!(response.assets[0].source_type, "clipboard");
        assert_eq!(response.assets[0].tags[0].label, "剪贴板");
    }

    #[test]
    fn canvas_ai_mask_validation_accepts_transparent_region() {
        let mask = CanvasAiMaskPayload {
            data_base64: BASE64_STANDARD.encode(create_test_mask_png(4, 4, true)),
            width: 4,
            height: 4,
            mime_type: "image/png".to_string(),
        };

        let result = validate_canvas_ai_mask_payload(Some(&mask), 4, 4);

        assert!(result.is_ok());
    }

    #[test]
    fn canvas_ai_mask_validation_rejects_empty_mask() {
        let mask = CanvasAiMaskPayload {
            data_base64: BASE64_STANDARD.encode(create_test_mask_png(4, 4, false)),
            width: 4,
            height: 4,
            mime_type: "image/png".to_string(),
        };

        let result = validate_canvas_ai_mask_payload(Some(&mask), 4, 4);

        assert!(result.is_err());
        let error = result.err().expect("mask error");
        assert_eq!(error.code, "CANVAS_AI_MASK_EMPTY");
    }

    #[test]
    fn generated_image_inspection_reads_dimensions_and_transparency() {
        let bytes = create_test_mask_png(6, 4, true);
        let inspection = inspect_generated_image(&bytes).expect("inspect png image");

        assert_eq!(inspection.width, 6);
        assert_eq!(inspection.height, 4);
        assert!(inspection.has_transparent_pixel);
    }

    #[test]
    fn generated_image_inspection_rejects_opaque_alpha_as_background_removed() {
        let bytes = create_test_mask_png(4, 4, false);
        let inspection = inspect_generated_image(&bytes).expect("inspect opaque png image");

        assert_eq!(inspection.width, 4);
        assert_eq!(inspection.height, 4);
        assert!(!inspection.has_transparent_pixel);
    }

    #[test]
    fn runtime_custom_model_capability_enables_openai_images_compatible_canvas_actions() {
        let model = StoredCustomModel {
            id: "custom-legacy-compatible-image".to_string(),
            name: "Legacy Compatible Image".to_string(),
            provider_type: "custom".to_string(),
            protocol: "openai_images".to_string(),
            base_url: "https://api.example.com/v1".to_string(),
            model_id: "banana-image-edit".to_string(),
            default_size: Some("1024x1024".to_string()),
            default_quality: Some("medium".to_string()),
            enabled: true,
            capabilities: ModelCapability {
                text_to_image: true,
                image_to_image: false,
                text_to_video: false,
                image_to_video: false,
                multi_reference: false,
                multi_output: true,
                mask_edit: false,
                canvas_ai_actions: None,
                supported_sizes: vec!["1024x1024".to_string()],
                supported_qualities: vec!["medium".to_string()],
            },
            created_at: "2026-06-05T00:00:00.000Z".to_string(),
            updated_at: "2026-06-05T00:00:00.000Z".to_string(),
        };

        let capability = runtime_custom_model_capability(&model);
        let actions = capability
            .canvas_ai_actions
            .as_ref()
            .expect("canvas ai actions");

        assert!(capability.image_to_image);
        assert!(capability.multi_reference);
        assert!(capability.mask_edit);
        assert!(actions.remove_background);
        assert!(actions.upscale);
        assert!(actions.fusion);
        assert!(actions.erase);
    }

    #[test]
    fn runtime_custom_model_capability_derives_canvas_actions_from_edit_flags() {
        let model = StoredCustomModel {
            id: "custom-edit-gpt-image".to_string(),
            name: "Edit GPT Image".to_string(),
            provider_type: "custom".to_string(),
            protocol: "openai_images".to_string(),
            base_url: "https://api.openai.com/v1".to_string(),
            model_id: "gpt-image-1".to_string(),
            default_size: Some("1024x1024".to_string()),
            default_quality: Some("medium".to_string()),
            enabled: true,
            capabilities: ModelCapability {
                text_to_image: true,
                image_to_image: true,
                text_to_video: false,
                image_to_video: false,
                multi_reference: false,
                multi_output: false,
                mask_edit: true,
                canvas_ai_actions: None,
                supported_sizes: vec!["1024x1024".to_string()],
                supported_qualities: vec!["medium".to_string()],
            },
            created_at: "2026-06-05T00:00:00.000Z".to_string(),
            updated_at: "2026-06-05T00:00:00.000Z".to_string(),
        };

        let capability = runtime_custom_model_capability(&model);
        let actions = capability
            .canvas_ai_actions
            .as_ref()
            .expect("canvas ai actions");

        assert!(actions.remove_background);
        assert!(actions.upscale);
    }

    #[test]
    fn openai_images_generation_endpoint_accepts_base_or_full_url() {
        assert_eq!(
            openai_images_generation_endpoint("https://api.example.com/v1"),
            "https://api.example.com/v1/images/generations"
        );
        assert_eq!(
            openai_images_generation_endpoint("https://api.example.com/v1/images/generations"),
            "https://api.example.com/v1/images/generations"
        );
    }

    #[test]
    fn openai_images_edit_endpoint_accepts_base_or_generation_url() {
        assert_eq!(
            openai_images_edit_endpoint("https://api.example.com/v1"),
            "https://api.example.com/v1/images/edits"
        );
        assert_eq!(
            openai_images_edit_endpoint("https://api.example.com/v1/images/generations"),
            "https://api.example.com/v1/images/edits"
        );
    }

    #[test]
    fn openai_generation_error_maps_cloudflare_524_to_upstream_timeout() {
        let status = StatusCode::from_u16(524).expect("cloudflare timeout status");
        let error = map_openai_generation_error(status, Some("error code: 524"));

        assert_eq!(error.code, "UPSTREAM_TIMEOUT");
        assert!(error.message.contains("上游模型服务处理超时"));
        assert!(!error.message.contains("error code: 524"));
    }

    #[test]
    fn openai_generation_error_maps_gateway_statuses() {
        let bad_gateway = map_openai_generation_error(StatusCode::BAD_GATEWAY, None);
        let unavailable = map_openai_generation_error(StatusCode::SERVICE_UNAVAILABLE, None);
        let timeout = map_openai_generation_error(StatusCode::GATEWAY_TIMEOUT, None);

        assert_eq!(bad_gateway.code, "UPSTREAM_BAD_GATEWAY");
        assert_eq!(unavailable.code, "UPSTREAM_UNAVAILABLE");
        assert_eq!(timeout.code, "UPSTREAM_TIMEOUT");
    }

    #[test]
    fn openai_canvas_action_error_maps_bad_gateway_to_request_rejected() {
        let error = map_openai_canvas_image_action_error(StatusCode::BAD_GATEWAY, None);

        assert_eq!(error.code, "CANVAS_IMAGE_EDIT_REQUEST_REJECTED");
        assert!(error
            .message
            .contains(CANVAS_IMAGE_EDIT_REQUEST_REJECTED_MESSAGE));
        assert!(error.retryable);
    }

    #[test]
    fn openai_canvas_action_error_maps_cloudflare_1010_to_upstream_forbidden() {
        let error =
            map_openai_canvas_image_action_error(StatusCode::FORBIDDEN, Some("error code: 1010"));

        assert_eq!(error.code, "UPSTREAM_FORBIDDEN");
        assert!(error.message.contains("HTTP 403"));
        assert!(error.message.contains("1010"));
        assert!(error.retryable);
    }

    #[test]
    fn openai_canvas_action_error_keeps_timeout_retryable() {
        let error = map_openai_canvas_image_action_error(
            StatusCode::GATEWAY_TIMEOUT,
            Some("error code: 524"),
        );

        assert_eq!(error.code, "UPSTREAM_TIMEOUT");
        assert!(error.message.contains("上游模型服务处理超时"));
        assert!(!error.message.contains("error code: 524"));
        assert!(error.retryable);
    }

    #[test]
    fn selected_image_edit_mode_uses_edit_endpoint_by_default() {
        let request = test_generate_request_with_selected_image("帮我把这个狗狗背景去掉", None);

        assert!(should_run_selected_image_edit(&request));
        assert_eq!(count_generation_input_images(&request), 1);
    }

    #[test]
    fn selected_image_edit_mode_honors_force_text_to_image_prompt() {
        let request = test_generate_request_with_selected_image("另外生成一张狗，不要用这张", None);

        assert!(!should_run_selected_image_edit(&request));
    }

    #[test]
    fn canvas_action_source_resolves_asset_localhost_query_path() {
        let source =
            "http://asset.localhost/scope/image.png?path=%2Ftmp%2FImage2%20Source%2Fdog.png";
        let path = resolve_tauri_asset_source_path(source).expect("asset path");

        assert_eq!(path, PathBuf::from("/tmp/Image2 Source/dog.png"));
    }

    #[test]
    fn canvas_action_source_resolves_asset_protocol_path() {
        let source = "asset://localhost/%2Ftmp%2FImage2%20Source%2Fdog.png";
        let path = resolve_tauri_asset_source_path(source).expect("asset path");

        assert_eq!(path, PathBuf::from("/tmp/Image2 Source/dog.png"));
    }

    #[test]
    fn canvas_action_source_keeps_regular_localhost_url_remote() {
        let source = "http://localhost:1420/assets/mock.png";

        assert!(resolve_tauri_asset_source_path(source).is_none());
    }

    #[test]
    fn selected_image_edit_prompt_includes_canvas_annotation_context() {
        let mut request = test_generate_request_with_selected_image(
            "把箭头指向的位置改成红色",
            Some("canvas_annotated_edit"),
        );
        request.canvas_annotation_context = Some(CanvasAnnotationContext {
            image_node_id: "node-dog".to_string(),
            screenshot_path_or_url: None,
            text_notes: vec![CanvasAnnotationTextNote {
                node_id: "note-1".to_string(),
                text: "改成红色".to_string(),
                x: 100.0,
                y: 80.0,
            }],
            arrows: vec![CanvasAnnotationArrow {
                node_id: "arrow-1".to_string(),
                from: CanvasPoint { x: 100.0, y: 100.0 },
                to: CanvasPoint { x: 180.0, y: 160.0 },
                target_node_id: Some("node-dog".to_string()),
                image_target: Some(CanvasPoint { x: 180.0, y: 160.0 }),
                image_relative_target: Some(CanvasPoint { x: 0.18, y: 0.21 }),
            }],
            brush_marks: vec![CanvasAnnotationBrushMark {
                node_id: "brush-1".to_string(),
                bounds: CanvasBounds {
                    x: 160.0,
                    y: 140.0,
                    width: 80.0,
                    height: 60.0,
                },
                image_bounds: Some(CanvasBounds {
                    x: 160.0,
                    y: 140.0,
                    width: 80.0,
                    height: 60.0,
                }),
                image_relative_bounds: Some(CanvasBounds {
                    x: 0.16,
                    y: 0.18,
                    width: 0.08,
                    height: 0.08,
                }),
                color: Some("#ef4444".to_string()),
                path_points: None,
                gesture_kind: None,
                linked_images: None,
                arrow_like: None,
            }],
            markers: vec![],
        });

        let prompt = build_selected_image_edit_prompt(&request);

        assert!(prompt.contains("当前选中图片：节点 node-dog"));
        assert!(prompt.contains("画布标注上下文"));
        assert!(prompt.contains("箭头 arrow-1"));
        assert!(prompt.contains("画笔标注 brush-1"));
    }

    #[test]
    fn openai_error_message_extracts_json_message() {
        let message = extract_openai_error_message(
            r#"{"error":{"message":"model must start with gpt-image-"}}"#,
        );

        assert_eq!(
            message.as_deref(),
            Some("上游返回：model must start with gpt-image-")
        );
    }

    #[test]
    fn generated_asset_path_uses_asset_protocol_scope() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let support = unique_temp_path("generated-asset-support");
        fs::create_dir_all(&support).expect("create support root");

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let path = generated_asset_path("generated-test").expect("generated path");

        restore_test_support_dir(previous_support_dir);
        let _ = fs::remove_dir_all(&support);

        assert!(path.ends_with("assets/generated/generated-test.png"));
    }

    #[test]
    fn canvas_action_source_converts_decodable_imported_image_to_png() {
        let _env_guard = TEST_SUPPORT_DIR_ENV_LOCK.lock().expect("test env lock");
        let support = unique_temp_path("canvas-source-bmp-support");
        let source_root = support.join("assets").join("local-imports");
        fs::create_dir_all(&source_root).expect("create source root");
        let source_path = source_root.join("imported-reference.bmp");
        let image = image::RgbaImage::from_pixel(4, 4, image::Rgba([24, 80, 160, 255]));
        let mut encoded = Cursor::new(Vec::new());
        image
            .write_to(&mut encoded, image::ImageFormat::Bmp)
            .expect("encode bmp");
        fs::write(&source_path, encoded.into_inner()).expect("write bmp");

        let previous_support_dir = std::env::var_os("IMAGE2_TEST_SUPPORT_DIR");
        unsafe {
            std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", &support);
        }

        let source = load_canvas_action_source_image_from_path(source_path).expect("load source");

        restore_test_support_dir(previous_support_dir);

        assert_eq!(source.mime_type, "image/png");
        assert!(source.file_name.ends_with(".png"));
        assert!(!source.bytes.is_empty());
        let _ = fs::remove_dir_all(&support);
    }

    fn create_test_mask_png(width: u32, height: u32, transparent_center: bool) -> Vec<u8> {
        let mut bytes = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut bytes, width, height);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            let mut writer = encoder.write_header().expect("png header");
            let mut pixels = vec![255_u8; (width * height * 4) as usize];
            if transparent_center {
                let center = ((height / 2) * width + (width / 2)) as usize * 4;
                pixels[center + 3] = 0;
            }
            writer.write_image_data(&pixels).expect("png data");
        }
        bytes
    }

    fn test_generate_request_with_selected_image(
        prompt: &str,
        instruction_mode: Option<&str>,
    ) -> GenerateImageRequest {
        GenerateImageRequest {
            client_task_id: None,
            project_id: "project-1".to_string(),
            canvas_document_id: Some("canvas-1".to_string()),
            provider_id: "openai-gpt-image2".to_string(),
            model_id: "gpt-image-2".to_string(),
            prompt: prompt.to_string(),
            thinking_enabled: false,
            target_media_type: None,
            attachment_ids: Vec::new(),
            reference_asset_id: Some("asset-dog".to_string()),
            reference_node_id: Some("node-dog".to_string()),
            instruction_mode: instruction_mode.map(str::to_string),
            selected_image: Some(CanvasSelectedImageInput {
                node_id: "node-dog".to_string(),
                asset_id: "asset-dog".to_string(),
                source_path_or_url: "/tmp/dog.png".to_string(),
                width: 1024,
                height: 768,
                canvas_x: 120.0,
                canvas_y: 80.0,
                canvas_width: 320.0,
                canvas_height: 240.0,
            }),
            canvas_annotation_context: None,
            canvas_selection_context: None,
            canvas_fusion_plan: None,
            replace_selected_image: None,
            size: Some("1024x1024".to_string()),
            quality: Some("medium".to_string()),
        }
    }

    fn unique_temp_path(label: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "image2-{label}-{}-{}",
            std::process::id(),
            epoch_millis()
        ))
    }

    fn restore_test_support_dir(previous_support_dir: Option<std::ffi::OsString>) {
        unsafe {
            match previous_support_dir {
                Some(value) => std::env::set_var("IMAGE2_TEST_SUPPORT_DIR", value),
                None => std::env::remove_var("IMAGE2_TEST_SUPPORT_DIR"),
            }
        }
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(ProviderKeyState::default())
        .manage(Mutex::new(HashMap::<String, watch::Sender<bool>>::new()))
        .manage(AppUpdateState::default())
        .invoke_handler(tauri::generate_handler![
            get_app_bootstrap,
            validate_model_key,
            save_provider_key,
            list_model_providers,
            test_custom_model,
            create_custom_model,
            update_custom_model,
            delete_custom_model,
            get_app_version,
            check_app_update,
            prepare_app_update,
            restart_app_after_update,
            list_key_usage,
            refresh_key_usage,
            generate_image,
            recognize_canvas_marker_target,
            cancel_generation_task,
            run_canvas_image_action,
            list_projects,
            list_inspiration_assets,
            update_inspiration_asset,
            list_inspiration_folders,
            create_inspiration_folder,
            update_inspiration_folder,
            open_external_url,
            download_asset,
            export_browser_capture_extension,
            open_path,
            export_canvas_asset,
            add_asset_to_current_generation,
            search_inspiration_by_text,
            search_inspiration_by_image,
            save_browser_capture,
            consume_pending_browser_captures,
            save_project_canvas,
            get_project_canvas,
            pick_local_media_folder,
            import_local_media_folder,
            import_local_media_files,
            import_local_media_file_contents
        ])
        .run(tauri::generate_context!())
        .expect("error while running Image2");
}
