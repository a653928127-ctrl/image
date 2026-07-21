import { Check, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState, type RefObject } from "react";
import type { AvailableInspirationTag } from "@/components/inspiration/inspiration-utils";
import { FigmaTagIcon } from "@/components/icons/figma";
import { cn } from "@/lib/utils/cn";
import type { InspirationSortMode } from "@/features/inspiration/types";

type TagFilterMode = "browse" | "create" | "delete";

type InspirationTagFilterProps = {
  tags: AvailableInspirationTag[];
  selectedTagIds: string[];
  sortMode: InspirationSortMode;
  open: boolean;
  rootRef?: RefObject<HTMLDivElement | null>;
  onToggleOpen: () => void;
  onCreateTag: (label: string) => { ok: boolean; message?: string };
  onDeleteTag: (tagId: string) => void;
  onToggleTag: (tagId: string) => void;
  onSortModeChange: (sortMode: InspirationSortMode) => void;
};

export function InspirationTagFilter({
  tags,
  selectedTagIds,
  sortMode,
  open,
  rootRef,
  onToggleOpen,
  onCreateTag,
  onDeleteTag,
  onToggleTag,
  onSortModeChange
}: InspirationTagFilterProps) {
  const [mode, setMode] = useState<TagFilterMode>("browse");
  const [draftLabel, setDraftLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const selectedSet = useMemo(() => new Set(selectedTagIds), [selectedTagIds]);
  const displayedTags = useMemo(
    () => sortAvailableTags(tags, sortMode),
    [sortMode, tags]
  );

  function toggleMode(nextMode: TagFilterMode) {
    setMode((current) => (current === nextMode ? "browse" : nextMode));
    setErrorMessage("");
  }

  function submitNewTag(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = onCreateTag(draftLabel);
    if (!result.ok) {
      setErrorMessage(result.message ?? "新增失败。");
      return;
    }

    setDraftLabel("");
    setErrorMessage("");
    setMode("browse");
  }

  function cancelCreateMode() {
    setDraftLabel("");
    setErrorMessage("");
    setMode("browse");
  }

  function handleTagClick(tagId: string) {
    if (mode === "delete") {
      onDeleteTag(tagId);
      return;
    }

    onToggleTag(tagId);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900",
          selectedTagIds.length > 0 ? "bg-zinc-100 text-zinc-950" : undefined
        )}
        onClick={onToggleOpen}
        aria-label="标签筛选"
        title="标签筛选"
      >
        <FigmaTagIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-20 w-72 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_18px_50px_rgba(15,23,42,0.12)]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-950">标签筛选</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  mode === "create"
                    ? "bg-zinc-950 text-white hover:bg-zinc-950 hover:text-white"
                    : undefined
                )}
                onClick={() => toggleMode("create")}
                aria-label="新增标签"
                title="新增标签"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  mode === "delete"
                    ? "bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700"
                    : undefined
                )}
                onClick={() => toggleMode("delete")}
                aria-label="删除标签"
                title="删除标签"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              className={cn(
                "h-9 rounded-full border border-zinc-200 text-sm",
                sortMode === "tag_count_desc" ? "bg-zinc-950 text-white" : ""
              )}
              onClick={() => onSortModeChange("tag_count_desc")}
            >
              标签数量
            </button>
            <button
              type="button"
              className={cn(
                "h-9 rounded-full border border-zinc-200 text-sm",
                sortMode === "tag_name_asc" ? "bg-zinc-950 text-white" : ""
              )}
              onClick={() => onSortModeChange("tag_name_asc")}
            >
              标签名称
            </button>
          </div>
          {mode === "create" ? (
            <form className="mb-3 flex items-center gap-2" onSubmit={submitNewTag}>
              <input
                autoFocus
                value={draftLabel}
                onChange={(event) => {
                  setDraftLabel(event.target.value);
                  setErrorMessage("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    cancelCreateMode();
                  }
                }}
                className="h-9 min-w-0 flex-1 rounded-full border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-950"
                placeholder="标签名称"
                maxLength={20}
              />
              <button
                type="submit"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="确认新增标签"
                title="确认新增标签"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={cancelCreateMode}
                aria-label="取消新增标签"
                title="取消新增标签"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : null}
          {errorMessage ? (
            <p className="mb-2 text-xs text-red-500">{errorMessage}</p>
          ) : null}
          {displayedTags.length > 0 ? (
            <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto pr-1">
              {displayedTags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  className={cn(
                    "inline-flex items-center rounded-full border px-3 py-1.5 text-sm transition-colors",
                    mode === "delete"
                      ? "border-red-100 bg-red-50 text-red-600 hover:border-red-200 hover:bg-red-100"
                      : selectedSet.has(tag.id)
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100"
                  )}
                  onClick={() => handleTagClick(tag.id)}
                  aria-label={
                    mode === "delete" ? `删除标签 ${tag.label}` : `筛选标签 ${tag.label}`
                  }
                  title={
                    mode === "delete" ? `删除标签 ${tag.label}` : `筛选标签 ${tag.label}`
                  }
                >
                  {tag.label}
                  {mode === "delete" ? (
                    <X className="ml-1 h-3 w-3" aria-hidden="true" />
                  ) : (
                    <span className="ml-1 text-xs opacity-60">{tag.count}</span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-3 py-8 text-center text-sm text-zinc-500">
              暂无标签
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function sortAvailableTags(
  tags: AvailableInspirationTag[],
  sortMode: InspirationSortMode
) {
  if (sortMode === "tag_count_desc") {
    return [...tags].sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-Hans-CN")
    );
  }

  return [...tags].sort((a, b) =>
    a.label.localeCompare(b.label, "zh-Hans-CN")
  );
}
