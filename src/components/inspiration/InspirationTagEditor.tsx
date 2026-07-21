import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { InspirationTag } from "@/features/inspiration/types";

type InspirationTagEditorProps = {
  tags: InspirationTag[];
  onAddTag: (label: string) => void;
  onRemoveTag: (tagId: string) => void;
};

export function InspirationTagEditor({
  tags,
  onAddTag,
  onRemoveTag
}: InspirationTagEditorProps) {
  const [adding, setAdding] = useState(false);
  const [tagLabel, setTagLabel] = useState("");

  function submitTag() {
    const nextLabel = tagLabel.trim();
    if (!nextLabel) {
      return;
    }

    onAddTag(nextLabel);
    setTagLabel("");
    setAdding(false);
  }

  return (
    <section className="border-t border-zinc-100 pt-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-zinc-500">标签</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-full"
          onClick={() => setAdding((value) => !value)}
          aria-label="添加标签"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-sm text-zinc-700"
          >
            {tag.label}
            <button
              type="button"
              className="text-zinc-400 hover:text-zinc-900"
              onClick={() => onRemoveTag(tag.id)}
              aria-label={`移除标签 ${tag.label}`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      {adding ? (
        <div className="mt-3 flex gap-2">
          <input
            className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:ring-2 focus:ring-zinc-950"
            value={tagLabel}
            placeholder="新增标签"
            onChange={(event) => setTagLabel(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submitTag();
              }
            }}
          />
          <Button type="button" size="sm" onClick={submitTag}>
            添加
          </Button>
        </div>
      ) : null}
    </section>
  );
}
