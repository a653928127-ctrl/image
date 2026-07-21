import { Film, Image, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import type {
  GeneratedProject,
  GeneratedProjectImage
} from "@/features/projects/types";
import { Button } from "@/components/ui/button";
import {
  formatProjectUpdatedAt,
  getProjectPreviewImages
} from "@/components/projects/project-utils";
import { cn } from "@/lib/utils/cn";

type ProjectTrashPageProps = {
  projects: GeneratedProject[];
  onRestore: (projectId: string) => void;
  onDeletePermanently: (projectId: string) => void;
};

export function ProjectTrashPage({
  projects,
  onRestore,
  onDeletePermanently
}: ProjectTrashPageProps) {
  return (
    <div className="scrollbar-subtle h-full overflow-y-auto bg-white px-8 py-7">
      <div className="mx-auto w-full max-w-[1480px]">
        <header className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-[30px] font-semibold tracking-normal text-zinc-950">
            项目回收站
          </h1>
          <div className="rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-500">
            共 {projects.length} 个
          </div>
        </header>

        {projects.length > 0 ? (
          <div className="grid grid-cols-3 gap-5 2xl:grid-cols-4">
            {projects.map((project) => (
              <ProjectTrashCard
                key={project.id}
                project={project}
                onRestore={onRestore}
                onDeletePermanently={onDeletePermanently}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 text-center">
            <h2 className="text-lg font-semibold text-zinc-950">
              项目回收站为空
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              删除的项目会暂存在这里，可恢复或永久删除。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

type ProjectTrashCardProps = {
  project: GeneratedProject;
  onRestore: (projectId: string) => void;
  onDeletePermanently: (projectId: string) => void;
};

function ProjectTrashCard({
  project,
  onRestore,
  onDeletePermanently
}: ProjectTrashCardProps) {
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(
    () => new Set()
  );
  const previewImages = getProjectPreviewImages(project.generatedImages);

  function markImageFailed(url: string) {
    setFailedImageUrls((current) => {
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }

  return (
    <article className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3">
      <div className="aspect-[1.78/1] overflow-hidden rounded-xl border border-zinc-100 bg-zinc-100">
        <ProjectTrashPreviewGrid
          images={previewImages}
          projectName={project.name}
          failedImageUrls={failedImageUrls}
          onImageError={markImageFailed}
        />
      </div>
      <div className="mt-4 min-w-0 px-1">
        <div className="truncate text-lg font-medium text-zinc-950">
          {project.name}
        </div>
        <div className="mt-1 text-sm text-zinc-500">
          删除于 {formatProjectUpdatedAt(project.deletedAt ?? project.updatedAt)}
        </div>
        <div className="mt-1 text-sm text-zinc-400">
          {project.generatedImages.length} 张生成图片
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-10 rounded-xl"
          onClick={() => onRestore(project.id)}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          恢复
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 rounded-xl text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={() => onDeletePermanently(project.id)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          永久删除
        </Button>
      </div>
    </article>
  );
}

type ProjectTrashPreviewGridProps = {
  images: GeneratedProjectImage[];
  projectName: string;
  failedImageUrls: Set<string>;
  onImageError: (url: string) => void;
};

function ProjectTrashPreviewGrid({
  images,
  projectName,
  failedImageUrls,
  onImageError
}: ProjectTrashPreviewGridProps) {
  if (images.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-zinc-50 text-zinc-400">
        <Image className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid h-full w-full",
        images.length === 1 ? "grid-cols-1 grid-rows-1" : undefined,
        images.length === 2 ? "grid-cols-2 grid-rows-1" : undefined,
        images.length === 3 ? "grid-cols-[1.35fr_1fr] grid-rows-2" : undefined,
        images.length >= 4 ? "grid-cols-2 grid-rows-2" : undefined
      )}
    >
      {images.map((image, index) => (
        <div
          key={image.id}
          className={cn(
            "flex min-h-0 min-w-0 items-center justify-center border border-white/40 bg-zinc-100",
            images.length === 3 && index === 0 ? "row-span-2" : undefined
          )}
        >
          {image.mediaType === "video" && !image.thumbnailUrl ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-zinc-900 text-white/80">
              <Film className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-medium">视频</span>
            </div>
          ) : failedImageUrls.has(image.thumbnailUrl ?? image.url) ? (
            <Image className="h-5 w-5 text-zinc-400" aria-hidden="true" />
          ) : (
            <img
              src={image.thumbnailUrl ?? image.url}
              alt={`${projectName} 封面 ${index + 1}`}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={() => onImageError(image.thumbnailUrl ?? image.url)}
            />
          )}
        </div>
      ))}
    </div>
  );
}
