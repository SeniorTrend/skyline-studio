# Skyline Studio

Design a city skyline in elevation, one floor at a time. Skyline Studio is a browser-based 2D editor for comparing tower heights, shaping façades, and seeing how a building fits among its neighbours. At **1× zoom, one metre equals one CSS pixel**.

**[Open Classic Studio](https://skyline-studio.pages.dev/)** · [Try the experimental Ribbon interface](https://skyline-studio.pages.dev/ribbon.html) · [Roadmap before v0.10](ROADMAP.md#before-v010) · [Changelog](CHANGELOG.md)

![Classic Studio with 22 Bishopsgate selected in blue, a skyline elevation in the centre, and its floor zones open on the right](docs/skyline-studio.png)

## Take a tower past 300 metres

Start with the default skyline in Classic Studio.

1. Open **Buildings**, select **22 Bishopsgate**, and choose **Zones** in the editor.
2. Select the **Zone A · Occupied** row. Change **Floors** from `61` to `66` and press Tab.
3. Each floor is 4.4 m tall. Those five floors raise the roof by 22 m, from **278.9 m to 300.9 m**. The 10 m roof bulkhead now tops out at 310.9 m.

To keep a drawing of the taller tower, choose **Files → Export → Export Building (SVG 1:1)**. Press **Ctrl+Z** or **⌘Z** to undo the edit.

## Explore the skyline

- **Shape a tower.** Stack occupied and mechanical floors above the lobby. Set back individual zones, taper the left and right edges independently, or carry one taper across several zones.
- **Compare compositions.** Arrange up to 100 buildings across foreground and background layers. Structural roof heights can reach 1,000 m, excluding the bulkhead.
- **Generate variations.** Choose a height distribution and a seed. Reuse the same seed and settings to reproduce a skyline.
- **Check dimensions.** Press **M** for the tape measure or load a reference image to trace an elevation.

## Inspect the skyline

Both Classic and Ribbon offer two tools under **View**.

- **Diagnostics** shows building, zone and floor counts, window and canvas dimensions, zoom, pixel ratio and timing. **In view** counts visible building envelopes. **Redrawn** counts building paint calls in the last frame, which can be zero when the renderer uses the scene cache. Drag the header or focus it and use the arrow keys. Closing the window stops sampling unless the FPS counter is enabled.
- **Zone hierarchy** keeps the floor list beside the Building Editor. Choose **Left** or **Right** in the editor. Narrow windows stack it above the controls. Select a row to open its details in **Zones**. Hide the hierarchy to move the list back into that tab. **Structure** still holds Taper Sets and the roof bulkhead.

## Adjust the interface and the skyline independently

Choose **General Settings → Appearance → Interface Scale** to resize controls and text in Classic and Ribbon. This browser remembers the choice across savefiles. Wider panels can leave less room for the skyline. The drawing scale and exported dimensions stay the same.

Use **+** and **−** or scroll over the canvas to zoom the camera from 1× to 2×. Press **0** to reset the view. Use **Ctrl** or **⌘** with **+**, **−** or **0** for browser zoom, which affects the entire page.

## Repeat a tower profile

In **General Settings → Zone Defaults**, choose whether new zones inherit floor settings, setbacks, and tapering independently. Changes apply to newly added zones. Occupied and mechanical zones remember their own settings, starting with the last one edited or added on this building.

- **Alternating tiers.** Give an occupied zone a −3° taper on both sides, then add a mechanical zone with taper inheritance on. The first mechanical zone joins the flared top and continues both −3° slopes. Set both angles to 0° for a vertical band.
- **Reverse steps.** On a 100 m site, try a 60 m lobby at 100% alignment, a 60 m occupied zone at 75%, then an 80 m mechanical zone at 0%. Leave **Follow Below** off for these offsets. Enable **Allow inherited overhangs** to repeat those positions as you alternate the two zone kinds. Site and bearing limits still apply.

**Follow Below** joins a zone to the top edges directly underneath it. **Inherit taper angles** uses the previous occupied settings for occupied zones. Mechanical zones copy the angles directly underneath and reuse the previous mechanical **Follow Below** setting when available. If both the previous mechanical zone and the zone below use the same fixed-angle Taper Set, the new band stays in that set. **Fit Top Width** keeps its original end floor when you add a mechanical band. Taper Sets and absolute widths stay within their building.

## Save and export

Classic and Ribbon share savefiles when opened in the same browser profile on the same site. Autosave is on by default. The hosted app and a local development server have separate storage.

Use **Files → Export** before clearing browser data or moving to another device.

| What you want to keep | Format |
| --- | --- |
| An editable savefile | JSON or XML |
| All savefiles or a selection | ZIP |
| A drawing of one building | SVG or PNG |
| A drawing of the full skyline | PNG |

## Run locally

Use a current Node.js 24 release to match CI. The development server removes types on request. You can start both editors without installing packages or running a build.

```sh
git clone https://github.com/SeniorTrend/skyline-studio.git
cd skyline-studio
npm start
```

Open [Classic Studio](http://localhost:4173/) or [Ribbon](http://localhost:4173/ribbon.html). The development server listens on all interfaces by default. Set `HOST=127.0.0.1` to limit it to your machine, or set `PORT` to use a different port.

For static hosting, run `npm run build` and serve `dist/`. This rebuilds the directory with both interfaces, styles, license files and native JavaScript modules. Use the development server or the packaged site to load the editor in a browser. Some source files now use Node's native TypeScript support.

## Use Skyline without the editor

### Query a floor or add a zone from the terminal

Use Node.js 24 and a JSON save exported from Studio. In the default skyline, `bldg-8` is 111 West 57th. For other buildings, use the value of the building's `id` field in the v1 file.

```sh
node scripts/skyline.mjs floor skyline.json bldg-8 63/F
node scripts/skyline.mjs add-zone skyline.json bldg-8 mechanical 2 5.5 > taller.json
```

The first command reports the resolved floor as JSON. In the default example, 63/F is in Zone A, occupied, from 279.9 m to 284.3 m. Both `63` and `63/F` mean the 63rd physical floor. Numbering starts at 1, includes lobby and mechanical floors and excludes the roof bulkhead. The bottom and top edges follow the actual taper and crown.

The second command adds two mechanical floors at 5.5 m each and writes one v1 save to standard output. Use a different output filename to keep your original. Choose `occupied` or `mechanical`. Omit the count and height to inherit settings. The same height limits apply as in Studio.

Both commands accept `-` for standard input. For a workspace JSON containing full saves, the reader selects the active save. Errors go to standard error and return a nonzero exit code. Each invocation runs independently.

### Draw a skyline on a canvas

From a browser module served at the site root, supply a canvas and the text of a JSON save. This draws a single frame at 1× without starting Studio.

```js
import { readSkylineDocument } from './src/storage/document.js';
import { getBuildingsBounds } from './src/buildingGeometry.js';
import { createCamera, frameSkylineDefault } from './src/camera.js';
import { createSceneRenderer } from './src/render/scene.js';

export function draw(canvas, jsonText) {
  const { buildings } = readSkylineDocument(jsonText);
  const view = createCamera(canvas.width, canvas.height);
  const camera = frameSkylineDefault(view, getBuildingsBounds(buildings));
  createSceneRenderer().render(canvas.getContext('2d'), { camera, buildings });
}
```

### Create zones with optional undo history

Use [`createZoneCommands({ store })`](src/app/zoneCommands.ts) for commands alone. For undo and redo, use a [zone session](src/app/zoneSession.ts) with a private store and timeline. It runs in Node or in the browser.

```js
import { createZoneSession } from './src/app/zoneSession.js';
import { describeFloor } from './src/building/floorQuery.js';

const session = createZoneSession([{
  key: 'tower',
  zones: [{ kind: 'lobby', floors: 1 }, { kind: 'occupied', floors: 61 }],
}]);
const added = session.addZone({ buildingKey: 'tower', kind: 'mechanical', floors: 2, floorHeight: 5.5 });
if (!added.ok) throw new Error(added.reason);
console.log(describeFloor(session.getBuildings()[0], 63));
session.undo();
session.redo();
console.log(session.getEntries());
```

Each accepted command creates one history entry. Use `jumpTo(entry.key)` to revisit a revision. `getBuildings()` returns a copy with resolved geometry and `getSnapshot()` returns just the authored building records for export. Session history stays in memory. Studio stores its own per-save history in IndexedDB.

## Run the development checks

```sh
npm ci --ignore-scripts
npm test
npm run lint -- --max-warnings=0
npm run typecheck
```

The [tests](tests/) use Node’s built-in test runner and verify a temporary copy of the browser package. TypeScript checks the JavaScript and TypeScript implementations in `src` and the [shared contracts](src/types/) without emitting code. See [TypeScript and delivery](docs/feature-boundaries.md#typescript-and-delivery) for the migration convention. The [architecture checklist](docs/architecture-plan.md) covers browser checks and the pan benchmark.

See the [feature boundaries and audit](docs/feature-boundaries.md) for editor and storage responsibilities. Run `node scripts/bench-documents.mjs` to reproduce the [v2 document comparison](docs/document-v2.md) in memory. The draft format is separate from the current export options.

## Find your way around the code

- [Building schema](src/buildingSchema.ts) and [geometry](src/buildingGeometry.ts) turn zone settings into floor elevations and outlines. [Defaults](src/buildingDefaults.ts) and [inheritance](src/buildingInheritance.ts) supply settings for new zones.
- [Skyline generation](src/skylineGenerator.ts) creates buildings from seeded settings. Both the generator and [default presets](src/presets.ts) work without an editing store.
- The [document reader](src/storage/document.js), [camera navigation](src/interaction/cameraNavigation.js) and [scene renderer](src/render/scene.js) work independently of the editor. See the [standalone fixture](tests/scene.test.js).
- [Shared commands and workspace sessions](src/app/) coordinate edits, autosave and history. [UI controllers](src/ui/studio/) connect both interfaces in [app.js](src/app.js).
- [Workspace storage](src/storage.js) manages savefiles. [Visual exports](src/export/visualExporter.js) produce drawings.

## License

Skyline Studio by SeniorTrend · Copyright (c) 2026 SeniorTrend

Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). See [NOTICE](NOTICE) for the additional Section 7 terms covering attribution, marking modified versions, and trademarks.
