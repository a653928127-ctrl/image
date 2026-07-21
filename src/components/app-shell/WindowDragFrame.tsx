export function WindowDragFrame() {
  return (
    <div className="pointer-events-none absolute inset-0 z-50" aria-hidden="true">
      <div
        className="pointer-events-auto absolute inset-x-0 top-0 h-[18px]"
        data-tauri-drag-region
      />
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 h-[18px]"
        data-tauri-drag-region
      />
      <div
        className="pointer-events-auto absolute inset-y-0 left-0 w-[18px]"
        data-tauri-drag-region
      />
      <div
        className="pointer-events-auto absolute inset-y-0 right-0 w-[18px]"
        data-tauri-drag-region
      />
    </div>
  );
}
