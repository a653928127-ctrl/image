import { useCallback, useState } from "react";

export type FloatingVideoRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const MIN_WIDTH = 260;
const MIN_HEIGHT = 160;
const MAX_WIDTH_RATIO = 0.75;
const MAX_HEIGHT_RATIO = 0.75;

export function useFloatingVideoWindow() {
  const [rect, setRect] = useState<FloatingVideoRect>(() => getDefaultRect());

  const resetRect = useCallback(() => {
    setRect(getDefaultRect());
  }, []);

  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      const startRect = rect;
      const startX = event.clientX;
      const startY = event.clientY;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = "none";

      function handlePointerMove(pointerEvent: PointerEvent) {
        const nextRect = clampRect({
          ...startRect,
          x: startRect.x + pointerEvent.clientX - startX,
          y: startRect.y + pointerEvent.clientY - startY
        });
        setRect(nextRect);
      }

      function stopDrag() {
        document.body.style.userSelect = previousUserSelect;
        window.removeEventListener("pointermove", handlePointerMove, true);
        window.removeEventListener("pointerup", stopDrag, true);
        window.removeEventListener("pointercancel", stopDrag, true);
      }

      window.addEventListener("pointermove", handlePointerMove, true);
      window.addEventListener("pointerup", stopDrag, true);
      window.addEventListener("pointercancel", stopDrag, true);
    },
    [rect]
  );

  const startResize = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const startRect = rect;
      const startX = event.clientX;
      const startY = event.clientY;
      const aspectRatio = startRect.width / startRect.height;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = "none";

      function handlePointerMove(pointerEvent: PointerEvent) {
        const maxWidth = window.innerWidth * MAX_WIDTH_RATIO;
        const maxHeight = window.innerHeight * MAX_HEIGHT_RATIO;
        let nextWidth = clamp(
          startRect.width + pointerEvent.clientX - startX,
          MIN_WIDTH,
          maxWidth
        );
        let nextHeight = clamp(
          startRect.height + pointerEvent.clientY - startY,
          MIN_HEIGHT,
          maxHeight
        );

        if (pointerEvent.shiftKey) {
          if (Math.abs(nextWidth - startRect.width) >= Math.abs(nextHeight - startRect.height)) {
            nextHeight = nextWidth / aspectRatio;
          } else {
            nextWidth = nextHeight * aspectRatio;
          }
        }

        setRect(
          clampRect({
            ...startRect,
            width: nextWidth,
            height: nextHeight
          })
        );
      }

      function stopResize() {
        document.body.style.userSelect = previousUserSelect;
        window.removeEventListener("pointermove", handlePointerMove, true);
        window.removeEventListener("pointerup", stopResize, true);
        window.removeEventListener("pointercancel", stopResize, true);
      }

      window.addEventListener("pointermove", handlePointerMove, true);
      window.addEventListener("pointerup", stopResize, true);
      window.addEventListener("pointercancel", stopResize, true);
    },
    [rect]
  );

  return {
    rect,
    resetRect,
    startDrag,
    startResize
  };
}

function getDefaultRect(): FloatingVideoRect {
  const width = 420;
  const height = 260;
  const viewportWidth = typeof window === "undefined" ? 1440 : window.innerWidth;
  return clampRect({
    width,
    height,
    x: viewportWidth - width - 40,
    y: 96
  });
}

function clampRect(rect: FloatingVideoRect): FloatingVideoRect {
  const maxWidth = Math.max(MIN_WIDTH, window.innerWidth * MAX_WIDTH_RATIO);
  const maxHeight = Math.max(MIN_HEIGHT, window.innerHeight * MAX_HEIGHT_RATIO);
  const width = clamp(rect.width, MIN_WIDTH, maxWidth);
  const height = clamp(rect.height, MIN_HEIGHT, maxHeight);

  return {
    width,
    height,
    x: clamp(rect.x, 8, Math.max(8, window.innerWidth - width - 8)),
    y: clamp(rect.y, 8, Math.max(8, window.innerHeight - height - 8))
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
