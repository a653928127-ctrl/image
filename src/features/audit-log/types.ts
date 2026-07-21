export type AuditLogEvent = {
  id: string;
  eventType:
    | "model_call"
    | "moderation"
    | "user_action"
    | "error"
    | "plugin_capture";
  requestId?: string;
  providerId?: string;
  model?: string;
  status: "pending" | "success" | "failed" | "blocked";
  durationMs?: number;
  metadata: Record<string, unknown>;
  createdAt: string;
};
