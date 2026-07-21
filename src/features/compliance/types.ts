export type ModerationStatus =
  | "passed"
  | "warned"
  | "blocked"
  | "pending_review";

export type ModerationRecord = {
  id: string;
  targetType: "prompt" | "asset" | "export" | "capture";
  targetId: string;
  status: ModerationStatus;
  reason?: string;
  createdAt: string;
};
