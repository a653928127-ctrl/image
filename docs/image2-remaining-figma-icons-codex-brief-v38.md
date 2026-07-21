# Image2 Remaining Figma Icons Correction Codex Brief v38

## Objective

This is a targeted follow-up to:

```text
docs/image2-figma-ui-refresh-codex-brief-v36.md
docs/image2-figma-icon-canvas-toolbar-correction-codex-brief-v37.md
```

Some icons were replaced, but several visible icons still do not match the Figma design. Use this brief as the remaining icon punch list. Replace every marked icon with the matching Figma icon or Figma-derived local SVG/React component.

Do not use this pass to redesign layouts again. Preserve current behavior and fix the remaining icon mismatches.

## User-Provided Screenshot Evidence

The user marked the remaining mismatches in these screenshots:

```text
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-f2e8d6ec-c780-405c-8766-007606e0f69e.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-9ee0e140-9243-4719-8d03-6521df3edfe0.png
/var/folders/cr/7lkfdmzj3596pr4220t2tl_m0000gn/T/codex-clipboard-4ae8222b-9d15-4fb9-8681-74031938df22.png
```

Open these screenshots while implementing. The red arrows identify the icons that are still wrong or incomplete.

## Required Figma Source

Figma file:

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

Primary target frames:

| Product screen | Node |
| --- | --- |
| Canvas workspace, empty conversation | `402:11312` |
| Canvas workspace, conversation style | `402:12156` |
| New project generation home | `402:11528` |
| Inspiration collection | `402:7767` |

Before coding a replacement, call `get_design_context` and `get_screenshot` for the exact small node or nearest parent listed below. If `get_design_context` is too large, call `get_metadata` first and then drill down into the icon frame/vector.

## Remaining Icon Punch List

### 1. Sidebar Brand Logo

Problem shown in screenshots 1 and 2:

- The sidebar brand mark/text still looks wrong or incomplete.
- Red arrow points at the `image` logo in the sidebar.

Figma source candidates:

```text
406:14139  Group 49, sidebar logo group in new project frame
406:14140  Mask group, wordmark area
406:14148  Group 46, smile/brand mark
402:11678  Group 49, home heading brand group
402:11688  Group 46, home heading smile/brand mark
```

Implementation requirement:

- Create a reusable local brand component, for example `FigmaImage2Logo`.
- Use it in the sidebar and home heading where Figma uses the same brand identity.
- The sidebar logo should match Figma size and spacing, not the current approximated text/logo.
- Do not use plain text `Image2` as a substitute where Figma shows the stylized `image` wordmark.
- Do not use a temporary Figma URL at runtime.

Likely files:

```text
src/components/app-shell/Sidebar.tsx
src/components/generation/NewProjectPage.tsx
src/components/icons/figma/
```

### 2. Sidebar Bottom Account Row Right Icon

Problem shown in screenshots 1 and 2:

- Red arrow points at the small icon on the right side of `账号与设置`.
- It appears to still be generic or wrong.

Figma source:

```text
406:14044  Button, account/settings row
406:14045  Frame, left account icon
406:14056  Icon, right-side account/settings action icon
```

Implementation requirement:

- Replace the right-side icon with the Figma icon from `406:14056`.
- Also verify the left account icon from `406:14045` matches Figma.
- Keep the account/settings click behavior unchanged.
- Keep icon muted gray styling as in Figma.

Likely files:

```text
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
```

### 3. Home Heading Brand Mark

Problem shown in screenshot 2:

- Red arrow points to the green smile mark before `image 一站收藏 一键生成`.
- This area still does not fully match Figma.

Figma source:

```text
402:11676  Home heading container
402:11678  Group 49, brand group
402:11679  Mask group, wordmark
402:11687  Green accent square
402:11688  Group 46, green smile mark
```

Implementation requirement:

- Recreate the heading brand group from Figma.
- The smile mark should be green `#BCFE3D` in this context.
- The `image` wordmark should be the Figma wordmark, not plain text or sidebar-sized logo.
- Keep the existing heading text and generation workflow unchanged.

Likely files:

```text
src/components/generation/NewProjectPage.tsx
src/components/icons/figma/
```

### 4. Canvas Empty State Illustration

Problem shown in screenshot 1:

- Red arrow points at the empty-state lightbulb illustration in the generation sidebar.
- Current illustration is not matching the intended Figma asset.

Figma source:

```text
402:11365  CanvasGenerationSidebar
406:13753  Empty-state container
402:11367  Image 14 1, empty-state illustration
402:11368  Empty-state text
```

Implementation requirement:

- Replace the current empty-state illustration with the Figma illustration from `402:11367`.
- Store it as a stable local asset or React component.
- Do not use a temporary Figma MCP URL at runtime.
- Preserve empty-state text and composer behavior.

Likely files:

```text
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/icons/figma/
src/assets/ or public/
```

