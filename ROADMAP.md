# Skyline Studio — Product & Architectural Roadmap

This roadmap tracks the major upcoming architectural, structural, lighting, environment, and simulation milestones planned for Skyline Studio. Each major domain sits on its own `0.x.0` milestone so foundations build cleanly without rewrites.

---

## v0.8.x — Phase 1: Architectural Massing, Export & Drafting
- **Per-Zone Setbacks, Tapering & Taper Sets:** Per-zone horizontal width/offset envelopes, asymmetric L/R tapering (`-25°` to `+45°`), reusable Taper Sets (`Angle` and `Fit Top Width` with `Flush Join / Follow Below`), and structural bearing guards.
- **Zone inheritance:** Separate controls for floor settings, setbacks and tapering. New zones can repeat the previous zone of the same kind across intervening tiers. Optional inherited overhangs preserve site-relative alignment. [Examples and settings](README.md#repeat-a-tower-profile).
- **Triangular, Equilateral & Stylized Crowns:** Integrated equilateral bulkheads (`30°/30°`), optional roof parapets, crown fins, illuminated crown caps, and structural spires.
- **Visual Export & Drafting Tools:** `1:1` Building PNG/SVG export, `1:1` Skyline Map PNG export, Tape Measure (`M`), Reference Image Underlay (Trace Mode), and open-air sky gardens / voids.

## v0.9.0 — Phase 2: Structural Systems & Framing
- **Configurable Primary Structural Systems:** Per-building and per-zone structural expression across **moment frame**, **perimeter columns**, **megacolumns / outriggers**, and **diagrid**.
- **External vs. Internal Diagrid Distinction:** Separate structural & visual treatment for **external diagrid** (expressed exoskeleton) versus **internal diagrid** (structural bracing read behind curtain glazing).

## v0.10.0 — Phase 3: Facade Systems & Adjustable WWR
- **Adjustable Window-to-Wall Ratio (WWR):** Per-zone (and building-default) WWR controls governing glazing-to-opaque proportion from solid precast/masonry punches to full curtain walls.
- **Configurable WWR Interventions & Articulation:** Independently adjustable **spandrel bands** (depth/opacity), **vertical mullions / fins** (bay spacing, width, projection), **horizontal transoms / slab edges**, **ribbon windows**, and **punched openings**.
- **LOD & Caching Readiness:** Zoom-aware level-of-detail (or per-building world-space bitmap caching if high-density panning exceeds frame budgets).

## v0.11.0 — Phase 4: Building Programs & Mixed-Use Lighting
- **Per-Zone Building Program Types:** Assign distinct architectural uses to each zone — **Office**, **Residential**, **Hotel**, **Retail / Podium**, **Observation**, and **Mechanical** — for realistic mixed-use towers.
- **Program-Aware Interior Lighting:** Realistic floor-by-floor and window-bay lighting patterns clipped to each zone's structural frame and WWR glazing openings.

## v0.12.0 — Phase 5: Day / Night Cycle & Solar Orientation
- **Continuous 24-Hour Sky & Sun Arc:** Dawn, Morning, Noon, Golden Hour, Blue Hour / Dusk, and Night anchored to the East–West skyline corridor (`Facing North` / `Facing South`).
- **Dynamic Sun Shading & Night Transitions:** Directional facade shading, mullion/frame relief shadows, ground shadows, lit interiors, and aviation obstruction beacons.

## v0.13.0 — Phase 6: Landscapes & Urban Horizon Context
- **Foreground & Background Landscapes:** Optional waterfronts / harbor reflections, distant hills or mountain silhouettes, bridges, and urban podium groundscapes below `0 m`.
- **Atmospheric Depth & Layer Styling:** Distance haze and atmospheric perspective across layers tuned for daytime, dusk, and night.

## v0.14.0 — Phase 7: Simulated World Integration
- **Simulated World / Game Template Bridge:** Export and drop authored buildings, zones, structural frames, programs, and full skylines directly into a live simulated world (city/economy/traffic/agent simulation foundation).

## v1.0+ — Seasonal & Festive Lighting
- **Seasonal & Holiday Packs:** Configurable crown lighting, animated or static holiday facade patterns, roof/spire themes, and street-level accents (respecting `prefers-reduced-motion`).

---

## Ongoing Cross-Cutting Track — Accessibility, Drag & Drop & UX Polish
- **Drag & Drop + Savefile v2 Headers:** Drag-and-drop file import for **JSON**, **XML**, and **ZIP** archives with explicit **v2 file format headers**, plus drag-and-drop reordering in the **Buildings Outliner** and **Floor Zones** lists.
- **Accessibility & UI Polish:** Focus trapping inside modal `<dialog>`s, full WCAG AA/AAA contrast audit across Light/Dark/High Contrast states, and Pro Ribbon graduation review.
