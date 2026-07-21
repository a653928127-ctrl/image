import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type SVGProps
} from "react";
import { CanvasShapeToolMenu } from "@/components/canvas/CanvasShapeToolMenu";
import { shapeLabels } from "@/components/canvas/canvas-tool-items";
import {
  FigmaCursorIcon,
  FigmaCheckIcon,
  FigmaToolbarBrushIcon,
  FigmaToolbarFrameIcon,
  FigmaToolbarHandIcon,
  FigmaToolbarImageIcon,
  FigmaToolbarMarkerIcon,
  FigmaToolbarShapeIcon,
  FigmaToolbarTinyChevronIcon,
  FigmaToolbarTextIcon
} from "@/components/icons/figma";
import type {
  CanvasShapeKind,
  CanvasTool
} from "@/features/generation/types";
import { cn } from "@/lib/utils/cn";

type ToolbarIcon = ComponentType<SVGProps<SVGSVGElement>>;

type ToolSlot = {
  key: string;
  label: string;
  tooltip: string;
  icon: ToolbarIcon;
  getIcon?: (activeTool: CanvasTool) => ToolbarIcon;
  hasMenu?: boolean;
  left: number;
  menuLeft: number;
  active: (activeTool: CanvasTool) => boolean;
  onClick: (props: Pick<
    CanvasBottomToolbarProps,
    "onToolChange" | "onImageVideoClick"
  >) => void;
  onMenuClick: (props: Pick<
    CanvasBottomToolbarProps,
    | "activeTool"
    | "selectMenuOpen"
    | "markerMenuOpen"
    | "shapeMenuOpen"
    | "onToolChange"
    | "onSelectMenuOpenChange"
    | "onMarkerMenuOpenChange"
    | "onShapeMenuOpenChange"
  >) => void;
};

const TOOL_SLOTS = [
  {
    key: "select",
    label: "选择工具",
    tooltip: "选择",
    icon: FigmaCursorIcon,
    getIcon: (activeTool) =>
      activeTool === "hand" ? FigmaToolbarHandIcon : FigmaCursorIcon,
    hasMenu: true,
    left: 10,
    menuLeft: 44,
    active: (activeTool) => activeTool === "select" || activeTool === "hand",
    onClick: ({ onToolChange }) => onToolChange("select"),
    onMenuClick: ({
      selectMenuOpen,
      onMarkerMenuOpenChange,
      onShapeMenuOpenChange,
      onSelectMenuOpenChange
    }) => {
      onMarkerMenuOpenChange(false);
      onShapeMenuOpenChange(false);
      onSelectMenuOpenChange(!selectMenuOpen);
    }
  },
  {
    key: "marker",
    label: "记号",
    tooltip: "记号",
    icon: FigmaToolbarMarkerIcon,
    getIcon: (activeTool) =>
      activeTool === "frame" ? FigmaToolbarFrameIcon : FigmaToolbarMarkerIcon,
    hasMenu: true,
    left: 67,
    menuLeft: 101,
    active: (activeTool) => activeTool === "marker" || activeTool === "frame",
    onClick: ({ onToolChange }) => onToolChange("marker"),
    onMenuClick: ({
      markerMenuOpen,
      onMarkerMenuOpenChange,
      onShapeMenuOpenChange,
      onSelectMenuOpenChange
    }) => {
      onSelectMenuOpenChange(false);
      onShapeMenuOpenChange(false);
      onMarkerMenuOpenChange(!markerMenuOpen);
    }
  },
  {
    key: "shape",
    label: "形状工具",
    tooltip: "形状",
    icon: FigmaToolbarShapeIcon,
    hasMenu: true,
    left: 124,
    menuLeft: 158,
    active: (activeTool) => activeTool === "shape",
    onClick: ({ onToolChange }) => onToolChange("shape"),
    onMenuClick: ({
      shapeMenuOpen,
      onToolChange,
      onMarkerMenuOpenChange,
      onSelectMenuOpenChange,
      onShapeMenuOpenChange
    }) => {
      onToolChange("shape");
      onSelectMenuOpenChange(false);
      onMarkerMenuOpenChange(false);
      onShapeMenuOpenChange(!shapeMenuOpen);
    }
  },
  {
    key: "brush",
    label: "画笔",
    tooltip: "画笔",
    icon: FigmaToolbarBrushIcon,
    left: 181,
    menuLeft: 215,
    active: (activeTool) => activeTool === "brush",
    onClick: ({ onToolChange }) => onToolChange("brush"),
    onMenuClick: ({ onToolChange }) => onToolChange("brush")
  },
  {
    key: "text",
    label: "文案",
    tooltip: "文案",
    icon: FigmaToolbarTextIcon,
    left: 238,
    menuLeft: 272,
    active: (activeTool) => activeTool === "text",
    onClick: ({ onToolChange }) => onToolChange("text"),
    onMenuClick: ({ onToolChange }) => onToolChange("text")
  },
  {
    key: "image",
    label: "Image/video",
    tooltip: "图片",
    icon: FigmaToolbarImageIcon,
    left: 295,
    menuLeft: 329,
    active: () => false,
    onClick: ({ onImageVideoClick }) => onImageVideoClick?.(),
    onMenuClick: ({ onToolChange }) => onToolChange("select")
  }
] satisfies ToolSlot[];

