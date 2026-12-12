# Skyline Studio — Shared Engineering Guidelines & Persistent Knowledge

> **Scope:** This document defines shared guidelines and persistent facts for all agents and contributors working on `skyline-studio`.
> **Status:** All sections—System, Architecture, State Machines, Performance, Testing, Feature Guidelines, and UI/Visual Design Guidelines—are active and authoritative.

---

## 1. Persistent Knowledge & Project Facts

### Stack & Runtime
- **Zero-dependency vanilla ES Modules** (`"type": "module"` in `package.json`), plain HTML5 + CSS + Canvas 2D. No bundler, no transpiler, no npm runtime dependencies.
- **Dev server:** `node server.mjs` (static ESM server; supports both Classic Studio UI at `/` and Pro Ribbon UI at `/ribbon.html`).
- **Test runner:** Node built-in test runner (`npm test` → `node --test tests/*.test.js`). All pure logic modules MUST remain runnable in Node without DOM globals.

### Non-Negotiable Domain Invariants
- **1:1 Metric Scale:** Default zoom `1.0` strictly equals `1 m = 1 CSS px` regardless of viewport aspect ratio. Zoom is clamped to `[1.0, 2.0]` (`CAMERA_LIMITS`).
- **1 km Height Ceiling:** `LIMITS.MAX_BUILDING_HEIGHT = 1000` m (structural roof height, excluding bulkhead). `normalizeBuilding` enforces this ceiling across all zones.
- **100-Building Cap:** `LIMITS.MAX_BUILDINGS_PER_SAVE = 100`. `store.add()` returns `null` at capacity.
- **Compulsory Roof Bulkhead:** Every building always has a normalized roof bulkhead seated inside `[building.x, building.x + building.width]` (`width <= building.width - 2` where possible) and participates in hit-testing.
- **Ground-Floor Lobby Protection:** Lobbies cannot be deleted (`removeZone` returns `null`), cannot be converted to another kind (`updateZone` locks `kind: 'lobby'`), and remain anchored at index `0` (`moveZone` refuses to displace index `0` lobby).
- **Mechanical Zone Defaults & Shared Width:** Default skyline and freshly generated skylines have **zero** mechanical floors (`hasMechanical === false`). When mechanical zones exist, `barWidthRatio` and `barcodeSpanRatio` sync seamlessly on edit.
- **Two-Layer Depth:** `background` renders first, `foreground` renders on top; hit-testing prioritizes `foreground` over `background`.
- **Workspace Persistence:** Autosave is enabled by default; the active savefile automatically becomes the default savefile on reload (`WORKSPACE_STORAGE_KEY = 'skyline-studio:workspace:v1'`). UI preferences persist under `UI_PREFS_STORAGE_KEY = 'skyline-canvas-ui-prefs-v1'` and mirror theme to `color-scheme`.

---

## 2. System Architecture & Modularity Guidelines

### Module Boundaries
Keep pure domain/math/geometry/persistence logic strictly decoupled from DOM and Canvas APIs:

```text
src/
├── constants.js              # Single source of truth for LIMITS, CAMERA_LIMITS, RANDOM_DEFAULTS, enums
├── math.js                   # clamp, roundTo, Mulberry32 PRNG, normal/truncated-normal sampling
├── buildingSchema.js         # MECH_DEFAULTS, zone/building/bulkhead/randomConfig normalization & inheritance
├── buildingGeometry.js       # resolveZoneHorizontalEnvelope, getBulkheadRect, computeBuildingFloors, bounds, hitTestBuildings
├── skylineGenerator.js       # Procedural skyline generation (normal, uniform, skyline distributions)
├── buildingStore.js          # Reactive building & zone CRUD store
├── model.js                  # Backward-compatible re-export facade for the domain modules above
├── camera.js                 # 1:1 metric camera math (depends on constants.js + math.js only)
├── names/                    # Urban name system (lexicons.js, complexParser.js, generator.js)
├── nameBank.js               # Backward-compatible re-export facade for src/names/*
├── palettes.js               # Daytime facade tones (every tone must define mechBarFill)
├── presets.js                # Default skyline preset
├── storage.js                # Multi-savefile workspace persistence store
├── storage/exporters.js      # JSON, XML, and PKZIP workspace exporters
├── uiPrefs.js                # Autosaved UI preferences & window layout persistence
├── perf/fpsCounter.js        # Pure rolling-window FPS tracker + zero-overhead-when-off HUD controller
├── render/                   # Canvas 2D submodules (primitives/cache, handles, environment, buildings, overlays)
├── renderer.js               # High-DPI Canvas 2D orchestrator & facade
├── interaction/              # Pure interaction math (e.g., resizeHandles.js)
├── interaction.js            # Explicit canvas pointer/pinch/keyboard FSM
├── app/                      # Headless app use-cases & FSMs (skylineCommands.js, autosaveController.js)
├── app.js                    # Composition root wiring store, storage, camera, renderer, and UI
└── ui/                       # DOM panel & overlay controllers
```

