# Skyline Studio — Staggered Release & Feature Plan (`v0.7.7` → `v0.8.0+`)

> **Updated:** 2026-12-11  
> **Status:** Grouped & staggered release plan (not yet implemented)  
> **Local Dev Port:** Always keep the live local server on `http://localhost:4173` (use alternate ports only for isolated integration/regression testing).

---

## `v0.7.7` — Workspace Layout, Savefiles & UI Clarity *(Groups 1 & 2)*
- **Resizable Dock & Float Panels:** Resizable docked and floating panels within reasonable min/max limits (persisted).
- **#1–#3 Savefile Selection, Batch Ops & Manual Sorting:** Multi-select checkboxes, mass delete, selective export, and manual reordering of savefiles.
- **#4–#6 Separated Import / Export & Export Submenu:** Clear `Save` / `Save As` vs. separated `Import` (with clear diagnostics for **invalid**, **truncated**, or **unrecognized** standards) and `Export ▸` submenu (`JSON`, `XML`, `Export to ZIP`, `Export Selected to ZIP`).
- **#7 Non-Blocking Delete Warning (User-Edited Buildings):** Non-modal deletion confirmation dialog that does not block/dim the whole screen.
- **#8 Classic Sidebar Tab Order:** `Files` → `Buildings` → `Generate`.
- **#9 About & Help Placement:** Add `About` and `Help` in the `File` tab/backstage and underneath `General Settings`.
- **#10 & #13 `Reroll Name` Consistency & Custom-Rename Warning:** Standardize label to `Reroll Name` in Building Editor; highlight `Reroll Name` in red when user manually renamed the building.
- **#11 Ribbon `Home → Panels → Mode` Fix:** Wire `Mode` to accurately reflect and control per-window Dock/Float state.
- **#12 & #14 Ribbon `Building` Tab Clarity:** Split `Zones & Actions` into `Floor Zones` (`+ Occupied`, `+ Mechanical`) and `Building Actions` (`Duplicate Building`, `Delete Building`).
- **Unsaved-Changes Guard & Storage Health:** Subtle `Saved` / `Unsaved` status, `beforeunload` guard when autosave is off, and storage quota warning.

---

## `v0.7.8` — Modular Timeline & Semi-Persistent Undo / Redo *(Group 5)*
- **#33 Modular Timeline Engine:** Pure-JS history module decoupled from DOM/Canvas.
- **#34 DAG-Ready Node Graph (Linear UX First):** `Map<id, HistoryNode>` + `headId`, reversible per-building deltas, periodic keyframes, and `beginTransaction` / `commitTransaction` coalescing for drags/sliders; callers use only `record`, `undo`, `redo`, `jumpTo(id)`.
- **#35 Semi-Persistent History (IndexedDB) + Settings-Only Clear:** Per-savefile persistent history in IndexedDB (survives reload/switch), safe checkpoint compaction/truncation, and explicit `Clear History` only inside General Settings.
- **Timeline UI:** Undo/Redo controls in Topbar & Ribbon Quick Access Toolbar + optional inspectable history list.

---

