# Image2 Shell, Logo, Sidebar Collapse, and Composer Model Adjustment Codex Brief v39

## Objective

This is a corrective follow-up after:

```text
docs/image2-figma-ui-refresh-codex-brief-v36.md
docs/image2-figma-icon-canvas-toolbar-correction-codex-brief-v37.md
docs/image2-remaining-figma-icons-codex-brief-v38.md
```

The current UI still differs from the Figma target and from the user's marked screenshot. Fix the following five issues:

1. Remove the extra top app/title bar. Move the red/yellow/green window controls into the sidebar as shown in Figma.
2. Correct the home hero logo color/style: green `#BCFE3D` background with black mark, matching Figma.
3. Fix the sidebar collapse/expand button interaction. The button must actually collapse and expand the sidebar.
4. In the composer, show the currently selected model name directly and include the Figma-style dropdown arrow.
5. Move the thinking/reasoning mode control from the right side of the composer to the left side, beside the image upload button.

Do not rewrite the app. Preserve existing React + Tauri behavior and fix only the shell/composer/logo/control issues listed here.

## User Screenshot Evidence

The user marked the current remaining issues in:

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-bc2fd787-bd70-4534-acbc-7ae949a380ee.png
```

Open this screenshot while implementing. The red handwritten numbers map to the sections below.

## Required Figma Source

Figma file:

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

Relevant frames/nodes:

| Purpose | Node |
| --- | --- |
| New project generation home | `402:11528` |
| Home heading logo group | `402:11676` |
| Home heading brand group | `402:11678` |
| Home heading smile mark | `402:11688` |
| Sidebar in generated home | `406:14038` |
| Sidebar top window controls/logo area | `406:14134` |
| Sidebar logo group | `406:14139` |
| Sidebar collapse button | `406:14135` |
| Generation composer | `406:14155` |

Before coding Figma-specific details, call `get_design_context` and `get_screenshot` for the exact node. If the node is too large, use `get_metadata` and drill into the smallest practical child node.

## Issue 1: Remove Extra Top App Bar and Move Window Controls

Current problem:

- Screenshot arrow `1` and the long top red line mark an unwanted top bar.
- The current UI shows a full-width top strip with red/yellow/green controls and `Image2` text at the very top of the app.
- This top bar should be removed entirely.
- The close/minimize/zoom dots should appear inside the sidebar top-left area, matching Figma.

Required behavior:

- Remove the extra global top title bar / fake macOS chrome from the app content.
- The main app content should start directly with the left sidebar and page content, not below a top title strip.
- Sidebar should contain the red/yellow/green dots at its top-left, as shown in the Figma/sidebar design and the user's screenshot.
- Do not duplicate window controls in both places.
- If these controls are purely decorative inside the web UI, keep them decorative and non-interactive unless current Tauri window controls already exist.
- If current controls are wired to Tauri window commands, preserve the command behavior but move the visual controls into the sidebar.

Likely files to inspect:

```text
src/main.tsx
src/App.tsx
src/components/app-shell/AppShell.tsx
src/components/app-shell/Sidebar.tsx
src-tauri/tauri.conf.json
```

Implementation hints:

- Search for text/classes related to `Image2`, `titlebar`, `window`, `traffic`, `red`, `yellow`, `green`, `data-tauri-drag-region`, or top-level fixed/header wrappers.
- If a custom titlebar component exists, remove it from the rendered app shell or hide it only when this product UI is active.
- Ensure the app still has a draggable region if required by Tauri. The draggable area can be a safe background area or sidebar top area, but do not reintroduce the visible full-width bar.

Acceptance:

- No full-width top strip remains.
- No `Image2` text appears in a top chrome/titlebar.
- Red/yellow/green dots are visible only in the sidebar top-left area.
- Layout height is reclaimed; the page should not keep top padding reserved for the removed bar.

## Issue 2: Correct Green Logo Mark

Current problem:

- Screenshot marker `2` points at the home heading logo.
- The logo color does not match Figma.
- The Figma target should be a green `#BCFE3D` circular/smile mark with black mark details.

Figma source:

```text
402:11676  Home heading container
402:11678  Group 49
402:11687  Green accent square
402:11688  Group 46, smile mark
```

Required behavior:

- The home heading logo mark must use `#BCFE3D` as the background/accent color.
- The mark/details inside should be black.
- The adjacent `image` wordmark must match the Figma wordmark, not a generic text approximation.
- Use the same local Figma-derived icon/logo components from v38 where possible.
- Do not use temporary Figma URLs.

Likely files:

```text
src/components/generation/NewProjectPage.tsx
src/components/icons/figma/
```

Acceptance:

- Home heading mark visually matches Figma: green background, black mark.
- Sidebar can still use its own Figma sidebar logo styling if different, but the heading logo must match the green Figma version.

## Issue 3: Fix Sidebar Collapse / Expand Button

