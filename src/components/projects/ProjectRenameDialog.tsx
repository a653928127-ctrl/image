import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GeneratedProject } from "@/features/projects/types";

type ProjectRenameDialogProps = {
  project: GeneratedProject | null;
  errorMessage: string;
  onRename: (projectId: string, nextName: string) => void;
  onClose: () => void;
};

export function ProjectRenameDialog({
  project,
  errorMessage,
  onRename,
  onClose
}: ProjectRenameDialogProps) {
  if (!project) {
    return null;
  }

  return (
    <ProjectRenameDialogContent
      key={project.id}
      project={project}
      errorMessage={errorMessage}
      onRename={onRename}
      onClose={onClose}
    />
  );
}

function ProjectRenameDialogContent({
  project,
  errorMessage,
  onRename,
  onClose
}: {
  project: GeneratedProject;
  errorMessage: string;
  onRename: (projectId: string, nextName: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(project.name);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function submit() {
    onRename(project.id, name);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10">
      <div className="w-[360px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.16)]">
        <h2 className="text-lg font-semibold text-zinc-950">重新命名项目</h2>
        <p className="mt-1 text-sm text-zinc-500">
          名称会同步到项目列表和画布标题。
        </p>
        <Input
          autoFocus
          className="mt-4 h-11 rounded-xl"
          placeholder="项目名称"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              submit();
            }
          }}
        />
        {errorMessage ? (
          <div className="mt-2 text-sm text-red-500">{errorMessage}</div>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="button" onClick={submit}>
            保存
          </Button>
        </div>
      </div>
    </div>
  );
}
