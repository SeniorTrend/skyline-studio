# Skyline Studio roadmap

## Before v0.10

**Current local version is v0.9.0.** The next editor milestone is v0.9.1. The planned sequence runs through v0.9.5 in both Classic and Ribbon. The four editor tabs stay in place until [v0.10.0 introduces Massing and Crown](#proposed-building-editor-milestones).

| Milestone | Status | What changes |
| --- | --- | --- |
| [v0.8.x](#v08x--foundations-massing-and-drafting) | Complete locally | Architecture, shared editing commands, interface scaling, split-screen layout and diagnostics |
| [v0.9.0](#v090--zones-and-hierarchy) | Complete locally | Zones tab and a hierarchy pane attached to the Building Editor |
| [v0.9.1](#v091--drag-settings-and-cancellation) | Next | Shared TypeScript drag handling, drag preferences, previews and cancellation |
| [v0.9.2](#v092--move-resize-and-dock-windows) | Planned | Move, resize and dock windows. Move the hierarchy within the editor. |
| [v0.9.3](#v093--reorder-floor-zones-and-add-a-zone-context-menu) | Planned | Reorder individual zones in either list and open a row menu to edit, move or remove a zone |
| [v0.9.4](#v094--reorder-savefiles) | Planned | Reorder savefiles while preserving each file’s history |
| [v0.9.5](#v095--organize-the-outliner) | Planned | Choose manual Outliner order within a layer without moving buildings on the canvas |

**Engineering runs in parallel.** [P0 maintenance and verification](docs/workstreams.md#priorities) continue throughout. [P1 TypeScript and data work](#p1-engineering-work) next covers the building store, commands, history and persistence. Each drag feature gets its [matching TypeScript types and checks](docs/workstreams.md#typed-drag-and-drop) as it ships.

### Proposals under discussion

These ideas build on the [unscheduled backlog](#editor-and-workspace-backlog--unscheduled). The version numbers below are suggestions only. None is required to reach v0.10.

| Suggested timing | Open proposal |
| --- | --- |
| Before v0.9.2 | Decide whether the Zone Hierarchy should also dock, float and stay open independently when the Building Editor closes. |
| v0.9.6 | Add [zone cut, copy, paste, duplicate and delete](#shared-list-interactions) to the hierarchy and Zones tab. Remove Zone is already available in zone details. |
| v0.9.7 | Show [recent actions](#history-and-layers) from Undo and Redo. Consider a short hover delay alongside an explicit dropdown button. |
| v0.9.8 | Offer an independent, dockable History window for jumping between revisions on the same timeline. |
| v0.9.9 | Reserve a stabilization pass for integration, accessibility and performance across both interfaces. |

Tick the detailed checklists only after implementation and local verification. See the [changelog](CHANGELOG.md) for releases and the [development plan](docs/workstreams.md) for all eight workstreams.

## v0.8.x — Foundations, massing and drafting

### Classic toolbar

- [x] Allow horizontal scrolling in the Classic toolbar so General Settings stays reachable on narrow screens without scrolling the entire page.

### Architecture first

- [x] Establish dependency checks and connect Ribbon directly to shared commands.
- [x] Verify an existing skyline renders independently of the editor.
- [x] Complete the local [architecture checks](docs/architecture-plan.md) across Classic and Ribbon.
- [x] Confirm the hosted CI run for the architecture branch on [PR #4](https://github.com/SeniorTrend/skyline-studio/pull/4).

### First workstream cycle

- [x] Record [decision ownership, control-flow measurements and design guidelines](docs/feature-boundaries.md).
- [x] Check all source JavaScript and TypeScript in strict mode and protect the native browser module graph.
- [x] Separate General, Structure and Facade contracts, tab dependencies and authored sections while retaining v1 saves.
- [x] Draft the [v2 document layout](docs/document-v2.md) and benchmark compression and repeated zone fields.
- [x] Share typography roles across Classic and Ribbon and verify the editor on narrow screens.

### v0.8.3 — Shared selection and edit commands

- [x] Review the foundation and verify the three existing tabs in Classic and Ribbon.
- [x] Keep a valid zone selected across tab changes, reordering, undo and redo. Clear stale keys before refreshing the editor.
- [x] Route building edits through shared lock checks and history recording. Keep each canvas drag in a single undo step.

### v0.8.4 — Typography and independent interface scale

- [x] Share larger text and font weights across Classic and Ribbon and enlarge canvas annotations.
- [x] Add a persistent Interface Scale under General Settings → Appearance and keep camera zoom independent.
- [x] Leave Ctrl and Command zoom shortcuts to the browser. Verify scale changes and reload in both interfaces.

### v0.8.5 — P0 split-screen sizing

- [x] Reproduce the 14 December Safari comparison in WebKit. At 720 CSS px, default interface scale and 1× camera zoom, the Home band overflowed by 88 px in v0.8.2 and 228 px in v0.8.4.
- [x] Fit all Home commands, the Help label and the default tips at 720 px and 100% in WebKit and Chromium. Keep the band scrollable at larger scales and on phones.
- [x] Keep editor text readable and position and bulkhead measurements visible while changing Interface Scale independently of camera zoom.

### v0.8.6 — Floating diagnostics window

- [x] Add an optional, movable diagnostics window in Classic and Ribbon. Show total and visible building counts, zone and floor counts, and the number of buildings drawn in the last frame.
- [x] Show the browser viewport and drawing canvas dimensions in CSS pixels, canvas bitmap dimensions in device pixels, visible world dimensions in metres, camera zoom, interface scale and device pixel ratio.
- [x] Include FPS and average render time. Reuse existing telemetry and stop diagnostics-only sampling when the window closes.

## v0.9.x — Windows and list controls

### v0.9.0 — Zones and hierarchy

- [x] Move floor zone controls into Zones and keep the bulkhead and Taper Sets in Structure.
- [x] Share a roof-to-base list between the Zones tab and an optional companion pane. Remember visibility and placement across both interfaces.
- [x] Separate the authored Zones section for the document benchmark while preserving v1 saves.

### P1 engineering work

This work follows the [engineering priorities](docs/workstreams.md#priorities) independently of UI release numbers.

- [x] Use the same native JavaScript modules in the development server and Pages package. Verify the packaged imports and compare seeded generation and camera results with Node.
- [x] Port constants, math and camera to TypeScript. Derive zone and generator options from the runtime lists.
- [x] Move zone normalization and edit rules into TypeScript. Share height fitting across loading, creation and editing, including exact fits at 1,000 m.
- [x] Split and rejoin the four authored building sections in memory. Preserve v1 field order, independent snapshots and inactive mechanical settings.
- [x] Verify the [standalone viewer](docs/workstreams.md#reuse-goal) can read and draw a save on a blank canvas without loading Studio, editing commands or history.
- [x] Query a building by key and physical floor such as `63/F` in a [headless CLI](README.md#use-skyline-without-the-editor). Use resolved data for zone, elevation and floor edges.
- [x] Add occupied and mechanical zones through the same [typed command](src/app/zoneCommands.ts) in Studio and headless apps. Support a terminal command that emits a new v1 save.
- [x] Make [history](src/app/zoneSession.ts) optional. Verify one undo step per successful addition, no history change on rejection, redo and return to a saved revision key without browser storage.
- [x] Port the remaining [building schema](src/buildingSchema.ts), [defaults](src/buildingDefaults.ts) and [inheritance](src/buildingInheritance.ts) to TypeScript, including General, Structure, Facade and the zone hierarchy.
- [x] Port [geometry](src/buildingGeometry.ts), silhouette outlines, [generation](src/skylineGenerator.ts), naming and presets. Compare resolved profiles and seeded skylines with the pre-port results in Node and the static package.
- [ ] Port the building store and remaining commands. Check locks, selection and undo boundaries.
- [ ] Port history and persistence. Preserve per-save history, autosave and v1 round trips.
- [ ] Continue through rendering, interaction and UI controllers. Keep the [four reuse cases](docs/workstreams.md#reuse-goal) independent.
- [ ] Test bounded archive reading and writing against the [document v2 draft](docs/document-v2.md). Keep the live defaults and rollout decision separate.

### Drag and drop roadmap

Start with the existing window handles, then reuse the gesture controls for single-row moves. Follow the [source and destination rules](docs/workstreams.md#typed-drag-and-drop) in both Classic and Ribbon.

#### v0.9.1 — Drag settings and cancellation

Add one **Drag from** setting under **General Settings → Editor and windows**. Offer two mutually exclusive choices for movable window headers and reorderable rows as each ships.

| Choice | Where a drag can start |
| --- | --- |
| **Handle only** (proposed default) | Use the visible grip. A swipe elsewhere on a list scrolls it. |
| **Anywhere except controls** | Use the grip, title, row label or empty space in the row or header. A click or tap on the row still selects it. |

- [ ] Define drag sources, compatible targets and their commands together in TypeScript. Add each new pairing with its milestone. Keep the preview under the pointer and commit only the destination shown at release.
- [ ] Remember the choice on this device across Classic and Ribbon. Leave canvas gestures, resize handles and drop permissions unchanged.
- [ ] In both modes, exclude action buttons, tabs, checkboxes, fields, sliders, links, editable text and scrollbars. Clicking a lock icon or opening a context menu must never start a drag.
- [ ] Separate pointer handling and window layout from skyline commands. Share pointer capture and cleanup across the Outliner, Building Editor and Diagnostics. Keep canvas gestures independent.
- [ ] Distinguish a press, a drag preview and a committed drop. Require a small movement before dragging and suppress the click that follows a drag. For touch outside the grip in the wider mode, test hold-then-drag so an immediate swipe still scrolls.
- [ ] Commit once on valid release. Restore the starting state on Escape, pointer cancellation, unexpected capture loss, blur or an invalid drop. Cancel pending work when the source closes or the savefile changes. Ignore extra pointers.
- [ ] Verify both modes after reload and when switching interfaces. Cancelling a move or resize leaves the saved layout intact. Escape during a drag keeps the window open and the building selected.

#### v0.9.2 — Move, resize and dock windows

- [ ] Drag the Outliner or Building Editor by its header to float it. Preview the available dock before release, on the left for the Outliner and right for the editor. Keep Dock and Float buttons.
- [ ] Drag the hierarchy header to either side **inside the editor**. Keep the Left and Right buttons and stack the hierarchy above the controls when space is tight. Diagnostics stays free-floating.
- [ ] Keep headers and resize handles reachable after resizing, changing Interface Scale or reopening. Preserve mobile bottom sheets and the layout reset command. Save layout preferences independently of document history.

#### v0.9.3 — Reorder floor zones and add a zone context menu

- [ ] Offer Edit Zone, Move Higher, Move Lower and Remove Zone on the same row in Zones and the hierarchy. Reuse the shared context menu with right-click, keyboard and a visible Actions button for touch. Keep the canvas building menu intact.
- [ ] Target the clicked zone by building and zone key, even when another row is selected. Recheck locks, lobby protection and stack boundaries through the same commands as the editor buttons and dragging.
- [ ] Use the same row handles and insertion line in the Zones tab and the companion hierarchy. Auto-scroll near list edges only during a drag. Keep the Higher and Lower buttons available.
- [ ] Resolve the destination by zone key in roof-to-base order. Translate it once to the bottom-to-top model and call the existing zone move command. Reject locked buildings, moving the lobby and dropping below it.
- [ ] Keep the selected zone highlighted by key. Moving a zone across several rows updates floor ranges and geometry in one undoable edit. Cancelled, stale or unchanged drops create no history entry.

#### v0.9.4 — Reorder savefiles

- [ ] Reuse the row controls in Classic Files and Ribbon File. Move one savefile at a time through the existing `reorderSave` command, with the same result as the arrow buttons.
- [ ] Preserve checked rows, the active and default savefile, and each file’s undo history. Verify order after reload. Keep desktop file imports in the separate Files backlog.

#### v0.9.5 — Organize the Outliner

- [ ] Keep sorting by horizontal position as the default. Offer **Manual order** within a layer in both tree and divided views. Disable reordering during a search and explain why.
- [ ] Remember manual order by savefile and building key in local UI preferences. Leave building coordinates, layer membership, drawing order, hit testing and exported documents unchanged.
- [ ] Provide keyboard-accessible move actions and a return to position sorting. Check adding, deleting, changing layers and switching savefiles for stale rows.

**Checks for each increment** — Test gesture transitions and drop calculations in Node. Check persistence and undo at the command boundary. In both interfaces, verify mouse and touch input, a keyboard alternative, visible focus and an announced result. Include a phone, a 720 px split window and a desktop at enlarged Interface Scale. Dragging a window or row across the canvas must never start panning, zooming or editing a building.

## Building Editor and drafting

### Proposed Building Editor milestones

Keep the four current tabs through the [v0.9 drag and drop work](#drag-and-drop-roadmap). The following targets illustrate the sequence for new editor features. Add further releases as needed. Keep skyline editing as the default in Classic and Ribbon.

| Target | Work | Functional tabs |
| --- | --- | --- |
| v0.9.0 | Complete locally. Zones and optional left or right zone hierarchy | General, Zones, Structure, Facade |
| v0.10.0 | Extract Massing and Crown. Retire the temporary Structure pane once its controls have moved | General, Zones, Massing, Crown, Facade |
| v0.11.0 | Prototype optional building-only editing with the shared editor | Same five tabs |
| v0.12.0 | Introduce Structure for structural systems | Six tabs |
| v0.13.0 | Expand Facade with glazing and detailing | Six tabs |
| v0.14.0 | Add Program for zone uses and review v2 release readiness | Seven tabs |
| v0.15.0 or later | Add Lighting when building-specific controls warrant a dedicated tab | Eight tabs |

### Building Editor and zone hierarchy

- [x] Show one summary row per zone from roof to base, with details for the selected zone in the active tab. Keep that zone selected when switching tabs or views.
- [x] Offer a collapsible hierarchy on the **left or right of the editor** in both views. Reuse the Zones rows and keep zone selection available in Zones when the hierarchy is hidden.
- [ ] Give each tab its own controller and authored data section. Keep zone order and keys in Zones and reference those keys for per-zone settings elsewhere.
- [ ] Move footprints, setbacks and taper sets to Massing and bulkhead controls to Crown. Reserve Structure for framing.

### Optional building-only editing

- [ ] Offer a view with just the selected building and its editor, including the hierarchy if enabled. Omit the surrounding skyline, outliner and generation controls.
- [ ] Allow the single-building view to run without mounting the skyline canvas or its interaction controller. Reuse building geometry, rendering and editing commands.
- [ ] Edit the same building in the open document. Keep locks, autosave and undo history consistent across views. Give the building view its own pan and zoom so returning restores the skyline framing and selection.

### Zone profiles and inheritance

- [x] Set each zone’s width and horizontal offset independently.
- [x] Taper the left and right edges independently from −25° to +45° with pinch and bearing checks.
- [x] Reuse Taper Sets in Angle or Fit Top Width mode and join adjacent profiles with Follow Below.
- [x] Choose floor settings, setback and taper inheritance independently when adding zones.
- [x] Repeat site-relative offsets across alternating tiers with optional inherited overhangs.
- [x] Continue the solved slopes below a newly added mechanical zone when taper inheritance is enabled. [Examples and settings](README.md#repeat-a-tower-profile)

### Crowns and open space

- [x] Draw triangular bulkheads and integrated 30°/30° equilateral crowns.
- [ ] Add optional roof parapets.
- [ ] Add crown fins.
- [ ] Add illuminated crown caps.
- [ ] Add structural spires.
- [ ] Carve open-air sky gardens from zones and respect the openings in drawing, hit testing and export.

### Corner profiles

KPF’s Ping An Finance Center diagram (Figure 2.4, p. 16) illustrates six steps. In elevation, existing profiles cover the tapered top, straight body and widened base (1–3). Several tapered tiers can approximate the dome (4).

- [ ] **5a.** Recess a corner with a notch while preserving the overall tower width.
- [ ] **5b.** Round a corner and distinguish its face from the main facade in elevation.
- [ ] **6.** Interpolate corner widths by elevation between the ends of a zone run, independently of whole-zone setbacks and taper.
- [ ] Verify corner continuity through mechanical floors on canvas and in SVG and PNG exports.

### Drafting and visual export

- [x] Export individual buildings at 1:1 in PNG and SVG.
- [x] Export a skyline map at 1:1 in PNG.
- [x] Measure distances with the Tape Measure (`M`).
- [x] Trace a reference image underlay.

## Editor and workspace backlog — Unscheduled

### Building editor

- [ ] Add **Add Building** to the Ribbon’s Building tab.
- [ ] Evaluate multiple building tabs with independent selections and shared document history.
- [ ] Explore live links to the zone below with explicit overrides for individual properties.

### Shared list interactions

Single-row moves are scheduled in the [v0.9 drag and drop roadmap](#drag-and-drop-roadmap). Group operations and transfers between lists remain unscheduled.

- [x] Support internal building cut, copy and paste.
- [x] Select multiple savefiles for batch operations.
- [ ] Support range and individual multi-selection for buildings and zones. Distinguish focus, primary selection and additional selections.
- [ ] Share cut, copy, paste, duplicate and delete across compatible lists through context menus and keyboard commands.
- [ ] Extend the internal clipboard to compatible destinations across editors and savefiles. Respect locks and lobby protection.
- [ ] Repeat the last compatible action or duplicate a group in one undoable operation.
- [ ] Evaluate linked repeating modules alongside independent copies.

### Files and workspaces

- [ ] Place Import at the top of Files and preview what will change.
- [ ] Accept JSON, XML and ZIP imports dropped from the desktop.
- [ ] Investigate dragging exports out to the desktop where supported.
- [ ] Add explicit v2 format headers while keeping earlier files readable.
- [ ] Implement bounded v2 archive reading and writing, including a full document round trip and malformed archive tests.
- [ ] Keep v1 JSON available alongside v2 `.skyline` in Save As. Warn before exporting unsupported features to v1. Keep v1 as the default during refactoring and defer the v2 rollout until tab ownership and compatibility tests are stable.
- [ ] Separate native document downloads, workspace backups and image exports in both interfaces.
- [ ] Make workspace merge and conflict handling explicit in the import flow.
- [ ] Offer whole-workspace replacement with a warning and backup.
- [ ] Evaluate switching between multiple independent workspaces.

### History and layers

- [x] Persist undo and redo history per savefile in IndexedDB.
- [ ] Add an Undo drop-down for reversing several actions at once.
- [ ] Add a History panel for jumping between editing states.
- [ ] Show alternative edit branches in a graph and preserve earlier branches when editing a past state.
- [ ] Protect named checkpoints during history compaction.
- [x] Draw the background before the foreground and select the frontmost hit first.
- [ ] Support more than two named layers with reordering, grouping, visibility and locking. Keep drawing order separate from physical depth.

### General Settings expansion — Proposed

Keep preferences shared across Classic and Ribbon. Separate browser preferences from document content and avoid changing existing buildings when a default changes.

- [ ] **Navigation and reset** — Group settings by task, add search as the list grows, and let users reset a single group without clearing other preferences.
- [ ] **Canvas and input** — Group backdrop and orientation with proposed grid visibility, snapping and wheel sensitivity controls. Keep camera zoom with the active save.
- [ ] **Editor and windows** — Group panel layout, zone hierarchy placement and the [Drag from setting](#v091--drag-settings-and-cancellation). Evaluate a preferred editing view with the building-only prototype in v0.11.0.
- [ ] **Building defaults** — Extend Zone Defaults with Massing, Crown and Facade defaults when their controls exist.
- [ ] **Files and history** — Group autosave and history preferences. Offer a preferred Save As format when v2 is ready. Keep destructive actions separate from preference resets.

### Interface review

- [ ] Audit WCAG AA and AAA contrast across light, dark and high-contrast themes.
- [ ] Review Classic and Ribbon parity, accessibility and usability before promoting Ribbon beyond experimental status.

## v0.12.0 — Structural systems and framing

- [ ] Allow building defaults and per-zone overrides for the primary structural system.
- [ ] Support moment frames and perimeter columns.
- [ ] Support megacolumns and outriggers.
- [ ] Distinguish exposed external diagrids from internal bracing behind glazing.

## v0.13.0 — Facades and window-to-wall ratio

- [ ] Control glazing proportions through a building default and per-zone window-to-wall ratio.
- [ ] Adjust spandrel depth and opacity.
- [ ] Adjust vertical mullion and fin spacing, width and projection.
- [ ] Configure horizontal transoms and slab edges.
- [ ] Support ribbon windows and punched openings.
- [ ] Profile high-density panning and evaluate zoom-aware detail or per-building bitmap caching if needed.

## v0.14.0 — Building uses and mixed-use lighting

- [ ] Assign office, residential, hotel, retail or podium, observation and mechanical uses per zone.
- [ ] Vary interior lighting by use, floor and window bay, clipped to structural frames and glazing openings.

## v0.15.0 — Day, night and solar orientation

- [x] Orient the east–west skyline facing north or south.
- [ ] Animate a 24-hour sun arc and sky from dawn through golden hour, dusk and night.
- [ ] Cast directional facade, frame, mullion and ground shadows.
- [ ] Coordinate interior lights and aviation beacons with nightfall.

## v0.16.0 — Landscapes and urban context

- [ ] Add waterfronts and harbour reflections.
- [ ] Add distant hills and mountain silhouettes.
- [ ] Add bridges and podium groundscapes below 0 m.
- [ ] Adjust atmospheric haze across layers for daylight, dusk and night.

## v0.17.0 — External simulation integration

- [ ] Prototype exporting buildings, zones, frames, uses and complete skylines to a separate simulation or game. Keep simulation logic outside the editor.

## v1.0+ — Seasonal and festive lighting

- [ ] Configure seasonal crown, roof and spire themes.
- [ ] Add static and animated holiday facade patterns with reduced-motion support.
- [ ] Add street-level festive accents.
