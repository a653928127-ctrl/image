# Image2 Figma Icon and Canvas Toolbar Correction Codex Brief v37

## Objective

This is a corrective follow-up to `docs/image2-figma-ui-refresh-codex-brief-v36.md`.

The current optimized UI still misses important Figma details. Fix the remaining gaps:

1. Replace the current app icons with the icons from the Figma design.
2. Rework the borderless canvas top title/control area to match the Figma layers, not the current full-width top bar.
3. Rework the borderless canvas bottom toolbar to match the Figma layers, spacing, dimensions, icon shapes, active state, tooltip, and colors.
4. Apply the typography rule: Chinese copy uses `PingFang SC`; English, numbers, model names, and Latin UI text use `San Francisco Text`.

Do not treat this as a full rebuild. Preserve the current React + Tauri behavior and only correct the visual/component implementation.

## Required Context

Before editing React code:

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

Before implementing Figma-driven UI:

```text
~/.codex/skills/figma/SKILL.md
```

Follow the Figma flow:

1. Call `get_design_context` for the exact Figma nodes being implemented.
2. If the response is too large or unclear, call `get_metadata` for the smaller node.
3. Call `get_screenshot` for the same node before coding.
4. Use Figma layer dimensions, color values, icon vectors, and visual states as source material.
5. Translate into the existing project architecture instead of pasting generated absolute-position code.

## Figma Source

Figma file:

```text
https://www.figma.com/design/7sz4AC8EzbHUeG6CSkiwwy/123456?node-id=184-2
```

Primary frame sources from v36:

| Screen | Node |
| --- | --- |
| Canvas workspace, empty conversation | `402:11312` |
| Canvas workspace, conversation style | `402:12156` |
| New project generation home | `402:11528` |
| Inspiration collection | `402:7767` |

For this correction, focus first on the canvas nodes below.

### Canvas Top Title / Control Cluster

Use these nodes as the top title/control source:

| State | Node | Meaning |
| --- | --- | --- |
| Empty conversation canvas | `402:11406` | Compact project title cluster |
| Conversation canvas | `406:13877` | Compact project title cluster |

Observed Figma layer structure:

```text
402:11406 / 406:13877
Container, x=294, y=24, width=159, height=24
  Button, x=437, y=28, width=16, height=16
  Ellipse 2, x=294, y=25, width=22, height=22
  Button, x=301, y=32, width=8, height=8
  Text "夏季新品视觉", x=328, y=24, width=84, height=24
  Rectangle 19, x=424, y=31, width=1, height=10
```

Key style values from Figma:

```text
Project title text:
  font: PingFang SC Semibold
  size: 14
  color: #09090B
  line height: 24

Back circle:
  size: 22 x 22
  fill: #D9D9D9

Back arrow stroke:
  color: #09090B
  stroke width: 1

Edit icon stroke:
  color: #8E8E90
  stroke width: 1

Divider:
  size: 1 x 10
  fill: #D9D9D9
```

The current implementation shown in the user screenshot has an oversized full-width top bar. Remove that visual treatment from the canvas area. The canvas title controls should be a compact floating cluster near the top-left of the canvas workspace, matching Figma.

The `历史` and `已保存` controls should not sit inside a large bordered/filled full-width header. If they remain visible, style them as lightweight compact controls aligned according to the Figma canvas screen, using Figma icons/colors and no heavy rectangular header.

### Canvas Bottom Toolbar

Use these nodes as the bottom toolbar source:

| State | Node | Meaning |
| --- | --- | --- |
| Empty conversation canvas | `402:11316` | Bottom floating toolbar |
| Conversation canvas | `406:13889` | Bottom floating toolbar |
| Empty toolbar inner group | `402:11317` | Actual 353 x 48 toolbar group |
| Conversation toolbar inner group | `406:13890` | Actual 353 x 48 toolbar group |

Observed Figma layer structure:

