# Headless Multi-Layer Performance Harness — Short Design

## Intent & Why
Before designing v0.8.0's architectural massing and multi-layer system, we need real DevTools memory and rendering measurements for **500 total buildings** under two layer configurations:
- **5 layers × 100 buildings/layer** (500 total)
- **10 layers × 50 buildings/layer** (500 total)

The engine currently hardcodes a 2-layer enum (`['background', 'foreground']`) and a 100-building cap. Un-hardcoding both internally lets us stress-test up to 10 layers and 500+ buildings without exposing unfinished multi-layer controls to end users.

## Goals
1. **Un-hardcode building cap:** Parameterize `createBuildingStore(initialBuildings, { maxBuildings })`, defaulting to `LIMITS.MAX_BUILDINGS_PER_SAVE` (`100`) for normal app usage and overridable (e.g. `500` or `Infinity`) in tests/benchmarks.
2. **Un-hardcode layer system (internal, max 10):** Support up to `LIMITS.MAX_LAYERS = 10` ordered depth layers in `constants.js`, `buildingSchema.js`, `buildingGeometry.js`, `buildingStore.js`, and `renderer.js`, while keeping `'background'` and `'foreground'` aliases 100% backward-compatible.
3. **Compare both caching strategies:** Support `layerCacheMode: 'single' | 'per-layer'` in `renderSkyline()` (default `'single'`):
   - `'single'`: single offscreen static scene canvas, multi-pass across active layers back-to-front.
   - `'per-layer'`: one offscreen canvas per active layer (plus sky/grid/ground backdrop canvas), redrawing only dirty layers when buildings change and compositing onto the main canvas.
4. **Minimal headless benchmark harness:** Add `/bench.html` and `src/bench/headlessBench.js` importing only `buildingStore`, `camera`, `renderer`, and `fpsCounter` (no Classic/Ribbon UI, no `localStorage`, no tooltips). Incrementally create buildings while panning the camera, then continue panning afterward, exposing metrics via `window.__skylineBench` and URL query params.
5. **DevTools profiling:** Run both scenarios (`5 × 100` and `10 × 50`) across both cache modes and report JS heap memory, canvas memory estimate, FPS, 1% low, and average/p95 `renderSkyline` CPU time.

## Non-Goals & Anti-Goals
- Do **not** expose >2 layers or >100 buildings in `index.html` or `ribbon.html`.
- Do **not** break any existing `npm test` unit tests or savefile JSON/XML/ZIP compatibility.
- Do **not** pull DOM panels, autosave, or storage into the benchmark harness.

## Approaches Considered
1. **Single offscreen canvas, multi-pass:** Lowest canvas memory (1 buffer), minimal code, but redraws all visible layers whenever a building is added or the camera moves.
2. **Per-layer offscreen canvases:** Only redraws the modified layer on building creation (and prepares for future per-layer effects/parallax), but allocates `N` viewport-sized offscreen canvases and still invalidates all layers on camera pan.
3. **Chosen — Both modes behind `layerCacheMode: 'single' | 'per-layer'`:** Defaults to `'single'` (zero behavioral change for users) while letting the headless harness benchmark both strategies back-to-back on `5 × 100` and `10 × 50` so 0.8.0's architecture is chosen from real DevTools data.

## Key Implementation Calls (Defaults)
- **Layer IDs & ordering:** Keep `BUILDING_LAYERS = ['background', 'foreground']` for UI/compat. Add `LIMITS.MAX_LAYERS = 10`, `normalizeLayer(raw)` accepting `'background'`, `'foreground'`, `'layer-0'..'layer-9'`, or integers `0..9`, and `getLayerOrder(layer)` (`'background' → 0`, `'foreground' → 1`, `'layer-k' → k`). Render loops sort active layers ascending (back-to-front); `hitTestBuildings` tests descending (front-to-back).
- **Per-layer invalidation:** Pass optional `layerVersions` (map/object of `layerId → version`) into `renderSkyline()`; in `'per-layer'` mode, a layer canvas only redraws if its own version or camera/viewport/theme changed.
- **Benchmark motion profile:** Phase 1 (create + pan): add buildings incrementally across layers (round-robin, spread along world X) while continuously panning the camera back and forth; Phase 2 (pan-only cruise): continue panning across the full 500-building skyline for ~300 frames to measure steady-state pan performance and memory stability.

## Verification
- `npm test` passes with 0 failures, including new unit tests for `maxBuildings`, 10-layer normalization/ordering/hit-testing, and `per-layer` vs `single` rendering.
- Run the live benchmark in Chrome with DevTools profiling and report comparative memory and performance numbers.