### Geometry Envelope Contract (Setbacks & Sky-Garden Cutout Readiness)
- Every `zoneGeometries` entry precomputes `{ xLeft, xRight, width, segments, voids }` via `resolveZoneHorizontalEnvelope()` in `src/buildingGeometry.js`, and every `floor` entry carries `{ xLeft, xRight, width }`.
- **Per-zone setbacks** modify `xLeft`/`xRight`/`width` inside `resolveZoneHorizontalEnvelope()`.
- **Open-air sky-garden cutouts** carve `voids` out of `[xLeft, xRight]` and emit the remaining solid `segments: [{ xLeft, xRight, width }]`.
- `getBulkheadRect()` anchors to the topmost `zoneGeometries` envelope, and `hitTestBuildings()` tests against per-zone `segments`. Renderer, handles, and UI MUST consume these precomputed envelopes rather than assuming every zone spans `[building.x, building.x + building.width]`.

### Modularity Rules
1. **Single Source of Truth for Limits & Defaults:** Never hardcode domain limits (`MIN_WIDTH`, `MAX_BUILDING_HEIGHT`, `MECH_DEFAULTS`, `CAMERA_LIMITS`, `RANDOM_DEFAULTS`) inside UI or storage files. Import from `src/constants.js` or `src/buildingSchema.js` and reuse `normalizeRandomConfig()`.
2. **Facade Compatibility:** When splitting an existing module, keep a clean re-export facade until all callers and tests are migrated so no imports break.
3. **Pure Logic First:** Any new calculation (layout geometry, handle math, config validation, perf metrics) must live in a pure, DOM-free function so it can be unit-tested directly in Node.
4. **Lifecycle Cleanup:** Every controller that attaches `window`/`document` listeners, timers, or `requestAnimationFrame` loops MUST expose a `destroy()` method that detaches listeners and cancels timers/rAFs.
5. **Avoid DOM-as-API Coupling:** Do not scrape text from another UI view or fire synthetic `.click()` events to invoke app actions when a direct command/controller function can be called.

---

## 3. State Machine Guidelines

- **Make States Explicit:** Whenever 2+ booleans, timers, or nullable fields coordinate a lifecycle (canvas gestures, autosave debouncing, tooltip hover delays, modal/menu overlays, floating window dragging), model it as an explicit finite state machine with named states (`Object.freeze(...)`) and a single transition function.
- **Cancel Pending Async Work on Transitions:** Every state exit or context switch (e.g. switching/deleting/importing savefiles, closing a tour, hiding a tooltip, window `blur`) MUST cancel pending `setTimeout` / `requestAnimationFrame` handles.
- **Pointer & Keyboard Hygiene:**
  - Single-pointer gestures (`PANNING`, `MOVING_BUILDING`, `RESIZING_HANDLE`, floating window drag) MUST check `event.pointerId === activePointerId` on `pointermove`/`pointerup`/`pointercancel`.
  - Modifier keys held down (`Space` pan) MUST reset on `window` `blur`.
  - Dismissible overlays (Context Menu, View Dropdown, Quick Tour, File Backstage) MUST call `event.preventDefault()` and `event.stopPropagation()` on `Escape` so `interaction.js` does not simultaneously deselect the active building.
  - Native `<dialog>` controllers MUST guard `!dialogEl.open` before calling `showModal()` and clean up pending callbacks on `close` as well as `cancel`.