```text
402:11316 / 406:13889
Container, x=724, y=835, width=353, height=74
  Group 16, x=724, y=861, width=353, height=48
    Rectangle 1, x=724, y=861, width=353, height=48
    ToolbarButton, width=32, height=32
    ToolbarButton, width=32, height=32
    ToolbarButton, width=32, height=32
    ToolbarButton, width=32, height=32
    ToolbarButton, width=32, height=32
    ToolbarButton, width=32, height=32
    Button - 展开形状菜单, width=14, height=32
    Button - 展开形状菜单, width=14, height=32
    Button - 展开形状菜单, width=14, height=32
    Button - 展开形状菜单, width=14, height=32
    Button - 展开形状菜单, width=14, height=32
    Button - 展开形状菜单, width=14, height=32
  功能介绍, x=771, y=835, width=72, height=29.4448
    Union
    Text "记号"
```

Key style values from Figma:

```text
Toolbar container:
  size: 353 x 48
  background: #FFFFFF
  radius: 12
  shadow: 0 3px 6px rgba(205, 205, 205, 0.6)
  no visible border unless Figma export reveals one on the exact node

Toolbar button:
  size: 32 x 32
  radius: 5
  default background: #FFFFFF
  hover background: #F0F0F0
  active background: #BCFE3D
  icon stroke: #1A1A1A
  icon stroke width: 1

Shape/menu dropdown segment:
  size: 14 x 32
  radius: 5
  background: #FFFFFF or #F0F0F0 on hover
  chevron stroke: #1A1A1A

Tooltip:
  size: 72 x 29.4448
  fill: #1E1E1E
  text: #FFFFFF
  font: Inter Regular in Figma, but apply app typography rules below
  text: "记号"
```

The current screenshot shows a bottom toolbar that is closer, but still not faithful enough. Rebuild the toolbar styling from these Figma nodes:

- The toolbar must be `48px` tall, not the current larger pill style.
- Buttons must be `32px`.
- Active select/tool fill must use `#BCFE3D`, not blue or zinc.
- Icons must match Figma vectors, not the current lucide approximation where Figma provides a distinct shape.
- Toolbar dropdown affordances must use the narrow `14px` segments from Figma.
- Tooltip/feature label should match the Figma black bubble when visible.

## Icon Replacement Requirement

The user explicitly requested that icons come from the Figma page, replacing the current version's icons.

For this pass, do not keep using lucide icons for visible UI where the Figma design provides an icon layer. Extract or recreate the Figma icons as project-owned React components.

### Required Icon Targets

Replace at least these visible icon areas:

- Sidebar:
  - Image2 logo/brand mark
  - Collapse/expand sidebar icon
  - Main navigation icons
  - Inspiration collection icon
  - Folder/category icons under inspiration
  - More actions icon
  - Trash icons
  - Account/settings icon
- Canvas top title cluster:
  - Back arrow
  - Edit project title icon
  - History icon if still shown
  - Saved/status icon if Figma uses one
- Canvas bottom toolbar:
  - Select cursor
  - Brush/pen
  - Text
  - Marker/pin
  - Shape tool
  - Shape dropdown chevrons
- Generation sidebar/composer icons visible in the canvas screen:
  - Attachment/image icon
  - Model/brain icon if present
  - Stop/generating icon
  - Submit arrow

### Recommended Implementation

Use one of these approaches:

1. Prefer inline React SVG components derived from Figma vector layers.
2. If a Figma icon is exported as SVG asset, save it under a stable project path such as:

```text
src/components/icons/figma/
```

3. Create an icon index/registry if it keeps imports clean:

```text
src/components/icons/figma/index.ts
```

4. Keep icon components small, static, and tree-shakable.
5. Do not add a new icon package.
6. Do not rely on temporary Figma MCP asset URLs at runtime.

When recreating icons manually from Figma vectors:

- Preserve viewBox, stroke width, stroke linecap, stroke linejoin, fill/stroke behavior, and dimensions.
- Use `currentColor` only when the icon needs to inherit Figma state colors.
- Otherwise hardcode only stable token-like colors required by Figma, such as `#1A1A1A`, `#09090B`, `#8E8E90`.
- Avoid decorative deviations from the Figma shapes.

## Typography Requirement

Apply this rule across the refreshed UI:

```text
Chinese copy: PingFang SC
English / Latin / numbers / model names: San Francisco Text
```

