import {
  FigmaComposerImageIcon,
  FigmaSearchIcon,
  FigmaXIcon
} from "@/components/icons/figma";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InspirationSearchMode } from "@/features/inspiration/types";

type InspirationSearchBoxProps = {
  query: string;
  searchMode: InspirationSearchMode;
  compact: boolean;
  onQueryChange: (query: string) => void;
  onImageSearch: () => void;
  onClearImageSearch: () => void;
};

export function InspirationSearchBox({
  query,
  searchMode,
  compact,
  onQueryChange,
  onImageSearch,
  onClearImageSearch
}: InspirationSearchBoxProps) {
  if (compact) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-600">
        <button
          type="button"
          className="flex h-full w-full items-center justify-center rounded-full hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2"
          onClick={onImageSearch}
          aria-label="打开 AI 搜索和以图搜图"
          title="AI搜索、以图搜图"
        >
          {searchMode === "image" ? (
            <FigmaComposerImageIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <FigmaSearchIcon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-11 w-[280px] shrink-0 xl:w-[340px]">
      <FigmaSearchIcon
        className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
        aria-hidden="true"
      />
      <Input
        className="h-11 rounded-xl border border-[#e5e5e2] bg-white pl-11 pr-20 text-sm shadow-none placeholder:text-zinc-400 focus-visible:ring-1 focus-visible:ring-zinc-300 focus-visible:ring-offset-0"
        placeholder={
          searchMode === "image" ? "以图搜图模式" : "AI搜索、以图搜图"
        }
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
        onPaste={(event) => {
          const hasImage = Array.from(event.clipboardData.files).some((file) =>
            file.type.startsWith("image/")
          );
          if (hasImage) {
            onImageSearch();
          }
        }}
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
        {searchMode === "image" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-full"
            onClick={onClearImageSearch}
            aria-label="清除以图搜图"
          >
            <FigmaXIcon className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-full"
          onClick={onImageSearch}
          aria-label="上传图片搜索"
        >
          <FigmaComposerImageIcon className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
