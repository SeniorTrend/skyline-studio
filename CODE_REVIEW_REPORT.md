# Skyline Studio — Code Review & Multi-Agent Remediation Report (`v0.8.1`)

> **Purpose:** Self-contained architectural snapshot, hotspot review, guardrail specification, incremental TypeScript migration plan, and parallel multi-agent workstream assignment for `skyline-studio`.

---

## 1. Current State of Affairs (`v0.8.1` Snapshot)

- **Codebase Size:** **80** JS/MJS files totaling **18,800 LOC**
  - `src/`: **55** files (**15,977 LOC**)
  - `tests/`: **24** files (**2,746 LOC**)
  - `server.mjs`: **1** file (**77 LOC**)
- **Test Baseline:** `npm test` (`node --test tests/*.test.js`) passes **94/94 tests across 28 suites** (~330 ms).
- **Runtime & Build:** Zero-dependency vanilla ES Modules (`"type": "module"` in `package.json`), served directly by `server.mjs` (Classic Studio UI at `/` and Pro Ribbon UI at `/ribbon.html`).
- **Dependency Graph:** Strict **DAG with 0 circular dependencies** and 17 pure leaf modules (`constants.js`, `palettes.js`, `zip.js`, `changelog.js`, `license.js`, `names/lexicons.js`, `app/autosaveController.js`, `perf/fpsCounter.js`, `render/canvasPrimitives.js`, `history/historyStorage.js`, `input/keybindings.js`, `ui/a11y.js`, `ui/icons.js`, `ui/rangeSlider.js`, `ui/settingsDialog.js`, `ui/tooltips.js`, `ui/tour.js`).

---

## 2. Hotspots & Architectural Findings

All `src/` files exceeding **300 LOC** or **8 local imports**:

| File | LOC | Local Imports | Browser/DOM Globals | `innerHTML` | Review Finding |
| --- | ---: | ---: | --- | ---: | --- |
| `src/app.js` | **2,438** | **28** | Yes | 0 | **#1 God Object.** Grew +973 LOC since v0.7.1 as history/timeline, keybindings, visual export, drafting tools, and window resizing were added inline alongside bootstrap, camera, context menus, and tour wiring. |
| `src/ui/editor/structureTab.js` | **1,287** | 4 | Yes | 2 | **#2 God Object.** Emerged when splitting `buildingEditor.js`; absorbed zone cards, setbacks/taper/crowns, mechanical style sliders, and bulkhead UI in a single file. |
| `src/render/buildingRenderer.js` | **795** | 4 | No | 0 | Growing rapidly with tapered massing, setbacks, crowns, and 3 mechanical zone styles (`barcode`, `bar`, `louver`). |
| `src/buildingSchema.js` | **700** | 4 | No | 0 | Pure domain normalization/validation; clean boundaries, approaching split threshold as setbacks, crowns, and cutouts expand. |
| `src/buildingGeometry.js` | **682** | 2 | No | 0 | Pure floor/segment/void/bulkhead geometry; clean boundaries, approaching split threshold. |
| `src/palettes.js` | **676** | 0 | No | 0 | Pure data leaf (healthy). |
| `src/ui/ribbon.js` | **580** | 1 | Yes | 2 | Still relies on DOM-as-API coupling (`clickById` + `MutationObserver` scraping of Classic UI DOM) instead of calling `skylineCommands` directly. |
| `src/interaction.js` | **485** | 6 | Yes | 0 | Canvas pointer, pinch, handle-resize, and drafting FSM. |
| `src/buildingStore.js` | 397 | 6 | No | 0 | Reactive domain store (healthy). |
| `src/history/timeline.js` | 368 | 1 | No | 0 | Undo/redo timeline (healthy). |
| `src/storage.js` | 363 | 6 | Yes (`localStorage` fallback) | 0 | Multi-savefile persistence + adapter fallback. |
| `src/names/lexicons.js` | 355 | 0 | No | 0 | Pure lexicon data leaf (healthy). |
| `src/renderer.js` | 351 | **10** | No | 0 | Facade + scene cache orchestration (slightly high fan-out from `src/render/*` + drafting/geometry). |
| `src/render/overlays.js` | 350 | 5 | No | 0 | Selection, hover, and drafting overlays. |
| `src/export/visualExporter.js` | 337 | 6 | Yes | 0 | Mixes pure SVG generation with browser canvas/PNG download DOM helpers. |
| `src/ui/tooltips.js` | 307 | 0 | Yes | 1 | Generic tooltip engine + embedded architectural glossary. |
| `src/ui/filesPanel.js` | 306 | 3 | Yes | 4 | Secondary `innerHTML` rebuild churn on list/status updates. |
| `src/ui/buildingList.js` | 304 | 3 | Yes | 5 | Secondary `innerHTML` rebuild churn on selection/edit updates. |

