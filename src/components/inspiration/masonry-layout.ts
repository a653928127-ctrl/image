export const MASONRY_GAP = 16;

export type StepFillMasonryMetrics = {
  columnCount: number;
  pinWidth: number;
};

export function getStepFillMasonryMetrics(
  containerWidth: number,
  basePinWidth: number,
  gap: number = MASONRY_GAP
): StepFillMasonryMetrics {
  if (containerWidth <= 0 || basePinWidth <= 0) {
    return {
      columnCount: 1,
      pinWidth: Math.max(1, basePinWidth)
    };
  }

  const columnCount = Math.max(
    1,
    Math.floor((containerWidth + gap) / (basePinWidth + gap))
  );
  const pinWidth = (containerWidth - gap * (columnCount - 1)) / columnCount;

  return {
    columnCount,
    pinWidth
  };
}
