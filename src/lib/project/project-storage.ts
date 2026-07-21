import type { GeneratedProject } from "@/features/projects/types";

const PROJECT_STORAGE_KEY = "image2.projects.v1";
const LAST_OPEN_PROJECT_STORAGE_KEY = "image2.projects.lastOpenProjectId.v1";
const PROJECT_STORAGE_SCHEMA_VERSION = 1;

type StoredProjectsEnvelope = {
  schemaVersion: typeof PROJECT_STORAGE_SCHEMA_VERSION;
  projects: GeneratedProject[];
};

type SaveStoredProjectsOptions = {
  includeCanvasDocuments?: boolean;
};

export function loadStoredProjects(fallbackProjects: GeneratedProject[]) {
  if (!canUseLocalStorage()) {
    return fallbackProjects;
  }

  const raw = window.localStorage.getItem(PROJECT_STORAGE_KEY);
  if (!raw) {
    return fallbackProjects;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredProjectsEnvelope>;
    if (
      parsed.schemaVersion !== PROJECT_STORAGE_SCHEMA_VERSION ||
      !Array.isArray(parsed.projects)
    ) {
      return fallbackProjects;
    }

    return parsed.projects.filter(isGeneratedProjectLike);
  } catch (error) {
    console.warn("[project-storage] failed to load stored projects", error);
    return fallbackProjects;
  }
}

export function saveStoredProjects(
  projects: GeneratedProject[],
  options: SaveStoredProjectsOptions = {}
) {
  if (!canUseLocalStorage()) {
    return false;
  }

  const projectsToStore = options.includeCanvasDocuments
    ? projects
    : projects.map((project) => {
        const projectToStore = { ...project };
        delete projectToStore.canvasDocument;
        return projectToStore;
      });
  const envelope: StoredProjectsEnvelope = {
    schemaVersion: PROJECT_STORAGE_SCHEMA_VERSION,
    projects: projectsToStore
  };

  try {
    window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch (error) {
    console.warn("[project-storage] failed to save projects", error);
    return false;
  }
}

export function loadLastOpenProjectId() {
  if (!canUseLocalStorage()) {
    return null;
  }

  const value = window.localStorage.getItem(LAST_OPEN_PROJECT_STORAGE_KEY);
  return value?.trim() || null;
}

export function saveLastOpenProjectId(projectId: string) {
  if (!canUseLocalStorage()) {
    return false;
  }

  window.localStorage.setItem(LAST_OPEN_PROJECT_STORAGE_KEY, projectId);
  return true;
}

export function clearLastOpenProjectId() {
  if (!canUseLocalStorage()) {
    return false;
  }

  window.localStorage.removeItem(LAST_OPEN_PROJECT_STORAGE_KEY);
  return true;
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isGeneratedProjectLike(project: unknown): project is GeneratedProject {
  if (!project || typeof project !== "object") {
    return false;
  }

  const candidate = project as Partial<GeneratedProject>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    Array.isArray(candidate.coverAssetIds) &&
    Array.isArray(candidate.generationIds) &&
    Array.isArray(candidate.inspirationAssetIds) &&
    Array.isArray(candidate.generatedImages) &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}
