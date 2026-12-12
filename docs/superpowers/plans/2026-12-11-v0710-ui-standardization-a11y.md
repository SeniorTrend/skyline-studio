# Skyline Studio — `v0.7.10` UI Standardization, Lucide Icon Unification & WCAG High Contrast / A11y Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship `v0.7.10` — standardizing every interactive control across Classic and Pro Ribbon with Lucide icons + clear labels (zero emojis), fixing Ribbon textbox alignment and General Settings footer crowding, temporarily hiding the Focus Mode checkbox, upgrading High Contrast to strict WCAG AAA accent ratios + distinguishable multi-family building color substitution, and completing WAI-ARIA APG keyboard/focus compliance.

**Architecture:** Extend `src/ui/icons.js` with all needed flat Lucide SVGs; add pure WCAG luminance/contrast math + `resolveHighContrastTone(toneId, { isDusk })` in `src/palettes.js` (consumed by `src/render/buildingRenderer.js`) and mathematically verify every tone passes contrast in `tests/presetsAndPalettes.test.js`; add reusable APG `tablist` arrow-key navigation + dialog focus restoration helper in `src/ui/a11y.js`; standardize Classic (`index.html`), Pro Ribbon (`ribbon.html`), `styles.css`, and `ribbon.css`.

**Tech Stack:** Zero-dependency vanilla ES Modules, Lucide SVG paths (ISC), CSS `light-dark()` + WCAG AAA High Contrast tokens + `@media (forced-colors: active)`, Node built-in test runner (`node --test`).