Current problem:

- Screenshot marker `3` points at the sidebar collapse/expand button.
- The collapse/expand function does not work after the UI changes.

Figma source:

```text
406:14135  Button - 收起侧边栏
```

Required behavior:

- Clicking the sidebar control must collapse the sidebar.
- In collapsed state, a usable expand control must remain visible and clickable.
- Clicking the expand control must restore the expanded sidebar.
- The active route, folder expansion state, counts, and drag/drop behavior should not reset unexpectedly.
- The collapsed width must not break page layout or hide the expand affordance.
- The icon should match Figma, but functionality is the priority here.

Likely files:

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/app-shell/AppShell.tsx
```

Implementation hints:

- Check whether the clickable button is covered by another element after the visual refactor.
- Check `pointer-events`, `z-index`, absolute positioning, and collapsed width.
- Keep the collapsed/expanded state in one owner; avoid separate conflicting state in parent/child components.
- Use a real `<button>` with `aria-label` and `aria-expanded`.

Acceptance:

- Expanded sidebar -> click button -> collapsed sidebar.
- Collapsed sidebar -> click visible expand button -> expanded sidebar.
- Works on new project, canvas, and inspiration pages.

## Issue 4: Composer Model Selector Must Show Selected Model Name and Arrow

Current problem:

- Screenshot marker `4` points at the model area in the composer.
- The composer does not show the selected model name in the Figma-like position/style.
- It needs a dropdown arrow like Figma.

Required behavior:

- The composer must directly display the selected model/provider name, for example:

```text
GPT Image2 Medium
Nano Banana Pro
```

- Display a dropdown chevron/arrow beside the model name.
- Clicking the model name/arrow should open the existing model picker.
- The visible label must reflect the actual selected provider/model, not placeholder text or a static label.
- The label should use `San Francisco Text`.
- The dropdown arrow should be a Figma-derived icon or the local Figma chevron from v37/v38.

Likely Figma source:

```text
402:11398  Button, model selector in canvas composer
402:11400  Vector, dropdown arrow
402:11401  Text, model selector label
406:14155  GenerationComposer in home page
```

Likely files:

```text
src/components/generation/GenerationComposer.tsx
src/components/generation/ModelPicker.tsx
src/components/generation/ModelQuickSelect.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
```

Acceptance:

- Home composer and canvas composer both show the selected model name if a model/provider is selected.
- Label updates when the selected model changes.
- Dropdown arrow is visible and aligned.
- Existing model picker behavior remains functional.

## Issue 5: Move Thinking Mode Control to the Left Beside Upload Image

Current problem:

- The thinking/reasoning mode icon is currently on the right side of the composer.
- The user wants it moved to the left side, next to the image upload button.

Required behavior:

- Composer left control cluster order should be:

```text
[upload/image] [thinking/reasoning mode] ...remaining left-side controls if any
```

- The thinking mode control should not remain on the right side.
- Right side should be reserved for model selector/dropdown and submit button, matching Figma.
- Preserve the existing thinking mode behavior/state.
- Preserve keyboard submit and stop-generation behavior.

Likely Figma source:

```text
402:11374  Canvas composer container
406:13961  Composer bottom controls
402:11388  Button/Icon, left composer icon
402:11376  Button/Icon, second left composer icon
```

Likely files:

```text
src/components/generation/GenerationComposer.tsx
src/components/generation/ComposerToolPanel.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
```

Acceptance:

- Thinking mode icon/control appears immediately beside upload/image icon.
- It no longer appears in the right-side action cluster.
- Model selector remains on the right with selected model name and arrow.
- Submit button remains at the far right.

## Typography Reminder

Continue to enforce:

```text
Chinese copy: PingFang SC
English / Latin / numbers / model names: San Francisco Text
```

Apply especially to:

- Sidebar labels
- Home heading
- Composer placeholder
- Selected model names
- Recent project metadata

## Verification

Run:

```bash
npm run typecheck
npm run lint
npm run build
```

Then run:

```bash
npm run dev
```

Visually inspect the screenshot scenario:

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-bc2fd787-bd70-4534-acbc-7ae949a380ee.png
```

Manual checks:

- Top full-width bar is gone.
- Red/yellow/green controls are inside the sidebar only.
- Home heading logo is green background with black mark.
- Sidebar collapse and expand both work.
- Composer model selector shows selected model name and dropdown arrow.
- Thinking mode control sits beside upload/image on the left.
- Existing composer submit, model picker, and project creation still work.

If Tauri window controls or drag region are touched, also run:

```bash
npm run tauri:dev
```

## Non-goals

- Do not redo the whole v36/v37/v38 UI.
- Do not change Tauri command contracts.
- Do not replace real project data with static mock data.
- Do not introduce a new icon package.
- Do not leave duplicate window controls in both the top bar and sidebar.