---

## 4. Performance Guidelines

- **Zero Idle Work:** Rendering is demand-driven (`requestRender()` coalesced via `requestAnimationFrame`). Do not run continuous `requestAnimationFrame` loops unless an opt-in diagnostic (like the FPS counter) is explicitly enabled.
- **Offscreen Static Scene Cache:** `renderer.js` caches the static scene (sky, grid, ground, buildings) in an offscreen canvas keyed by `buildingsVersion`, backdrop, camera, and DPR. Any mutation to buildings MUST increment `buildingsVersion`; hover/selection/ruler/FPS overlays blit the cached static frame in `<1 ms`.
- **High-Count Fast Path:** Above 35 buildings (`fastMode`), avoid per-building `createLinearGradient` allocations and cull buildings outside `[metrics.minWorldX - 40, metrics.maxWorldX + 40]`.
- **FPS & Render-Time Telemetry:** Use `src/perf/fpsCounter.js` (`experimental.showFps`) to measure real compositor FPS and average `renderSkyline` CPU draw time. Throttle HUD DOM updates (~250 ms) and ensure `setEnabled(false)` cancels rAF immediately with zero runtime cost.
- **Avoid Unnecessary DOM Churn:** Prefer updating changed attributes/text in-place over wiping `innerHTML = ''` on every selection or status update.

---

## 5. Testing & Verification Standards

- **Domain-Organized Unit Tests:** Keep tests split by module/domain under `tests/*.test.js` with `describe()` suites and shared helpers in `tests/helpers/` (`mockStorage.js`, `fixtures.js`). Do not group tests chronologically by version number or mix unrelated modules in a single test.
- **No Fragile Version Assertions:** Assert semver format (`^\d+\.\d+\.\d+$`) rather than hardcoding the current `APP_VERSION` string in unrelated tests.
- **Regression Tests for State Machines:** Every state-machine bug fix or new pure controller (autosave, resize handles, FPS tracker, timeline) must include deterministic unit tests.
- **Testing Tier Matrix (Optimize Time & Tokens — Do Not Over-E2E):**
  - **Unit Only (`node --test`, ~1–5 ms):** Pure math, geometry, schema normalization, import validators (invalid/truncated/unrecognized diagnostics), savefile sorting/batch logic, selective ZIP byte generation, DAG-ready timeline graph ops (`record`/`undo`/`redo`/`jumpTo`/LCA/transactions/compaction), keybinding parser/matcher, panel resize clamping, and `userEdited`/`hasCustomName` state flags.
  - **Unit + Integration (`node --test` + mock storage/IndexedDB adapters, ~10–50 ms):** Cross-module seams — `skylineCommands` + `buildingStore` + `timeline` (mutations, undo/redo, savefile switch), `storage` + `exporters` selective export → re-import round-trips, and `uiPrefs` persisting panel dimensions / visibility / locks.
  - **Unit + Integration + Targeted E2E (Live Browser on `/` & `/ribbon.html`):** Reserve live browser E2E strictly for behaviors Node cannot verify:
    1. Real pointer drag-resizing of docked & floating panels and layout clamping.
    2. Non-blocking `<dialog>` (`show()`) confirming deletion without dimming/locking the canvas.
    3. Real browser storage survival (IndexedDB timeline surviving page reload).
    4. Real DOM & dual-UI wiring (Classic `Files → Buildings → Generate` order, `Export ▸` submenu, `About`/`Help`, Ribbon `Home → Panels → Mode`, split `Floor Zones` / `Building Actions`, red `Reroll Name` highlight, live keyboard shortcuts `Ctrl/Cmd+Z`, `Ctrl/Cmd+K`, `?`, and `👁`/`🔒` toggles).
    5. Zero console/page errors on `/` and `/ribbon.html`.
