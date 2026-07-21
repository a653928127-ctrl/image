import type { ResizeHandle } from "@/components/canvas/CanvasViewport";
import {
  CanvasImageAiActionBar,
  type CanvasAiActionButtonState
} from "@/components/canvas/CanvasImageAiActionBar";
import { CanvasSelectionSizeBadge } from "@/components/canvas/CanvasSelectionSizeBadge";
import {
  isImageLabelAnchorVisible,
  placeFloatingPanel,
  rectIntersectsViewport,
  worldRectToScreenRect,
  type CanvasScreenRect,
  type CanvasScreenSize
} from "@/components/canvas/canvas-screen-geometry";
import type {
  CanvasAiActionKind,
  CanvasAiActionRunOptions,
  CanvasImageNode as CanvasImageNodeType,
  CanvasViewportState,
  GeneratedImageAsset
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";
import {
  useState,
  type MouseEvent,
  type PointerEvent,
  type SyntheticEvent
} from "react";

export type CanvasImageOverlayItem = {
  node: CanvasImageNodeType;
  asset: GeneratedImageAsset;
  selected: boolean;
};

export type CanvasImageAiActionBarConfig = {
  removeBackground: CanvasAiActionButtonState;
  upscale: CanvasAiActionButtonState;
  expand: CanvasAiActionButtonState;
  erase: CanvasAiActionButtonState;
  onRunAction: (
    action: CanvasAiActionKind,
    options?: CanvasAiActionRunOptions
  ) => void;
  onConfigureKey: () => void;
  onDisabledAction?: (reason: string) => void;
};

type CanvasImageScreenOverlayProps = {
  images: CanvasImageOverlayItem[];
  selectedImageNode: CanvasImageNodeType | null;
  selectedImageAsset?: GeneratedImageAsset;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
  showSelectionControls: boolean;
  aiActionBar?: CanvasImageAiActionBarConfig;
  onResizePointerDown: (
    node: CanvasImageNodeType,
    handle: ResizeHandle,
    event: PointerEvent<HTMLButtonElement>
  ) => void;
  onResizeMouseDown: (
    node: CanvasImageNodeType,
    handle: ResizeHandle,
    event: MouseEvent<HTMLButtonElement>
  ) => void;
  onRename?: (node: CanvasImageNodeType, name: string) => void;
};

type ResizeHandleLayout = {
  id: ResizeHandle;
  x: number;
  y: number;
  cursor: string;
  visible: boolean;
};

const FIGMA_SELECTION_BLUE = "#0d99ff";
const IMAGE_LABEL_HEIGHT = 24;
const IMAGE_LABEL_GAP = 8;
const IMAGE_LABEL_MAX_WIDTH = 280;
const RENAME_INPUT_HEIGHT = 28;
const TOOLBAR_SIZE = { width: 176, height: 48 };
const RESIZE_HANDLES: ResizeHandleLayout[] = [
  { id: "top-left", x: 0, y: 0, cursor: "nwse-resize", visible: true },
  { id: "top", x: 0.5, y: 0, cursor: "ns-resize", visible: false },
  { id: "top-right", x: 1, y: 0, cursor: "nesw-resize", visible: true },
  { id: "right", x: 1, y: 0.5, cursor: "ew-resize", visible: false },
  {
    id: "bottom-right",
    x: 1,
    y: 1,
    cursor: "nwse-resize",
    visible: true
  },
  { id: "bottom", x: 0.5, y: 1, cursor: "ns-resize", visible: false },
  { id: "bottom-left", x: 0, y: 1, cursor: "nesw-resize", visible: true },
  { id: "left", x: 0, y: 0.5, cursor: "ew-resize", visible: false }
];

export function CanvasImageScreenOverlay({
  images,
  selectedImageNode,
  selectedImageAsset,
  viewport,
  viewportSize,
  showSelectionControls,
  aiActionBar,
  onResizePointerDown,
  onResizeMouseDown,
  onRename
}: CanvasImageScreenOverlayProps) {
  return (
    <>
      {images.map((item) => (
        <CanvasImageNameLabel
          key={item.node.id}
          node={item.node}
          asset={item.asset}
          selected={item.selected}
          viewport={viewport}
          viewportSize={viewportSize}
          onRename={onRename}
        />
      ))}
      {showSelectionControls && selectedImageNode && selectedImageAsset ? (
        <CanvasImageSelectionControls
          key={selectedImageNode.id}
          node={selectedImageNode}
          asset={selectedImageAsset}
          viewport={viewport}
          viewportSize={viewportSize}
          aiActionBar={aiActionBar}
          onResizePointerDown={onResizePointerDown}
          onResizeMouseDown={onResizeMouseDown}
        />
      ) : null}
    </>
  );
}

function CanvasImageNameLabel({
  node,
  asset,
  selected,
  viewport,
  viewportSize,
  onRename
}: {
  node: CanvasImageNodeType;
  asset: GeneratedImageAsset;
  selected: boolean;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
  onRename?: (node: CanvasImageNodeType, name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const name = getCanvasImageDisplayName(node, asset);
  const [draftName, setDraftName] = useState(name);
  const screenRect = worldRectToScreenRect(node, viewport);
  const labelHeight = editing ? RENAME_INPUT_HEIGHT : IMAGE_LABEL_HEIGHT;
  const labelWidth = getImageLabelWidth(screenRect, editing);
  const top = getImageLabelNaturalTop(screenRect, labelHeight);
  const labelVisible = isImageLabelAnchorVisible({
    imageRect: screenRect,
    labelRect: {
      height: labelHeight,
      left: screenRect.left,
      top,
      width: labelWidth
    },
    labelTop: top,
    viewportSize
  });

  function stopCanvasEvent(event: SyntheticEvent) {
    event.stopPropagation();
  }

  function beginEditing(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDraftName(name);
    setEditing(true);
  }

  function commitRename() {
    const nextName = draftName.trim();
    setEditing(false);
    if (!nextName || nextName === name) {
      setDraftName(name);
      return;
    }

    onRename?.(node, nextName);
  }

  if (!labelVisible) {
    return null;
  }

  if (editing) {
    return (
      <input
        className="pointer-events-auto absolute z-20 h-7 min-w-40 max-w-[280px] rounded-md border border-[#0d99ff] bg-white px-2 text-sm font-medium leading-5 text-zinc-950 shadow-sm outline-none ring-2 ring-[#0d99ff]/20"
        style={{
          left: screenRect.left,
          top,
          width: labelWidth
        }}
        value={draftName}
        autoFocus
        aria-label="图片名称"
        onChange={(event) => setDraftName(event.currentTarget.value)}
        onBlur={commitRename}
        onPointerDownCapture={stopCanvasEvent}
        onMouseDownCapture={stopCanvasEvent}
        onDoubleClick={stopCanvasEvent}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitRename();
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setDraftName(name);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className={cn(
        "pointer-events-auto absolute z-20 h-6 max-w-[280px] truncate bg-transparent px-0 py-0.5 text-sm font-medium leading-5 outline-none",
        selected ? "text-[#0d99ff]" : "text-zinc-500 hover:text-zinc-800"
      )}
      style={{
        left: screenRect.left,
        top,
        width: labelWidth
      }}
      title={name}
      aria-label={`图片名称：${name}`}
      onDoubleClick={beginEditing}
      onPointerDownCapture={(event) => {
        event.stopPropagation();
      }}
      onMouseDownCapture={(event) => {
        event.stopPropagation();
      }}
    >
      {name}
    </button>
  );
}

function CanvasImageSelectionControls({
  node,
  asset,
  viewport,
  viewportSize,
  aiActionBar,
  onResizePointerDown,
  onResizeMouseDown
}: {
  node: CanvasImageNodeType;
  asset: GeneratedImageAsset;
  viewport: CanvasViewportState;
  viewportSize: CanvasScreenSize;
  aiActionBar?: CanvasImageAiActionBarConfig;
  onResizePointerDown: CanvasImageScreenOverlayProps["onResizePointerDown"];
  onResizeMouseDown: CanvasImageScreenOverlayProps["onResizeMouseDown"];
}) {
  const [hideSelectionSizeBadge, setHideSelectionSizeBadge] = useState(false);
  const screenRect = worldRectToScreenRect(node, viewport);
  if (!rectIntersectsViewport(screenRect, viewportSize)) {
    return null;
  }

  const toolbarPosition = placeFloatingPanel({
    anchorRect: screenRect,
    panelSize: TOOLBAR_SIZE,
    viewportSize,
    preferredPlacement: "top",
    gap: 14
  });

  return (
    <>
      {aiActionBar ? (
        <div
          className="pointer-events-auto absolute z-40"
          style={{
            left: toolbarPosition.left,
            top: toolbarPosition.top
          }}
        >
          <CanvasImageAiActionBar
            removeBackground={aiActionBar.removeBackground}
            upscale={aiActionBar.upscale}
            expand={aiActionBar.expand}
            erase={aiActionBar.erase}
            sourceWidth={asset.width}
            sourceHeight={asset.height}
            onRunAction={aiActionBar.onRunAction}
            onConfigureKey={aiActionBar.onConfigureKey}
            onDisabledAction={aiActionBar.onDisabledAction}
            onUpscaleMenuOpenChange={setHideSelectionSizeBadge}
          />
        </div>
      ) : null}
      <div
        className="pointer-events-none absolute z-30"
        data-canvas-selection-overlay-for={node.id}
        style={{
          height: screenRect.height,
          left: screenRect.left,
          top: screenRect.top,
          width: screenRect.width
        }}
      >
        <div className="absolute inset-0 border-2 border-[#0d99ff]" />
        {RESIZE_HANDLES.map((handle) => (
          <ResizeHandleButton
            key={handle.id}
            handle={handle}
            node={node}
            onResizePointerDown={onResizePointerDown}
            onResizeMouseDown={onResizeMouseDown}
          />
        ))}
      </div>
      {!hideSelectionSizeBadge ? (
        <CanvasSelectionSizeBadge
          nodeWidth={node.width}
          nodeHeight={node.height}
          assetWidth={asset.width}
          assetHeight={asset.height}
          screenRect={screenRect}
          viewportSize={viewportSize}
          avoidBelow={toolbarPosition.placement === "bottom"}
        />
      ) : null}
    </>
  );
}

function ResizeHandleButton({
  handle,
  node,
  onResizePointerDown,
  onResizeMouseDown
}: {
  handle: ResizeHandleLayout;
  node: CanvasImageNodeType;
  onResizePointerDown: CanvasImageScreenOverlayProps["onResizePointerDown"];
  onResizeMouseDown: CanvasImageScreenOverlayProps["onResizeMouseDown"];
}) {
  return (
    <button
      type="button"
      className="pointer-events-auto absolute flex h-7 w-7 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0d99ff]"
      style={{
        cursor: handle.cursor,
        left: `${handle.x * 100}%`,
        top: `${handle.y * 100}%`,
        transform: "translate(-50%, -50%)"
      }}
      aria-label={`缩放图片：${handle.id}`}
      onPointerDownCapture={(event) =>
        onResizePointerDown(node, handle.id, event)
      }
      onMouseDownCapture={(event) => onResizeMouseDown(node, handle.id, event)}
    >
      {handle.visible ? (
        <span
          className="block h-3 w-3 border-2 bg-white"
          style={{ borderColor: FIGMA_SELECTION_BLUE }}
        />
      ) : null}
    </button>
  );
}

function getImageLabelNaturalTop(
  screenRect: CanvasScreenRect,
  labelHeight: number
) {
  return screenRect.top - IMAGE_LABEL_GAP - labelHeight;
}

function getImageLabelWidth(screenRect: CanvasScreenRect, editing: boolean) {
  const minWidth = editing ? 160 : 80;
  return Math.min(IMAGE_LABEL_MAX_WIDTH, Math.max(minWidth, screenRect.width));
}

function getCanvasImageDisplayName(
  node: CanvasImageNodeType,
  asset: GeneratedImageAsset
) {
  const promptName = getCanvasImagePromptName(asset);
  const nodeName = node.name?.trim();
  const rawName =
    nodeName && nodeName !== getCanvasImageAutoShortName(promptName)
      ? nodeName
      : promptName;
  if (!rawName) {
    return asset.mediaType === "video" ? "视频" : "图片";
  }

  const firstLine = rawName.split(/[\n\r]/)[0]?.trim() ?? rawName;
  return firstLine;
}

function getCanvasImagePromptName(asset: GeneratedImageAsset) {
  return asset.prompt
    .split(/[\n\r]/)[0]
    ?.replace(/^AI\s*(生成|融图|替换|扩展|橡皮擦|去除背景)?[:：]\s*/i, "")
    .trim();
}

function getCanvasImageAutoShortName(name?: string) {
  if (!name) {
    return "";
  }

  return name.length > 12 ? `${name.slice(0, 12)}...` : name;
}
