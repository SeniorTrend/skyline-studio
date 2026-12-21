# Building features and engineering review

[Workstreams](workstreams.md) · [Document v2 draft](document-v2.md) · [Verification](../README.md#run-the-development-checks)

## Which code changes when a building changes?

A tab presents a feature. The domain owns its meaning and the storage adapter owns its representation. Moving a control between tabs should never require a save migration.

| Feature | Authored data | Domain owner | UI owner |
| --- | --- | --- | --- |
| General | Key, name, layer, placement, site width, visibility, locks and edit flags | [general.ts](../src/building/general.ts) | [generalTab.js](../src/ui/editor/generalTab.js) |
| Zones | Floor zones, order, profiles and divider settings | [zones.ts](../src/building/zones.ts), [zoneEdits.ts](../src/building/zoneEdits.ts) and [zoneHierarchy.ts](../src/building/zoneHierarchy.ts) | [zonesTab.js](../src/ui/editor/zonesTab.js) |
| Structure | Taper Sets and roof bulkhead | [structure.ts](../src/building/structure.ts) | [structureTab.js](../src/ui/editor/structureTab.js) |
| Facade | Palette tone or clamped custom colour | [facade.ts](../src/building/facade.ts) | [facadeTab.js](../src/ui/editor/facadeTab.js) |

[Building contracts](../src/types/domain.ts) distinguish partial input, authored values and resolved geometry. The [schema facade](../src/buildingSchema.ts) normalizes placement before Structure calculates floors and fits the bulkhead. General can display roof height without owning it. The [storage adapter](../src/storage/buildingSections.ts) copies authored values and preserves flat v1 field order for history comparisons.

Example change — a new facade colour rule belongs in the Facade normalizer. A new control for the same rule belongs in the Facade controller. A new **persisted property** also needs a typed owner, serialization, a migration decision and a round-trip test. Check that a facade-only edit leaves General, Zones and Structure unchanged.

## Review by responsibility

- **Single responsibility.** Name the decision that belongs here and a change that should leave this code untouched. A factory can own instance state, composition and cleanup. Extract decisions that require unrelated domain knowledge.
- **Open–closed.** When a new behaviour requires repeating the same case in several handlers, consider a strategy or state handler. Keep gesture precedence, active pointer ownership and cancellation in one machine.
- **Substitution.** Run the same behavioural tests for interchangeable adapters. Check error handling, mutation and ordering as well as return types.
- **Interface segregation.** Give a tab its controls and allowed edits. For example, a zone field can update a zone and request a refresh. It cannot delete a building. See the [editor contracts](../src/types/editor.ts).
- **Dependency inversion.** The composition root supplies storage and DOM services. Keep rules executable in Node with plain input. Introduce an adapter when an actual boundary needs one.

[Architecture tests](../tests/architecture.test.js) follow transitive imports. Building features cannot reach the store, application commands or persistence. Tabs cannot import each other or reach history, preferences or storage. The browser entry point must resolve directly to JavaScript.

The [four reuse cases](workstreams.md#reuse-goal) separate reading, rendering, editing and history. A [floor query](../src/building/floorQuery.ts) reads resolved edges directly. [Zone commands](../src/app/zoneCommands.ts) apply explicit settings over inherited defaults. The host decides when to record history. The [headless session](../src/app/zoneSession.ts) records each successful addition, while [Studio](../src/app/workspaceSession.js) also handles gesture transactions and savefile switches.

## Control-flow audit

Baseline commit `02b34bc`. Scores below are per function, including separately named callbacks on their own rows. ESLint classic cyclomatic complexity counts paths including optional chains and defaults. SonarJS cognitive complexity gives more weight to nested decisions. Neither score measures how many decisions belong together.

| Function | Cyclomatic | Cognitive | Decision |
| --- | ---: | ---: | --- |
| `normalizeBuilding` | 33 → 2 | 18 → 0 | Compose the three normalizers. The extracted `resolveStructure` scores 15 / 10. |
| `resolveInheritedZoneSpec` | 28 | 6 | Choose the source and apply defaults. Resolve placement and taper separately from mechanical appearance. |
| `computeBuildingFloors` | 18 | 13 | Keep the first member, height and starting width of each Taper Set local to one geometry calculation. |
| `normalizeZone` | 36 → 13 | 14 → 6 | Isolate floor defaults, profile and mechanical settings. |
| Store `addZone` | 37 → 12 | 20 → 8 | The store owns keys and insertion. `createZoneForStack` owns creation defaults and scores 8 / 2. |
| `syncPanelLayout` | 25 | 19 | Next GUI extraction. Calculate layout before applying DOM, camera and Ribbon updates. |
| `onPointerMove` | 20 | 18 | Define gesture and command contracts before moving editing behaviours out of the dispatcher. |
| `tryStartResize` | 19 | 18 | Keep the lock check and the decision to start a transaction together. |
| Former `updateZone` map callback | 13 | 17 | Removed. The store now applies a patch from `planZoneEdit` (6 / 4). `mergeZoneEdit` protects the lobby and synchronizes mechanical widths (6 / 3). |
| `fitZoneToHeightBudget` | 7 | 5 | Share one calculation in tenths of a metre across loading, insertion and editing. |
| `jumpTo` | 14 | 14 | Keep branch traversal together. Protect it with history tests. |

To reproduce the audit, temporarily lower the reporting thresholds on the command line. A missing cognitive score at threshold zero means zero. These diagnostic thresholds do not change CI.

```sh
npx --no-install eslint src/buildingSchema.ts src/buildingInheritance.ts src/buildingGeometry.ts src/building src/buildingStore.js src/interaction.js src/ui/studio/mountWindows.js src/history/timeline.js --rule 'complexity: [warn, 0]' --rule 'sonarjs/cognitive-complexity: [warn, 0]'
```

## TypeScript and delivery

Run `npm run typecheck` for strict checks with isolated modules and erasable syntax. The check emits no files. Keep shared contracts in `src/types` and consume them through JSDoc or whole `import type` statements.

1. Move one implementation into a sibling `.ts` file. Use named exports and keep explicit relative `.js` paths for its runtime dependencies.
2. Leave a one-line Node facade at the original path. For example, [camera.js](../src/camera.js) contains exactly `export * from './camera.ts';`. Node 24 follows it and runs [camera.ts](../src/camera.ts) directly. TypeScript resolves the implementation for checking. The architecture suite checks the facade separately.
3. The [development server](../server.mjs) and [Pages build](../scripts/build.mjs) share a [module reader](../scripts/browserModules.mjs). It replaces each facade with its implementation at the same `.js` URL, removing only type syntax. Node 24 currently prints an experimental warning for `stripTypeScriptTypes`. The browser receives native ES modules.
4. Run `npm test`, `npm run lint -- --max-warnings=0`, `npm run typecheck` and `npm run build`. Tests walk both source and packaged imports, reject missing modules and compare camera and seeded skyline results. Check both interfaces when changing how browsers load the application.

## Shared typography

[Classic](../styles.css) defines the scale and [Ribbon](../ribbon.css) imports it. At a browser default of 16 px and 100% Interface Scale, use these roles.

| Role | CSS size | Usual weight |
| --- | --- | --- |
| Window title | 16 px | Semibold |
| Section heading | 15 px | Semibold |
| Body and input | 14 px | Regular |
| Building name | 14 px | Medium |
| Label, tab and control | 13 px | Medium, semibold when selected |
| Compact Ribbon tab and command | 12 px | Medium, semibold when selected |
| Caption | 12 px | Regular |

At 57 rem or less, the Ribbon uses compact commands and places the zoom buttons below Reset View. Keep the editor and numeric inputs at their usual sizes. Let the command band scroll when extra space is needed.

Use the shared regular (400), medium (500) and semibold (600) weight tokens. Keep tabular numerals for dimensions. Respect browser font preferences. Caption and control sizes have a 12 px floor, and mobile inputs have a 16 px floor. Test narrow panels independently of viewport width.

Interface Scale belongs to browser preferences. Only the interface consumes the scale. The camera keeps its world units, the renderer uses [12 px annotations](../src/render/typography.js), and the device pixel ratio controls bitmap resolution. Preserve the browser’s modified zoom shortcuts.
