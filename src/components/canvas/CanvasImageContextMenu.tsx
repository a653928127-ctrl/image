import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut
} from "@/components/ui/context-menu";

type CanvasImageContextMenuProps = {
  canCopy: boolean;
  canCut: boolean;
  canPaste: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canMoveToTop: boolean;
  canMoveToBottom: boolean;
  canExport: boolean;
  canDelete: boolean;
  onCopy: () => void | Promise<void>;
  onCut: () => void | Promise<void>;
  onPaste: () => void | Promise<void>;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onMoveToTop: () => void;
  onMoveToBottom: () => void;
  onExport: () => void | Promise<void>;
  onDelete: () => void;
};

export function CanvasImageContextMenu({
  canCopy,
  canCut,
  canPaste,
  canMoveUp,
  canMoveDown,
  canMoveToTop,
  canMoveToBottom,
  canExport,
  canDelete,
  onCopy,
  onCut,
  onPaste,
  onMoveUp,
  onMoveDown,
  onMoveToTop,
  onMoveToBottom,
  onExport,
  onDelete
}: CanvasImageContextMenuProps) {
  return (
    <ContextMenuContent
      className="w-[264px] rounded-[20px] border border-zinc-200 bg-white p-2 text-zinc-950 shadow-[0_18px_60px_rgba(15,23,42,0.16)]"
      data-canvas-image-context-menu="true"
    >
      <CanvasMenuItem disabled={!canCopy} shortcut="⌘C" onSelect={onCopy}>
        复制
      </CanvasMenuItem>
      <CanvasMenuItem disabled={!canCut} shortcut="⌘X" onSelect={onCut}>
        剪切
      </CanvasMenuItem>
      <CanvasMenuItem disabled={!canPaste} shortcut="⌘V" onSelect={onPaste}>
        粘贴
      </CanvasMenuItem>
      <ContextMenuSeparator className="mx-2 my-1 bg-zinc-200/80" />
      <CanvasMenuItem disabled={!canMoveUp} shortcut="⌘]" onSelect={onMoveUp}>
        上移一层
      </CanvasMenuItem>
      <CanvasMenuItem disabled={!canMoveDown} shortcut="⌘[" onSelect={onMoveDown}>
        下移一层
      </CanvasMenuItem>
      <CanvasMenuItem disabled={!canMoveToTop} shortcut="]" onSelect={onMoveToTop}>
        移动至顶层
      </CanvasMenuItem>
      <CanvasMenuItem
        disabled={!canMoveToBottom}
        shortcut="["
        onSelect={onMoveToBottom}
      >
        移动至底层
      </CanvasMenuItem>
      <ContextMenuSeparator className="mx-2 my-1 bg-zinc-200/80" />
      <CanvasMenuItem disabled={!canExport} shortcut="›" onSelect={onExport}>
        导出
      </CanvasMenuItem>
      <CanvasMenuItem
        disabled={!canDelete}
        shortcut="⌫"
        variant="danger"
        onSelect={onDelete}
      >
        删除
      </CanvasMenuItem>
    </ContextMenuContent>
  );
}

function CanvasMenuItem({
  children,
  disabled,
  shortcut,
  variant = "default",
  onSelect
}: {
  children: React.ReactNode;
  disabled: boolean;
  shortcut: string;
  variant?: "default" | "danger";
  onSelect: () => void | Promise<void>;
}) {
  return (
    <ContextMenuItem
      disabled={disabled}
      className={
        variant === "danger"
          ? "h-11 rounded-[14px] px-3 text-[15px] font-medium text-zinc-900 focus:bg-red-50 focus:text-red-600 data-[disabled]:opacity-40"
          : "h-11 rounded-[14px] px-3 text-[15px] font-medium text-zinc-900 focus:bg-zinc-100 focus:text-zinc-950 data-[disabled]:opacity-40"
      }
      onSelect={() => {
        if (!disabled) {
          void onSelect();
        }
      }}
    >
      <span>{children}</span>
      <ContextMenuShortcut className="text-[13px] font-medium tracking-normal text-zinc-400">
        {shortcut}
      </ContextMenuShortcut>
    </ContextMenuItem>
  );
}
