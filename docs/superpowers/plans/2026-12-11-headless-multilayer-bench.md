# Headless Multi-Layer Performance Harness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un-hardcode Skyline Studio's 2-layer and 100-building engine caps internally (supporting up to 10 layers and 500+ buildings without changing user-facing UI), add a `'per-layer'` offscreen canvas cache mode alongside `'single'` in `renderer.js`, and build & run a minimal headless browser benchmark comparing `5 × 100` and `10 × 50` across both cache modes.

**Architecture:** Extend the pure domain modules (`constants.js`, `buildingSchema.js`, `buildingGeometry.js`, `buildingStore.js`) with parameterized `maxBuildings` and normalized 0–9 depth layers while keeping `'background'`/`'foreground'` aliases intact. Extend `renderer.js` with an opt-in `layerCacheMode: 'single' | 'per-layer'` pool (default `'single'`) and per-layer version tracking. Wire a minimal standalone `/bench.html` + `src/bench/headlessBench.js` harness importing only store, camera, renderer, and FPS/memory telemetry, then execute the 4 benchmark runs in the live browser.

**Tech Stack:** Zero-dependency vanilla ES Modules, HTML5 Canvas 2D, Node built-in test runner (`node --test`), `node server.mjs`, built-in browser control.

**Spec:** [2026-12-11-headless-multilayer-bench-design.md](file:///Users/mokou/.gemini/antigravity/scratch/skyline-studio/docs/superpowers/specs/2026-12-11-headless-multilayer-bench-design.md)

## Global Constraints
- Zero npm runtime dependencies; all pure logic modules must remain runnable in Node without DOM globals (`npm test` passes with 0 failures).
- Keep user-facing Classic (`index.html`) and Pro Ribbon (`ribbon.html`) UIs strictly on 2 layers (`background`, `foreground`) and default 100-building save cap.
- Preserve 100% backward compatibility with existing `'background'` and `'foreground'` savefiles, exports, and unit tests.
- Benchmark harness (`/bench.html`) must import only minimum necessary components (`buildingStore`, `camera`, `renderer`, `fpsCounter`) — no editor panels, tooltips, `localStorage`, or autosave.
- `skyline-studio` is not a git repo; skip `git commit` steps and verify via `npm test` after each task.

## Review Focus
1. **Out-of-range or unknown layer inputs** (`-1`, `10`, `'layer-10'`, `'foo'`, `null`) must safely normalize to `'foreground'`, while `'background'` → order `0`, `'foreground'` → order `1`, `'layer-0'..'layer-9'` or integers `0..9` → order `0..9`.
2. **`maxBuildings` cap consistency** — both `store.add()` and `store.replaceAll()` must honor the configured `maxBuildings` option (defaulting to `LIMITS.MAX_BUILDINGS_PER_SAVE = 100`).
3. **Layer canvas pool cleanup** — switching from 10 layers to 5 layers (or calling `resetLayerCaches()`) in `'per-layer'` mode must release unused offscreen canvases so canvas memory does not leak across benchmark runs.
4. **Node/non-DOM fallback** — `renderSkyline()` in both `'single'` and `'per-layer'` modes must work cleanly when `document` is undefined (no crash when unit-tested with a mock 2D context).
5. **World X coordinate clamping** — placing 500 buildings across 5 or 10 layers must keep every building's `x` strictly within `[LIMITS.MIN_X, LIMITS.MAX_X]` (`[-2000, 12000]`) so buildings don't stack on the clamp boundary.

---

### Task 1: Un-hardcode 10-Layer System & `maxBuildings` in Domain Modules

**Files:**
- Modify: `src/constants.js`
- Modify: `src/buildingSchema.js`
- Modify: `src/buildingGeometry.js`
- Modify: `src/buildingStore.js`
- Modify: `src/model.js`
- Test: `tests/multilayer.test.js`

**Interfaces:**
- Consumes: existing `LIMITS`, `BUILDING_LAYERS` in `src/constants.js`
- Produces:
  - `LIMITS.MAX_LAYERS = 10` and `INTERNAL_BUILDING_LAYERS = Object.freeze(['layer-0', ..., 'layer-9'])` in `src/constants.js`
  - `normalizeLayer(raw) -> string` and `getLayerOrder(layer) -> number` in `src/buildingSchema.js` (re-exported via `src/model.js`)
  - `getOrderedActiveLayers(buildings) -> string[]` in `src/buildingGeometry.js` (back-to-front ascending by `getLayerOrder`)
  - `createBuildingStore(initialBuildings = [], { maxBuildings = LIMITS.MAX_BUILDINGS_PER_SAVE } = {})` in `src/buildingStore.js`, plus `getLayerVersions() -> Record<string, number>` (tracks per-layer mutation counters for `'per-layer'` caching)

- [ ] **Step 1: Write failing unit tests in `tests/multilayer.test.js`**

Test cases:
- `normalizeLayer` accepts `'background'`, `'foreground'`, `'layer-0'`..`'layer-9'`, and integers `0..9` (mapping integer `k` to `'layer-k'`); rejects `-1`, `10`, `'layer-10'`, `'unknown'`, `null` by returning `'foreground'`.
- `getLayerOrder` returns `0` for `'background'` and `'layer-0'`, `1` for `'foreground'` and `'layer-1'`, `9` for `'layer-9'`.
- `hitTestBuildings` with overlapping buildings across `'layer-0'`, `'layer-4'`, `'layer-9'` returns `'layer-9'` first (front-to-back), and with `'background'` + `'foreground'` returns `'foreground'` first.
- `createBuildingStore([], { maxBuildings: 500 })` adds 500 buildings (501st returns `null`), `replaceAll` with 500 buildings keeps all 500, while default `createBuildingStore()` still caps at `100`.
- `store.getLayerVersions()` increments only the affected layer's version on `add`, `update`, and `remove` (and both old and new layers when a building changes layer).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/multilayer.test.js`
Expected: FAIL (`normalizeLayer` / `getLayerOrder` not exported).

- [ ] **Step 3: Implement layer constants & helpers in `src/constants.js`, `src/buildingSchema.js`, `src/buildingGeometry.js`, `src/buildingStore.js`, `src/model.js`**

- In `src/constants.js`: keep `BUILDING_LAYERS = Object.freeze(['background', 'foreground'])` unchanged; add `MAX_LAYERS: 10` to `LIMITS` and export `INTERNAL_BUILDING_LAYERS = Object.freeze(Array.from({ length: 10 }, (_, i) => \`layer-${i}\`))`.
- In `src/buildingSchema.js`: implement `normalizeLayer(raw)` and `getLayerOrder(layer)`; use `normalizeLayer(raw.layer)` inside `normalizeBuilding`.
- In `src/buildingGeometry.js`: export `getOrderedActiveLayers(buildings)` (deduplicated active layer IDs sorted ascending by `getLayerOrder`, tie-breaking `'background'` before `'layer-0'` if ever mixed); update `hitTestBuildings` to iterate `getOrderedActiveLayers(buildings)` in reverse (front-to-back).
- In `src/buildingStore.js`: accept optional second argument `{ maxBuildings = LIMITS.MAX_BUILDINGS_PER_SAVE } = {}` (clamped/validated so `Infinity` or positive integers work); use `normalizeLayer(partial.layer)` in `add()`; apply `maxBuildings` in initial slice, `add()`, and `replaceAll()`; track `layerVersions` map and expose `getLayerVersions()`.
- In `src/model.js`: re-export `INTERNAL_BUILDING_LAYERS`, `normalizeLayer`, `getLayerOrder`, `getOrderedActiveLayers`.

- [ ] **Step 4: Run full test suite to verify pass and zero regressions**

Run: `npm test`
Expected: All existing tests + `tests/multilayer.test.js` pass with 0 failures.

---

### Task 2: Dual-Mode Multi-Layer Renderer (`'single'` vs. `'per-layer'`)

**Files:**
- Modify: `src/render/canvasPrimitives.js`
- Modify: `src/renderer.js`
- Test: `tests/renderer.test.js`

**Interfaces:**
- Consumes: `getOrderedActiveLayers(buildings)` and `getLayerOrder(layer)` from `src/buildingGeometry.js` / `src/buildingSchema.js`
- Produces:
  - `createLayerCachePool()` in `src/render/canvasPrimitives.js` returning `{ getContext(id, pixelW, pixelH), getCanvas(id), isHit(id, key), markKey(id, key), pruneExcept(activeIds), clear(), getStats() }`
  - `renderSkyline(ctx, state)` in `src/renderer.js` accepting optional `layerCacheMode = 'single' | 'per-layer'` (default `'single'`) and `layerVersions = null`
  - `getRendererCacheStats() -> { mode, canvasCount, estimatedBitmapBytes }` and `resetRendererCaches()` in `src/renderer.js`

- [ ] **Step 1: Add failing renderer tests in `tests/renderer.test.js`**

Test cases:
- `renderSkyline` renders buildings across 5 layers (`layer-0`..`layer-4`) in back-to-front order (verify draw order via mock 2D context in Node without `document`) in both `layerCacheMode: 'single'` and `layerCacheMode: 'per-layer'`.
- `createLayerCachePool` tracks hits/misses per layer ID, `pruneExcept(new Set(['layer-0', 'layer-1']))` drops stale layer entries, and `getStats()` reports accurate `canvasCount` and `estimatedBitmapBytes` (`width * height * 4`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/renderer.test.js`
Expected: FAIL (`createLayerCachePool` / `getRendererCacheStats` not exported).

- [ ] **Step 3: Implement `createLayerCachePool` in `src/render/canvasPrimitives.js` and dual-mode multi-layer rendering in `src/renderer.js`**

- In `src/render/canvasPrimitives.js`: implement `createLayerCachePool()` managing a `Map<string, { canvas, ctx, lastKey }>` with `clearRect` on redraw, `pruneExcept(activeIds)` deleting inactive entries and zeroing `canvas.width = canvas.height = 0` to release backing stores immediately, and `getStats()`.
- In `src/renderer.js`:
  - Update `renderStaticScene` (`'single'` mode) to iterate `getOrderedActiveLayers(buildings)` instead of hardcoded `['background', 'foreground']`, passing `isBackground: getLayerOrder(passLayer) === 0`.
  - Add `'per-layer'` path: cache sky+grid+ground in a `'__backdrop__'` pool entry keyed by camera/viewport/theme; for each active layer in `getOrderedActiveLayers(buildings)`, key its pool entry by `layerVersion` (from `layerVersions?.[layerId] ?? buildingsVersion`) + camera/viewport/theme; clear and redraw only dirty layer canvases; prune unused layer canvases; composite backdrop then each layer canvas onto `ctx`.
  - Export `getRendererCacheStats()` and `resetRendererCaches()`.

- [ ] **Step 4: Run full test suite**

Run: `npm test`
Expected: All tests pass with 0 failures.

---

### Task 3: Minimal Headless Benchmark Harness (`/bench.html` & `src/bench/headlessBench.js`)

**Files:**
- Create: `src/bench/headlessBench.js`
- Create: `bench.html`
- Test: `tests/bench.test.js`

**Interfaces:**
- Consumes: `createBuildingStore` (`src/buildingStore.js`), `createCamera`, `panCamera` (`src/camera.js`), `renderSkyline`, `getRendererCacheStats`, `resetRendererCaches` (`src/renderer.js`), `createFpsTracker`, `readJsHeapMemoryMB` (`src/perf/fpsCounter.js`), `createSeededRng` (`src/math.js`)
- Produces:
  - Pure deterministic scenario builder & stats summarizer in `src/bench/headlessBench.js`:
    - `BENCH_PRESETS` (`'5x100'`: `{ layers: 5, perLayer: 100 }`, `'10x50'`: `{ layers: 10, perLayer: 50 }`)
    - `buildNextBenchBuildingSpec(index, { layers, perLayer, rng }) -> object` (deterministic building specs with `x` cleanly within `[0, 4800]`, varied widths/heights/tones/layers)
    - `summarizeBenchSamples(samples) -> { frames, avgFps, p95RenderMs, avgRenderMs, maxRenderMs, startHeapMB, peakHeapMB, endHeapMB }`
  - Browser runner `runHeadlessBenchmark({ canvas, layers, perLayer, layerCacheMode, createPerFrame, cruiseFrames, seed }) -> Promise<BenchReport>` attached to `window.__skylineBench` in `bench.html` (and auto-runnable via `?preset=5x100&mode=single&autorun=1` or `window.__skylineBench.runMatrix()`).

- [ ] **Step 1: Write failing unit tests in `tests/bench.test.js`**

Test cases:
- `buildNextBenchBuildingSpec` produces 500 specs for both `5×100` and `10×50` with exact layer distribution (`100` per layer for 5 layers, `50` per layer for 10 layers) and every `x` within `[0, 6000]` (well inside `[LIMITS.MIN_X, LIMITS.MAX_X]`).
- `summarizeBenchSamples` computes accurate `avgRenderMs`, `p95RenderMs`, `maxRenderMs`, and heap memory stats.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/bench.test.js`
Expected: FAIL (`src/bench/headlessBench.js` does not exist).

- [ ] **Step 3: Implement `src/bench/headlessBench.js` and minimal `bench.html`**

- `src/bench/headlessBench.js`:
  - Pure exports (`BENCH_PRESETS`, `buildNextBenchBuildingSpec`, `summarizeBenchSamples`) runnable in Node with zero DOM globals.
  - `runHeadlessBenchmark(options)`:
    - Resets renderer caches, creates fresh `createBuildingStore([], { maxBuildings: layers * perLayer })` and `createCamera(width, height)`.
    - **Phase 1 (Create + Pan):** Uses `requestAnimationFrame`; each frame adds `createPerFrame` (default `2`, so 250 frames to reach 500 buildings) buildings round-robin across the `layers` layers, pans the camera smoothly across the skyline, calls `renderSkyline` with `layerCacheMode` and `layerVersions: store.getLayerVersions()`, and records frame delta, `renderSkyline` CPU time (`performance.now()`), and `readJsHeapMemoryMB()`.
    - **Phase 2 (Pan-Only Cruise):** Continues panning back and forth across the full 500-building skyline for `cruiseFrames` (default `180` frames ≈ 3s at 60Hz), recording frame delta, render CPU time, and JS heap memory.
    - Returns structured `BenchReport` with `phase1`, `phase2`, `cacheStats` (`getRendererCacheStats()`), `buildingCount`, `layerCount`, `layerCacheMode`, and `totalElapsedMs`.
  - `runBenchMatrix(canvas)` runs all 4 combinations (`5×100` single, `5×100` per-layer, `10×50` single, `10×50` per-layer) sequentially with a short settle pause between runs and returns the full comparison array.
- `bench.html`: minimal HTML5 page with ONLY a `<canvas>` (1280×720) and a tiny `<pre id="bench-output">` status readout, exposing `window.__skylineBench = { run, runMatrix, getLastResult }`.

- [ ] **Step 4: Run full test suite**

Run: `npm test`
Expected: All tests pass with 0 failures.

---

### Task 4: Run Live Browser Benchmark & Verify Regressions

**Files:**
- None (verification & live browser profiling)

- [ ] **Step 1: Start local dev server**

Run: `node server.mjs` (background daemon on port `4173`).

- [ ] **Step 2: Run the 4-way benchmark matrix via the browser subagent**

Delegate to `browser` subagent:
- Open `http://127.0.0.1:4173/bench.html`.
- Execute `window.__skylineBench.runMatrix()` (covering `5×100` single, `5×100` per-layer, `10×50` single, `10×50` per-layer) and capture the full JSON results (FPS, avg/p95/max render CPU ms, JS heap start/peak/end MB, offscreen canvas count & bitmap MB) plus any console errors.
- Also verify `http://127.0.0.1:4173/` (Classic UI) and `http://127.0.0.1:4173/ribbon.html` (Pro Ribbon UI) load with zero console errors and still show only the 2 user-facing layers.

- [ ] **Step 3: Stop dev server and present comparative performance & memory report**

Summarize the 4-way benchmark table clearly so the user can pick the 0.8.0 multi-layer architecture with real data.
