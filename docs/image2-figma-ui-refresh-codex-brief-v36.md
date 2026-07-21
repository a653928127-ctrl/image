# Image2 Figma UI Refresh Codex Brief v36

## Objective

Use the provided Figma design as the visual source of truth to refresh four existing Image2 client screens while preserving the current React + Tauri product behavior.

This is a UI/layout optimization of the current desktop app, not a rebuild and not a marketing landing page. Keep existing data flows, project creation, canvas generation, inspiration collection, trash/settings routes, Tauri command boundaries, and local persistence behavior intact.

## Required Context

- Project stack: React, Tauri, shadcn/ui-style primitives, Tailwind CSS.
- Before editing React code, read `.codex/skills/vercel-react-best-practices/SKILL.md` and apply the React/browser/client-performance rules.
- Use the existing package manager: `npm` with `package-lock.json`.
- Current relevant scripts:
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build`
  - `npm run dev`
  - `npm run tauri:dev`

## Figma Source

Figma file:

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

Primary page/container:

```text
184:2  Codex UI Import - Image2
```

Use these four target frames:

| Product screen | Figma node | Notes |
| --- | --- | --- |
| Canvas workspace, empty conversation | `402:11312` | `画布工作区 / 未对话`, 1920 x 929 |
| Canvas workspace, conversation style | `402:12156` | `画布工作区 / 对话样式`, 1920 x 929 |
| New project generation home | `402:11528` | `新建项目 / 生成首页`, 1920 x 929 |
| Inspiration collection | `402:7767` | `灵感采集`, 1920 x 929. This is the selected final source for inspiration collection. |

Do not use `402:10050` for this implementation unless the user explicitly changes the source. `402:10050` is another imported page named `06 / 灵感采集 / 全部`, but the selected target for this pass is `402:7767`.

## Important Figma Caveats

The Figma frames are readable and suitable for implementation, but they are not clean component specs.

- Do not paste Figma-generated absolute-position React code into the app.
- Treat Figma as a visual/layout spec and translate it into the existing component architecture.
- Many layers are named generically: `Container`, `Frame`, `Button`, `Icon`, `Rectangle 6`, `Group 45`, `Vector`.
- There are duplicate layer names and repeated generic groups.
- Some frames include hidden hover/button backing layers. Convert those into actual hover/focus/disabled states in React.
- Some frames include off-canvas residue, especially text named `柔和彩色纸张构成，品牌 moodboard` positioned far outside the visible frame. Ignore this residue.
- Several Figma image/icon assets are placeholders or temporary MCP URLs. Prefer existing lucide icons and existing app assets/components unless a Figma bitmap is truly required.
- The design canvas is `1920 x 929`; the implementation must remain usable in real desktop windows and narrower widths.

## Existing Code Entry Points

Prioritize modifying existing components instead of creating parallel pages.

Global shell and sidebar:

```text
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/app-shell/InspirationMoreMenu.tsx
```

New project / generation home:

```text
src/components/generation/NewProjectPage.tsx
src/components/generation/GenerationComposer.tsx
src/components/generation/ComposerToolPanel.tsx
src/components/generation/ModelQuickSelect.tsx
src/components/generation/ModelPicker.tsx
src/components/projects/RecentProjectsSection.tsx
src/components/projects/ProjectPreviewCard.tsx
```

Canvas workspace:

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasViewport.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/canvas/CanvasProjectTitleEditor.tsx
src/components/canvas/CanvasHistoryPanel.tsx
```

Inspiration collection:

```text
src/components/inspiration/InspirationLibraryPage.tsx
src/components/inspiration/HomeInspirationScreen.tsx
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationMasonryGrid.tsx
src/components/inspiration/InspirationMasonryItem.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
src/components/inspiration/InspirationDetailPanel.tsx
```

## Implementation Principles