- **Verification Gate:**
  1. Run `npm test` — all unit and integration suites must pass with 0 failures.
  2. Run a single targeted live browser pass only for features in the E2E tier above (on an isolated port if needed, keeping canonical local dev on port `4173`).

---

## 6. Feature Guidelines

### Building & Zone Authoring Conventions
- **Zone Stack Order:** Internally stored bottom-to-top (`zones[0]` is always the locked `lobby`, higher indices ascend toward the roof). In the Building Editor UI, render **Roof → Base** (top-to-bottom visually) so the list mirrors the tower elevation on canvas.
- **Building-First Zone Inheritance:** Adding a new `occupied` or `mechanical` zone inherits from (1) the last edited/added zone of that kind on the **same building**, (2) the most recent existing zone of that kind on that building, (3) the global last-used zone (`uiPrefs.lastZoneGlobal`), and finally (4) General Settings defaults.
- **Mechanical Floor Styles & Shared Width:** Support `barcode` (WTC/30 HY repeating facade+louver widths, up to `50 m`), `bar` (ICC/Lotte/CTF per-floor recentered bar + per-floor transoms), and `louver` (full band). `barWidthRatio` and `barcodeSpanRatio` (`20–100%`) always stay synchronized on edit.
- **Per-Zone Structural Divider Bars:** Every zone defaults to `dividerMode: 'none'` (clean, bar-free transitions) and independently allows `'none' | 'top' | 'bottom' | 'both'`.
- **Internal Clipboard (`Cut` / `Copy` / `Paste`):** Managed headlessly in `src/app/skylineCommands.js` (deep-cloning zones, bulkhead, tone, and layer). `Cut` preserves the exact building name on paste; `Copy` generates a fresh unique name if the original still exists. Exposed via `Ctrl/Cmd+X/C/V`, Ribbon Clipboard group, Editor actions, and right-click context menus (`Paste Building Here` at cursor `world.x`).
- **Destructive Safety Guards:** Replacing a skyline (`Generate`, `Randomize`, `Restore Default Skyline`) MUST prompt for confirmation via native `<dialog>` whenever the user has added or customized buildings since the last generate/load. `Clear All` and `Reset All to Default` always require confirmation.

### Procedural Generation, Naming & Orientation
- **Height & Seed Defaults:** Default range `50–400 m` (extendable to `1000 m`), default `normal` (Gaussian, mean `195 m`, std dev `85 m`), 2 layers enabled by default, and deterministic 9–10 digit numeric seeds.
- **Urban Name Bank (`src/names/*`):**
  - Prioritize natural two-word architectural names (`X Building`, `Y Tower`, `X Plaza`, `Y House`, etc.) alongside civic street addresses, sequential numbered complexes (`One` / `Building 1` / `Tower 1` MUST exist before `#2+`), and cross-street intersections.
  - Procedural skylines pick a **Main Avenue** running across the elevation and assign monotonically ascending or descending civic numbers along it to avenue-fronting Foreground buildings.
- **East–West Skyline Axis (Compass Orientation):** Horizontal X runs East–West so future day–night solar arcs traverse the full canvas width. Default is `Facing North (W ← → E)` (sunlit South-facing front facades), with `Facing South (E ← → W)` available in General Settings.

### Import/Export & Changelog Discipline
- **Backward-Compatible Save Formats:** Preserve `format: 'skyline-canvas-save'` in JSON exports and backward-compatible XML/ZIP schemas (`src/storage/exporters.js`) so older savefiles always import cleanly.
- **Single Internal Changelog Source:** Maintain structured release entries in `src/changelog.js` (rendered dynamically into both `index.html` and `ribbon.html` dialogs) and keep `CHANGELOG.md` synchronized with it.

---

## 7. UI & Visual Design Guidelines

