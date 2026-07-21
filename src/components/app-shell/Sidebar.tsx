import { useEffect, useRef, useState } from "react";
import type { AppRoute } from "@/app/routes";
import { AppUpdateRestartCard } from "@/components/app-shell/AppUpdateRestartCard";
import { InspirationMoreMenu } from "@/components/app-shell/InspirationMoreMenu";
import { SidebarNavItem } from "@/components/app-shell/SidebarNavItem";
import {
  FigmaAccountActionIcon,
  FigmaAccountIcon,
  FigmaBrandMarkIcon,
  FigmaFolderIcon,
  FigmaImage2Logo,
  FigmaInspirationIcon,
  FigmaLayersIcon,
  FigmaMoreIcon,
  FigmaNewProjectIcon,
  FigmaSidebarCollapseIcon,
  FigmaTemplateIcon,
  FigmaTrashIcon
} from "@/components/icons/figma";
import type { InspirationFolder } from "@/features/inspiration/types";
import type { UseAppUpdaterResult } from "@/hooks/useAppUpdater";
import { cn } from "@/lib/utils/cn";

type SidebarProps = {
  activeSidebarKey: AppRoute;
  folders: InspirationFolder[];
  folderCounts: Map<string, number>;
  projectTrashCount: number;
  collectionTrashCount: number;
  activeFolderId: string;
  onRouteChange: (route: AppRoute) => void;
  onFolderSelect: (folderId: string) => void;
  onImportLocalFolder: () => void;
  localImportStatus: "idle" | "picking" | "importing";
  onScanDuplicateAssets: () => void;
  onImportDocumentClick: () => void;
  onDownloadBrowserExtension: () => void;
  draggingInspirationAssetId?: string | null;
  onDropInspirationAssetToFolder?: (assetId: string, folderId: string) => void;
  appUpdater: UseAppUpdaterResult;
};

