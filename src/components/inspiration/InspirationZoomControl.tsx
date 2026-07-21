import {
  MAX_TILE_WIDTH,
  MIN_TILE_WIDTH
} from "@/components/inspiration/inspiration-utils";
import type { InspirationZoomValue } from "@/features/inspiration/types";

type InspirationZoomControlProps = {
  tileWidth: InspirationZoomValue;
  onTileWidthChange: (tileWidth: InspirationZoomValue) => void;
};

export function InspirationZoomControl({
  tileWidth,
  onTileWidthChange
}: InspirationZoomControlProps) {
  function handleTileWidthInput(value: string) {
    onTileWidthChange(Number(value));
  }

  return (
    <div className="flex min-w-[116px] items-center justify-center">
      <input
        aria-label="调整图片缩放"
        title="调整图片缩放"
        className="h-1 w-24 accent-zinc-900"
        min={MIN_TILE_WIDTH}
        max={MAX_TILE_WIDTH}
        step={1}
        type="range"
        value={tileWidth}
        onInput={(event) => handleTileWidthInput(event.currentTarget.value)}
        onChange={(event) => handleTileWidthInput(event.currentTarget.value)}
      />
    </div>
  );
}
