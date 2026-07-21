import type { Dispatch, RefObject, SetStateAction } from "react";
import { InspirationLibraryPage } from "@/components/inspiration/InspirationLibraryPage";
import type {
  InspirationAsset,
  InspirationFolder,
  InspirationManagedTag
} from "@/features/inspiration/types";

type HomeInspirationScreenProps = {
  assets: InspirationAsset[];
  folders: InspirationFolder[];
  managedTags: InspirationManagedTag[];
  activeFolderId: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onAssetsChange: Dispatch<SetStateAction<InspirationAsset[]>>;
  onManagedTagsChange: Dispatch<SetStateAction<InspirationManagedTag[]>>;
  onAddAssetToLastOpenProject?: (asset: InspirationAsset) => Promise<{
    ok: boolean;
    projectName?: string;
    message: string;
  }>;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
};

export function HomeInspirationScreen({
  assets,
  folders,
  managedTags,
  activeFolderId,
  scrollRef,
  onAssetsChange,
  onManagedTagsChange,
  onAddAssetToLastOpenProject,
  onDragStartAsset,
  onDragEndAsset
}: HomeInspirationScreenProps) {
  return (
    <InspirationLibraryPage
      assets={assets}
      folders={folders}
      managedTags={managedTags}
      activeFolderId={activeFolderId}
      scrollRef={scrollRef}
      onAssetsChange={onAssetsChange}
      onManagedTagsChange={onManagedTagsChange}
      onAddAssetToLastOpenProject={onAddAssetToLastOpenProject}
      onDragStartAsset={onDragStartAsset}
      onDragEndAsset={onDragEndAsset}
    />
  );
}