This applies to sidebar, canvas top/title area, bottom toolbar tooltip, generation sidebar, composer controls, model labels, status text, recent project cards, and inspiration collection controls.

Suggested implementation:

- Add or reuse typography utilities/classes instead of scattering arbitrary font-family strings everywhere.
- If adding CSS utilities, keep them in the existing global stylesheet used by the app.
- Suggested class names:

```css
.font-cjk {
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.font-latin {
  font-family: "San Francisco Text", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
```

For mixed Chinese + English strings:

- Prefer `PingFang SC` for mostly Chinese labels.
- Wrap standalone English/model names with `font-latin` where practical, for example model picker labels such as `GPT Image2 Medium`, `Nano Banana Pro`, `Midjourney`.
- Do not create brittle character-by-character splitting for ordinary labels.

## Code Entry Points

Primary files for this correction:

```text
src/components/canvas/CanvasWorkspacePage.tsx
src/components/canvas/CanvasProjectTitleEditor.tsx
src/components/canvas/CanvasBottomToolbar.tsx
src/components/canvas/CanvasShapeToolMenu.tsx
src/components/canvas/CanvasGenerationSidebar.tsx
src/components/canvas/CanvasGenerationConversationList.tsx
src/components/generation/GenerationComposer.tsx
src/components/app-shell/Sidebar.tsx
src/components/app-shell/SidebarNavItem.tsx
src/components/icons/
```

Check global CSS/Tailwind entry points for typography utilities:

```text
src/index.css
tailwind.config.ts
```

If `src/index.css` does not exist, inspect `src/main.tsx` to find the active stylesheet import before adding utilities.

## Canvas Top Area Acceptance Criteria

- No large full-width rectangular top header remains over the borderless canvas.
- Project title cluster matches Figma scale and position:
  - compact back circle
  - project title
  - thin divider
  - edit icon
- Project title rename behavior remains functional.
- Back navigation remains functional.
- History/autosave controls remain functional, but are visually lightweight and do not recreate the current oversized header.
- Chinese title uses `PingFang SC`.
- Icon strokes and fills match Figma.

## Canvas Bottom Toolbar Acceptance Criteria

- Toolbar is centered over the canvas lower area and matches the Figma compact floating toolbar.
- Container is `353 x 48` at the Figma baseline size, with responsive centering for actual app width.
- Buttons are `32 x 32`.
- Dropdown segments are narrow, around `14 x 32`.
- Active tool color is `#BCFE3D`.
- Default icon color is `#1A1A1A`.
- Hover state uses `#F0F0F0`.
- Tooltip matches Figma black bubble when visible.
- Existing tool behavior remains:
  - select
  - brush
  - text
  - marker
  - shape
  - shape menu
  - image/video action if currently available
- Keyboard/mouse/pointer event behavior does not regress.

## Icon Acceptance Criteria

- Visible icons in the corrected areas no longer look like the previous generic lucide version when Figma provides a different icon.
- Icons match Figma dimensions and stroke style.
- Icons are local project code/assets, not Figma temporary URLs.
- No new icon dependency is added.
- Tree-shaking remains reasonable: import icons directly from local files or a small local registry.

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

Visually inspect:

- Canvas empty conversation screen against Figma `402:11312`.
- Canvas conversation screen against Figma `402:12156`.
- The exact top title/control cluster against nodes `402:11406` and `406:13877`.
- The exact bottom toolbar against nodes `402:11316`, `406:13889`, `402:11317`, and `406:13890`.
- Sidebar icons in expanded and collapsed states.
- English model/provider labels use `San Francisco Text`.
- Chinese UI copy uses `PingFang SC`.

If Tauri shell behavior was touched, also run:

```bash
npm run tauri:dev
```

## Non-goals

- Do not redo the entire v36 UI refresh from scratch.
- Do not change backend/Tauri command contracts.
- Do not replace real app data with static Figma mock data.
- Do not keep the current full-width canvas top bar.
- Do not keep generic lucide icons where Figma has explicit icon layers for the same UI.
- Do not use temporary Figma MCP URLs in production code.

