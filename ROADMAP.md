# Skyline Studio roadmap

**[Architecture and maintenance](docs/architecture-plan.md)** passed local verification on both interfaces. Hosted CI passed on [PR #4](https://github.com/SeniorTrend/skyline-studio/pull/4).

Tick each item when implemented and verified in the working tree. Check the [changelog](CHANGELOG.md) for released versions. Version headings indicate the intended sequence. Unscheduled proposals have no release commitment.

## v0.8.x — Foundations, massing and drafting

### Architecture first

- [x] Establish dependency checks and connect Ribbon directly to shared commands.
- [x] Verify an existing skyline renders independently of the editor.
- [x] Complete the local [architecture checks](docs/architecture-plan.md) across Classic and Ribbon.
- [x] Confirm the hosted CI run for the architecture branch.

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
- [ ] Separate Zones, Massing and Crown controls from the crowded Structure tab. Reserve Structure for structural systems.
- [ ] Show a one-line summary per zone from roof to base and details for the selected zone. Keep the same zone selected across tabs.
- [ ] Offer a collapsible zone hierarchy on either side of the editor using the same summary rows.
- [ ] Evaluate multiple building tabs with independent selections and shared document history.
- [ ] Explore live links to the zone below with explicit overrides for individual properties.

### Shared list interactions

- [x] Support internal building cut, copy and paste.
- [x] Select multiple savefiles for batch operations.
- [ ] Support range and individual multi-selection for buildings and zones. Distinguish focus, primary selection and additional selections.
- [ ] Share cut, copy, paste, duplicate and delete across compatible lists through context menus and keyboard commands.
- [ ] Extend the internal clipboard to compatible destinations across editors and savefiles. Respect locks and lobby protection.
- [ ] Drag and reorder buildings in the Outliner.
- [ ] Drag and reorder zones while preserving the lobby at the base.
- [ ] Support drag and drop within the Files list.
- [ ] Repeat the last compatible action or duplicate a group in one undoable operation.
- [ ] Evaluate linked repeating modules alongside independent copies.

### Files and workspaces

- [ ] Place Import at the top of Files and preview what will change.
- [ ] Accept JSON, XML and ZIP imports dropped from the desktop.
- [ ] Investigate dragging exports out to the desktop where supported.
- [ ] Add explicit v2 format headers while keeping earlier files readable.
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

### Interface review

- [ ] Audit WCAG AA and AAA contrast across light, dark and high-contrast themes.
- [ ] Review Classic and Ribbon parity, accessibility and usability before promoting Ribbon beyond experimental status.

## v0.9.0 — Structural systems and framing

- [ ] Allow building defaults and per-zone overrides for the primary structural system.
- [ ] Support moment frames and perimeter columns.
- [ ] Support megacolumns and outriggers.
- [ ] Distinguish exposed external diagrids from internal bracing behind glazing.

## v0.10.0 — Facades and window-to-wall ratio

- [ ] Control glazing proportions through a building default and per-zone window-to-wall ratio.
- [ ] Adjust spandrel depth and opacity.
- [ ] Adjust vertical mullion and fin spacing, width and projection.
- [ ] Configure horizontal transoms and slab edges.
- [ ] Support ribbon windows and punched openings.
- [ ] Profile high-density panning and evaluate zoom-aware detail or per-building bitmap caching if needed.

## v0.11.0 — Building uses and mixed-use lighting

- [ ] Assign office, residential, hotel, retail or podium, observation and mechanical uses per zone.
- [ ] Vary interior lighting by use, floor and window bay, clipped to structural frames and glazing openings.

## v0.12.0 — Day, night and solar orientation

- [x] Orient the east–west skyline facing north or south.
- [ ] Animate a 24-hour sun arc and sky from dawn through golden hour, dusk and night.
- [ ] Cast directional facade, frame, mullion and ground shadows.
- [ ] Coordinate interior lights and aviation beacons with nightfall.

## v0.13.0 — Landscapes and urban context

- [ ] Add waterfronts and harbour reflections.
- [ ] Add distant hills and mountain silhouettes.
- [ ] Add bridges and podium groundscapes below 0 m.
- [ ] Adjust atmospheric haze across layers for daylight, dusk and night.

## v0.14.0 — External simulation integration

- [ ] Prototype exporting buildings, zones, frames, uses and complete skylines to a separate simulation or game. Keep simulation logic outside the editor.

## v1.0+ — Seasonal and festive lighting

- [ ] Configure seasonal crown, roof and spire themes.
- [ ] Add static and animated holiday facade patterns with reduced-motion support.
- [ ] Add street-level festive accents.
