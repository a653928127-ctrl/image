import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
  type SVGProps
} from "react";
import { cn } from "@/lib/utils/cn";

type SidebarIcon = ComponentType<SVGProps<SVGSVGElement>>;

type SidebarNavItemProps = {
  icon: SidebarIcon;
  label: string;
  count?: string;
  active?: boolean;
  nested?: boolean;
  actionIcon?: SidebarIcon;
  actionLabel?: string;
  trailingIcon?: SidebarIcon;
  trailingLabel?: string;
  expanded?: boolean;
  collapsed?: boolean;
  dropEnabled?: boolean;
  onClick?: () => void;
  onActionClick?: () => void;
  onTrailingClick?: () => void;
  actionButtonRef?: RefObject<HTMLButtonElement | null>;
  onDragEnter?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: React.DragEvent<HTMLDivElement>) => void;
};

export function SidebarNavItem({
  icon: Icon,
  label,
  count,
  active = false,
  nested = false,
  actionIcon: ActionIcon,
  actionLabel,
  trailingIcon: TrailingIcon,
  trailingLabel,
  expanded,
  collapsed = false,
  dropEnabled = false,
  onClick,
  onActionClick,
  onTrailingClick,
  actionButtonRef,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop
}: SidebarNavItemProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const tooltipTimerRef = useRef<number | null>(null);
  const resolvedActionLabel = actionLabel ?? `${label}操作`;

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

  function scheduleTooltip() {
    if (!collapsed) {
      return;
    }

    clearTooltipTimer();
    tooltipTimerRef.current = window.setTimeout(() => {
      setTooltipVisible(true);
      tooltipTimerRef.current = null;
    }, 360);
  }

  function hideTooltip() {
    clearTooltipTimer();
    setTooltipVisible(false);
  }

  function handleDragEnter(event: React.DragEvent<HTMLDivElement>) {
    if (dropEnabled) {
      setIsDragOver(true);
    }

    onDragEnter?.(event);
  }

  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    const relatedTarget = event.relatedTarget;
    if (
      !(relatedTarget instanceof Node) ||
      !event.currentTarget.contains(relatedTarget)
    ) {
      setIsDragOver(false);
    }

    onDragLeave?.(event);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    setIsDragOver(false);
    onDrop?.(event);
  }

  return (
    <div
      className={cn(
        "group relative flex h-9 w-full items-center rounded-lg text-sm font-normal text-zinc-800 transition-colors",
        active ? "bg-[#f1f1f1] text-zinc-950" : "hover:bg-[#f1f1f1]/80",
        nested && !collapsed ? "pl-5 text-zinc-500" : undefined,
        collapsed ? "justify-center" : undefined,
        dropEnabled ? "outline outline-1 outline-transparent" : undefined,
        isDragOver ? "bg-blue-50 text-blue-700 outline-blue-200" : undefined
      )}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={onDragOver}
      onDrop={handleDrop}
      onMouseEnter={scheduleTooltip}
      onMouseLeave={hideTooltip}
      onFocusCapture={scheduleTooltip}
      onBlurCapture={hideTooltip}
    >
      <button
        type="button"
        className={cn(
          "flex h-full min-w-0 flex-1 items-center rounded-lg px-3 text-left",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          collapsed ? "justify-center px-0" : "gap-2",
          nested && !collapsed ? "pl-3" : undefined
        )}
        aria-current={active ? "page" : undefined}
        aria-expanded={expanded}
        aria-label={collapsed ? label : undefined}
        onClick={() => {
          hideTooltip();
          onClick?.();
        }}
      >
        <span
          className={cn(
            "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-zinc-900",
            active ? "text-zinc-950" : "bg-transparent"
          )}
        >
          <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
        </span>
        {collapsed ? null : (
          <span className="min-w-0 flex-1 truncate">{label}</span>
        )}
        {count && !collapsed ? (
          <span className="shrink-0 text-xs font-normal tabular-nums text-zinc-400">
            {count}
          </span>
        ) : null}
      </button>
      {TrailingIcon && !collapsed ? (
        <button
          type="button"
          className="mr-1 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onTrailingClick?.();
          }}
          aria-label={trailingLabel ?? `${label}展开或收起`}
        >
          <TrailingIcon className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      ) : null}
      {ActionIcon && !collapsed ? (
        <button
          ref={actionButtonRef}
          type="button"
          className="mr-2 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={onActionClick}
          aria-label={resolvedActionLabel}
        >
          <ActionIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      ) : null}
      {collapsed && tooltipVisible ? (
        <div
          className="pointer-events-none absolute left-[calc(100%+8px)] top-1/2 z-[80] -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1e1e1e] px-2 py-1.5 text-xs font-medium leading-none text-white shadow-[0_10px_30px_rgba(15,23,42,0.18)]"
          role="tooltip"
        >
          {label}
        </div>
      ) : null}
    </div>
  );
}
