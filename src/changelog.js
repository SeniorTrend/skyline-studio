// Single internal source of truth for Skyline Studio release history.
// Rendered dynamically into both Classic Studio UI (index.html) and Pro Ribbon UI (ribbon.html).

/** @param {string} title @param {string} body */
function releaseNote(title, body) {
  return { title, body };
}

export const CHANGELOG_ENTRIES = Object.freeze([
  {
    version: 'v0.9.0',
    badge: 'Current',
    date: '2026-12-20',
    items: [
      releaseNote(
        'Zone hierarchy',
        'Use View → Zone hierarchy to place the roof-to-base list on either side of the editor. Narrow windows stack the list above it.'
      ),
      releaseNote(
        'Zones tab',
        'Select a row to edit that zone. Hiding the hierarchy keeps the same list and selection in Zones.'
      ),
      releaseNote(
        'Building data',
        'Structure keeps Taper Sets and the roof bulkhead. Existing saves and exports continue to use v1.'
      ),
      releaseNote(
        'Facade and roof details',
        'Facade screens can span occupied and mechanical floors. A roof cap marked as a parapet counts toward architectural height.'
      ),
      releaseNote(
        'Continuous tapers',
        'Joined zones keep a straight slope through mechanical bands on the canvas, in selections and in SVG exports.'
      ),
      releaseNote(
        'Height limit',
        'Renaming a zone at the 1,000 m ceiling now preserves every floor, including floors with decimal heights.'
      ),
      releaseNote(
        'Headless tools',
        'Query a floor or add a zone from the terminal. Other apps can create zones and undo or redo changes without opening Studio.'
      ),
    ],
  },
  {
    version: 'v0.8.6',
    badge: 'Previous',
    date: '2026-12-20',
    items: [
      releaseNote(
        'Diagnostics',
        'Open View → Diagnostics to check building, zone and floor counts, canvas and window sizes, zoom and frame timing.'
      ),
      releaseNote(
        'Window position',
        'Drag the header or use the arrow keys to move the window. Closing it stops sampling unless the FPS counter is on.'
      ),
    ],
  },
  {
    version: 'v0.8.5',
    badge: 'Previous',
    date: '2026-12-19',
    items: [
      releaseNote(
        'Split-screen Ribbon',
        'At 720 px and 100% Interface Scale, Home shows Reset View and both zoom buttons without scrolling.'
      ),
      releaseNote(
        'Status bar',
        'The Help label stays visible. The status bar shows fewer tips when space is tight.'
      ),
      releaseNote(
        'Editor fields',
        'Position and bulkhead fields grow with the text. Classic and Ribbon align measurements using tabular digits.'
      ),
    ],
  },
  {
    version: 'v0.8.4',
    badge: 'Previous',
    date: '2026-12-14',
    items: [
      releaseNote(
        'Interface Scale',
        'Choose 90%, 100%, 110%, 125% or 150% under General Settings → Appearance. Camera zoom stays unchanged.'
      ),
      releaseNote(
        'Readability',
        'Larger text, clearer headings and roomier controls are shared across Classic and Ribbon.'
      ),
      releaseNote(
        'Zoom shortcuts',
        'Use + and − for the skyline. Ctrl or Command with + or − remains available for browser zoom.'
      ),
    ],
  },
  {
    version: 'v0.8.3',
    badge: 'Previous',
    date: '2026-12-14',
    items: [
      releaseNote(
        'Zone selection',
        'Switching tabs, undoing or redoing edits keeps the highlighted zone selected while it still exists.'
      ),
      releaseNote(
        'Building edits',
        'Keyboard, canvas, menu and editor changes share lock checks. Each drag remains a single undo step.'
      ),
      releaseNote(
        'Classic and Ribbon',
        'Both interfaces share text sizing and wrap editor controls on narrow screens.'
      ),
      releaseNote(
        'Save compatibility',
        'General, Structure and Facade now manage separate sets of building data. Existing saves still use v1.'
      ),
    ],
  },
  {
    version: 'v0.8.2',
    badge: 'Previous',
    date: '2026-12-13',
    items: [
      releaseNote(
        'Independent zone inheritance',
        'In Settings, choose separately whether new zones inherit setbacks and taper angles. Saved zones stay unchanged.'
      ),
      releaseNote(
        'Mechanical floors',
        'With taper inheritance on, new mechanical zones continue both angles from the zone below.'
      ),
      releaseNote(
        'Optional overhangs',
        'Enable inherited overhangs to repeat wider or offset zones within site and bearing limits.'
      ),
      releaseNote(
        'Classic and Ribbon',
        'Narrow panels prioritize building names. Switching saves keeps undo history with the right skyline.'
      ),
      releaseNote(
        'Classic View menu',
        'Clicking the View label or icon a second time now closes the menu reliably.'
      ),
    ],
  },
  {
    version: 'v0.8.1',
    badge: 'Previous',
    date: '2026-12-12',
    items: [
      {
        title: 'Left/Right Mass Tapering',
        body: 'Independent L/R zone angles (-25° to +45°) with Lower/Upper widths, 4 m pinch guard, and bearing checks.',
      },
      {
        title: 'Taper Sets & Flush Join',
        body: 'Reusable Taper Sets (Angle or Target Top Width) with Follow Below and Lobby include/exclude controls.',
      },
      {
        title: 'Triangular & Equilateral Bulkheads',
        body: '0 m apex triangles or 30°/30° equilateral crowns that absorb upper floors smoothly into Architectural Height.',
      },
      {
        title: 'Visual Export & Drafting Tools',
        body: '1:1 Building PNG/SVG and Skyline PNG exports, Tape Measure (M), and Trace Reference Underlay.',
      },
      {
        title: 'Blue-Green Tones & Ribbon Polish',
        body: '4 new blue-green facade tones, Ribbon Windows toggle states, and a 3×2 Generate Parameters grid.',
      },
    ],
  },
  {
    version: 'v0.8.0',
    badge: 'Previous',
    date: '2026-12-12',
    items: [
      {
        title: '200 m Site Width & Lock',
        body: 'Raised max Site Width to 200 m with a default lock and auto-expansion when widening zones.',
      },
      {
        title: 'Setbacks & Bulkhead-as-Zone',
        body: 'Unified Roof Bulkhead inside Floor Zones with Align/Offset setback modes and zone inheritance.',
      },
      {
        title: 'Smart Canvas & Stepped Silhouette',
        body: 'Context-aware width handles, zone highlighting, dual bounding boxes, Smart Guides, and clean silhouettes.',
      },
    ],
  },
  {
    version: 'v0.7.10',
    badge: 'Previous',
    date: '2026-12-11',
    items: [
      {
        title: 'Lucide Icon Unification',
        body: 'Replaced remaining emojis with flat Lucide SVGs and consistent icon+label button layouts.',
      },
      {
        title: 'WCAG AAA High Contrast',
        body: 'Upgraded High Contrast accents, forced-colors support, and 5 material color families.',
      },
      {
        title: 'UI Alignment & Keyboard Nav',
        body: 'Aligned Ribbon inputs, cleaned Settings footer spacing, and added WAI-ARIA arrow tab navigation.',
      },
    ],
  },
  {
    version: 'v0.7.9',
    badge: 'Previous',
    date: '2026-12-11',
    items: [
      {
        title: 'Undo/Redo Timeline',
        body: 'Added IndexedDB per-savefile history (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z) with Settings-only Clear History.',
      },
      {
        title: 'Keybindings, Palette & Locks',
        body: 'Added Ctrl/Cmd+K Command Palette, ? Shortcuts, arrow nudging, Tab cycling, and Hide/Lock toggles.',
      },
      {
        title: 'Savefiles & Resizable Panels',
        body: 'Added batch savefile selection, separated Import/Export ZIP menus, and resizable dock/float panels.',
      },
    ],
  },
  {
    version: 'v0.7.6',
    badge: 'Previous',
    date: '2026-12-11',
    items: [
      {
        title: '3-Tab Building Editor',
        body: 'Split the Building Editor into General, Structure, and Facade tabs with persistent Cut/Copy/Paste.',
      },
      {
        title: 'CTBUH Building Metrics',
        body: 'Added Architectural Height, Tip, Roof, Top Floor, and floor count tables.',
      },
      {
        title: 'Independent Lobby & Zone Widths',
        body: 'Decoupled Lobby and upper zone widths from Site Width to support facade undercuts.',
      },
    ],
  },
  {
    version: 'v0.7.5',
    badge: 'Previous',
    date: '2026-12-11',
    items: [
      {
        title: 'Pro Ribbon Experimental UI (/ribbon)',
        body: 'Added CAD-inspired Ribbon UI with File Start Menu, rich tooltips, and bottom help bar.',
      },
      {
        title: 'Cut, Copy, Paste & Dock/Float',
        body: 'Added internal building clipboard, movable floating windows, Quick Tour, and High Contrast mode.',
      },
      {
        title: 'Main Avenue & Compass Axis',
        body: 'Added sequential street addressing and Facing North / South compass orientation.',
      },
    ],
  },
  {
    version: 'v0.7.0',
    badge: 'Public MVP',
    date: '2026-12-10',
    items: [
      {
        title: '1:1 Metric Skyline Canvas',
        body: 'Elevations up to 1 km tall at 1 m = 1 px scale with 1×–2× zoom, panning, and 2-layer depth.',
      },
      {
        title: 'Multi-Zone Tower Editor',
        body: 'Lobby, Occupied, and Mechanical zones (Barcode, Bar, Louver), bulkheads, and daytime facade tones.',
      },
      {
        title: 'Workspace, Generator & Dark Mode',
        body: 'Autosaved browser savefiles, seeded Skyline Generator, JSON/XML/ZIP export, and Slate Dusk Dark Mode.',
      },
    ],
  },
]);
