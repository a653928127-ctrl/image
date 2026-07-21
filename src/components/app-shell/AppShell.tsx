import type { ReactNode } from "react";
import type { AppRoute } from "@/app/routes";
import { Sidebar } from "@/components/app-shell/Sidebar";
import { WindowDragFrame } from "@/components/app-shell/WindowDragFrame";
import type { InspirationFolder } from "@/features/inspiration/types";
import type { UseAppUpdaterResult } from "@/hooks/useAppUpdater";

type AppShellProps = {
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
  children: ReactNode;
};

export function AppShell({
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
  draggingInspirationAssetId,
  onDropInspirationAssetToFolder,
  appUpdater,
  children
}: AppShellProps) {
  return (
    <div className="relative h-screen overflow-hidden rounded-[32px] bg-[#f3f3f3] text-zinc-950 shadow-[0_24px_80px_rgba(15,23,42,0.14)]">
      <WindowDragFrame />
      <div className="flex h-full min-h-0">
        <Sidebar
          activeSidebarKey={activeSidebarKey}
          folders={folders}
          folderCounts={folderCounts}
          projectTrashCount={projectTrashCount}
          collectionTrashCount={collectionTrashCount}
          activeFolderId={activeFolderId}
          onRouteChange={onRouteChange}
          onFolderSelect={onFolderSelect}
          onImportLocalFolder={onImportLocalFolder}
          localImportStatus={localImportStatus}
          onScanDuplicateAssets={onScanDuplicateAssets}
          onImportDocumentClick={onImportDocumentClick}
          onDownloadBrowserExtension={onDownloadBrowserExtension}
          draggingInspirationAssetId={draggingInspirationAssetId}
          onDropInspirationAssetToFolder={onDropInspirationAssetToFolder}
          appUpdater={appUpdater}
        />
        <main className="min-w-0 flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
