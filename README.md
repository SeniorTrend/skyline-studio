# Skyline Studio

Design a city skyline in elevation, one floor at a time. Skyline Studio is a browser-based 2D editor for comparing tower heights, shaping façades, and seeing how a building fits among its neighbours. At **1× zoom, one metre equals one CSS pixel**.

**[Open Classic Studio](https://skyline-studio.pages.dev/)** · [Try the experimental Ribbon interface](https://skyline-studio.pages.dev/ribbon.html) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

![Classic Studio with 22 Bishopsgate selected in blue, a skyline elevation in the centre, and its floor zones open on the right](docs/skyline-studio.png)

## Take a tower past 300 metres

Start with the default skyline in Classic Studio.

1. Open **Buildings**, select **22 Bishopsgate**, and choose **Structure** in the editor.
2. Under **Floor Zones**, find the **Occupied** zone. Change **Floors** from `61` to `66` and press Tab.
3. Each floor is 4.4 m tall. Those five floors raise the roof by 22 m, from **278.9 m to 300.9 m**. The 10 m roof bulkhead now tops out at 310.9 m.

To keep a drawing of the taller tower, choose **Files → Export → Export Building (SVG 1:1)**. Press **Ctrl+Z** or **⌘Z** to undo the edit.

## Explore the skyline

- **Shape a tower.** Stack occupied and mechanical floors above the lobby. Set back individual zones, taper the left and right edges independently, or carry one taper across several zones.
- **Compare compositions.** Arrange up to 100 buildings across foreground and background layers. Structural roof heights can reach 1,000 m, excluding the bulkhead.
- **Generate variations.** Choose a height distribution and a seed. Reuse the same seed and settings to reproduce a skyline.
- **Check dimensions.** Press **M** for the tape measure or load a reference image to trace an elevation.

## Repeat a tower profile

In **General Settings → Zone Defaults**, choose whether new zones inherit floor settings, setbacks, and tapering independently. Changes apply to newly added zones. Occupied and mechanical zones remember their own settings, starting with the last one edited or added on this building.

- **Alternating tiers.** Give an occupied zone a −3° taper on both sides, then add a mechanical zone with taper inheritance on. The first mechanical zone joins the flared top and continues both −3° slopes. Set both angles to 0° for a vertical band.
- **Reverse steps.** On a 100 m site, try a 60 m lobby at 100% alignment, a 60 m occupied zone at 75%, then an 80 m mechanical zone at 0%. Leave **Follow Below** off for these offsets. Enable **Allow inherited overhangs** to repeat those positions as you alternate the two zone kinds. Site and bearing limits still apply.

**Follow Below** joins a zone to the top edges directly underneath it. **Inherit taper angles** uses the previous occupied settings for occupied zones. Mechanical zones copy the current angles directly underneath, including angles calculated by a Taper Set, and reuse the previous mechanical **Follow Below** setting when available. Taper Sets and absolute widths stay within their building.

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

Use Node.js 24 to match CI. The editor uses native JavaScript modules and Canvas 2D, with no build step or runtime packages.

```sh
git clone https://github.com/SeniorTrend/skyline-studio.git
cd skyline-studio
npm start
```

Open [Classic Studio](http://localhost:4173/) or [Ribbon](http://localhost:4173/ribbon.html). The development server listens on all interfaces by default. Set `HOST=127.0.0.1` to limit it to your machine, or set `PORT` to use a different port.

### Run the development checks

```sh
npm ci --ignore-scripts
npm test
npm run lint -- --max-warnings=0
npm run typecheck
```

The [tests](tests/) use Node’s built-in test runner. TypeScript checks JSDoc and the [domain contracts](src/types/) without emitting code. For changes to shared controls, check both interfaces in a browser. The [architecture checklist](docs/architecture-plan.md) records the test coverage and how to repeat the pan benchmark.

### Find your way around the code

- [Building schema](src/buildingSchema.js) and [geometry](src/buildingGeometry.js) turn zone settings into floor elevations and outlines.
- [Skyline generation](src/skylineGenerator.js) creates buildings from seeded settings.
- The [document reader](src/storage/document.js), [camera navigation](src/interaction/cameraNavigation.js) and [scene renderer](src/render/scene.js) work independently of the editor. See the [standalone fixture](tests/scene.test.js).
- [Shared commands and workspace sessions](src/app/) coordinate edits, autosave and history. [UI controllers](src/ui/studio/) connect both interfaces in [app.js](src/app.js).
- [Workspace storage](src/storage.js) manages savefiles. [Visual exports](src/export/visualExporter.js) produce drawings.

## License

Skyline Studio by SeniorTrend · Copyright (c) 2026 SeniorTrend

Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). See [NOTICE](NOTICE) for the additional Section 7 terms covering attribution, marking modified versions, and trademarks.
