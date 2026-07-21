import { useEffect, useRef, useState } from "react";
import {
  FigmaCheckIcon,
  FigmaXIcon
} from "@/components/icons/figma";

type CanvasProjectTitleEditorProps = {
  name: string;
  onRename: (nextName: string) => void;
};

const MAX_PROJECT_NAME_LENGTH = 60;

export function CanvasProjectTitleEditor({
  name,
  onRename
}: CanvasProjectTitleEditorProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(name);

  useEffect(() => {
    if (!editing) {
      return;
    }

    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function startEditing() {
    setDraftName(name);
    setEditing(true);
  }

  function saveName() {
    const normalizedName = draftName.trim().slice(0, MAX_PROJECT_NAME_LENGTH);
    if (normalizedName && normalizedName !== name) {
      onRename(normalizedName);
    }

    setEditing(false);
  }

  function cancelEditing() {
    setDraftName(name);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="font-cjk flex h-6 min-w-0 items-center gap-1.5">
        <input
          ref={inputRef}
          value={draftName}
          maxLength={MAX_PROJECT_NAME_LENGTH}
          className="h-6 min-w-0 max-w-[220px] rounded-md border border-[#d9d9d9] bg-white px-2 text-sm font-semibold leading-6 text-[#09090b] outline-none focus:border-zinc-400"
          aria-label="编辑项目名"
          onChange={(event) => setDraftName(event.target.value)}
          onBlur={saveName}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveName();
              return;
            }

            if (event.key === "Escape") {
              event.preventDefault();
              cancelEditing();
            }
          }}
        />
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          aria-label="保存项目名"
          onMouseDown={(event) => event.preventDefault()}
          onClick={saveName}
        >
          <FigmaCheckIcon className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          aria-label="取消编辑项目名"
          onMouseDown={(event) => event.preventDefault()}
          onClick={cancelEditing}
        >
          <FigmaXIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="font-cjk flex h-6 min-w-0 items-center rounded-[5px] text-left text-sm font-semibold leading-6"
      aria-label="编辑画布标题"
      title="单击更改项目名"
      onClick={startEditing}
    >
      <span className="truncate text-sm font-semibold leading-6 text-[#09090b]">
        {name}
      </span>
    </button>
  );
}