### Non-UI / Core Files Touching Browser Globals (Boundary Awareness)
For strict layer boundary enforcement, note these 5 non-`ui/` non-`render/` files currently reference browser globals:
- `src/storage.js` (`363 LOC`): `globalThis.localStorage` default adapter fallback.
- `src/uiPrefs.js` (`262 LOC`): `window.localStorage` default adapter fallback.
- `src/perf/fpsCounter.js` (`261 LOC`): Pure `createFpsTracker` shares a file with the `requestAnimationFrame`/DOM `createFpsHudController`.
- `src/export/visualExporter.js` (`337 LOC`): Mixes pure SVG serialization with browser `document`/`Image`/`canvas` PNG export helpers.
- `src/bench/headlessBench.js` (`257 LOC`): Benchmark runner referencing timing/canvas helpers.

---

## 3. Guardrails Specification (Non-Goodhartable Quality Gates)

Hard file-LOC caps and import fan-out caps are intentionally **omitted**: import fan-out in a composition root or facade is normal, and hard LOC ceilings suffer from Goodhart's Law (incentivizing whitespace deletion, crammed one-liners, and arbitrary horizontal file splits).

Instead, combine **static complexity/smell linting** (`npm run lint`, already installed) with **structural invariants** in `tests/architecture.test.js`:

1. **ESLint + `eslint-plugin-sonarjs` (`npm run lint` — Installed)**
   - DevDependencies installed: `eslint` (`^10.17.0`), `@eslint/js` (`^10.0.1`), `eslint-plugin-sonarjs` (`^4.2.3`), `globals` (`^17.15.0`), `typescript-eslint` (`^8.75.0`), configured in `eslint.config.mjs`.
   - Enforces SonarQube-equivalent code-smell and complexity rules locally in <1s without requiring a Docker/Java server:
     - `sonarjs/cognitive-complexity` (`warn`, threshold `20`) & `max-depth` (`warn`, `4`) — cannot be gamed by formatting; requires real control-flow simplification or cohesive extraction.
     - Duplicated branches, dead stores, unused imports, nested conditionals, super-linear regexes, and undefined symbols.
   - **Baseline `npm run lint` (`81` files): `54` errors, `40` warnings**
     - Top rules: `sonarjs/no-nested-conditional` (`32` errors), `sonarjs/cognitive-complexity` (`27` warnings), `max-depth` (`8` warnings), `no-useless-assignment` (`7` errors), `sonarjs/super-linear-regex` (`6` errors), `no-unused-vars` (`5` warnings), `sonarjs/unused-import` (`5` errors), `no-undef` (`2` errors — real undefined `id` at `src/app.js` `L614` & `L2342`), `sonarjs/no-nested-template-literals` (`1` error), `sonarjs/no-dead-store` (`1` error).

2. **Zero-Cycle DAG Check (`tests/architecture.test.js`)**
   - Static import graph DFS across all `src/**/*.js` (and future `.ts`) files asserting **0 circular dependencies**.

3. **Strict Layer Boundary Check (`tests/architecture.test.js`)**
   - Pure domain and application modules (`constants`, `math`, `buildingSchema`, `buildingGeometry`, `buildingStore`, `skylineGenerator`, `camera`, `names/*`, `drafting/*`, `history/timeline`, `app/skylineCommands`, `app/autosaveController`) **must never** import from `src/ui/` or `src/render/`, and **must never** reference `document` or `window`.

4. **Soft LOC Advisory (Non-Blocking)**
   - Files exceeding `~500–600 LOC` are flagged during code review as a **cohesion signal** (never a hard test failure).

---

## 4. Incremental TypeScript Port Plan

### 4.1 Build & JS Compatibility (`allowJs: true`)
- Install `typescript` as a **`devDependency` only** (zero runtime dependencies; `server.mjs` continues serving native ESM without a required production bundler during the transition).
- Create `tsconfig.json` with:
  - `"allowJs": true` — mandatory temporary compatibility so unported `.js` files coexist and typecheck alongside `.ts` / JSDoc-typed files with minimal code churn.
  - `"checkJs": false` initially (opt files in incrementally with `// @ts-check` at the top of each file, or rename `.js` → `.ts` once an emit/dev pipeline is configured).
  - `"strict": true`
  - `"noEmit": true` (typecheck-only gate; if a `tsc` emit build configuration is added later, preserve `"allowJs": true` until all `.js` files are ported).
  - `"module": "nodenext"` / `"moduleResolution": "nodenext"` (or `"bundler"`) matching ESM `.js` specifiers.
- Add `"typecheck": "tsc --noEmit"` to `package.json` scripts.

### 4.2 Centralized Temporary `src/types/interface.ts` ("Gigantic `interface.ts`")
To prevent multiple parallel agents from inventing conflicting types or hitting merge conflicts across scattered type files, **temporarily consolidate all shared interfaces, designated types, discriminated unions, and enum-like union types in one canonical file: `src/types/interface.ts`**.

*(Once the incremental port is complete across all layers, `src/types/interface.ts` can be mechanically split into domain-scoped `.ts` files behind a barrel export.)*

**Required Type Groups in `src/types/interface.ts`:**
1. **Enums / Union Types** *(use `as const` / string literal unions derived from or matching `src/constants.js` — avoid TS `enum` keyword for clean JS & Node type-stripping compatibility)*:
   - `ZoneKind`, `ZoneDividerMode`, `ZonePositionMode`, `MechStyle`
   - `BuildingLayer`, `InternalBuildingLayer`, `HeightDistribution`
   - `ThemeMode`, `CanvasBackdrop`, `CompassFacing`, `WindowMode`, `LayerFilter`, `AllViewMode`