**Spec:** [2026-12-11-v080-ui-and-massing-backlog.md](file:///Users/mokou/.gemini/antigravity/scratch/skyline-studio/docs/superpowers/specs/2026-12-11-v080-ui-and-massing-backlog.md)

## Global Constraints
- Zero npm runtime dependencies; pure modules runnable in Node (`npm test` 0 failures).
- Keep canonical local hosting on port `4173`; use an isolated port only for the single targeted E2E browser pass.
- Mandatory **Icon + Label** rule for every interactive control that is not a pure text display, text/number input box, or plain secondary button. Zero emojis (`👁`, `◌`, `🔒`, `🔓`, etc.) in UI chrome.
- High Contrast Light accent (`#0038a8` on `#ffffff`, ≥ 10:1 AAA) and High Contrast Dark accent (`#60c8ff` on `#000000`, ≥ 11:1 AAA; `#000000` ink on accent fill), plus full `@media (forced-colors: active)` CSS System Color mapping.

## Review Focus
1. **High Contrast building readability & tonal distinction:** All 14 daytime tones mapped into 4–5 distinct WCAG-verified High Contrast material families (cool glass, warm stone, deep steel/bronze, slate concrete) so neighboring buildings stay visually distinguishable while every tone meets ≥ 7:1 fill-to-stroke and ≥ 4.5:1 fill-to-floorLine contrast in both Light and Dark HC.
2. **Zero Focus Mode leakage:** Temporarily hiding the Focus Mode checkbox in General Settings must also ensure existing users who previously enabled `accessibility.focusMode = true` in `localStorage` do not get stuck with hidden FPS counters (force `data-focus-mode="false"` while hidden).
3. **General Settings footer overflow:** Separating Help/About links and destructive/reset actions onto clean, wrapping rows prevents clipping at both desktop and narrow mobile widths.
4. **Ribbon textbox alignment:** All `.ribbon-field` inputs (`name`, `width`, `x`, `bulkhead height/width`) must share an exact height (`24 px`), uniform vertical centering, and aligned labels across `Home`, `Building`, and `Generate` tabs.
5. **APG keyboard navigation:** Left/Right arrow keys navigate `[role="tablist"]` tabs cleanly (both Classic sidebar tabs and Building Editor sub-tabs), and closing dialogs restores focus to the triggering element.

---

### Task 1: WCAG Contrast Math & Multi-Family High Contrast Building Substitution
**Test Tier:** Unit (`node --test`)

**Files:**
- Modify: `src/palettes.js`
- Modify: `src/render/buildingRenderer.js`
- Test: `tests/presetsAndPalettes.test.js`

**Interfaces:**
- Produces:
  - `computeContrastRatio(hexA, hexB) -> number` in `src/palettes.js`
  - `resolveHighContrastTone(toneId, { isDusk }) -> ToneObject` in `src/palettes.js` (maps all 14 tones into distinct WCAG-verified High Contrast material families while guaranteeing ≥ 7:1 fill↔stroke and ≥ 4.5:1 fill↔floorLine contrast)

- [ ] **Step 1:** Add failing unit tests in `tests/presetsAndPalettes.test.js` verifying `computeContrastRatio('#0038a8', '#ffffff') >= 7`, `computeContrastRatio('#60c8ff', '#000000') >= 7`, and that every one of the 14 `DAYTIME_TONES` resolves to a valid High Contrast tone (both Light and Dark) with ≥ 7:1 `fill`↔`stroke`, ≥ 4.5:1 `fill`↔`floorLine`, and ≥ 3 distinct fill colors across the 14 tones.
- [ ] **Step 2:** Run `node --test tests/presetsAndPalettes.test.js` → verify RED.
- [ ] **Step 3:** Implement `computeContrastRatio` and `resolveHighContrastTone` in `src/palettes.js`, and wire `buildingRenderer.js` (`resolveBuildingTone`) to use `resolveHighContrastTone`.
- [ ] **Step 4:** Run `npm test` → verify GREEN.

---

### Task 2: Expanded Lucide Icon Bank (Zero Emojis) & APG Tablist Helper
**Test Tier:** Unit (`node --test`)

**Files:**
- Modify: `src/ui/icons.js`
- Create: `src/ui/a11y.js`
- Test: `tests/icons.test.js`

**Interfaces:**
- Produces:
  - New Lucide icons in `LUCIDE_ICONS`: `eye`, `eye-off`, `lock`, `unlock`, `undo-2`, `redo-2`, `upload`, `download`, `info`, `help-circle`, `keyboard`, `arrow-up`, `arrow-down`, `x`, `file-plus`, `check-square`, `align-left`, `align-center`, `align-right`, `chevron-down`
  - `bindTablistArrowNav(rootEl)` in `src/ui/a11y.js` (WAI-ARIA APG Left/Right/Home/End keyboard navigation for all `[role="tablist"]` containers)

- [ ] **Step 1:** Add failing tests in `tests/icons.test.js` asserting all new icon names render valid 24×24 SVG markup.
- [ ] **Step 2:** Run `node --test tests/icons.test.js` → verify RED.
- [ ] **Step 3:** Add the Lucide SVG paths to `src/ui/icons.js` and create `src/ui/a11y.js`.
- [ ] **Step 4:** Run `npm test` → verify GREEN.

---

### Task 3: UI Standardization, Mandatory Icon+Label Audit, Ribbon Alignment, Settings Footer & High Contrast CSS
**Test Tier:** Integration + Single Targeted Browser E2E Pass (isolated port, leaving `4173` untouched)

**Files:**
- Modify: `src/ui/buildingList.js` (replace `👁`/`◌`/`🔒`/`🔓`/`×` with Lucide `renderIconSvg`)
- Modify: `src/ui/filesPanel.js` (replace `↑`/`↓`/`×` with Lucide `renderIconSvg`)
- Modify: `src/app.js` (disable Focus Mode attribute while hidden; call `bindTablistArrowNav(document)`)
- Modify: `index.html`, `ribbon.html` (mandatory Lucide icon + label on Undo/Redo, View controls, Import/Export, Savefiles, Bulkhead align, Floor Zones, Building Actions, About/Help/Shortcuts; hide Focus Mode option in Settings; restructure Settings footer into clean non-clipping rows; bump to `v0.7.10`)
- Modify: `styles.css`, `ribbon.css` (WCAG AAA High Contrast accent tokens `#0038a8` light / `#60c8ff` dark + `@media (forced-colors: active)` system colors; uniform Ribbon `.ribbon-field` textbox alignment & heights; standardized `.btn` icon+label flex gap; clean non-clipping `.settings-footer`)
- Modify: `src/constants.js`, `package.json`, `src/changelog.js`, `CHANGELOG.md`, `AGENTS.md` (bump to `0.7.10` and record mandatory Icon+Label rule)

- [ ] **Step 1:** Replace all emojis in `buildingList.js` and `filesPanel.js` with Lucide SVGs.
- [ ] **Step 2:** Apply mandatory Icon + Label markup across `index.html` and `ribbon.html`, hide Focus Mode in Settings, and restructure General Settings footer.
- [ ] **Step 3:** Apply WCAG AAA High Contrast tokens, Ribbon textbox alignment fixes, and standardized button/icon spacing in `styles.css` and `ribbon.css`, and wire `bindTablistArrowNav` + Focus Mode override in `src/app.js`.
- [ ] **Step 4:** Bump version to `0.7.10`, run `npm test` (0 failures), and run **one** targeted E2E browser pass on `/` and `/ribbon.html` verifying:
  - Zero emojis in UI, Lucide icons + labels on Undo/Redo, View, Import/Export, Outliner hide/lock, and Ribbon controls.
  - Ribbon textboxes cleanly aligned; General Settings footer has zero clipping and Focus Mode is hidden.
  - High Contrast mode renders WCAG AAA accent + distinguishable multi-family building tones with 0 console/page errors.