## `v0.7.9` — Keybindings, Command Palette & Layer/Building Controls
- **Centralized Keybinding System:** Unified keyboard registry covering Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`/`Y`), Cut/Copy/Paste (`Ctrl/Cmd+X/C/V`), Delete, Reset View (`0`), Arrow-key nudging (`Shift` for `10 m`), `Tab` building cycling, `?` Shortcuts Cheatsheet, and `Ctrl/Cmd+K` Command Palette.
- **Per-Building & Per-Layer Visibility (`👁`) and Lock (`🔒`) Toggles:** Hide layers/buildings while editing and lock finished landmarks against accidental edits/deletes.

---

## `v0.7.10` — UI Standardization, Lucide Icon Unification & Accessibility Compliance (WCAG 2.2 AA / WAI-ARIA APG)
- **UI Alignment & Layout Polish:** Fix alignment inconsistencies across Ribbon textboxes/numeric inputs and panels, and eliminate UI clipping/crowding (e.g., General Settings bottom footer).
- **Zero Emojis — 100% Lucide Icon Bank (`src/ui/icons.js`):** Replace all remaining emoji/symbol glyphs (`👁`, `◌`, `🔒`, `🔓`, etc.) with flat open-source Lucide SVGs from the centralized icon registry.
- **Mandatory Icon + Label Rule:** Every interactive control that is not a pure text display, text/number input box, or plain button must include **both** a Lucide icon and a clear text label (including Undo/Redo, View controls, Export/Import, Savefiles, and Ribbon/Classic action bars).
- **UI Standardization:** Standardize button heights, padding, icon sizes, alignment, and label grammar across Classic, Pro Ribbon, Settings, Outliner, and Building Editor.
- **Temporarily Hide ADHD / Focus Mode Option:** Hide the blunt Focus Mode toggle in General Settings for now (since it conflicts with opt-in diagnostics like the FPS counter) until it can be redesigned with granular controls.
- **Full Keyboard-Only Canvas Workflow:** Select, cycle, nudge, resize, and dismiss (`Escape` layered: zone highlight → building selection → overlay) without a mouse.
- **Modal & Popover Focus Hygiene:** Focus trapping inside modal `<dialog>`s and clean focus restoration on close for both modal and non-blocking dialogs.
- **WAI-ARIA APG Patterns:** Keyboard arrow navigation for `tablist`/`tabpanel`, `menu`/`menuitem`, and `tree`/`listbox`; clear `aria-live="polite"` announcements for timeline, savefile, and canvas actions.
- **WCAG 2.2 AA Visual & Target Audit:** Verify ≥ 4.5:1 text contrast, ≥ 3:1 UI/focus contrast, and ≥ 24×24 CSS px target sizes across Light, Dark, High Contrast, `forced-colors: active`, and `prefers-reduced-motion`.

---

## `v0.8.0` — Architectural Massing: Setbacks, Site Width & Smart Canvas *(Groups 3 & 4)*
- **#15, #16, #30 Site Width (200 m Max) & Lock:** Lock toggle next to `Site Width` (default **locked**: expands freely, shrinks only down to building width; unlocked allows shrinking the building). Enlarging structure beyond site width auto-expands `Site Width` up to `200 m`.
- **#21–#25, #31–#32 Setbacks, Alignment & Bulkhead-as-Zone:**
  - `Roof Bulkhead` moved into `Floor Zones` as the topmost locked, non-deletable zone (mirroring `Lobby`).
  - Full per-zone setbacks (soft-inherited from zone below; cantilevers allowed; Lobby exempt for undercuts; zone-reordering behavior finalized here).
  - **#36 Zone Width & Alignment Inheritance (No Default Cantilever):** A new zone (any kind) inherits `width` + alignment from the **last created zone on the same building** (fallback: the zone directly below), then is **capped at the zone-below width** and its alignment re-applied relative to the zone below, shifting before shrinking to stay inside it. If the zone below is the Lobby, cap at structure width instead (undercut exemption). Announce non-blockingly when capped (e.g. "Width capped to 100 m to match the zone below"). Global cross-building memory never carries absolute width. Cantilevers only via explicit manual widening. Follow-up (with #32): zones with no explicit width track the zone below live; explicitly sized zones keep their width and show a cantilever marker if the zone below later shrinks.
  - Expanded Structure properties (including `Largest Structural Width`).
  - Zone positioning mode setting: `Align`, `Left / Right Offset`, or `Both`.
- **#17–#20, #26–#29 Context-Aware Canvas Dragging, Zone Highlighting & Dual Bounding Boxes:**
  - Highlighted vs. unhighlighted zone state (easy clear via clicking sub-menu or highlight indicator button).
  - Drag `General` → Site; drag `Structure`/default → global (if no setbacks/taper), highest occupied/mechanical zone (if setbacks exist & nothing highlighted), or the highlighted zone.
  - Live bounding boxes around both **building bulk** and **site** while resizing.
- **Smart Guides, Snapping & Multi-Select:** Grid/edge/height snapping with live gap readouts + `Shift+Click` / marquee multi-select for bulk moves and layer changes.

---

## Post-`v0.8.0` Targets
- **`v0.8.1–v0.8.2` — Visual Export & Drafting Tools:**
  - **Building-only Export:** Clean isolated export of the selected building in both **PNG** and **vector SVG** (1:1 metric scale).
  - **Map / Skyline Export:** Full skyline elevation export at **1:1 metric scale** (**PNG only**).
  - Lightweight Tape-Measure / Dimension tool and optional Reference Image Underlay (Trace Mode).
- **`v0.8.5` — Phase 2 (Roadmap):** Facade Systems & Adjustable WWR (spandrels, mullions, transoms, ribbon/punched openings).
- **`v0.9.0+` — Phases 3–6 (Roadmap):** Mixed-use lighting, Day/Night solar cycle, Landscapes & multi-layer atmospheric haze, Seasonal lighting.
