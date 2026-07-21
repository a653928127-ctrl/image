import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectPreviewCard } from "@/components/projects/ProjectPreviewCard";
import type { GeneratedProject } from "@/features/projects/types";

type RecentProjectsSectionProps = {
  projects: GeneratedProject[];
  showCreateCard?: boolean;
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
  onOpenAllProjects: () => void;
  onRenameProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
};

export function RecentProjectsSection({
  projects,
  showCreateCard = true,
  onCreateProject,
  onOpenProject,
  onOpenAllProjects,
  onRenameProject,
  onDeleteProject
}: RecentProjectsSectionProps) {
  const visibleProjects = projects.slice(0, showCreateCard ? 3 : 4);

  return (
    <section className="mx-auto mt-[66px] w-full max-w-[1260px]">
      <div className="mb-3 flex h-9 items-center justify-between gap-4">
        <h2 className="text-lg font-normal leading-none text-zinc-950">
          最近项目
        </h2>
        <Button
          type="button"
          variant="ghost"
          className="h-9 px-2 text-base font-normal text-zinc-500 hover:bg-transparent hover:text-zinc-900"
          onClick={onOpenAllProjects}
        >
          <span>查看全部</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-4 items-start gap-3">
        {showCreateCard ? (
          <ProjectPreviewCard
            variant="create"
            onClick={onCreateProject}
          />
        ) : null}
        {visibleProjects.map((project) => (
          <ProjectPreviewCard
            key={project.id}
            project={project}
            onClick={() => onOpenProject(project.id)}
            onRename={onRenameProject}
            onDelete={onDeleteProject}
          />
        ))}
      </div>
    </section>
  );
}
