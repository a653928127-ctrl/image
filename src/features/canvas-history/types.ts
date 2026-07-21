import type { CanvasDocument } from "@/features/generation/types";

export const CANVAS_HISTORY_LIMIT = 200;

export type CanvasHistoryEntry = {
  id: string;
  label: string;
  before: CanvasDocument;
  after: CanvasDocument;
  createdAt: string;
};

export type CanvasHistoryState = {
  past: CanvasHistoryEntry[];
  future: CanvasHistoryEntry[];
  limit: number;
};

export type PersistedCanvasHistoryState = {
  schemaVersion: 1;
  past: CanvasHistoryEntry[];
  future: CanvasHistoryEntry[];
  limit: number;
};

export type CanvasHistoryStep = {
  id: string;
  label: string;
  document: CanvasDocument;
  createdAt: string;
  kind: "initial" | "change";
  status: "past" | "current" | "future";
};
