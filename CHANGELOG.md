# Changelog — Skyline Studio

All notable changes to **Skyline Studio** are documented here.

## v0.9.0 (2026-12-20)
- **Zone hierarchy** — Use View → Zone hierarchy to place the roof-to-base list on either side of the editor. Narrow windows stack the list above it.
- **Zones tab** — Select a row to edit that zone. Hiding the hierarchy keeps the same list and selection in Zones.
- **Building data** — Structure keeps Taper Sets and the roof bulkhead. Existing saves and exports continue to use v1.
- **Facade and roof details** — Facade screens can span occupied and mechanical floors. A roof cap marked as a parapet counts toward architectural height.
- **Continuous tapers** — Joined zones keep a straight slope through mechanical bands on the canvas, in selections and in SVG exports.
- **Height limit** — Renaming a zone at the 1,000 m ceiling now preserves every floor, including floors with decimal heights.
- **Headless tools** — Query a floor or add a zone from the terminal. Other apps can create zones and undo or redo changes without opening Studio.

## v0.8.6 (2026-12-20)
- **Diagnostics** — Open View → Diagnostics to check building, zone and floor counts, canvas and window sizes, zoom and frame timing.
- **Window position** — Drag the header or use the arrow keys to move the window. Closing it stops sampling unless the FPS counter is on.

## v0.8.5 (2026-12-19)
- **Split-screen Ribbon** — At 720 px and 100% Interface Scale, Home shows Reset View and both zoom buttons without scrolling.
- **Status bar** — The Help label stays visible. The status bar shows fewer tips when space is tight.
- **Editor fields** — Position and bulkhead fields grow with the text. Classic and Ribbon align measurements using tabular digits.

## v0.8.4 (2026-12-14)
- **Interface Scale** — Choose 90%, 100%, 110%, 125% or 150% under General Settings → Appearance. Camera zoom stays unchanged.
- **Readability** — Larger text, clearer headings and roomier controls are shared across Classic and Ribbon.
- **Zoom shortcuts** — Use + and − for the skyline. Ctrl or Command with + or − remains available for browser zoom.

## v0.8.3 (2026-12-14)
- **Zone selection** — Switching tabs, undoing or redoing edits keeps the highlighted zone selected while it still exists.
- **Building edits** — Keyboard, canvas, menu and editor changes share lock checks. Each drag remains a single undo step.
- **Classic and Ribbon** — Both interfaces share text sizing and wrap editor controls on narrow screens.
- **Save compatibility** — General, Structure and Facade now manage separate sets of building data. Existing saves still use v1.

## v0.8.2 (2026-12-13)
- **Independent zone inheritance** — In Settings, choose separately whether new zones inherit setbacks and taper angles. Saved zones stay unchanged.
- **Mechanical floors** — With taper inheritance on, new mechanical zones continue both angles from the zone below.
- **Optional overhangs** — Enable inherited overhangs to repeat wider or offset zones within site and bearing limits.
- **Classic and Ribbon** — Narrow panels prioritize building names. Switching saves keeps undo history with the right skyline.
- **Classic View menu** — Clicking the View label or icon a second time now closes the menu reliably.

## v0.8.1 (2026-12-12)
- **Left/Right Mass Tapering:** Independent L/R zone angles (`-25°` to `+45°`) with Lower/Upper widths, `4 m` pinch guard, and bearing checks.
- **Taper Sets & Flush Join:** Reusable Taper Sets (`Angle` or `Fit Top Width`) with `Follow Below` and Lobby include/exclude controls.
- **Triangular & Equilateral Bulkheads:** `0 m` apex triangles or `30°/30°` equilateral crowns absorbing upper floors into Architectural Height.
- **Visual Export & Drafting Tools:** `1:1` Building PNG/SVG and Skyline PNG exports, Tape Measure (`M`), and Trace Reference Underlay.
- **Blue-Green Tones & Ribbon Polish:** 4 new blue-green facade tones, Ribbon Windows toggle states, and a `3×2` Generate Parameters grid.

## v0.8.0 (2026-12-12)
- **200 m Site Width & Lock:** Raised max Site Width to `200 m` with a default lock and auto-expansion when widening zones.
- **Setbacks & Bulkhead-as-Zone:** Unified Roof Bulkhead inside Floor Zones with Align/Offset setback modes and zone inheritance.
- **Smart Canvas & Stepped Silhouette:** Context-aware width handles, zone highlighting, dual bounding boxes, Smart Guides, and clean silhouettes.

## v0.7.10 (2026-12-11)
- **Lucide Icon Unification:** Replaced remaining emojis with flat Lucide SVGs and consistent icon+label button layouts.
- **WCAG AAA High Contrast:** Upgraded High Contrast accents, `forced-colors` support, and 5 material color families.
- **UI Alignment & Keyboard Nav:** Aligned Ribbon inputs, cleaned Settings footer spacing, and added WAI-ARIA arrow tab navigation.

## v0.7.9 (2026-12-11)
- **Undo/Redo Timeline:** IndexedDB per-savefile history (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`) with Settings-only Clear History.
- **Keybindings, Palette & Locks:** `Ctrl/Cmd+K` Command Palette, `?` Shortcuts, arrow nudging, `Tab` cycling, and Hide/Lock toggles.
- **Savefiles & Resizable Panels:** Batch savefile selection, separated Import/Export ZIP menus, and resizable dock/float panels.

## v0.7.6 (2026-12-11)
- **3-Tab Building Editor:** Split the Building Editor into General, Structure, and Facade tabs with persistent Cut/Copy/Paste.
- **CTBUH Building Metrics:** Added Architectural Height, Tip, Roof, Top Floor, and floor count tables.
- **Independent Lobby & Zone Widths:** Decoupled Lobby and upper zone widths from Site Width to support facade undercuts.

## v0.7.5 (2026-12-11)
- **Pro Ribbon Experimental UI (`/ribbon`):** CAD-inspired Ribbon UI with File Start Menu, rich tooltips, and bottom help bar.
- **Cut, Copy, Paste & Dock/Float:** Internal building clipboard, movable floating windows, Quick Tour, and High Contrast mode.
- **Main Avenue & Compass Axis:** Sequential street addressing and Facing North / South compass orientation.

## v0.7.0 — Minimum Viable Public Release (2026-12-10)
- **1:1 Metric Skyline Canvas:** Elevations up to `1 km` tall at `1 m = 1 px` scale with `1×–2×` zoom, panning, and 2-layer depth.
- **Multi-Zone Tower Editor:** Lobby, Occupied, and Mechanical zones (`Barcode`, `Bar`, `Louver`), bulkheads, and daytime facade tones.
- **Workspace, Generator & Dark Mode:** Autosaved browser savefiles, seeded Skyline Generator, JSON/XML/ZIP export, and Slate Dusk Dark Mode.