1. Preserve current product behavior.
2. Reuse current components and props wherever possible.
3. Keep native capability and filesystem/secrets behavior in Tauri/backend code only.
4. Do not introduce new dependencies for simple UI or icons.
5. Use lucide icons already available in `lucide-react` for common actions.
6. Prefer Tailwind utilities and existing `cn` helper.
7. Use design tokens / zinc neutrals / existing CSS variables where possible.
8. Avoid nested cards. Only use cards for repeated items, modals, or framed tools.
9. Keep UI dense, calm, product-like, and easy to scan.
10. Make text fit in sidebars, buttons, tabs, compact panels, and cards at realistic desktop widths.
11. Use stable dimensions for sidebars, toolbars, project cards, composer controls, and masonry items so hover/loading/dynamic labels do not shift layout.
12. Use functional state updates when state depends on previous state.
13. Do not define child components inside parent component bodies.
14. Do not use `useMemo` / `useCallback` unless it prevents expensive recalculation, unstable dependency churn, or avoidable re-renders in existing hot paths.
15. Keep effects for subscriptions, timers, global listeners, Tauri listeners, and async synchronization. Put user-triggered logic in event handlers.

## Scope

### 1. App Shell and Sidebar

Use the Figma sidebar treatment shared across the four frames.

Target behavior:

- Sidebar remains collapsible.
- Existing routes still work:
  - New project
  - All projects
  - AI generation records
  - Prompt/template library
  - Inspiration collection and folder children
  - Recent deleted / project trash / collection trash
  - Account settings & key
- Preserve folder counts and trash counts.
- Preserve inspiration more menu actions.
- Preserve drag-and-drop into inspiration folders.

Visual direction:

- Outer app background should move from pure white-heavy to the light neutral design in Figma.
- Sidebar width should visually align with the Figma frame: compact rounded panel around `266px` in the imported target frames, while preserving collapse behavior.
- Use restrained rounded corners, around 20px for the sidebar container and 8px-ish for nav rows.
- Nav rows should be compact and calm; avoid oversized shadows.
- Keep logo/title area consistent with Image2 identity in Figma.

Implementation notes:

- Start in `Sidebar.tsx` and `SidebarNavItem.tsx`.
- Do not break existing accessibility labels or title attributes.
- If widths change, verify `AppShell.tsx` and all main content pages still fill remaining space correctly.

### 2. New Project / Generation Home

Figma source: `402:11528`.

Target behavior:

- Existing home-screen wheel switching behavior should remain unless it conflicts with the new layout.
- Project creation still opens a canvas.
- Recent projects still support open, rename, delete, and view all.
- Notification popover still works.
- Model/provider selection still works.
- Generation composer still submits and supports stop generation.

Visual direction:

- Center the heading/composer/model quick select/recent projects similarly to Figma.
- Composer should be more compact than current version and visually match the white rounded input container in Figma.
- Model quick select should use compact pill buttons. Avoid using five identical labels unless data actually contains duplicates; preserve actual provider labels.
- Recent projects should match the lower dense card strip in Figma, with a clear new-project tile and existing preview cards.
- Keep first screen as the usable product UI, not a marketing hero.

Implementation notes:

- Modify `NewProjectPage.tsx`, `GenerationComposer.tsx`, `ComposerToolPanel.tsx`, `ModelQuickSelect.tsx`, and `RecentProjectsSection.tsx` as needed.
- Preserve `generationDraft`, attachments, model picker open state, submit states, and status messages.
- Avoid creating a separate one-off homepage component that bypasses existing behavior.

### 3. Canvas Workspace / Empty Conversation

Figma source: `402:11312`.

Target behavior:

- Canvas viewport interactions must continue to work:
  - pan/zoom
  - select/multi-select
  - drag/resize
  - paste media/text
  - canvas tools
  - image AI action bar
  - history panel
  - autosave status
  - project title rename
- Empty conversation sidebar should show the Figma empty-state treatment while retaining the actual composer.

Visual direction:

- Canvas background should match the Figma light gray workspace.
- Left app sidebar should use the refreshed shell.
- Top project title area should remain compact.
- Bottom toolbar should match the Figma compact floating toolbar: about 48px high, white, subtle shadow, small square icon buttons.
- Right generation sidebar should be `399px` visually in Figma, with a rounded white panel placed inside the workspace margin.
- Empty state copy: `让 image2 帮你完成你要的一切`.

Implementation notes:

- Modify `CanvasWorkspacePage.tsx`, `CanvasViewport.tsx`, `CanvasBottomToolbar.tsx`, and `CanvasGenerationSidebar.tsx`.
- Preserve all AI action behavior and selection context logic in `CanvasGenerationSidebar.tsx`.
- Keep `GenerationComposer` reused inside the sidebar, but style it to match the compact bottom composer shown in Figma.

### 4. Canvas Workspace / Conversation Style

Figma source: `402:12156`.

Target behavior:

