# Skyline document v2 draft

**Status — design and benchmark only.** The live editor still writes the existing browser workspace, JSON, XML and workspace ZIP formats. The file picker currently reads JSON. Changing a tab or opening the editor does not migrate a save.

## Rollout proposal

Keep v1 JSON as the default during the editor refactor. At the [Program milestone](../ROADMAP.md#proposed-building-editor-milestones), review whether the section boundaries are stable enough to release v2. Keep both v1 JSON and v2 `.skyline` available in Save As after rollout, regardless of the source format. Before a lossy v1 export, list unsupported features and allow cancellation. Exporting a copy must leave the open document intact.

The four-section layout below is the benchmark baseline. Before freezing the schema, test separate Massing and Crown files, followed by Structure, Program and Lighting as those features mature. Store the ordered zone list once and use zone keys for overrides in other sections. Benchmark the expanded layout and verify round trips for both formats before enabling v2 in Classic and Ribbon.

## A single editable skyline

The proposed `.skyline` file is an ordinary ZIP of UTF-8 JSON entries. Use raw DEFLATE (method 8) where it reduces the payload and Store (method 0) otherwise. A document with two buildings has this layout.

```text
manifest.json
settings.json
buildings/001/general.json
buildings/001/zones.json
buildings/001/structure.json
buildings/001/facade.json
buildings/002/general.json
buildings/002/zones.json
buildings/002/structure.json
buildings/002/facade.json
```

Folder numbers are one-based positions in the ordered building list, padded to three digits. They preserve stacking order within each layer. Never derive paths from user names or keys. The building's persistent key lives in General and survives reordering. A blank skyline has only the two root entries.

Example manifest for the layout above

```json
{
  "format": "skyline-studio-document",
  "formatVersion": 2,
  "appVersion": "0.8.2",
  "key": "save-1",
  "name": "District",
  "updatedAt": "2026-01-01T00:00:00.000Z",
  "units": "metres",
  "buildingCount": 2
}
```

Choose the reader by `format` and `formatVersion`. The application version records provenance. Each format version fixes the field meanings and any omitted defaults. A newer application must interpret earlier data using that version's rules.

| Entry | Contents |
| --- | --- |
| `settings.json` | Generator configuration including seed and a camera record or null |
| `general.json` | Building key, name, x, width, layer, site-width lock, visibility, edit and name flags |
| `zones.json` | Ordered zones from base to roof and divider visibility |
| `structure.json` | Taper Sets and required bulkhead |
| `facade.json` | Tone key or custom colour |

[BuildingSections](../src/types/document.ts) describes the complete authored sections. The [section adapter](../src/storage/buildingSections.ts) excludes resolved floors, geometry, height readouts and UI state. The benchmark serializes those sections to JSON, reads them back and checks that rejoining them reproduces the original v1 building in field order. This check uses trusted records. Archive validation and complete document import remain open.

A section may be edited independently in memory. Commit the complete document atomically. Panel layout, browser preferences and edit history stay separate. Later changes to tab names or layout do not rename archive entries.

## Shorter zone records

The benchmark also tries an optional `sharedZoneSettings` object in each Zones file. A writer can store a field there once when **every** zone has the same explicit value. Eligible fields are footprint, taper, Taper Set membership, Follow Below, divider mode and mechanical appearance. Keep key, kind, label, floor count and floor height on each zone.

Read the shared values first and overlay the individual zone record. Preserve explicit zero, false, null and any inactive mechanical settings. Expand the record before normalization. These values travel with the building, so changing the user's defaults cannot alter a reopened tower. No live inheritance between zones is implied.

In the 50-zone fixture this reduced the first Zones file from 1,005 lines to 419. With 100 zones the same comparison was 2,005 versus 819. The benchmark verifies reconstruction after a JSON round trip.

## Import and compatibility requirements

1. Detect the container and manifest before choosing a reader. Preserve the v1 JSON reader and its identity-field translations. A v1 ZIP uses `workspace.json` with JSON and XML copies per save. Import each save once. Standalone XML and legacy ZIP import still need adapters.
2. Validate the directory and declared sizes before expanding entries. Enforce entry and byte budgets during decompression, verify lengths and CRCs, and reject duplicate, absolute or traversing paths, encrypted entries and unsupported versions. Set concrete byte budgets against representative documents before enabling import.
3. Require exactly the expected sections for each position and respect `LIMITS.MAX_BUILDINGS_PER_SAVE`. Validate field types, distinct building keys, zone and taper keys within each building, valid group membership, lobby position, roof and height constraints. Report invalid values before a normalizer could silently discard authored data.
4. Build a complete candidate in memory. Show what will be added or replaced, including collisions and warnings. Default to a new save, offer explicit merge and replacement, and require confirmation before replacement. A failure or cancellation leaves current saves, selection, autosave and history untouched.
5. Keep workspace backups distinct from single documents. A future backup can contain multiple document directories and a workspace manifest. Browser autosave continues using its existing storage adapter independently of portable packaging.

## Compression measurements

Run `node scripts/bench-documents.mjs` on Node 24. The fixture uses seed `123456789`. Ordinary buildings have two zones. Dense synthetic towers repeat a four-width pattern with every fifth upper zone mechanical. The repeated pattern favours compression. Byte counts include ZIP headers, UTF-8 paths and central directories. The candidate layouts use the same authored values, two-space JSON and DEFLATE level 6 with a Store fallback.

| Buildings × zones | v1 JSON | v1 workspace ZIP | One JSON in ZIP | Per building | Per feature across skyline | Per building and feature | Same with shared settings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 × 2 | 2,236 | 4,377 | 829 | 1,117 | 1,655 | 1,656 | 1,667 |
| 10 × 2 | 18,200 | 29,516 | 1,539 | 6,419 | 2,250 | 11,793 | 11,901 |
| 100 × 2 | 178,069 | 281,334 | 7,494 | 59,574 | 6,538 | 113,442 | 114,511 |
| 100 × 50 | 2,918,479 | 4,643,754 | 50,394 | 106,090 | 38,026 | 158,521 | 149,720 |

The current workspace ZIP stores both JSON and XML uncompressed. It is a compatibility baseline. The 100-building draft has 402 entries, each with its own compression dictionary and directory overhead. Grouping each feature across the skyline gave the smallest large archives in this test. The proposed per-building layout prioritizes readable, independently inspectable feature files. Recheck the tradeoff with real edited towers and browser import timings before finalizing the format.