2. **Domain & Geometry Interfaces:**
   - `Bulkhead`, `BulkheadRect`, `ZoneSegment`, `ZoneVoid`, `Zone`, `ZoneMetric`, `FloorMetric`
   - `Building`, `BuildingBounds`, `RandomConfig`, `Camera`, `VisibleWorldMetrics`, `PaletteTone`
3. **State Machine Discriminated Unions:**
   - `InteractionState` (`IDLE | PANNING | PINCHING | MOVING_BUILDING | RESIZING_HANDLE | ...`)
   - `AutosaveState` (`CLEAN | DIRTY_UNSAVED | DEBOUNCING | SAVED`)
   - `HandleKind`, `BuildingHandle`, `BuildingHandles`, `ResizePatch`
4. **Persistence, History, Drafting & Performance Interfaces:**
   - `SavefileConfig`, `Savefile`, `Workspace`, `UiPrefs`, `WindowState`
   - `HistoryEntry`, `TimelineState`
   - `MeasurementResult`, `UnderlayRect`, `KeybindingSpec`, `FpsMetrics`, `FpsHealth`
5. **Service & Controller Contracts:**
   - `StorageAdapter`, `BuildingStore`, `SkylineCommands`, `CommandResult<T>`, `Destroyable`

JS files opted into typechecking via `// @ts-check` consume these types without runtime imports using TypeScript JSDoc `@import` syntax (TS 5.5+):
`/** @import { Building, Zone, SkylineCommands } from './types/interface.ts' */`

---

## 5. Parallel Multi-Agent Workstreams (Strict File Ownership)

Assign **one agent per workstream** with non-overlapping file ownership. **Workstream A runs first** as the prerequisite for Workstreams B–E.

| Workstream | Owner Scope (Exclusive Files) | Goal & Deliverables |
| --- | --- | --- |
| **A — Guardrails & TS Foundation** *(Run First)* | `package.json`, `tsconfig.json`, `src/types/interface.ts`, `tests/architecture.test.js` | Add `typescript` devDep, `"typecheck"` script, `allowJs: true` `tsconfig.json`, comprehensive `src/types/interface.ts`, and `tests/architecture.test.js` enforcing zero-cycle DAG + strict layer boundary checks (ESLint/SonarJS is already installed). |
| **B — Decompose `src/app.js`** | `src/app.js`, new `src/app/{windowManager,cameraController,contextMenuBuilder,tourSteps,historyFeature,exportFeature}.js` | Shrink `src/app.js` from **2,438 LOC → <600 LOC** of pure composition wiring; move feature handlers into `Destroyable` slices; fix the 2 `no-undef` (`id`) errors and clear `npm run lint` findings in owned files. |
| **C — Decompose `structureTab.js`** | `src/ui/editor/structureTab.js`, new `src/ui/editor/{zoneCard,mechControls,massingControls,bulkheadControls}.js` | Shrink `structureTab.js` from **1,287 LOC → cohesive sub-modules**; replace duplicated imperative DOM builders with schema-driven field descriptors; clear cognitive-complexity warnings in owned files. |
| **D — Renderer & Ribbon Modularization** | `src/render/buildingRenderer.js`, new `src/render/{mechanicalRenderer,massingRenderer}.js`, `src/ui/ribbon.js` | Split mechanical & tapered massing rendering out of `buildingRenderer.js`; migrate `ribbon.js` from DOM scraping/`clickById` to direct command & state bindings; clear `npm run lint` findings in owned files. |
| **E — Incremental Type Rollout** *(After A)* | `// @ts-check` + JSDoc `@import` annotations across Layer 1 (`src/*.js`, `src/names/*.js`), Layer 2 (`src/app/skylineCommands.js`, `src/app/autosaveController.js`, `src/history/*`, `src/storage*`, `src/uiPrefs.js`), and Layer 3 (`src/interaction*`, `src/renderer.js`, `src/render/*`) | Enable strict typechecking module-by-module against `src/types/interface.ts` while keeping `npm run typecheck` and `npm test` green at every step. |

---

## 6. Multi-Agent Rules & Verification Gate

1. **Strict File Ownership:** Never edit files outside your assigned workstream to avoid merge conflicts.
2. **Zero Behavioral Regressions:** All existing user features, shortcuts, exports, and savefile schemas must remain 100% compatible.
3. **Mandatory Verification Gate before completing any workstream:**
   - `npm test` passes (all **94+ tests**, including `tests/architecture.test.js`, `0` failures).
   - `npm run lint` passes with `0` errors in touched/new files (and reduced cognitive-complexity warnings).
   - `npm run typecheck` (`tsc --noEmit`) passes with `0` errors.
   - Any change touching UI, rendering, or interaction (`Workstreams B, C, D`) must be verified in a live browser on both `/` (Classic UI) and `/ribbon.html` (Pro Ribbon UI) with `0` console/page errors.
