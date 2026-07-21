import { Bell } from "lucide-react";
import {
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from "react";
import type { AppRoute, HomeScreen } from "@/app/routes";
import { GenerationComposer } from "@/components/generation/GenerationComposer";
import { HomeInspirationScreen } from "@/components/inspiration/HomeInspirationScreen";
import { FigmaImage2Logo } from "@/components/icons/figma";
import { NotificationPopover } from "@/components/notifications/NotificationPopover";
import { RecentProjectsSection } from "@/components/projects/RecentProjectsSection";
import { cn } from "@/lib/utils/cn";
import type {
  GenerationComposerSubmit,
  GenerationDraft,
  ModelProvider
} from "@/features/generation/types";
import type {
  InspirationAsset,
  InspirationFolder,
  InspirationManagedTag
} from "@/features/inspiration/types";
import type { GeneratedProject } from "@/features/projects/types";

const SWITCH_DOWN_THRESHOLD = 220;
const SWITCH_UP_THRESHOLD = -180;
const SWITCH_ANIMATION_MS = 700;

type NewProjectPageProps = {
  assets: InspirationAsset[];
  folders: InspirationFolder[];
  managedTags: InspirationManagedTag[];
  projects: GeneratedProject[];
  providers: ModelProvider[];
  selectedProviderId: string;
  activeFolderId: string;
  homeScreen: HomeScreen;
  unreadNotificationCount: number;
  modelPickerOpen: boolean;
  isSubmitting: boolean;
  generationMessage: string;
  composerResetKey: number;
  generationDraft: GenerationDraft | null;
  onAssetsChange: Dispatch<SetStateAction<InspirationAsset[]>>;
  onManagedTagsChange: Dispatch<SetStateAction<InspirationManagedTag[]>>;
  onAddAssetToLastOpenProject?: (asset: InspirationAsset) => Promise<{
    ok: boolean;
    projectName?: string;
    message: string;
  }>;
  onDragStartAsset?: (assetId: string) => void;
  onDragEndAsset?: () => void;
  onRouteChange: (route: AppRoute) => void;
  onHomeScreenChange: (screen: HomeScreen) => void;
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
  onRenameProjectRequest: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onModelPickerOpenChange: (open: boolean) => void;
  onSelectProvider: (providerId: string) => void;
  onSubmitGeneration: (request: GenerationComposerSubmit) => Promise<boolean>;
  onStopGeneration?: () => void;
};

export function NewProjectPage({
  assets,
  folders,
  managedTags,
  projects,
  providers,
  selectedProviderId,
  activeFolderId,
  homeScreen,
  unreadNotificationCount,
  modelPickerOpen,
  isSubmitting,
  generationMessage,
  composerResetKey,
  generationDraft,
  onAssetsChange,
  onManagedTagsChange,
  onAddAssetToLastOpenProject,
  onDragStartAsset,
  onDragEndAsset,
  onRouteChange,
  onHomeScreenChange,
  onCreateProject,
  onOpenProject,
  onRenameProjectRequest,
  onDeleteProject,
  onModelPickerOpenChange,
  onSelectProvider,
  onSubmitGeneration,
  onStopGeneration
}: NewProjectPageProps) {
  const wheelAccumulatorRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const inspirationScrollRef = useRef<HTMLDivElement | null>(null);
  const notificationButtonRef = useRef<HTMLButtonElement | null>(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const selectedProvider = providers.find(
    (provider) => provider.id === selectedProviderId
  );

  function switchScreen(nextScreen: HomeScreen) {
    if (homeScreen === nextScreen || isAnimatingRef.current) {
      return;
    }

    isAnimatingRef.current = true;
    wheelAccumulatorRef.current = 0;
    onHomeScreenChange(nextScreen);

    window.setTimeout(() => {
      isAnimatingRef.current = false;
    }, SWITCH_ANIMATION_MS);
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (isAnimatingRef.current) {
      event.preventDefault();
      return;
    }

    if (homeScreen === "generation") {
      event.preventDefault();
    }

    if (homeScreen === "inspiration") {
      const inspirationScroller = inspirationScrollRef.current;
      const atTop = !inspirationScroller || inspirationScroller.scrollTop < 8;

      if (event.deltaY > 0 || !atTop) {
        wheelAccumulatorRef.current = 0;
        return;
      }
    }

    wheelAccumulatorRef.current += event.deltaY;

    if (
      wheelAccumulatorRef.current > SWITCH_DOWN_THRESHOLD &&
      homeScreen === "generation"
    ) {
      switchScreen("inspiration");
      return;
    }

    if (
      wheelAccumulatorRef.current < SWITCH_UP_THRESHOLD &&
      homeScreen === "inspiration"
    ) {
      event.preventDefault();
      switchScreen("generation");
    }
  }

  return (
    <div
      className="h-full overflow-hidden bg-[#f7f7f7]"
      onWheel={handleWheel}
    >
      <div
        data-home-track="true"
        className="h-[200%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          transform:
            homeScreen === "generation"
              ? "translateY(0)"
              : "translateY(-50%)"
        }}
      >
      <section
        className={cn(
          "h-1/2 px-8 pb-10 pt-3",
          homeScreen === "generation" ? "pointer-events-auto" : "pointer-events-none"
        )}
      >
        <div className="flex h-11 items-center justify-end gap-3">
          <button
            ref={notificationButtonRef}
            type="button"
            className={cn(
              "relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
              unreadNotificationCount > 0
                ? "border-blue-500 bg-blue-500 text-white"
                : "border-transparent bg-transparent text-zinc-400 hover:bg-zinc-100"
            )}
            aria-label="通知"
            title={
              unreadNotificationCount > 0
                ? `${unreadNotificationCount} 条未读通知`
                : "暂无新通知"
            }
            onClick={() => setNotificationOpen((open) => !open)}
            aria-expanded={notificationOpen}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadNotificationCount > 0 ? (
              <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
            ) : null}
          </button>
          <NotificationPopover
            open={notificationOpen}
            anchorRef={notificationButtonRef}
            notifications={[]}
            onClose={() => setNotificationOpen(false)}
          />
        </div>

        <div className="mx-auto mt-[86px] w-full max-w-[760px] text-center">
          <div className="mb-3 flex items-center justify-center gap-3">
            <FigmaImage2Logo variant="sidebar" />
            <h1 className="text-[28px] font-semibold leading-none text-zinc-950">
              一站收藏 一键生成
            </h1>
          </div>
          <p className="text-base leading-8 text-zinc-400">
            记录每一次AI创作，收藏每一个灵感，让素材、提示词和设计资产永不丢失
          </p>
        </div>

        <GenerationComposer
          key={composerResetKey}
          providers={providers}
          selectedProvider={selectedProvider}
          modelPickerOpen={modelPickerOpen}
          isSubmitting={isSubmitting}
          statusMessage={generationMessage}
          draft={generationDraft}
          surface="home"
          autoFocus
          showIdleCaret
          onModelPickerOpenChange={onModelPickerOpenChange}
          onSelectProvider={onSelectProvider}
          onSubmitGeneration={onSubmitGeneration}
          onStopGeneration={onStopGeneration}
        />

        <RecentProjectsSection
          projects={projects}
          onCreateProject={onCreateProject}
          onOpenProject={onOpenProject}
          onRenameProject={onRenameProjectRequest}
          onDeleteProject={onDeleteProject}
          onOpenAllProjects={() => onRouteChange("all-projects")}
        />
      </section>

      <section
        className={cn(
          "h-1/2 border-t border-zinc-100 bg-[#f7f7f7]",
          homeScreen === "inspiration" ? "pointer-events-auto" : "pointer-events-none"
        )}
      >
        <HomeInspirationScreen
          assets={assets}
          folders={folders}
          managedTags={managedTags}
          activeFolderId={activeFolderId}
          onAssetsChange={onAssetsChange}
          onManagedTagsChange={onManagedTagsChange}
          onAddAssetToLastOpenProject={onAddAssetToLastOpenProject}
          onDragStartAsset={onDragStartAsset}
          onDragEndAsset={onDragEndAsset}
          scrollRef={inspirationScrollRef}
        />
      </section>
      </div>

      <div className="sr-only" aria-live="polite">
        当前屏幕：{homeScreen === "generation" ? "生成" : "灵感采集"}
      </div>
    </div>
  );
}