### Classic Studio UI vs. Pro Ribbon Experimental UI Parity
- **Dual-Surface Strategy:** `/` (`index.html`) is the primary **Classic Studio UI**; `/ribbon.html` is the **Pro Ribbon Experimental UI** for CAD/Revit-style workflow exploration. Both share `src/app.js`, all domain/render/storage modules, and `localStorage` savefiles. Deploy both together when pushing to production.
- **Shared Core Behaviors:** Separated `Buildings` (with live substring search) and `Files` surfaces, universal tooltips on every control and label, per-window Dock/Float/Drag + `View` menu reopen, first-time hide reminder toast, lowest-Y pan clamping, and the interactive Spotlight Quick Tour (always introducing Skyline Studio's purpose on Step 1) MUST stay in parity across both UIs.
- **Ribbon Icon Grammar (`ribbon.html`):**
  - Use **large top-icon + small label underneath** (`rbtn-lg`) for primary high-frequency actions (`Paste`, `Add Building`, `Reset View`, `Generate`, `Randomize`, `Restore Default`, `Save Now`).
  - Use **small left-icon + right label** (`rbtn-sm`) for stacked secondary/compact actions (`Cut`, `Copy`, `Duplicate`, `Delete`, `+ Occupied`, `+ Mechanical`, `Reroll Name`, layer/view toggles).
  - Keep `File` as a prominent Start-Menu / Backstage panel hosting Savefiles and File I/O.

### Visual Tokens, Themes & Canvas Backdrop
- **Minimalist Architectural Aesthetic:** Prefer crisp `1 px` hairlines, subtle surfaces, tight `4–6 px` radii, tabular monospace numerals (`font-variant-numeric: tabular-nums`), and a disciplined monochrome ink + single drafting-blue (`--accent`) palette. Avoid loud pastel pill clutter.
- **Modern Dark Mode:** Declare `<meta name="color-scheme" content="light dark">` with an inline zero-FOUC boot script, map overrides via `:root:has(> head > meta[name="color-scheme"])`, and define all colors with `light-dark(...)` tokens.
- **Soft Slate Dusk Backdrop:** Dark mode uses a medium-dark slate gradient (`#1e2634` → `#3b4a60`), never pitch-black, so all 14 daytime facade tones remain crisp and legible. Users can override Canvas Backdrop independently (`Auto`, `Slate Dusk`, `Daylight Sky`).
- **Layer-Neutral Appearance:** Foreground and Background layers currently render with identical facade appearance (z-order only, no atmospheric haze wash).

### Fluid Responsiveness, Windows & Accessibility
- **Arbitrary Window Resizing:** Desktop panels use `clamp()` widths and CSS Container Queries (`container-type: inline-size`) so narrow editors naturally stack/wrap grids (bulkhead, footprint, zone inputs, headers) downward instead of clipping. The Ribbon command band MUST remain smoothly horizontally scrollable at any width.
- **Per-Window Dock / Float / Drag & Mobile Sheets:** Outliner and Building Editor independently toggle between docked flush panes, draggable floating windows (clamped inside the stage, coordinates autosaved), and hidden (with a one-time reminder pointing to `View`). On mobile portrait (`≤ 720 px`), panels automatically become mutually exclusive bottom sheets with `16 px` inputs (preventing iOS Safari auto-zoom) and `0` horizontal overflow.
- **Universal Tooltips & Keyboard Hygiene:** Every interactive element, label, and architectural heading (`Roof Bulkhead`, `Floor Zones`, etc.) must surface a crisp studio tooltip (`src/ui/tooltips.js`) without double-firing native OS tooltips. Always preserve `:focus-visible`, ARIA states, and `Escape` dismissal.
- **Iconography, Mandatory Icon + Label & Save Semantics:** Use the centralized Lucide SVG registry (`src/ui/icons.js`, ISC license) for all UI and context-menu icons — zero raw emojis in UI chrome. Every interactive control that is not a pure text display, text/number input box, or plain secondary button must mandatorily display **both a Lucide icon and a clear text label**. Every button or action labelled **Save** / **Save Now** must include the floppy disk icon (`data-icon="save"`) on its left. General Settings must always use the gear icon (`data-icon="settings"`), never a sun glyph. On narrow Classic UI viewports (`≤ 920 px`), collapse the `Skyline Studio` wordmark into the architectural dock logo (`.brand-dock-logo`) with `aria-label="Skyline Studio"`.
- **Accessibility Guidelines (Plain Labels, High Contrast & ADHD Focus Mode):**
  - **No Ambiguous Abbreviations:** Write plain English in visible readouts and ARIA labels (`Foreground`/`Background`, `Bulkhead`, `floors`, `mechanical`, `buildings`, `Standard Deviation`) instead of cryptic shorthand (`FG`, `bh`, `fl`, `bldgs`).
  - **High Contrast & Forced Colors:** Support both explicit **High Contrast Mode** (`:root[data-high-contrast="true"]`) and OS `@media (prefers-contrast: more)` / `@media (forced-colors: active)`. On the canvas, High Contrast intentionally overrides subtle curtain-wall facade tones with crisp high-contrast fills and outlines for guaranteed legibility.
  - **ADHD / Cognitive Focus Compatibility:** Support **Focus Mode** (`:root[data-focus-mode="true"]`) alongside `@media (prefers-reduced-motion: reduce)` — eliminating distracting motion/transitions, hiding non-essential HUD badges, and amplifying active `:focus-visible` outlines (`3 px`).

---

## 8. Git & GitHub Workflow Guidelines (Low-Friction Solo + Multi-Agent Model)

- **Core Principle:** Trunk-based speed for solo work; use branches and PRs only when isolation or reviewability actually saves effort (zero corporate ceremony).
- **When to Commit Directly to `main`:**
  - Single-agent bug fixes, CSS/copy tweaks, doc or changelog updates, small isolated tests, and straightforward features that pass local `npm test` and `npm run lint`.
- **When to Use a Branch + PR (Squash-Merge & Auto-Delete):**
  1. **Parallel multi-agent workstreams:** Give each agent its own branch/worktree matching its file ownership so concurrent edits never collide and each diff can be reviewed cleanly before landing.
  2. **High-risk or cross-cutting refactors/migrations:** Structural splits (e.g., `src/app.js`, `structureTab.js`), incremental TypeScript rollouts, or savefile schema changes—so the whole change lands or reverts as one atomic squash commit.
  3. **Unfinished or experimental features:** Work that may sit idle or be discarded, keeping `main` runnable at all times.
- **Branch, Commit & Merge Conventions:**
  - **Short-lived branch names:** `<type>/<short-slug>` (e.g., `refactor/split-app`, `ts/interface-foundation`, `feat/sky-gardens`, `fix/resize-flash`); auto-delete after merge.
  - **Conventional 1-line commit prefixes:** `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
  - **Squash & merge PRs** to keep `main` strictly linear (`git bisect` and single-commit `git revert` friendly).
- **Minimal GitHub Tooling (High Signal, Zero Load):**
  - **`.gitignore` first:** Ignore `node_modules/`, `.DS_Store`, `dist/`, `coverage/`, and `*.log` before creating the initial commit.
  - **Single lightweight CI workflow (`.github/workflows/ci.yml`):** Run `npm ci`, `npm test`, `npm run lint` (and `npm run typecheck` once TypeScript is configured) on pushes to `main` and on PRs. Skip mandatory reviewer approvals or heavy branch-protection friction for solo work.
  - **Tags & Releases:** Create annotated semver tags (`v0.8.1`) only at meaningful milestones matching `APP_VERSION` / `src/changelog.js`. Skip GitHub Issues/Projects boards unless collaborating externally.
- **Agent Git Safety Rules:**
  - Agents MUST NOT force-push, rewrite `main` history, or push to a remote unless explicitly asked by the user.
  - Parallel agents MUST isolate work in separate branches/worktrees matching their assigned file ownership and pass local verification gates before handing off.


### Naming and conditional expressions
- Use `key` for persistent entity identity and qualified names such as `buildingKey` for local lookups. Use `reference` for external or cross-document relationships. Reserve `accession` for published assets only. Revisions retain the accession. Independently published forks receive their own. Never assign one to unpublished work.
- Avoid all casings of `id` in application names. Preserve platform APIs, HTML attributes and existing storage and interchange formats. Translate persisted fields at the boundary.
- A ternary should express one self-contained choice between two values. Use explicit branches or named helpers for nested choices, chains or side effects.
