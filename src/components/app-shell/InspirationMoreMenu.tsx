import {
  Download,
  FileText,
  FolderDown,
  ScanSearch,
  type LucideIcon
} from "lucide-react";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { useOutsideInteraction } from "@/hooks/useOutsideInteraction";

type InspirationMoreMenuProps = {
  open: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  anchorRef: RefObject<HTMLElement | null>;
  localImportStatus: "idle" | "picking" | "importing";
  onClose: () => void;
  onImportLocalFolder: () => void;
  onScanDuplicates: () => void;
  onImportDocument: () => void;
  onDownloadBrowserExtension: () => void;
};

export function InspirationMoreMenu({
  open,
  menuRef,
  anchorRef,
  localImportStatus,
  onClose,
  onImportLocalFolder,
  onScanDuplicates,
  onImportDocument,
  onDownloadBrowserExtension
}: InspirationMoreMenuProps) {
  const outsideRefs = useMemo(() => [anchorRef, menuRef], [anchorRef, menuRef]);
  const [position, setPosition] = useState({ left: 372, top: 180 });

  useOutsideInteraction({
    enabled: open,
    refs: outsideRefs,
    onOutside: onClose
  });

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
      const width = 220;
      const itemHeight = 40;
      const paddingY = 12;
      const height = itemHeight * 4 + paddingY;
      const gap = 8;
      const nextLeft = clamp(
        rect.right - width,
        8,
        window.innerWidth - width - 8
      );
      const nextTop = clamp(
        rect.bottom + gap,
        8,
        window.innerHeight - height - 8
      );
      setPosition({ left: nextLeft, top: nextTop });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchorRef, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-[220px] rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-[0_22px_70px_rgba(15,23,42,0.16)]"
      style={position}
      role="menu"
      aria-label="灵感采集更多操作"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuButton
        icon={FolderDown}
        label={getLocalImportLabel(localImportStatus)}
        disabled={localImportStatus !== "idle"}
        onClick={onImportLocalFolder}
      />
      <MenuButton
        icon={ScanSearch}
        label="扫描重复文件"
        onClick={onScanDuplicates}
      />
      <MenuButton
        icon={FileText}
        label="导入文档"
        onClick={onImportDocument}
      />
      <MenuButton
        icon={Download}
        label="下载浏览器采集插件"
        onClick={onDownloadBrowserExtension}
      />
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

type MenuButtonProps = {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
};

function MenuButton({ icon: Icon, label, disabled = false, onClick }: MenuButtonProps) {
  return (
    <button
      type="button"
      className="flex h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-zinc-400 disabled:hover:bg-transparent"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="h-4 w-4 text-zinc-500" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

function getLocalImportLabel(status: "idle" | "picking" | "importing") {
  if (status === "picking") {
    return "正在选择...";
  }

  if (status === "importing") {
    return "正在导入...";
  }

  return "导入本地文件夹";
}
