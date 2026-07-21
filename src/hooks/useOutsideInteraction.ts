import { useEffect, useRef, type RefObject } from "react";

type OutsideInteractionOptions = {
  enabled: boolean;
  refs: Array<RefObject<HTMLElement | null>>;
  onOutside: () => void;
  includeEscape?: boolean;
};

export function useOutsideInteraction({
  enabled,
  refs,
  onOutside,
  includeEscape = true
}: OutsideInteractionOptions) {
  const onOutsideRef = useRef(onOutside);

  useEffect(() => {
    onOutsideRef.current = onOutside;
  }, [onOutside]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    function isInside(target: EventTarget | null) {
      return refs.some((ref) => {
        const element = ref.current;
        return element && target instanceof Node && element.contains(target);
      });
    }

    function handlePointerDown(event: PointerEvent) {
      if (isInside(event.target)) {
        return;
      }

      onOutsideRef.current();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (includeEscape && event.key === "Escape") {
        onOutsideRef.current();
      }
    }

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [enabled, refs, includeEscape]);
}