- Existing generation record rendering must remain backed by `AiGenerationRecord`.
- Active generation/progress status must remain functional.
- Stop generation button must still work when available.
- Selected image/multi-selection context chips must still work.

Visual direction:

- User prompt bubble appears as a compact gray rounded block.
- Attached reference images appear as small `70 x 70` rounded thumbnails with numeric badges.
- Assistant/generation response area uses compact metadata:
  - model name
  - date/time
  - analysis text
  - in-progress placeholder/shimmer area
  - status row like `努力生成中...` and elapsed estimate
- Composer stays pinned at the bottom of the right sidebar.

Implementation notes:

- Focus on `CanvasGenerationSidebar.tsx` and `CanvasGenerationConversationList.tsx`.
- Map Figma placeholder text to real record/provider/status data.
- Do not hardcode `2026 , 06 , 12`, `54s / 2分钟`, or placeholder analysis text except as empty/mock states if no real data exists.
- Keep list scrollable and composer fixed at the bottom.

### 5. Inspiration Collection

Figma source: `402:7767`.

Target behavior:

- Existing filters remain:
  - AI/text search
  - image search mode
  - color filter
  - tag filter
  - time sort/range
  - zoom/tile width
- Existing detail panel behavior remains.
- Existing add-to-generation, download, delete, source open, tag edit, and folder move actions remain.
- Existing drag start/end behavior remains.
- Existing duplicate scan handling remains.

Visual direction:

- Page title `灵感采集` sits in a compact top bar.
- Top right tools:
  - color search button
  - tag filter button
  - time sort button
  - AI search / image search input area around `340 x 44`
- Masonry grid starts below the top bar and uses dense columns similar to Figma.
- Figma `402:7767` shows `250px` item width and six columns on a 1920px canvas. Translate this responsively using the current masonry system and zoom controls.
- Keep right detail panel behavior only when an asset is selected.

Implementation notes:

- Modify `InspirationLibraryPage.tsx`, `InspirationToolbar.tsx`, `InspirationMasonryGrid.tsx`, and related filter/search components.
- Preserve `useDeferredValue` search behavior and current async search request cancellation semantics.
- Keep passive wheel/touch listeners cleaned up.
- Do not replace the real masonry with static Figma tiles.

## Suggested Order of Work

1. Read Figma context/screenshots for the four target nodes.
2. Inspect current component structure and props.
3. Refresh `Sidebar` / `SidebarNavItem` first because all pages depend on it.
4. Refresh `NewProjectPage` and shared composer/model/recent project components.
5. Refresh `CanvasWorkspacePage`, `CanvasBottomToolbar`, and `CanvasGenerationSidebar`.
6. Refresh `CanvasGenerationConversationList`.
7. Refresh `InspirationLibraryPage` and toolbar/grid layout.
8. Run typecheck/lint/build.
9. Start local dev server and visually inspect the four pages.

## Verification Requirements

Run the narrowest checks during development, then finish with:

```bash
npm run typecheck
npm run lint
npm run build
```

For visual verification:

```bash
npm run dev
```

Open the local Vite URL and inspect:

- New project generation home.
- Canvas workspace before any conversation.
- Canvas workspace with at least one conversation/generation record if sample state is available.
- Inspiration collection with assets and with an asset selected.
- Sidebar expanded and collapsed.
- Narrower desktop widths to catch overflow.

If Tauri-specific behavior is touched, also verify with:

```bash
npm run tauri:dev
```

## Acceptance Criteria

- The four target screens visually match the selected Figma direction closely.
- Existing routes and core workflows still work.
- The app does not rely on temporary Figma MCP asset URLs.
- No important text overflows in sidebar rows, composer controls, recent project cards, toolbar buttons, or inspiration filters.
- Canvas tools, selection behavior, generation submit/stop, and selected-image context behavior are preserved.
- Inspiration filtering/search/sorting/detail/actions remain functional.
- No new unnecessary dependencies.
- `npm run typecheck`, `npm run lint`, and `npm run build` pass, or any remaining failure is clearly documented with the exact cause.

## Non-goals

- Do not rebuild the product from scratch.
- Do not create a marketing landing page.
- Do not replace real app data with static Figma mock data.
- Do not hardcode all positions from the Figma absolute layout.
- Do not change Tauri command contracts unless required by an existing bug.
- Do not implement `402:10050` as the inspiration source in this pass.

