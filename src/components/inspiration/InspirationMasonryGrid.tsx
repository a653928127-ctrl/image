import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  InspirationAsset,
  InspirationZoomValue
} from "@/features/inspiration/types";
import { InspirationMasonryItem } from "@/components/inspiration/InspirationMasonryItem";
import {
  getStepFillMasonryMetrics,
  MASONRY_GAP
} from "@/components/inspiration/masonry-layout";

type InspirationMasonryGridProps = {
  assets: InspirationAsset[];
  tileWidth: InspirationZoomValue;
  selectedAssetId: string | null;
  onSelectAsset: (assetId: string) => void;
  onDeleteAsset: (assetId: string) => void;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};

export function InspirationMasonryGrid({
  assets,
  tileWidth,
  selectedAssetId,
  onSelectAsset,
  onDeleteAsset,
  onDragStartAsset,
  onDragEndAsset
}: InspirationMasonryGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const metrics = useMemo(
    () =>
      getStepFillMasonryMetrics(
        containerWidth,
        tileWidth,
        MASONRY_GAP
      ),
    [containerWidth, tileWidth]
  );
  const masonryColumns = useMemo(
    () => distributeAssetsToColumns(assets, metrics.columnCount, metrics.pinWidth),
    [assets, metrics.columnCount, metrics.pinWidth]
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    function commitWidth(width: number) {
      setContainerWidth((currentWidth) => {
        const nextWidth = Math.floor(width);
        if (Math.abs(currentWidth - nextWidth) < 1) {
          return currentWidth;
        }

        return nextWidth;
      });
    }

    function scheduleWidth(width: number) {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }

      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        commitWidth(width);
      });
    }

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      scheduleWidth(width);
    });
    observer.observe(container);
    commitWidth(container.getBoundingClientRect().width);

    return () => {
      observer.disconnect();
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  if (assets.length === 0) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-3xl border border-dashed border-zinc-200 bg-zinc-50 text-sm text-zinc-500">
        暂无匹配素材，可清除筛选或导入新的灵感图片。
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full overflow-hidden pb-8">
      <div
        className="flex w-full items-start"
        style={{ gap: MASONRY_GAP }}
      >
        {masonryColumns.map((column, columnIndex) => (
          <div
            key={columnIndex}
            className="flex min-w-0 shrink-0 flex-col"
            style={{
              flexBasis: metrics.pinWidth,
              maxWidth: metrics.pinWidth,
              width: metrics.pinWidth,
              gap: MASONRY_GAP
            }}
          >
            {column.map((asset) => (
              <InspirationMasonryItem
                key={asset.id}
                asset={asset}
                selected={asset.id === selectedAssetId}
                onSelect={onSelectAsset}
                onDelete={onDeleteAsset}
                onDragStartAsset={onDragStartAsset}
                onDragEndAsset={onDragEndAsset}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function distributeAssetsToColumns(
  assets: InspirationAsset[],
  columnCount: number,
  pinWidth: number
) {
  const columns: InspirationAsset[][] = Array.from(
    { length: columnCount },
    () => []
  );
  const columnHeights = Array.from({ length: columnCount }, () => 0);

  for (const asset of assets) {
    let shortestColumnIndex = 0;
    for (let index = 1; index < columnHeights.length; index += 1) {
      if (columnHeights[index] < columnHeights[shortestColumnIndex]) {
        shortestColumnIndex = index;
      }
    }

    const aspectRatio =
      asset.width > 0 && asset.height > 0 ? asset.height / asset.width : 1;
    columns[shortestColumnIndex].push(asset);
    columnHeights[shortestColumnIndex] += pinWidth * aspectRatio + MASONRY_GAP;
  }

  return columns;
}
