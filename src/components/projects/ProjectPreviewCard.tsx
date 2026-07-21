import { Film, Image, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type {
  GeneratedProject,
  GeneratedProjectImage
} from "@/features/projects/types";
import {
  formatProjectUpdatedAt,
  getProjectPreviewImages
} from "@/components/projects/project-utils";
import { cn } from "@/lib/utils/cn";

type ProjectPreviewCardProps =
  | {
      project?: GeneratedProject;
      variant: "create";
      onClick?: () => void;
    }
  | {
      project: GeneratedProject;
      variant?: "project";
      onClick?: () => void;
      onRename?: (projectId: string) => void;
      onDelete?: (projectId: string) => void;
    };

export function ProjectPreviewCard({
  ...props
}: ProjectPreviewCardProps) {
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(
    () => new Set()
  );
  const [menuOpen, setMenuOpen] = useState(false);

  if (props.variant === "create") {
    return (
      <button
        type="button"
        className="group grid min-w-0 grid-rows-[172px_44px] text-left"
        onClick={props.onClick}
        aria-label="新建项目"
      >
        <div className="flex h-[172px] items-center justify-center rounded-xl border border-dashed border-[#E4E4E4] bg-[#fafafa] transition-colors group-hover:border-zinc-400 group-hover:bg-[#f2f2f2]">
          <span className="text-[36px] font-light leading-none text-zinc-400">+</span>
        </div>
        <div className="mt-3 flex min-w-0 items-start">
          <span className="truncate text-sm font-normal text-zinc-950">
            新建项目
          </span>
        </div>
      </button>
    );
  }

  const { project, onClick } = props;
  const previewImages = getProjectPreviewImages(project.generatedImages);

  function markImageFailed(url: string) {
    setFailedImageUrls((current) => {
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }

  return (
    <article className="group relative grid min-w-0 grid-rows-[172px_44px] text-left">
      <button
        type="button"
        className="block w-full min-w-0 text-left"
        onClick={onClick}
        aria-label={`打开项目：${project.name}`}
      >
        <div className="relative h-[172px] overflow-hidden rounded-xl border border-[#E4E4E4] bg-zinc-100">
          <ProjectPreviewGrid
            images={previewImages}
            projectName={project.name}
            failedImageUrls={failedImageUrls}
            onImageError={markImageFailed}
          />
          <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/[0.06]" />
        </div>
      </button>
      <div className="mt-3 flex min-w-0 items-start gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={onClick}
          aria-label={`打开项目：${project.name}`}
        >
          <div className="truncate text-sm font-medium text-zinc-950">
            {project.name}
          </div>
          <div className="mt-1 truncate text-xs text-zinc-500">
            {formatProjectUpdatedAt(project.updatedAt)}
          </div>
        </button>
        <button
          type="button"
          className={cn(
            "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-zinc-400 transition-[background-color,color,opacity] hover:bg-zinc-100 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            menuOpen
              ? "opacity-100"
              : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
          )}
          aria-label={`打开项目操作菜单：${project.name}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setMenuOpen((open) => !open);
          }}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {menuOpen ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="关闭项目操作菜单"
            onClick={() => setMenuOpen(false)}
          />
          <div
            className="absolute right-0 top-[calc(100%-42px)] z-50 mt-2 w-36 rounded-xl border border-zinc-200 bg-white p-1 shadow-[0_16px_50px_rgba(15,23,42,0.16)]"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setMenuOpen(false);
                props.onRename?.(project.id);
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              重新命名
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setMenuOpen(false);
                props.onDelete?.(project.id);
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              删除
            </button>
          </div>
        </>
      ) : null}
    </article>
  );
}

type ProjectPreviewGridProps = {
  images: GeneratedProjectImage[];
  projectName: string;
  failedImageUrls: Set<string>;
  onImageError: (url: string) => void;
};

function ProjectPreviewGrid({
  images,
  projectName,
  failedImageUrls,
  onImageError
}: ProjectPreviewGridProps) {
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