type CanvasBottomToolbarProps = {
  activeTool: CanvasTool;
  activeShape: CanvasShapeKind;
  selectMenuOpen: boolean;
  markerMenuOpen: boolean;
  shapeMenuOpen: boolean;
  onToolChange: (tool: CanvasTool) => void;
  onShapeChange: (shape: CanvasShapeKind) => void;
  onSelectMenuOpenChange: (open: boolean) => void;
  onMarkerMenuOpenChange: (open: boolean) => void;
  onShapeMenuOpenChange: (open: boolean) => void;
  onImageVideoClick?: () => void;
  onFrameComingSoon?: () => void;
};

export function CanvasBottomToolbar({
  activeTool,
  activeShape,
  selectMenuOpen,
  markerMenuOpen,
  shapeMenuOpen,
  onToolChange,
  onShapeChange,
  onSelectMenuOpenChange,
  onMarkerMenuOpenChange,
  onShapeMenuOpenChange,
  onImageVideoClick,
  onFrameComingSoon
}: CanvasBottomToolbarProps) {
  const [visibleTooltip, setVisibleTooltip] = useState<{
    label: string;
    left: number;
  } | null>(null);
  const tooltipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tooltipTimerRef.current !== null) {
        window.clearTimeout(tooltipTimerRef.current);
      }
    };
  }, []);

  function clearTooltipTimer() {
    if (tooltipTimerRef.current === null) {
      return;
    }

    window.clearTimeout(tooltipTimerRef.current);
    tooltipTimerRef.current = null;
  }

  function showTooltipDelayed(tooltip: { label: string; left: number }) {
    clearTooltipTimer();
    tooltipTimerRef.current = window.setTimeout(() => {
      setVisibleTooltip(tooltip);
      tooltipTimerRef.current = null;
    }, 350);
  }

  function hideTooltip() {
    clearTooltipTimer();
    setVisibleTooltip(null);
  }

  function changeTool(tool: CanvasTool) {
    hideTooltip();
    onToolChange(tool);
  }

  return (
    <div
      className="pointer-events-auto absolute bottom-5 left-1/2 z-40 -translate-x-1/2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {selectMenuOpen ? (
        <CanvasToolModeMenu
          left={7}
          activeTool={activeTool}
          items={[
            { tool: "select", label: "选择工具", icon: FigmaCursorIcon },
            { tool: "hand", label: "抓手工具", icon: FigmaToolbarHandIcon }
          ]}
          onSelect={(tool) => {
            changeTool(tool);
            onSelectMenuOpenChange(false);
          }}
        />
      ) : null}
      {markerMenuOpen ? (
        <CanvasToolModeMenu
          left={64}
          activeTool={activeTool}
          items={[
            { tool: "marker", label: "记号", icon: FigmaToolbarMarkerIcon },
            {
              key: "frame-coming-soon",
              label: "画框",
              icon: FigmaToolbarFrameIcon,
              disabledReason: "画框功能正在开发中，暂时不可用。"
            }
          ]}
          onSelect={(tool) => {
            changeTool(tool);
            onMarkerMenuOpenChange(false);
          }}
          onDisabledSelect={() => {
            hideTooltip();
            onMarkerMenuOpenChange(false);
            onFrameComingSoon?.();
          }}
        />
      ) : null}
      {shapeMenuOpen ? (
        <CanvasShapeToolMenu
          activeShape={activeShape}
          onShapeChange={(shape) => {
            onShapeChange(shape);
            onShapeMenuOpenChange(false);
          }}
          onImageVideoClick={onImageVideoClick}
        />
      ) : null}
      <div className="relative h-[74px] w-[365px] overflow-visible">
        {visibleTooltip ? (
          <div
            className="font-cjk pointer-events-none absolute top-0 z-20 flex h-[29px] w-[72px] items-start justify-center pt-0.5 text-center text-xs leading-5 text-white"
            style={{ left: visibleTooltip.left }}
          >
            <div className="absolute inset-x-0 top-0 h-[24px] rounded-[5px] bg-[#1e1e1e]" />
            <div className="absolute left-1/2 top-[19px] h-3 w-3 -translate-x-1/2 rotate-45 rounded-[1px] bg-[#1e1e1e]" />
            <span className="relative z-10">{visibleTooltip.label}</span>
          </div>
        ) : null}
        <div className="absolute bottom-0 left-[6px] z-10 h-12 w-[353px] overflow-visible rounded-xl bg-white shadow-[0_3px_6px_rgba(205,205,205,0.6)]">
          {TOOL_SLOTS.map((slot) => {
            const Icon = slot.getIcon?.(activeTool) ?? slot.icon;
            const isActive = slot.active(activeTool);
            const label = getSlotLabel(slot, activeTool, activeShape);
            const tooltip = getSlotTooltip(slot, activeTool);
            return (
              <div key={slot.key}>
                <ToolbarButton
                  active={isActive}
                  label={label}
                  left={slot.left}
                  onClick={() => {
                    hideTooltip();
                    slot.onClick({ onToolChange: changeTool, onImageVideoClick });
                  }}
                  onTooltipChange={showTooltipDelayed}
                  onTooltipHide={hideTooltip}
                  tooltip={tooltip}
                  tooltipLeft={slot.left - 13}
                >
                  <Icon
                    className={cn(
                      slot.key === "text" ? "h-[15px] w-[15px]" : "h-[18px] w-[18px]",
                      (slot.key === "marker" || slot.key === "shape") &&
                        "h-4 w-4",
                      slot.key === "select" && "h-8 w-8"
                    )}
                    aria-hidden="true"
                  />
                </ToolbarButton>
                {slot.hasMenu ? (
                  <button
                    type="button"
                    className={cn(
                      "absolute top-2 flex h-8 w-[14px] items-center justify-center rounded-[5px] text-[#1a1a1a] outline-none transition-colors hover:bg-[#f0f0f0] focus-visible:ring-2 focus-visible:ring-zinc-950",
                      (slot.key === "select" && selectMenuOpen) ||
                        (slot.key === "marker" && markerMenuOpen) ||
                        (slot.key === "shape" && shapeMenuOpen)
                        ? "bg-[#f0f0f0]"
                        : "bg-white"
                    )}
                    style={{ left: slot.menuLeft }}
                    aria-label={
                      slot.key === "shape"
                        ? shapeMenuOpen
                          ? "关闭形状菜单"
                          : "展开形状菜单"
                        : `${getSlotLabel(slot, activeTool, activeShape)}选项`
                    }
                    onMouseEnter={() =>
                      showTooltipDelayed({
                        label: tooltip,
                        left: slot.menuLeft - 29
                      })
                    }
                    onFocus={() =>
                      showTooltipDelayed({
                        label: tooltip,
                        left: slot.menuLeft - 29
                      })
                    }
                    onMouseLeave={hideTooltip}
                    onBlur={hideTooltip}
                    onClick={() => {
                      hideTooltip();
                      slot.onMenuClick({
                        activeTool,
                        selectMenuOpen,
                        markerMenuOpen,
                        shapeMenuOpen,
                        onToolChange: changeTool,
                        onSelectMenuOpenChange,
                        onMarkerMenuOpenChange,
                        onShapeMenuOpenChange
                      });
                    }}
                  >
                    <FigmaToolbarTinyChevronIcon
                      className={cn("h-8 w-[14px]", slot.key === "shape" && shapeMenuOpen && "rotate-180")}
                      aria-hidden="true"
                    />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function getSlotLabel(
  slot: ToolSlot,
  activeTool: CanvasTool,
  activeShape: CanvasShapeKind
) {
  if (slot.key === "shape") {
    return `形状工具：${shapeLabels[activeShape]}`;
  }

  if (slot.key === "select" && activeTool === "hand") {
    return "抓手工具";
  }

  if (slot.key === "marker" && activeTool === "frame") {
    return "画框";
  }

  return slot.label;
}

function getSlotTooltip(slot: ToolSlot, activeTool: CanvasTool) {
  if (slot.key === "select" && activeTool === "hand") {
    return "抓手";
  }

  if (slot.key === "marker" && activeTool === "frame") {
    return "画框";
  }

  return slot.tooltip;
}

function CanvasToolModeMenu({
  left,
  activeTool,
  items,
  onSelect,
  onDisabledSelect
}: {
  left: number;
  activeTool: CanvasTool;
  items: Array<
    | {
        tool: CanvasTool;
        label: string;
        icon: ToolbarIcon;
      }
    | {
        key: string;
        label: string;
        icon: ToolbarIcon;
        disabledReason: string;
      }
  >;
  onSelect: (tool: CanvasTool) => void;
  onDisabledSelect?: (message: string) => void;
}) {
  return (
    <div
      className="absolute bottom-[56px] w-44 rounded-xl bg-zinc-950 p-1.5 text-white shadow-[0_20px_55px_rgba(15,23,42,0.28)]"
      style={{ left }}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const disabled = "disabledReason" in item;
        const active = !disabled && activeTool === item.tool;
        return (
          <button
            key={disabled ? item.key : item.tool}
            type="button"
            className={cn(
              "font-cjk flex h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-zinc-200 hover:bg-white/10",
              active && "bg-white/12 text-white",
              disabled && "text-zinc-400"
            )}
            aria-label={item.label}
            aria-disabled={disabled}
            onClick={() => {
              if (disabled) {
                onDisabledSelect?.(item.disabledReason);
                return;
              }

              onSelect(item.tool);
            }}
          >
            <span className="flex h-4 w-4 items-center justify-center">
              {active ? <FigmaCheckIcon className="h-4 w-4" aria-hidden="true" /> : null}
            </span>
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ToolbarButton({
  active,
  label,
  left,
  onClick,
  onTooltipChange,
  onTooltipHide,
  tooltip,
  tooltipLeft,
  children
}: {
  active: boolean;
  label: string;
  left: number;
  onClick: () => void;
  onTooltipChange: (tooltip: { label: string; left: number }) => void;
  onTooltipHide: () => void;
  tooltip: string;
  tooltipLeft: number;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        "absolute top-2 flex h-8 w-8 items-center justify-center rounded-[5px] text-[#1a1a1a] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-zinc-950",
        active ? "bg-[#bcfe3d] hover:bg-[#bcfe3d]" : "bg-white hover:bg-[#f0f0f0]"
      )}
      style={{ left }}
      aria-label={label}
      onMouseEnter={() => onTooltipChange({ label: tooltip, left: tooltipLeft })}
      onFocus={() => onTooltipChange({ label: tooltip, left: tooltipLeft })}
      onMouseLeave={onTooltipHide}
      onBlur={onTooltipHide}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
