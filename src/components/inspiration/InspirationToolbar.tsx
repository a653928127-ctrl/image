import { useEffect, useMemo, useRef, useState } from "react";
import type { AvailableInspirationTag } from "@/components/inspiration/inspiration-utils";
import type {
  InspirationFilters,
  InspirationSortMode,
  InspirationZoomValue
} from "@/features/inspiration/types";
import { InspirationColorFilter } from "@/components/inspiration/InspirationColorFilter";
import { InspirationSearchBox } from "@/components/inspiration/InspirationSearchBox";
import { InspirationTagFilter } from "@/components/inspiration/InspirationTagFilter";
import { InspirationTimeSort } from "@/components/inspiration/InspirationTimeSort";
import { InspirationZoomControl } from "@/components/inspiration/InspirationZoomControl";
import { useOutsideInteraction } from "@/hooks/useOutsideInteraction";

type OpenPanel = "color" | "tag" | "time" | null;

type InspirationToolbarProps = {
  tileWidth: InspirationZoomValue;
  filters: InspirationFilters;
  availableColors: string[];
  availableTags: AvailableInspirationTag[];
  openPanel: OpenPanel;
  onTileWidthChange: (tileWidth: InspirationZoomValue) => void;
  onOpenPanelChange: (panel: OpenPanel) => void;
  onQueryChange: (query: string) => void;
  onImageSearch: () => void;
  onClearImageSearch: () => void;
  onSelectColor: (color?: string) => void;
  onCreateTag: (label: string) => { ok: boolean; message?: string };
  onDeleteTag: (tagId: string) => void;
  onToggleTag: (tagId: string) => void;
  onSortModeChange: (sortMode: InspirationSortMode) => void;
  onRangeChange: (range: "today" | "7d" | "30d" | "all") => void;
};

export function InspirationToolbar({
  tileWidth,
  filters,
  availableColors,
  availableTags,
  openPanel,
  onTileWidthChange,
  onOpenPanelChange,
  onQueryChange,
  onImageSearch,
  onClearImageSearch,
  onSelectColor,
  onCreateTag,
  onDeleteTag,
  onToggleTag,
  onSortModeChange,
  onRangeChange
}: InspirationToolbarProps) {
  const toolbarRef = useRef<HTMLElement | null>(null);
  const colorRootRef = useRef<HTMLDivElement | null>(null);
  const tagRootRef = useRef<HTMLDivElement | null>(null);
  const timeRootRef = useRef<HTMLDivElement | null>(null);
  const panelRootRefs = useMemo(
    () => [colorRootRef, tagRootRef, timeRootRef],
    []
  );
  const [toolbarWidth, setToolbarWidth] = useState(0);
  const compactSearch = toolbarWidth > 0 && toolbarWidth < 820;

  useOutsideInteraction({
    enabled: openPanel !== null,
    refs: panelRootRefs,
    onOutside: () => onOpenPanelChange(null)
  });

  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setToolbarWidth((currentWidth) => {
        const nextWidth = Math.floor(width);
        return Math.abs(currentWidth - nextWidth) < 2 ? currentWidth : nextWidth;
      });
    });
    observer.observe(toolbar);
    setToolbarWidth(Math.floor(toolbar.getBoundingClientRect().width));

    return () => observer.disconnect();
  }, []);

  return (
    <header
      ref={toolbarRef}
      className="sticky top-0 z-10 flex h-[64px] min-w-0 shrink-0 items-center gap-4 bg-[#f7f7f7] px-8"
    >
      <h1 className="shrink-0 whitespace-nowrap text-lg font-semibold leading-7 text-zinc-950">
        灵感采集
      </h1>
      <div className="hidden min-[1320px]:ml-2 min-[1320px]:block">
        <InspirationZoomControl
          tileWidth={tileWidth}
          onTileWidthChange={onTileWidthChange}
        />
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-2">
        <InspirationColorFilter
          rootRef={colorRootRef}
          colors={availableColors}
          selectedColor={filters.selectedColor}
          open={openPanel === "color"}
          onToggleOpen={() =>
            onOpenPanelChange(openPanel === "color" ? null : "color")
          }
          onSelectColor={onSelectColor}
        />
        <InspirationTagFilter
          rootRef={tagRootRef}
          tags={availableTags}
          selectedTagIds={filters.selectedTagIds}
          sortMode={filters.sortMode}
          open={openPanel === "tag"}
          onToggleOpen={() =>
            onOpenPanelChange(openPanel === "tag" ? null : "tag")
          }
          onCreateTag={onCreateTag}
          onDeleteTag={onDeleteTag}
          onToggleTag={onToggleTag}
          onSortModeChange={onSortModeChange}
        />
        <InspirationTimeSort
          rootRef={timeRootRef}
          sortMode={filters.sortMode}
          open={openPanel === "time"}
          onToggleOpen={() =>
            onOpenPanelChange(openPanel === "time" ? null : "time")
          }
          onSortModeChange={onSortModeChange}
          onRangeChange={onRangeChange}
        />
        <InspirationSearchBox
          query={filters.query}
          searchMode={filters.searchMode}
          compact={compactSearch}
          onQueryChange={onQueryChange}
          onImageSearch={onImageSearch}
          onClearImageSearch={onClearImageSearch}
        />
      </div>
    </header>
  );
}
