# Skyline Studio development plan

Start with the [release plan before v0.10](../ROADMAP.md#before-v010) for milestones, status and open proposals. This document covers engineering priorities and how features fit together. The [architecture plan](architecture-plan.md) records the foundation already in place.

## Eight workstreams

| Workstream | Responsibility |
| --- | --- |
| 1. Maintenance | Fix regressions, clipping, unreachable controls, accessibility issues and browser compatibility problems across Classic and Ribbon. |
| 2. Architecture and refactoring | Separate domain logic, application commands, rendering and UI wiring. Split large modules where responsibilities diverge and enforce dependency boundaries. |
| 3. TypeScript migration | Type shared contracts first, then port modules incrementally. Compose zone properties and use discriminated unions for behavior that varies by zone kind. |
| 4. GUI design system | Standardize type sizes by role, spacing, colors and icons. Build reusable controls, windows and responsive layouts that work without skyline data. |
| 5. Editor infrastructure | Share selection, clipboard, drag-and-drop, context menus and commands across surfaces. Keep building and zone rules in their respective command handlers. |
| 6. Domain and rendering | Keep geometry, generation and rendering usable outside the editor. Extend setbacks and tapering toward notching and support more than two layers. |
| 7. Data and history | Preserve save compatibility as workspace import, selective export, persistence and branching history evolve. |
| 8. Engineering quality | Maintain regression and integration tests, targeted browser checks, performance measurements, SonarQube, CI/CD and documentation. |

## Priorities

| Priority | Workstreams | First outcome |
| --- | --- | --- |
| P0, continuous | 1 Maintenance and 8 Engineering quality | Keep both surfaces usable and verify changes throughout each phase. |
| P1 | 2 Architecture, 3 TypeScript and 7 Data | Establish feature ownership, checked contracts and a portable document design. |
| P2 | 4 GUI and 5 Editor | Share layout, controls, editing behaviour and commands. |
| P3 | 6 Domain and rendering | Extend architectural features once their dependencies are ready. |

### Phase 1 — Technical foundation

The first cycle covers the [responsibility audit and engineering guidelines](feature-boundaries.md), strict type checks, building schema decomposition, the [v2 package draft and measurements](document-v2.md), and shared typography. Typography can proceed independently of the data changes. Track implementation in the [roadmap](../ROADMAP.md#first-workstream-cycle).

The [P1 engineering checklist](../ROADMAP.md#p1-engineering-work) tracks the move from checked JavaScript to TypeScript implementations. The first group covered numeric helpers, camera math, zone rules and the authored sections used by storage. The second covered the building schema, defaults, inheritance, geometry, skyline generation, naming and presets. Next come the store, remaining commands, history and persistence. Keep the [four reuse cases](#reuse-goal) and [delivery checks](feature-boundaries.md#typescript-and-delivery) working as each group moves.

### Phase 2 — Shared application infrastructure

Follow the [proposed Building Editor milestones](../ROADMAP.md#proposed-building-editor-milestones) for the sequence of refactoring and feature releases. The hierarchy is an optional navigation pane beside the editor. Its placement and visibility are independent of whether the canvas shows one building or the full skyline.

In v0.8.3, [editor selection](../src/app/editorSelection.js) owns the current building and zone keys. [Building edits](../src/app/buildingEdits.js) checks locks and reports successful edits to the workspace session. The session owns undo transactions for drags. The editor, keyboard, menus and canvas use the same commands in Classic and Ribbon.

Follow the [v0.9 drag and drop roadmap](../ROADMAP.md#drag-and-drop-roadmap) before extracting Massing and Crown. Start with the existing [panel gestures](../src/ui/studio/panelGesture.js). A cancelled drag currently reaches the same end callback as a release, so distinguish cancellation from a committed drop before sharing the controls with lists.

#### Typed drag and drop

In [v0.9.1](../ROADMAP.md#v091--drag-settings-and-cancellation), define the shared gesture states in TypeScript. Add each drag source together with its allowed destinations and resulting action in the corresponding release. Use a discriminated union so a zone drag cannot be paired with a savefile target. The **Drag from** preference only changes where a gesture starts.

| Drag source | Allowed destination | Result on release |
| --- | --- | --- |
| Outliner header | Floating position or left dock | Save window layout in local preferences |
| Building Editor header | Floating position or right dock | Save window layout in local preferences |
| Diagnostics header | Floating position within the stage | Save the window position |
| Hierarchy header | Left or right inside the Building Editor | Save the pane side. [Independent docking](../ROADMAP.md#proposals-under-discussion) remains open. |
| Zone row in either list | A gap in the same building’s stack above the protected lobby | Move the zone once and record one undo step |
| Savefile row | A position in the same workspace’s file list | Call `reorderSave` and preserve each savefile’s history |
| Outliner building row | A position within the same layer in manual order, with search inactive | Save local list order. Keep coordinates and paint order unchanged. |

Share pointer capture, cancellation and cleanup. Keep window bounds and row insertion calculations separate and testable without the DOM.

1. **Preview.** Keep the grabbed point under the active pointer. Show the permitted dock or insertion line. Recalculate after scrolling and clear the indicator outside valid targets.
2. **Release.** Recheck the source and target keys, current save, locks and list boundaries. Apply the displayed destination once. For example, dragging a zone up two rows in the roof-to-base list must give the same result as pressing **Higher** twice, with one undo step.
3. **Cancel.** Restore the starting state if the target becomes invalid or the gesture is interrupted. Cancelled and unchanged drops leave preferences, workspace order and history untouched.

When implementing each increment, check valid and invalid pairings with TypeScript, test gesture transitions and drop calculations in Node, and verify persistence and undo through the commands. In Classic and Ribbon, run targeted browser tests for pointer alignment, scrolling, cancellation and keyboard alternatives at the [planned viewport sizes](../ROADMAP.md#drag-and-drop-roadmap).

### Phase 3 — Application workflows

Use the shared controls and persistence contracts for the editor, transfer dialogs and history views.

| Feature | Prerequisite |
| --- | --- |
| Building Editor overhaul and optional zone hierarchy | Responsive controls, shared selection and editing commands |
| Optional building-only editing | A single-building renderer and editor that can mount without starting skyline tools, with shared document history and independent camera state |
| Native documents and workspace backups | Tested archive readers, versioned validation and legacy adapters |
| Multi-step undo, History panel and branch graph | One history model that preserves alternative edits |
| Workspace import and merge | Format validation, conflict handling and safeguards for replacement |

### Phase 4 — Feature expansion

Begin each architectural feature when its prerequisites are ready. Notching and additional layers depend on geometry and ordering shared by drawing, hit testing and export. Keep the viewer independent as features are added.

## Reuse goal

Applications can choose four independent capabilities. The same document and resolved geometry serve all four. See [examples for Node and the browser](../README.md#use-skyline-without-the-editor).

| Application | What it needs | Verification |
| --- | --- | --- |
| Read-only viewer | [Document reader](../src/storage/document.js), camera and [scene renderer](../src/render/scene.js). The host supplies a canvas. | [Draw, pan and zoom](../tests/scene.test.js) without a mutable store, selection, panels or history. |
| Headless reporting | Document reader and [floor query](../src/building/floorQuery.ts). The CLI owns paths, floor notation and JSON output. | [Report 63/F](../tests/skylineCli.test.js) without a screen, camera, renderer, editing commands or browser storage. |
| Zone creation | Building store and [typed commands](../src/app/zoneCommands.ts). Callers provide the building key, zone kind and optional overrides. | [Check inheritance](../tests/zoneInheritance.test.js) and the same locks, limits and geometry in Studio and Node. Selection and announcements stay in Studio. |
| Undo with history | Add a [session](../src/app/zoneSession.ts) that records successful commands on the [timeline](../src/history/timeline.js). | [Undo, redo and revisit a revision](../tests/zoneSession.test.js) in memory. Classic and Ribbon use the same timeline with per-save persistence. |

The [dependency tests](../tests/architecture.test.js) check transitive imports. Keep the document reader independent of the workspace, commands independent of history storage, and rendering independent of editing. Reusable GUI controls, windows and gestures can run without skyline data. Studio assembles these pieces with selection, clipboard, autosave, browser preferences and IndexedDB.

Keep these boundaries in one repository during the incremental TypeScript migration. A C# rewrite and an entity component system are outside this plan.
