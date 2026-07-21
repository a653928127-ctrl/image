import { BellOff } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import type { Image2Notification } from "@/features/notifications/types";
import { cn } from "@/lib/utils/cn";

type NotificationPopoverProps = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  notifications: Image2Notification[];
  onClose: () => void;
};

export function NotificationPopover({
  open,
  anchorRef,
  notifications,
  onClose
}: NotificationPopoverProps) {
  const [position, setPosition] = useState({ right: 56, top: 70 });

  useEffect(() => {
    if (!open) {
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) {
        return;
      }

      const rect = anchor.getBoundingClientRect();
      setPosition({
        right: Math.max(24, window.innerWidth - rect.right),
        top: rect.bottom + 10
      });
    };

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && anchorRef.current?.contains(target)) {
        return;
      }

      const popover = document.querySelector("[data-notification-popover]");
      if (target instanceof Node && popover?.contains(target)) {
        return;
      }

      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [anchorRef, onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      data-notification-popover
      className="fixed z-50 w-[340px] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.16)]"
      style={position}
      role="dialog"
      aria-label="通知"
    >
      <div className="border-b border-zinc-100 px-4 py-3">
        <div className="text-sm font-semibold text-zinc-950">通知</div>
        <div className="mt-0.5 text-xs text-zinc-500">
          生成、采集和额度提醒
        </div>
      </div>
      {notifications.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
            <BellOff className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="mt-4 text-sm font-semibold text-zinc-950">暂无通知</div>
          <p className="mt-2 text-sm leading-6 text-zinc-500">
            生成完成、采集导入和额度提醒会显示在这里。
          </p>
        </div>
      ) : (
        <div className="max-h-[360px] overflow-y-auto p-2">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              className={cn(
                "rounded-xl px-3 py-3",
                notification.read ? "bg-white" : "bg-blue-50"
              )}
            >
              <div className="flex items-start gap-2">
                <span
                  className={cn(
                    "mt-1 h-2 w-2 shrink-0 rounded-full",
                    notification.read ? "bg-zinc-200" : "bg-blue-500"
                  )}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-950">
                    {notification.title}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    {notification.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
