import type { CanvasDocument } from "@/features/generation/types";
import type { PersistedCanvasHistoryState } from "@/features/canvas-history/types";

export type Project = {
  id: string;
  name: string;
  coverAssetIds: string[];
  generationIds: string[];
  inspirationAssetIds: string[];
  canvasId?: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type GeneratedProjectImage = {
  id: string;
  url: string;
  sourcePathOrUrl?: string;
  mediaType?: "image" | "video";
  thumbnailUrl?: string;
  width: number;
  height: number;
  prompt?: string;
  providerId?: string;
  modelId?: string;
  createdAt: string;
  aiGenerated: true;
};

export type ProjectCanvasSnapshot = Omit<CanvasDocument, "selectedNodeId"> & {
  schemaVersion: 1;
  selectedNodeId?: string | null;
  history?: PersistedCanvasHistoryState;
};

export type GeneratedProject = Project & {
  generatedImages: GeneratedProjectImage[];
  canvasDocument?: ProjectCanvasSnapshot;
};
