# Architecture and maintenance plan

[Product roadmap](../ROADMAP.md) · [Project overview](../README.md)

**Goal for v0.8.x** — Load and draw an existing skyline without loading either editor. Classic and Ribbon must still edit the same documents with the same results. The editor-free check is a test fixture, with no new public interface.

Work down the groups in order. Take one responsibility at a time, keep existing imports working during each split, and check an item after verification. A checked item describes the working tree. See the [changelog](../CHANGELOG.md) for releases.

## 1. Guardrails and Ribbon decoupling

- [x] Reject circular static imports and re-exports, including cycles through compatibility modules.
- [x] Detect indirect dependencies from domain modules into the UI, application entry point or renderer.
- [x] Restrict browser globals in pure modules and fail CI on lint warnings.
- [x] Give Ribbon direct access to shared commands and state. Remove simulated clicks, DOM scraping and observation of Classic controls.
- [x] Derive Paste availability and building capacity from the store even when search hides buildings.
- [x] Handle Escape in the deletion prompt without clearing the building selection.
- [ ] Record baseline results from the existing benchmark for a small skyline and a full 100-building scene using the same viewport, zoom and pixel ratio.

## 2. Incremental type checking

Keep JavaScript modules directly runnable in browsers and Node. TypeScript is a development tool. No bundler, runtime dependency or production compilation step is required for this plan.

- [ ] Add TypeScript as a direct development dependency and define `npm run typecheck` with strict checks, `allowJs`, `checkJs: false`, `noEmit` and matching NodeNext module and resolution settings.
- [ ] Check one pure JavaScript module with JSDoc and `// @ts-check`. Verify that a deliberately invalid call fails locally before enabling the check in CI.
- [ ] Extend dependency checks to TypeScript files and distinguish type-only imports from runtime dependencies.
- [ ] Organize contracts by domain under `src/types/`. Use discriminated unions for alternatives such as Angle and Fit Top Width, with exhaustive handling of each case.
- [ ] Type constants, math helpers and camera calculations.
- [ ] Type normalization, resolved geometry and generation.
- [ ] Type store operations, commands, history and persistence boundaries.
- [ ] Type rendering, interaction states and controller dependencies.
- [ ] Type the remaining UI modules and application wiring.

## 3. Document and geometry boundaries

A saved zone can request **Follow Below**. Geometry resolves its actual edges. The editor tracks which field has focus. Only the first belongs in the authored zone.

- [ ] Separate authored data, calculated results and transient interaction state in the contracts.
- [ ] Compose zone records from related fields for floors, footprint, taper and appearance. Keep mechanical-only settings on the mechanical variant.
- [ ] Define nested updates so editing one field preserves its siblings and earlier history snapshots.
- [ ] Separate normalization, default selection and inheritance from geometry calculations behind the existing public exports.
- [ ] Keep one source for resolved floor edges, zone segments, voids and bulkhead bounds. Check drawing, handles, hit tests and export against the same fixtures.
- [ ] Keep persistent keys and cross-document references distinct. Translate legacy fields at the storage boundary and preserve existing JSON, XML and ZIP formats.
- [ ] Test old documents with explicit vertical mechanical bands alongside newly inherited slopes. Loading a document must preserve authored angles.

## 4. Application wiring and shared commands

Reduce `src/app.js` to creating modules, connecting their dependencies and disposing of them. Extract each controller with tests for the behaviour it owns.

- [ ] Extract workspace loading, savefile switching and autosave coordination.
- [ ] Isolate history recording, transaction boundaries and restoration. Verify one user edit produces one undo step.
- [ ] Centralize command availability, selection and existing building clipboard rules across keyboard, menus and both interfaces.
- [ ] Separate keyboard routing and focus handling from canvas gestures.
- [ ] Extract camera coordination and context menus.
- [ ] Extract window docking, floating, resizing and layout persistence.
- [ ] Isolate tour, dialog and notification lifecycles.
- [ ] Extract drafting, reference image cleanup and visual export coordination.
- [ ] Give every controller a cleanup path. Test cancellation on blur, close, document change and repeated setup and teardown.

## 5. Independent viewing and rendering

- [ ] Separate document reading from browser storage, IndexedDB and autosave so a supplied document can load in memory.
- [ ] Separate camera navigation from building movement, resizing and drafting gestures.
- [ ] Allow rendering without selections, editing handles, tooltips or editor event listeners.
- [ ] Split `src/render/buildingRenderer.js` into massing, facade, mechanical bands, dividers and crown drawing while preserving paint order.
- [ ] Separate pure SVG generation from browser canvas encoding and file downloads.
- [ ] Separate frame timing calculations from the optional on-screen diagnostics.
- [ ] Prove a minimal fixture can read, resolve, draw, pan and zoom a skyline without importing editor modules or writing to storage.

## 6. Editor internals and layout fixes

Keep the current tab layout during extraction. The proposed zone navigator and tab redesign belong to the product roadmap.

- [ ] Split `src/ui/editor/structureTab.js` into zone cards, floor controls, footprint, taper controls, Taper Sets, mechanical styles, dividers and bulkhead controls.
- [ ] Share repeated inputs, lists and validation across Classic and Ribbon once a second use establishes the common behaviour.
- [ ] Separate architectural glossary content from tooltip positioning and dismissal.
- [ ] Update changed list rows in place and preserve focus, text selection and scroll position.
- [ ] Fix narrow Outliner rows. Hide the mechanical label first, then zone count, height and colour swatch before truncating the name. Keep selection, visibility and lock controls usable.
- [ ] Verify the narrow floating panel case where **2nd & Seneca** disappears and **Mechanical** overlaps the visibility control. Repeat docked and in both interfaces.
- [ ] Check keyboard focus, modal focus containment, Escape, contrast, forced colours and reduced motion in both interfaces.

## 7. Verification before feature work resumes

Apply the relevant checks during each extraction. Use this final pass to catch regressions across module boundaries.

- [ ] Run deterministic tests for scaling, height and capacity limits, protected lobbies, mechanical widths, roof placement and layer hit order.
- [ ] Exercise editing, undo, redo, savefile switching, autosave and export round trips together.
- [ ] Confirm scene changes invalidate the cache, overlay changes reuse it and idle views schedule no continuous rendering with diagnostics off.
- [ ] Compare benchmark results with the baseline. Investigate regressions before adding another cache.
- [ ] Run `npm test`, `npm run lint -- --max-warnings=0` and the new type check in CI.
- [ ] Check real pointer gestures, dialog focus, storage after reload and console errors on both `/` and `/ribbon.html`.

**Scope boundary** — Leave new editing workflows, save format revisions and simulation for separate decisions. The core uses plain data, small functions and explicit dependencies. An entity-component-system framework is unnecessary for this work.
