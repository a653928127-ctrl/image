import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import type { GeneratedProject } from "@/features/projects/types";

type ProjectDeleteConfirmDialogProps = {
  project: GeneratedProject | null;
  onConfirm: (projectId: string) => void;
  onClose: () => void;
};

export function ProjectDeleteConfirmDialog({
  project,
  onConfirm,
  onClose
}: ProjectDeleteConfirmDialogProps) {
  useEffect(() => {
    if (!project) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, project]);

  if (!project) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10">
      <div className="w-[380px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.16)]">
        <h2 className="text-lg font-semibold text-zinc-950">移入项目回收站</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-500">
          确定将「{project.name}」移入项目回收站吗？之后可以在最近删除中恢复。
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button
            type="button"
            className="bg-red-600 text-white hover:bg-red-700"
            onClick={() => onConfirm(project.id)}
          >
            移入回收站
          </Button>
        </div>
      </div>
    </div>
  );
}