### 5. Canvas Composer Bottom-Left Icons

Problem shown in screenshot 1:

- Red arrow points at icons in the bottom-left of the canvas generation composer.
- The image/attachment icon and brain/model/thinking icon still do not match Figma.

Figma source:

```text
402:11374  Composer container in empty canvas sidebar
406:13961  Composer bottom controls container
402:11376  Button
402:11378  Icon
402:11388  Button
402:11390  Icon
```

Implementation requirement:

- Replace both composer icons with Figma-derived icons.
- Keep upload/attach and model/thinking behavior unchanged.
- Keep icon size around `18 x 18` as shown in Figma.
- Keep the controls aligned to the bottom-left of the composer.

Likely files:

```text
src/components/generation/GenerationComposer.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
```

### 6. Canvas Bottom Toolbar Icons

Problem shown in screenshot 1:

- Red arrows point at toolbar icons and tooltip.
- Some toolbar icons are still not Figma-derived.

Figma source:

```text
402:11316  Bottom floating toolbar
402:11317  Toolbar inner group
402:11325  ToolbarButton
402:11328  ToolbarButton
402:11335  ToolbarButton
402:11341  ToolbarButton
402:11349  ToolbarButton
402:11352  ToolbarButton
406:13754  Button - 展开形状菜单
406:13755  Button - 展开形状菜单
406:13756  Button - 展开形状菜单
406:13757  Button - 展开形状菜单
406:13758  Button - 展开形状菜单
406:13759  Button - 展开形状菜单
406:13760  功能介绍 tooltip
```

Implementation requirement:

- Replace every visible bottom toolbar icon with its Figma vector equivalent.
- Keep `#BCFE3D` active fill and `#1A1A1A` icon stroke.
- Keep dropdown chevrons as narrow Figma chevrons, not generic oversized chevrons.
- Tooltip text and bubble must match Figma visually.
- Do not leave a mixed toolbar where some icons are Figma and some remain lucide.

Likely files:

```text
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/components/canvas/canvas-tool-items.ts
src/components/icons/figma/
```

### 7. Inspiration Toolbar Filter Icons

Problem shown in screenshot 3:

- Red arrows point at the color/search, tag filter, time/sort, and search area icons.
- These are still generic or mismatched.

Figma source:

```text
402:7767  Inspiration collection frame
402:7883  Button - 颜色搜索
402:7884  Icon
402:7890  Button - 标签筛选
402:7891  Icon
402:7895  Button - 时间排序
402:7896  Icon
402:7951  Search input rectangle
402:7952  Search placeholder text
```

Implementation requirement:

- Replace the color search icon with Figma `402:7884`.
- Replace the tag filter icon with Figma `402:7891`.
- Replace the time/sort icon with Figma `402:7896`.
- Replace or restyle the search leading icon to match Figma if the exact icon is present in the search input subtree.
- Keep all existing filter/search/sort behavior unchanged.

Likely files:

```text
src/components/inspiration/InspirationToolbar.tsx
src/components/inspiration/InspirationSearchBox.tsx
src/components/inspiration/InspirationColorFilter.tsx
src/components/inspiration/InspirationTagFilter.tsx
src/components/inspiration/InspirationTimeSort.tsx
src/components/icons/figma/
```

## Icon Implementation Rules

- Figma icons must become local project-owned code/assets.
- Do not use temporary `https://www.figma.com/api/mcp/asset/...` URLs in final source.
- Do not add a new icon dependency.
- Prefer small React SVG components under:

```text
src/components/icons/figma/
```

- Export them from:

```text
src/components/icons/figma/index.ts
```

- Preserve Figma stroke width, linecap, linejoin, viewBox, dimensions, and fill/stroke behavior.
- Use `currentColor` only when the same SVG needs multiple states.
- Keep active/hover/default colors driven by parent button classes when practical.
- Remove any remaining `lucide-react` imports from files where the visible icon has been replaced and the lucide import is no longer used.

## Typography Reminder

Keep the v37 typography rule:

```text
Chinese copy: PingFang SC
English / Latin / numbers / model names: San Francisco Text
```

Do not regress typography while swapping icons.

## Verification Checklist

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

Manually inspect the three user-provided screenshot scenarios:

1. Canvas empty conversation:
   - sidebar logo
   - account row right icon
   - empty-state illustration
   - composer bottom-left icons
   - bottom toolbar icons and tooltip
2. New project generation home:
   - sidebar logo
   - home heading brand smile/wordmark
   - account row right icon
3. Inspiration collection:
   - color search icon
   - tag filter icon
   - time/sort icon
   - search input leading icon

Acceptance condition: no red-arrow-marked icon remains in the old/generic style.

## Non-goals

- Do not redo the v36/v37 layout work from scratch.
- Do not change product behavior or Tauri command contracts.
- Do not replace real data with static Figma screenshots.
- Do not keep a mixed icon set in the marked areas.