export function Sidebar({
  activeSidebarKey,
  folders,
  folderCounts,
  projectTrashCount,
  collectionTrashCount,
  activeFolderId,
  onRouteChange,
  onFolderSelect,
  onImportLocalFolder,
  localImportStatus,
  onScanDuplicateAssets,
  onImportDocumentClick,
  onDownloadBrowserExtension,
  draggingInspirationAssetId = null,
  onDropInspirationAssetToFolder,
  appUpdater
}: SidebarProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [inspirationExpanded, setInspirationExpanded] = useState(false);
  const [inspirationTouched, setInspirationTouched] = useState(false);
  const [trashExpanded, setTrashExpanded] = useState(false);
  const [inspirationMoreOpen, setInspirationMoreOpen] = useState(false);
  const inspirationMoreButtonRef = useRef<HTMLButtonElement | null>(null);
  const inspirationMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const isInspirationExpanded =
    inspirationTouched ? inspirationExpanded : activeSidebarKey === "inspiration";
  const isTrashExpanded =
    trashExpanded ||
    activeSidebarKey === "project-trash" ||
    activeSidebarKey === "collection-trash";

  function closeInspirationMoreMenu() {
    setInspirationMoreOpen(false);
  }

  function runInspirationMoreAction(action: () => void) {
    setInspirationMoreOpen(false);
    action();
  }

  function handleFolderDragOver(event: React.DragEvent<HTMLDivElement>) {
    if (!draggingInspirationAssetId) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleFolderDrop(
    event: React.DragEvent<HTMLDivElement>,
    folderId: string
  ) {
    if (!draggingInspirationAssetId) {
      return;
    }

    event.preventDefault();
    const assetId =
      event.dataTransfer.getData("application/x-image2-asset-id") ||
      draggingInspirationAssetId;

    if (assetId) {
      onDropInspirationAssetToFolder?.(assetId, folderId);
    }
  }

  function handleInspirationClick() {
    if (sidebarCollapsed) {
      onFolderSelect("all");
      return;
    }

    const nextExpanded = !isInspirationExpanded;
    setInspirationTouched(true);
    setInspirationExpanded(nextExpanded);
    if (nextExpanded) {
      onFolderSelect("all");
    }
  }

  return (
    <aside
      className={cn(
        "font-cjk relative flex h-screen shrink-0 bg-[#f3f3f3] transition-[width] duration-300 ease-out",
        sidebarCollapsed ? "w-[76px] px-3 pb-3 pt-[72px]" : "w-[278px] p-3"
      )}
      data-sidebar-state={sidebarCollapsed ? "collapsed" : "expanded"}
    >
      <div
        className={cn(
          "flex min-h-0 w-full flex-col rounded-[20px] border border-white bg-[#fbfbfb] px-3 py-3",
          sidebarCollapsed ? "h-[calc(100vh-84px)]" : "h-[calc(100vh-24px)]"
        )}
      >
        <div
          className={cn(
            "app-drag-region shrink-0",
            sidebarCollapsed
              ? "h-0"
              : "h-4"
          )}
          aria-hidden="true"
          data-tauri-drag-region
        />

        <div
          className={cn(
            sidebarCollapsed
              ? "mt-0 flex flex-col items-center gap-3"
              : "mt-5 flex h-8 items-center justify-between gap-3"
          )}
        >
          {sidebarCollapsed ? (
            <>
              <SidebarCollapseButton
                collapsed={sidebarCollapsed}
                onClick={() => setSidebarCollapsed((current) => !current)}
              />
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-950 text-white"
                aria-hidden="true"
              >
                <FigmaBrandMarkIcon className="h-8 w-8 text-[#1e1e1e]" />
              </div>
            </>
          ) : (
            <>
              <FigmaImage2Logo variant="sidebar" />
              <SidebarCollapseButton
                collapsed={sidebarCollapsed}
                onClick={() => setSidebarCollapsed((current) => !current)}
              />
            </>
          )}
        </div>

        <nav className={sidebarCollapsed ? "mt-7 space-y-1" : "mt-7 space-y-1"} aria-label="主导航">
          <SidebarNavItem
            icon={FigmaNewProjectIcon}
            label="新建项目"
            active={activeSidebarKey === "new-project"}
            collapsed={sidebarCollapsed}
            onClick={() => onRouteChange("new-project")}
          />
          <SidebarNavItem
            icon={FigmaFolderIcon}
            label="所有项目"
            active={activeSidebarKey === "all-projects"}
            collapsed={sidebarCollapsed}
            onClick={() => onRouteChange("all-projects")}
          />
          <SidebarNavItem
            icon={FigmaLayersIcon}
            label="生成记录"
            active={activeSidebarKey === "ai-generation-records"}
            collapsed={sidebarCollapsed}
            onClick={() => onRouteChange("ai-generation-records")}
          />
          <SidebarNavItem
            icon={FigmaTemplateIcon}
            label="提示模板"
            active={activeSidebarKey === "prompt-library"}
            collapsed={sidebarCollapsed}
            onClick={() => onRouteChange("prompt-library")}
          />
        </nav>

        <div className="mt-6">
          {sidebarCollapsed ? null : (
            <div className="mb-3 px-3 text-xs font-normal text-[#696969]">
              智能知识库
            </div>
          )}
          <div className="space-y-1">
            <SidebarNavItem
              icon={FigmaInspirationIcon}
              label="灵感采集"
              actionIcon={FigmaMoreIcon}
              actionLabel="灵感采集更多操作"
              expanded={isInspirationExpanded}
              active={activeSidebarKey === "inspiration"}
              collapsed={sidebarCollapsed}
              onClick={handleInspirationClick}
              onActionClick={() => {
                setInspirationMoreOpen((open) => !open);
              }}
              actionButtonRef={inspirationMoreButtonRef}
            />
            {isInspirationExpanded && !sidebarCollapsed
              ? folders.map((folder) => {
                  return (
                    <SidebarNavItem
                      key={folder.id}
                      icon={FigmaFolderIcon}
                      label={folder.name}
                      count={String(folderCounts.get(folder.id) ?? 0)}
                      active={
                        activeSidebarKey === "inspiration" &&
                        activeFolderId === folder.id
                      }
                      nested
                      collapsed={sidebarCollapsed}
                      dropEnabled={Boolean(draggingInspirationAssetId)}
                      onClick={() => onFolderSelect(folder.id)}
                      onDragOver={handleFolderDragOver}
                      onDrop={(event) => handleFolderDrop(event, folder.id)}
                    />
                  );
                })
              : null}
          </div>
        </div>

        <div className="mt-6 space-y-1">
          {sidebarCollapsed ? null : (
            <div className="mb-3 px-3 text-xs font-normal text-[#696969]">
              回收站
            </div>
          )}
          <SidebarNavItem
            icon={FigmaTrashIcon}
            label="项目废纸篓"
            expanded={isTrashExpanded}
            active={
              activeSidebarKey === "project-trash" ||
              activeSidebarKey === "collection-trash"
            }
            count={String(projectTrashCount)}
            collapsed={sidebarCollapsed}
            onClick={() => {
              if (!sidebarCollapsed) {
                setTrashExpanded((current) => !current);
              }
              onRouteChange("project-trash");
            }}
          />
          {isTrashExpanded && !sidebarCollapsed ? (
            <div className="space-y-1">
              <SidebarNavItem
                icon={FigmaTrashIcon}
                label="灵感废纸篓"
                count={String(collectionTrashCount)}
                active={activeSidebarKey === "collection-trash"}
                collapsed={sidebarCollapsed}
                onClick={() => onRouteChange("collection-trash")}
              />
            </div>
          ) : null}
        </div>

        <div className="mt-auto pt-8">
          <AppUpdateRestartCard
            collapsed={sidebarCollapsed}
            updater={appUpdater}
          />
          <div className="mb-2 h-px bg-[#ededed]" />
          <SidebarNavItem
            icon={FigmaAccountIcon}
            label="账号与设置"
            trailingIcon={FigmaAccountActionIcon}
            trailingLabel="账号设置快捷操作"
            active={activeSidebarKey === "settings"}
            collapsed={sidebarCollapsed}
            onClick={() => onRouteChange("settings")}
            onTrailingClick={() => onRouteChange("settings")}
          />
        </div>
      </div>
      <InspirationMoreMenu
        open={inspirationMoreOpen && !sidebarCollapsed}
        menuRef={inspirationMoreMenuRef}
        anchorRef={inspirationMoreButtonRef}
        onClose={closeInspirationMoreMenu}
        localImportStatus={localImportStatus}
        onImportLocalFolder={() => runInspirationMoreAction(onImportLocalFolder)}
        onScanDuplicates={() => runInspirationMoreAction(onScanDuplicateAssets)}
        onImportDocument={() => runInspirationMoreAction(onImportDocumentClick)}
        onDownloadBrowserExtension={() =>
          runInspirationMoreAction(onDownloadBrowserExtension)
        }
      />
    </aside>
  );
}

function SidebarCollapseButton({
  collapsed,
  onClick
}: {
  collapsed: boolean;
  onClick: () => void;
}) {
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const tooltipTimerRef = useRef<number | null>(null);
  const label = collapsed ? "展开侧边栏" : "收起侧边栏";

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

  return (
    <span
      className="relative flex"
      onMouseEnter={scheduleTooltip}
      onMouseLeave={hideTooltip}
      onFocusCapture={scheduleTooltip}
      onBlurCapture={hideTooltip}
    >
      <button
        type="button"
        className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={() => {
          hideTooltip();
          onClick();
        }}
        aria-label={label}
        aria-expanded={!collapsed}
      >
        <FigmaSidebarCollapseIcon
          className={cn("h-3.5 w-3.5", collapsed && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {collapsed && tooltipVisible ? (
        <span
          className="pointer-events-none absolute left-[calc(100%+8px)] top-1/2 z-[80] -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1e1e1e] px-2 py-1.5 text-xs font-medium leading-none text-white shadow-[0_10px_30px_rgba(15,23,42,0.18)]"
          role="tooltip"
        >
          {label}
        </span>
      ) : null}
    </span>
  );
}
