// Structure tab controller for the Building Editor:
// Owns Roof Bulkhead, Floor Zones (Roof -> Base), and per-zone / Lobby width & alignment inside Site Width.

import { BULKHEAD_ALIGNMENT, LIMITS } from '../../constants.js';
import {
  computeStructureMetrics,
  getBulkheadRect,
  getTaperGroupResolvedAngle,
} from '../../buildingGeometry.js';
import { clamp, computeRecommendedEquilateralFloors, roundTo } from '../../model.js';
import { createLabeledSlider, syncRangeVisual } from '../rangeSlider.js';

export function createStructureTabController({
  panelEl,
  structLargestWidthEl,
  structSiteWidthEl,
  structSetbacksEl,
  zoneHighlightBarEl,
  zoneHighlightNameEl,
  btnClearZoneHighlight,
  btnAddTaperGroup,
  taperGroupsListEl,
  taperGroupsEmptyEl,
  bhElevBadgeEl,
  inputBhHeight,
  inputBhWidth,
  inputBhOffset,
  btnBhLeft,
  btnBhCenter,
  btnBhRight,
  inputBhApex,
  inputBhIntegrateEq,
  bhIntFloorsRow,
  inputBhIntFloors,
  bhIntFloorsHint,
  bhTaperRow,
  inputBhTaperL,
  inputBhTaperR,
  btnAddZone,
  btnAddMech,
  selectAddZoneKind,
  zonesListEl,
  getCurrentBuildingKey,
  getHighlightedZoneKey,
  getZonePositionMode,
  callbacks,
}) {
  let renderedZonesSignature = '';
  let renderedGroupsSignature = '';
  let lastRenderedBuilding = null;

  if (btnAddTaperGroup) {
    btnAddTaperGroup.addEventListener('click', () => {
      if (getCurrentBuildingKey()) callbacks.onAddTaperGroup?.();
    });
  }

  if (btnClearZoneHighlight) {
    btnClearZoneHighlight.addEventListener('click', () => {
      callbacks.onHighlightZone?.(null);
    });
  }

  // Clicking empty background inside Structure tab clears active zone highlight (#27)
  const structPane = panelEl?.querySelector('[data-editor-tabpanel="structure"]');
  if (structPane) {
    structPane.addEventListener('click', (e) => {
      if (!getHighlightedZoneKey?.()) return;
      if (e.target.closest('.zone-card') || e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) {
        return;
      }
      callbacks.onHighlightZone?.(null);
    });
  }

  inputBhHeight.addEventListener('input', () => {
    const val = Number(inputBhHeight.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { height: val } });
    }
  });
  inputBhHeight.addEventListener('blur', () => callbacks.onSync());

  inputBhWidth.addEventListener('input', () => {
    const val = Number(inputBhWidth.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { width: val } });
    }
  });
  inputBhWidth.addEventListener('blur', () => callbacks.onSync());

  inputBhOffset.addEventListener('input', () => {
    const val = Number(inputBhOffset.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) {
      callbacks.onUpdate({ bulkhead: { offsetRatio: val / 100 } });
    }
  });
  inputBhOffset.addEventListener('blur', () => callbacks.onSync());

  btnBhLeft.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.left } });
  });
  btnBhCenter.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.center } });
  });
  btnBhRight.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.right } });
  });

  if (inputBhApex) {
    inputBhApex.addEventListener('change', () => {
      if (!getCurrentBuildingKey()) return;
      const checked = inputBhApex.checked;
      callbacks.onUpdate({
        bulkhead: {
          apexTriangle: checked,
          ...(checked ? { integrateEquilateral: false, integratedFloors: 0 } : {}),
        },
      });
    });
  }

  if (inputBhIntegrateEq) {
    inputBhIntegrateEq.addEventListener('change', () => {
      if (!getCurrentBuildingKey()) return;
      const checked = inputBhIntegrateEq.checked;
      if (!checked) {
        callbacks.onUpdate({ bulkhead: { integrateEquilateral: false, integratedFloors: 0 } });
      } else {
        const zoneGeometries = lastRenderedBuilding?.zoneGeometries || [];
        const topZoneGeometry = zoneGeometries[zoneGeometries.length - 1] || null;
        const recFloors = computeRecommendedEquilateralFloors(
          topZoneGeometry,
          lastRenderedBuilding?.bulkhead?.height || 6
        );
        callbacks.onUpdate({
          bulkhead: {
            integrateEquilateral: true,
            apexTriangle: false,
            integratedFloors: recFloors,
          },
        });
      }
    });
  }

  if (inputBhIntFloors) {
    inputBhIntFloors.addEventListener('input', () => {
      const val = Number(inputBhIntFloors.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({ bulkhead: { integratedFloors: Math.max(0, Math.round(val)) } });
      }
    });
    inputBhIntFloors.addEventListener('blur', () => callbacks.onSync());
  }

  if (inputBhTaperL) {
    inputBhTaperL.addEventListener('input', () => {
      const val = Number(inputBhTaperL.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperLeftDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    inputBhTaperL.addEventListener('blur', () => callbacks.onSync());
  }

  if (inputBhTaperR) {
    inputBhTaperR.addEventListener('input', () => {
      const val = Number(inputBhTaperR.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperRightDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    inputBhTaperR.addEventListener('blur', () => callbacks.onSync());
  }

  btnAddZone.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('occupied');
  });
  btnAddMech.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('mechanical');
  });
  if (selectAddZoneKind) {
    selectAddZoneKind.addEventListener('change', () => {
      const chosen = selectAddZoneKind.value;
      selectAddZoneKind.value = '';
      if (getCurrentBuildingKey() && (chosen === 'occupied' || chosen === 'mechanical')) {
        callbacks.onAddZone(chosen);
      }
    });
  }

  function buildMechStylePanel(zone) {
    const mechPanel = document.createElement('div');
    mechPanel.className = 'mech-style-panel';

    const styleRow = document.createElement('div');
    styleRow.className = 'mech-style-row';
    const styleKey = `zone-mech-style-${zone.key}`;
    const styleLabel = document.createElement('label');
    styleLabel.htmlFor = styleKey;
    styleLabel.textContent = 'Style';

    const styleSelect = document.createElement('select');
    styleSelect.id = styleKey;
    styleSelect.className = 'mech-style-select';
    for (const [val, text] of [
      ['barcode', 'Barcode (1 WTC / 30 HY)'],
      ['bar', 'Centered Bar (ICC / Lotte / CTF)'],
      ['louver', 'Full Louver Band'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      styleSelect.appendChild(opt);
    }
    styleSelect.value = zone.mechStyle || 'barcode';
    styleSelect.addEventListener('change', () => {
      callbacks.onUpdateZone(zone.key, { mechStyle: styleSelect.value });
    });

    styleRow.append(styleLabel, styleSelect);
    mechPanel.appendChild(styleRow);

    if ((zone.mechStyle || 'barcode') === 'barcode') {
      const sliders = document.createElement('div');
      sliders.className = 'mech-bar-sliders';

      const facadeWidth = createLabeledSlider({
        id: `zone-bc-fw-${zone.key}`,
        label: 'Facade Width',
        min: LIMITS.MIN_BARCODE_FACADE_W,
        max: LIMITS.MAX_BARCODE_FACADE_W,
        step: 0.5,
        value: zone.barcodeFacadeWidth ?? 3.0,
        rangeClass: 'mech-bc-fw-range',
        valClass: 'mech-bc-fw-val',
        formatValue: (v) => `${v.toFixed(1)} m`,
        formatAria: (v) => `${v.toFixed(1)} meters`,
        onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeFacadeWidth: v }),
      });

      const louverWidth = createLabeledSlider({
        id: `zone-bc-lw-${zone.key}`,
        label: 'Louver Width',
        min: LIMITS.MIN_BARCODE_LOUVER_W,
        max: LIMITS.MAX_BARCODE_LOUVER_W,
        step: 0.5,
        value: zone.barcodeLouverWidth ?? 2.0,
        rangeClass: 'mech-bc-lw-range',
        valClass: 'mech-bc-lw-val',
        formatValue: (v) => `${v.toFixed(1)} m`,
        formatAria: (v) => `${v.toFixed(1)} meters`,
        onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeLouverWidth: v }),
      });

      const sp = createLabeledSlider({
        id: `zone-bc-span-${zone.key}`,
        label: 'Span Length',
        min: Math.round(LIMITS.MIN_BARCODE_SPAN_RATIO * 100),
        max: Math.round(LIMITS.MAX_BARCODE_SPAN_RATIO * 100),
        step: 2,
        value: Math.round((zone.barcodeSpanRatio ?? 1.0) * 100),
        rangeClass: 'mech-bc-span-range',
        valClass: 'mech-bc-span-val',
        formatValue: (v) => `${Math.round(v)}%`,
        formatAria: (v) => `${Math.round(v)} percent of zone width`,
        onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeSpanRatio: v / 100 }),
      });

      sliders.append(facadeWidth.item, louverWidth.item, sp.item);
      mechPanel.appendChild(sliders);
    } else if (zone.mechStyle === 'bar') {
      const sliders = document.createElement('div');
      sliders.className = 'mech-bar-sliders';

      const bw = createLabeledSlider({
        id: `zone-bar-w-${zone.key}`,
        label: 'Bar Width',
        min: Math.round(LIMITS.MIN_BAR_WIDTH_RATIO * 100),
        max: Math.round(LIMITS.MAX_BAR_WIDTH_RATIO * 100),
        step: 2,
        value: Math.round((zone.barWidthRatio ?? 0.58) * 100),
        rangeClass: 'mech-bar-w-range',
        valClass: 'mech-bar-w-val',
        formatValue: (v) => `${Math.round(v)}%`,
        formatAria: (v) => `${Math.round(v)} percent of zone width`,
        onInput: (v) => callbacks.onUpdateZone(zone.key, { barWidthRatio: v / 100 }),
      });

      const bulkhead = createLabeledSlider({
        id: `zone-bar-h-${zone.key}`,
        label: 'Bar Height',
        min: Math.round(LIMITS.MIN_BAR_HEIGHT_RATIO * 100),
        max: Math.round(LIMITS.MAX_BAR_HEIGHT_RATIO * 100),
        step: 5,
        value: Math.round((zone.barHeightRatio ?? 0.68) * 100),
        rangeClass: 'mech-bar-h-range',
        valClass: 'mech-bar-h-val',
        formatValue: (v) => `${Math.round(v)}%`,
        formatAria: (v) => `${Math.round(v)} percent of zone height`,
        onInput: (v) => callbacks.onUpdateZone(zone.key, { barHeightRatio: v / 100 }),
      });

      sliders.append(bw.item, bulkhead.item);
      mechPanel.appendChild(sliders);
    }

    return mechPanel;
  }

  function buildWidthControls(building, zone, zoneGeometry, positionMode) {
    // Per-zone width & horizontal alignment within Site Width (supports undercut Lobby & setbacks)
    const widthRow = document.createElement('div');
    widthRow.className = 'zone-width-row';

    const widthField = document.createElement('div');
    widthField.className = 'compact-field';
    const widthKey = `zone-width-${zone.key}`;
    const widthLabel = document.createElement('label');
    widthLabel.htmlFor = widthKey;
    widthLabel.textContent = zone.kind === 'lobby' ? 'Lobby Width (m)' : 'Zone Width (m)';
    const widthInput = document.createElement('input');
    widthInput.type = 'number';
    widthInput.id = widthKey;
    widthInput.className = 'zone-width-input';
    widthInput.min = String(Math.min(LIMITS.MIN_ZONE_WIDTH, building.width));
    widthInput.max = String(LIMITS.MAX_WIDTH);
    widthInput.step = '1';
    widthInput.value = String(zoneGeometry.width);
    widthInput.addEventListener('input', () => {
      const val = Number(widthInput.value);
      if (Number.isFinite(val) && val > 0) {
        callbacks.onUpdateZone(zone.key, { width: val });
      }
    });
    widthInput.addEventListener('blur', () => callbacks.onSync());
    widthField.append(widthLabel, widthInput);

    widthRow.append(widthField);

    // Align controls (#24, #25): shown in 'align' or 'both' mode
    if (positionMode === 'align' || positionMode === 'both') {
      const alignField = document.createElement('div');
      alignField.className = 'compact-field';
      const alignKey = `zone-align-${zone.key}`;
      const alignLabel = document.createElement('label');
      alignLabel.htmlFor = alignKey;
      alignLabel.textContent = 'Align (%)';
      const alignInput = document.createElement('input');
      alignInput.type = 'number';
      alignInput.id = alignKey;
      alignInput.className = 'zone-align-input';
      alignInput.min = '0';
      alignInput.max = '100';
      alignInput.step = '5';
      alignInput.value = String(Math.round((zoneGeometry.offsetRatio ?? 0.5) * 100));
      alignInput.addEventListener('input', () => {
        const val = Number(alignInput.value);
        if (Number.isFinite(val)) {
          callbacks.onUpdateZone(zone.key, { offsetRatio: clamp(val / 100, 0, 1) });
        }
      });
      alignInput.addEventListener('blur', () => callbacks.onSync());
      alignField.append(alignLabel, alignInput);
      widthRow.append(alignField);

      const alignPresets = document.createElement('div');
      alignPresets.className = 'zone-align-presets';
      alignPresets.setAttribute('role', 'group');
      alignPresets.setAttribute('aria-label', `${zone.label} horizontal alignment`);
      for (const [labelTxt, ratioVal] of [
        ['L', 0],
        ['C', 0.5],
        ['R', 1],
      ]) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'btn btn-xs zone-align-preset-btn';
        pBtn.dataset.ratio = String(ratioVal);
        pBtn.textContent = labelTxt;
        pBtn.setAttribute(
          'aria-pressed',
          String(Math.abs((zoneGeometry.offsetRatio ?? 0.5) - ratioVal) <= 0.12)
        );
        pBtn.addEventListener('click', () => {
          callbacks.onUpdateZone(zone.key, { offsetRatio: ratioVal });
        });
        alignPresets.appendChild(pBtn);
      }
      widthRow.append(alignPresets);
    }

    // Left / Right Offset (m) controls (#25): shown in 'offset' or 'both' mode
    let offsetRow = null;
    if (positionMode === 'offset' || positionMode === 'both') {
      offsetRow = document.createElement('div');
      offsetRow.className = 'zone-offset-row';
      const slack = Math.max(0, building.width - zoneGeometry.width);
      const leftOffVal = roundTo(slack * (zoneGeometry.offsetRatio ?? 0.5), 1);
      const rightOffVal = roundTo(Math.max(0, slack - leftOffVal), 1);

      const leftField = document.createElement('div');
      leftField.className = 'compact-field';
      const leftKey = `zone-left-off-${zone.key}`;
      const leftLbl = document.createElement('label');
      leftLbl.htmlFor = leftKey;
      leftLbl.textContent = 'Left Offset (m)';
      const leftInput = document.createElement('input');
      leftInput.type = 'number';
      leftInput.id = leftKey;
      leftInput.className = 'zone-left-offset-input';
      leftInput.min = '0';
      leftInput.max = String(roundTo(slack, 1));
      leftInput.step = '0.5';
      leftInput.value = String(leftOffVal);
      leftInput.addEventListener('input', () => {
        const val = Number(leftInput.value);
        const curSlack = Math.max(0, Number(widthInput.dataset.siteWidth || building.width) - Number(widthInput.value || zoneGeometry.width));
        if (Number.isFinite(val) && curSlack > 0.01) {
          callbacks.onUpdateZone(zone.key, { offsetRatio: clamp(val / curSlack, 0, 1) });
        }
      });
      leftInput.addEventListener('blur', () => callbacks.onSync());
      leftField.append(leftLbl, leftInput);

      const rightField = document.createElement('div');
      rightField.className = 'compact-field';
      const rightKey = `zone-right-off-${zone.key}`;
      const rightLbl = document.createElement('label');
      rightLbl.htmlFor = rightKey;
      rightLbl.textContent = 'Right Offset (m)';
      const rightInput = document.createElement('input');
      rightInput.type = 'number';
      rightInput.id = rightKey;
      rightInput.className = 'zone-right-offset-input';
      rightInput.min = '0';
      rightInput.max = String(roundTo(slack, 1));
      rightInput.step = '0.5';
      rightInput.value = String(rightOffVal);
      rightInput.addEventListener('input', () => {
        const val = Number(rightInput.value);
        const curSlack = Math.max(0, Number(widthInput.dataset.siteWidth || building.width) - Number(widthInput.value || zoneGeometry.width));
        if (Number.isFinite(val) && curSlack > 0.01) {
          callbacks.onUpdateZone(zone.key, { offsetRatio: clamp((curSlack - val) / curSlack, 0, 1) });
        }
      });
      rightInput.addEventListener('blur', () => callbacks.onSync());
      rightField.append(rightLbl, rightInput);

      offsetRow.append(leftField, rightField);
    }
    widthInput.dataset.siteWidth = String(building.width);
    return { widthRow, widthInput, offsetRow };
  }

  function buildTaperSetRow(building, zone, zoneGeometry, zoneIndex) {
    // Taper Set assignment & Follow-Below flush join row
    const taperSetRow = document.createElement('div');
    taperSetRow.className = 'zone-taper-set-row';

    const grpWrap = document.createElement('div');
    grpWrap.className = 'zone-taper-group-wrap';
    const grpLabel = document.createElement('label');
    const grpSelectKey = `zone-taper-grp-${zone.key}`;
    grpLabel.htmlFor = grpSelectKey;
    grpLabel.textContent = 'Taper Set';
    const groupSelect = document.createElement('select');
    groupSelect.id = grpSelectKey;
    groupSelect.className = 'zone-taper-group-select';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'None (Manual)';
    groupSelect.appendChild(noneOpt);
    for (const tg of building.taperGroups || []) {
      const opt = document.createElement('option');
      opt.value = tg.key;
      opt.textContent = tg.name;
      groupSelect.appendChild(opt);
    }
    groupSelect.value = zoneGeometry.taperGroupKey || '';
    groupSelect.addEventListener('change', () => {
      callbacks.onUpdateZone(zone.key, { taperGroupKey: groupSelect.value || null });
    });
    grpWrap.append(grpLabel, groupSelect);
    taperSetRow.appendChild(grpWrap);

    if (zoneIndex > 0) {
      const fbLabel = document.createElement('label');
      fbLabel.className = 'zone-divider-toggle zone-follow-below-wrap';
      const followBelowInput = document.createElement('input');
      followBelowInput.type = 'checkbox';
      followBelowInput.className = 'zone-follow-below-input';
      const lockedBySet = Boolean(zoneGeometry.effectiveFollowBelow && !zoneGeometry.followBelow);
      followBelowInput.checked = Boolean(zoneGeometry.effectiveFollowBelow);
      followBelowInput.disabled = lockedBySet;
      if (lockedBySet) {
        fbLabel.title = 'Flush-joined automatically by its Taper Set';
      }
      followBelowInput.addEventListener('change', () => {
        callbacks.onUpdateZone(zone.key, { followBelow: followBelowInput.checked });
      });
      const fbText = document.createElement('span');
      fbText.textContent = 'Follow Below';
      fbLabel.append(followBelowInput, fbText);
      taperSetRow.appendChild(fbLabel);
    }
    return taperSetRow;
  }

  function buildTaperRow(zone, zoneGeometry) {
    // Per-zone left / right taper (degrees, [-25°, +45°]) & Lower / Upper width readout
    const taperRow = document.createElement('div');
    taperRow.className = 'zone-taper-row';

    const tlField = document.createElement('div');
    tlField.className = 'compact-field';
    const tlKey = `zone-taper-l-${zone.key}`;
    const tlLabel = document.createElement('label');
    tlLabel.htmlFor = tlKey;
    tlLabel.textContent = 'Taper L (°)';
    const leftTaperInput = document.createElement('input');
    leftTaperInput.type = 'number';
    leftTaperInput.id = tlKey;
    leftTaperInput.className = 'zone-taper-left-input';
    leftTaperInput.min = String(LIMITS.MIN_TAPER_DEG);
    leftTaperInput.max = String(LIMITS.MAX_TAPER_DEG);
    leftTaperInput.step = '0.5';
    leftTaperInput.value = String(zoneGeometry.taperLeftDeg ?? 0);
    leftTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
    leftTaperInput.addEventListener('input', () => {
      const val = Number(leftTaperInput.value);
      if (Number.isFinite(val)) {
        callbacks.onUpdateZone(zone.key, {
          taperLeftDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
        });
      }
    });
    leftTaperInput.addEventListener('blur', () => callbacks.onSync());
    tlField.append(tlLabel, leftTaperInput);

    const trField = document.createElement('div');
    trField.className = 'compact-field';
    const trKey = `zone-taper-r-${zone.key}`;
    const trLabel = document.createElement('label');
    trLabel.htmlFor = trKey;
    trLabel.textContent = 'Taper R (°)';
    const rightTaperInput = document.createElement('input');
    rightTaperInput.type = 'number';
    rightTaperInput.id = trKey;
    rightTaperInput.className = 'zone-taper-right-input';
    rightTaperInput.min = String(LIMITS.MIN_TAPER_DEG);
    rightTaperInput.max = String(LIMITS.MAX_TAPER_DEG);
    rightTaperInput.step = '0.5';
    rightTaperInput.value = String(zoneGeometry.taperRightDeg ?? 0);
    rightTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
    rightTaperInput.addEventListener('input', () => {
      const val = Number(rightTaperInput.value);
      if (Number.isFinite(val)) {
        callbacks.onUpdateZone(zone.key, {
          taperRightDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
        });
      }
    });
    rightTaperInput.addEventListener('blur', () => callbacks.onSync());
    trField.append(trLabel, rightTaperInput);

    taperRow.append(tlField, trField);
    return taperRow;
  }

  function syncWidthLock(zoneGeometry, widthInput, widthRow, offsetRow) {
    // Lock manual width/alignment when Flush-Joined below
    const isFlush = Boolean(zoneGeometry.effectiveFollowBelow);
    widthInput.disabled = isFlush;
    if (isFlush) {
      for (const el of widthRow.querySelectorAll('input, button')) {
        el.disabled = true;
      }
      if (offsetRow) {
        for (const el of offsetRow.querySelectorAll('input')) el.disabled = true;
      }
    }
  }

  function buildDividerRow(zone) {
    const dividerRow = document.createElement('div');
    dividerRow.className = 'zone-divider-row';
    const dividerLabel = document.createElement('label');
    dividerLabel.htmlFor = `zone-div-${zone.key}`;
    dividerLabel.textContent = 'Divider Bar';
    const dividerSelect = document.createElement('select');
    dividerSelect.id = `zone-div-${zone.key}`;
    dividerSelect.className = 'zone-divider-select';
    for (const [val, txt] of [
      ['none', 'None'],
      ['top', 'Top'],
      ['bottom', 'Bottom'],
      ['both', 'Both'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = txt;
      if ((zone.dividerMode || 'none') === val) opt.selected = true;
      dividerSelect.appendChild(opt);
    }
    dividerSelect.addEventListener('change', () => {
      callbacks.onUpdateZone(zone.key, { dividerMode: dividerSelect.value });
    });
    dividerRow.append(dividerLabel, dividerSelect);
    return dividerRow;
  }

  function appendZoneCard(building, zoneIndex, totalZones, positionMode, highlightedKey) {
    const zone = building.zones[zoneIndex];
    const zoneGeometry = building.zoneGeometries[zoneIndex];

    const card = document.createElement('div');
    card.className = 'zone-card';
    card.dataset.zoneId = zone.key;
    card.dataset.kind = zone.kind;
    if (highlightedKey === zone.key) card.classList.add('is-highlighted');

    // Clicking card header/body (outside inputs/buttons) toggles zone highlight (#27)
    card.addEventListener('click', (e) => {
      if (e.target.closest('input, select, button, label')) return;
      const curHl = getHighlightedZoneKey?.();
      callbacks.onHighlightZone?.(curHl === zone.key ? null : zone.key);
    });

    const topRow = document.createElement('div');
    topRow.className = 'zone-card-top';

    const btnHighlight = document.createElement('button');
    btnHighlight.type = 'button';
    btnHighlight.className = 'btn btn-xs zone-hl-btn';
    btnHighlight.setAttribute('aria-pressed', String(highlightedKey === zone.key));
    btnHighlight.setAttribute('aria-label', `Highlight ${zone.label} for targeted canvas resizing`);
    btnHighlight.setAttribute('data-tip-title', 'Highlight Zone');
    btnHighlight.setAttribute(
      'data-tip-desc',
      'Highlight this zone so dragging width handles on the canvas resizes only this zone.'
    );
    btnHighlight.textContent = highlightedKey === zone.key ? '●' : '○';
    btnHighlight.addEventListener('click', (e) => {
      e.stopPropagation();
      const curHl = getHighlightedZoneKey?.();
      callbacks.onHighlightZone?.(curHl === zone.key ? null : zone.key);
    });

    let kindEl;
    if (zone.kind === 'lobby') {
      kindEl = document.createElement('span');
      kindEl.className = 'zone-kind-locked';
      kindEl.textContent = 'Lobby';
      kindEl.title = 'Lobby cannot be removed';
    } else {
      const kindSelect = document.createElement('select');
      kindSelect.className = 'zone-kind-select';
      kindSelect.setAttribute('aria-label', `Zone ${zoneIndex + 1} type`);
      for (const [val, text] of [
        ['occupied', 'Occupied'],
        ['mechanical', 'Mechanical'],
      ]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = text;
        kindSelect.appendChild(opt);
      }
      kindSelect.value = zone.kind;
      kindSelect.addEventListener('change', () => {
        const nextKind = kindSelect.value;
        const patch = { kind: nextKind };
        if (nextKind === 'mechanical' && zone.floorHeight < 4.5) patch.floorHeight = 6.0;
        callbacks.onUpdateZone(zone.key, patch);
      });
      kindEl = kindSelect;
    }

    const elevBadge = document.createElement('span');
    elevBadge.className = 'zone-elev-badge';
    elevBadge.textContent = `${zoneGeometry.yBottom.toFixed(1)}–${zoneGeometry.yTop.toFixed(1)}m`;

    const controls = document.createElement('div');
    controls.className = 'zone-card-controls';

    const btnUp = document.createElement('button');
    btnUp.type = 'button';
    btnUp.className = 'btn btn-xs';
    btnUp.textContent = '↑';
    btnUp.disabled = zoneIndex === totalZones - 1;
    btnUp.setAttribute('aria-label', `Move ${zone.label} higher`);
    btnUp.addEventListener('click', () => callbacks.onMoveZone(zone.key, 1));

    const btnDown = document.createElement('button');
    btnDown.type = 'button';
    btnDown.className = 'btn btn-xs';
    btnDown.textContent = '↓';
    btnDown.disabled = zoneIndex === 0;
    btnDown.setAttribute('aria-label', `Move ${zone.label} lower`);
    btnDown.addEventListener('click', () => callbacks.onMoveZone(zone.key, -1));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn btn-xs btn-danger';
    btnDel.textContent = '×';
    const isLobbyLocked = zone.kind === 'lobby';
    btnDel.disabled = isLobbyLocked || totalZones <= 1;
    btnDel.setAttribute(
      'aria-label',
      isLobbyLocked ? 'Lobby cannot be removed' : `Remove ${zone.label}`
    );
    if (isLobbyLocked) btnDel.title = 'Lobby cannot be removed';
    btnDel.addEventListener('click', () => {
      if (!isLobbyLocked) callbacks.onRemoveZone(zone.key, zone.label);
    });

    controls.append(btnUp, btnDown, btnDel);
    topRow.append(btnHighlight, kindEl, elevBadge, controls);

    if (zone.unknownKind) {
      const unkBadge = document.createElement('div');
      unkBadge.className = 'zone-unknown-badge';
      unkBadge.textContent = `Unknown type "${zone.unknownKind}" — treated as Occupied`;
      card.appendChild(unkBadge);
    }

    const inputsRow = document.createElement('div');
    inputsRow.className = 'zone-card-inputs';

    const floorsField = document.createElement('div');
    floorsField.className = 'compact-field';
    const floorsKey = `zone-floors-${zone.key}`;
    const floorsLabel = document.createElement('label');
    floorsLabel.htmlFor = floorsKey;
    floorsLabel.textContent = 'Floors';
    const floorsInput = document.createElement('input');
    floorsInput.type = 'number';
    floorsInput.id = floorsKey;
    floorsInput.className = 'zone-floors-input';
    floorsInput.min = String(LIMITS.MIN_ZONE_FLOORS);
    floorsInput.max = String(LIMITS.MAX_ZONE_FLOORS);
    floorsInput.step = '1';
    floorsInput.value = String(zone.floors);
    floorsInput.addEventListener('input', () => {
      const val = Number(floorsInput.value);
      if (Number.isFinite(val) && val >= 1) {
        callbacks.onUpdateZone(zone.key, { floors: Math.round(val) });
      }
    });
    floorsInput.addEventListener('blur', () => callbacks.onSync());
    floorsField.append(floorsLabel, floorsInput);

    const heightField = document.createElement('div');
    heightField.className = 'compact-field';
    const heightKey = `zone-height-${zone.key}`;
    const heightLabel = document.createElement('label');
    heightLabel.htmlFor = heightKey;
    heightLabel.textContent = 'Floor Height (m)';
    const heightInput = document.createElement('input');
    heightInput.type = 'number';
    heightInput.id = heightKey;
    heightInput.className = 'zone-height-input';
    heightInput.min = String(LIMITS.MIN_ZONE_FLOOR_HEIGHT);
    heightInput.max = String(
      zone.kind === 'mechanical' ? LIMITS.MAX_MECH_FLOOR_HEIGHT : LIMITS.MAX_ZONE_FLOOR_HEIGHT
    );
    heightInput.step = '0.1';
    heightInput.value = zone.floorHeight.toFixed(1);
    heightInput.addEventListener('input', () => {
      const val = Number(heightInput.value);
      if (Number.isFinite(val) && val > 0) {
        callbacks.onUpdateZone(zone.key, { floorHeight: val });
      }
    });
    heightInput.addEventListener('blur', () => callbacks.onSync());
    heightField.append(heightLabel, heightInput);

    const spanReadout = document.createElement('span');
    spanReadout.className = 'zone-span-readout';
    spanReadout.textContent = `= ${zoneGeometry.height.toFixed(1)}m`;

    inputsRow.append(floorsField, heightField, spanReadout);

    const { widthRow, widthInput, offsetRow } = buildWidthControls(building, zone, zoneGeometry, positionMode);

    const taperSetRow = buildTaperSetRow(building, zone, zoneGeometry, zoneIndex);

    const taperRow = buildTaperRow(zone, zoneGeometry);

    syncWidthLock(zoneGeometry, widthInput, widthRow, offsetRow);

    const widthBoundsEl = document.createElement('div');
    widthBoundsEl.className = 'zone-width-bounds-readout';
    const lowerW = zoneGeometry.baseWidth ?? zoneGeometry.width;
    const upperW = zoneGeometry.topWidth ?? zoneGeometry.width;
    widthBoundsEl.textContent = `Lower ${lowerW.toFixed(1)} m · Upper ${upperW.toFixed(1)} m`;

    const dividerRow = buildDividerRow(zone);

    card.append(topRow, inputsRow, widthRow);
    if (offsetRow) card.appendChild(offsetRow);
    card.append(taperSetRow, taperRow, widthBoundsEl, dividerRow);

    if (zone.kind === 'mechanical') {
      card.appendChild(buildMechStylePanel(zone));
    }

    zonesListEl.appendChild(card);
  }

  function syncZoneHeader(card, zoneGeometry, highlightedKey) {
    card.dataset.kind = zoneGeometry.kind;
    const isHighlighted = highlightedKey === zoneGeometry.key;
    card.classList.toggle('is-highlighted', isHighlighted);
    const hlBtn = card.querySelector('.zone-hl-btn');
    if (hlBtn) {
      hlBtn.setAttribute('aria-pressed', String(isHighlighted));
      hlBtn.textContent = isHighlighted ? '●' : '○';
    }
    const select = card.querySelector('.zone-kind-select');
    if (select && document.activeElement !== select) select.value = zoneGeometry.kind;

    const elevBadge = card.querySelector('.zone-elev-badge');
    if (elevBadge) elevBadge.textContent = `${zoneGeometry.yBottom.toFixed(1)}–${zoneGeometry.yTop.toFixed(1)}m`;

    const floorsInput = card.querySelector('.zone-floors-input');
    if (floorsInput && document.activeElement !== floorsInput) {
      floorsInput.value = String(zoneGeometry.floors);
    }

    const heightInput = card.querySelector('.zone-height-input');
    if (heightInput && document.activeElement !== heightInput) {
      heightInput.value = zoneGeometry.floorHeight.toFixed(1);
    }
  }

  function syncOffsets(card, zoneGeometry, building, isFlush) {
    const slack = Math.max(0, building.width - zoneGeometry.width);
    const leftOffVal = roundTo(slack * (zoneGeometry.offsetRatio ?? 0.5), 1);
    const rightOffVal = roundTo(Math.max(0, slack - leftOffVal), 1);
    const leftInput = card.querySelector('.zone-left-offset-input');
    if (leftInput) {
      leftInput.disabled = isFlush;
      leftInput.max = String(roundTo(slack, 1));
      if (document.activeElement !== leftInput) leftInput.value = String(leftOffVal);
    }
    const rightInput = card.querySelector('.zone-right-offset-input');
    if (rightInput) {
      rightInput.disabled = isFlush;
      rightInput.max = String(roundTo(slack, 1));
      if (document.activeElement !== rightInput) rightInput.value = String(rightOffVal);
    }
  }

  function syncZoneWidth(card, zoneGeometry, building) {
    const widthInput = card.querySelector('.zone-width-input');
    const isFlush = Boolean(zoneGeometry.effectiveFollowBelow);
    if (widthInput) {
      widthInput.min = String(Math.min(LIMITS.MIN_ZONE_WIDTH, building.width));
      widthInput.max = String(LIMITS.MAX_WIDTH);
      widthInput.dataset.siteWidth = String(building.width);
      widthInput.disabled = isFlush;
      if (document.activeElement !== widthInput) {
        widthInput.value = String(zoneGeometry.width);
      }
    }

    const alignInput = card.querySelector('.zone-align-input');
    if (alignInput) {
      alignInput.disabled = isFlush;
      if (document.activeElement !== alignInput) {
        alignInput.value = String(Math.round((zoneGeometry.offsetRatio ?? 0.5) * 100));
      }
    }
    for (const pBtn of card.querySelectorAll('.zone-align-preset-btn')) {
      pBtn.disabled = isFlush;
      const ratio = Number(pBtn.dataset.ratio);
      pBtn.setAttribute('aria-pressed', String(Math.abs((zoneGeometry.offsetRatio ?? 0.5) - ratio) <= 0.12));
    }
    return isFlush;
  }

  function syncZoneTaper(card, zoneGeometry) {
    const groupSelect = card.querySelector('.zone-taper-group-select');
    if (groupSelect && document.activeElement !== groupSelect) {
      groupSelect.value = zoneGeometry.taperGroupKey || '';
    }
    const followBelowInput = card.querySelector('.zone-follow-below-input');
    if (followBelowInput) {
      const lockedBySet = Boolean(zoneGeometry.effectiveFollowBelow && !zoneGeometry.followBelow);
      followBelowInput.checked = Boolean(zoneGeometry.effectiveFollowBelow);
      followBelowInput.disabled = lockedBySet;
    }

    const spanEl = card.querySelector('.zone-span-readout');
    if (spanEl) spanEl.textContent = `= ${zoneGeometry.height.toFixed(1)}m`;

    const leftTaperInput = card.querySelector('.zone-taper-left-input');
    if (leftTaperInput) {
      leftTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
      if (document.activeElement !== leftTaperInput) leftTaperInput.value = String(zoneGeometry.taperLeftDeg ?? 0);
    }
    const rightTaperInput = card.querySelector('.zone-taper-right-input');
    if (rightTaperInput) {
      rightTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
      if (document.activeElement !== rightTaperInput) rightTaperInput.value = String(zoneGeometry.taperRightDeg ?? 0);
    }
    const widthBoundsEl = card.querySelector('.zone-width-bounds-readout');
    if (widthBoundsEl) {
      const lowerW = zoneGeometry.baseWidth ?? zoneGeometry.width;
      const upperW = zoneGeometry.topWidth ?? zoneGeometry.width;
      widthBoundsEl.textContent = `Lower ${lowerW.toFixed(1)} m · Upper ${upperW.toFixed(1)} m`;
    }

    const divSelect = card.querySelector('.zone-divider-select');
    if (divSelect && document.activeElement !== divSelect) {
      divSelect.value = zoneGeometry.dividerMode || 'none';
    }
  }

  function syncTaperGroup(card, taperGroup, building) {
    const nameIn = card.querySelector('.taper-group-name-input');
    if (nameIn && document.activeElement !== nameIn) nameIn.value = taperGroup.name;
    const lIn = card.querySelector('.tg-left-deg-input');
    if (lIn && document.activeElement !== lIn) lIn.value = String(taperGroup.taperLeftDeg);
    const rIn = card.querySelector('.tg-right-deg-input');
    if (rIn && document.activeElement !== rIn) {
      rIn.value = String(taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg);
    }
    const twIn = card.querySelector('.tg-target-top-input');
    if (twIn && document.activeElement !== twIn) twIn.value = String(taperGroup.targetTopWidth);
    const solvedBadge = card.querySelector('.tg-solved-badge');
    if (solvedBadge) {
      const resolved = getTaperGroupResolvedAngle(building, taperGroup.key);
      solvedBadge.textContent = `= ${resolved.leftDeg.toFixed(1)}° / side`;
    }
    const flushCheck = card.querySelector('.tg-flush-check');
    if (flushCheck) flushCheck.checked = Boolean(taperGroup.followBelow);
  }

  function syncStructureSummary(selected) {
    const struct = computeStructureMetrics(selected);
    if (structLargestWidthEl) structLargestWidthEl.textContent = `${struct.largestStructuralWidth.toFixed(1)} m`;
    if (structSiteWidthEl) structSiteWidthEl.textContent = `${struct.siteWidth.toFixed(1)} m (${struct.siteUtilization}%)`;
    if (structSetbacksEl) {
      if (struct.hasSetbacks && struct.hasTaper) {
        structSetbacksEl.textContent = 'Stepped & Tapered';
      } else if (struct.hasTaper) {
        structSetbacksEl.textContent = 'Tapered';
      } else if (struct.hasSetbacks) {
        structSetbacksEl.textContent = `${struct.setbackCount} setback${struct.setbackCount === 1 ? '' : 's'}`;
      } else {
        structSetbacksEl.textContent = 'Uniform';
      }
    }
  }

  function syncCrownControls(bulkhead, isIntegrated, maxAbsorb) {
    if (inputBhApex) inputBhApex.checked = Boolean(bulkhead.apexTriangle);
    if (inputBhIntegrateEq) inputBhIntegrateEq.checked = isIntegrated;
    if (bhIntFloorsRow) bhIntFloorsRow.hidden = !isIntegrated;
    if (inputBhIntFloors) {
      inputBhIntFloors.max = String(maxAbsorb);
      if (document.activeElement !== inputBhIntFloors) {
        inputBhIntFloors.value = String(bulkhead.integratedFloors ?? 0);
      }
    }
    if (bhIntFloorsHint) bhIntFloorsHint.textContent = `max ${maxAbsorb}`;
    if (bhTaperRow) bhTaperRow.hidden = Boolean(bulkhead.apexTriangle || isIntegrated);
    if (inputBhTaperL && document.activeElement !== inputBhTaperL) {
      inputBhTaperL.value = String(bulkhead.taperLeftDeg ?? 0);
    }
    if (inputBhTaperR && document.activeElement !== inputBhTaperR) {
      inputBhTaperR.value = String(bulkhead.taperRightDeg ?? 0);
    }
  }

  function syncBulkheadControls(selected) {
    const bhRect = getBulkheadRect(selected);
    if (bhElevBadgeEl) {
      bhElevBadgeEl.textContent = `${bhRect.yBottom.toFixed(1)}–${bhRect.yTop.toFixed(1)}m`;
    }

    const topZone =
      Array.isArray(selected.zoneGeometries) && selected.zoneGeometries.length > 0
        ? selected.zoneGeometries[selected.zoneGeometries.length - 1]
        : null;
    const roofWidth = topZone && topZone.topWidth > 0 ? topZone.topWidth : (topZone?.width || selected.width);
    const bulkhead = selected.bulkhead;
    const isIntegrated = Boolean(bulkhead.integrateEquilateral);
    const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);

    inputBhWidth.max = String(Math.max(LIMITS.MIN_BULKHEAD_WIDTH, roundTo(roofWidth - 2, 1)));
    inputBhWidth.disabled = isIntegrated;
    inputBhOffset.disabled = isIntegrated;
    btnBhLeft.disabled = isIntegrated;
    btnBhCenter.disabled = isIntegrated;
    btnBhRight.disabled = isIntegrated;
    if (document.activeElement !== inputBhHeight) {
      inputBhHeight.value = bulkhead.height.toFixed(1);
    }
    if (document.activeElement !== inputBhWidth) {
      inputBhWidth.value = String(bulkhead.width);
    }
    const offsetPct = Math.round(bulkhead.offsetRatio * 100);
    if (document.activeElement !== inputBhOffset) inputBhOffset.value = String(offsetPct);

    btnBhLeft.setAttribute('aria-pressed', String(bulkhead.offsetRatio <= 0.25));
    btnBhCenter.setAttribute(
      'aria-pressed',
      String(bulkhead.offsetRatio >= 0.4 && bulkhead.offsetRatio <= 0.6)
    );
    btnBhRight.setAttribute('aria-pressed', String(bulkhead.offsetRatio >= 0.75));

    syncCrownControls(bulkhead, isIntegrated, maxAbsorb);
  }

  function buildZoneCards(building) {
    zonesListEl.innerHTML = '';
    const totalZones = building.zones.length;
    const positionMode = getZonePositionMode?.() || 'align';
    const highlightedKey = getHighlightedZoneKey?.() || null;

    for (let zoneIndex = totalZones - 1; zoneIndex >= 0; zoneIndex--) {
      appendZoneCard(building, zoneIndex, totalZones, positionMode, highlightedKey);
    }
  }

  function syncSliderPair(card, rangeSel, valSel, numericVal, formatVal, formatAria) {
    const range = card.querySelector(rangeSel);
    const val = card.querySelector(valSel);
    if (!range || !val) return;
    if (document.activeElement !== range) range.value = String(numericVal);
    range.setAttribute('aria-valuetext', formatAria(numericVal));
    syncRangeVisual(range);
    val.textContent = formatVal(numericVal);
  }

  function updateZoneCardsInPlace(building) {
    const byKey = new Map(building.zoneGeometries.map((zoneGeometry) => [zoneGeometry.key, zoneGeometry]));
    const highlightedKey = getHighlightedZoneKey?.() || null;
    for (const card of zonesListEl.querySelectorAll('.zone-card')) {
      const zoneGeometry = byKey.get(card.dataset.zoneId);
      if (!zoneGeometry) continue;

      syncZoneHeader(card, zoneGeometry, highlightedKey);

      const isFlush = syncZoneWidth(card, zoneGeometry, building);

      syncOffsets(card, zoneGeometry, building, isFlush);

      syncZoneTaper(card, zoneGeometry);

      syncSliderPair(
        card,
        '.mech-bar-w-range',
        '.mech-bar-w-val',
        Math.round((zoneGeometry.barWidthRatio ?? 0.58) * 100),
        (v) => `${v}%`,
        (v) => `${v} percent of zone width`
      );
      syncSliderPair(
        card,
        '.mech-bar-h-range',
        '.mech-bar-h-val',
        Math.round((zoneGeometry.barHeightRatio ?? 0.68) * 100),
        (v) => `${v}%`,
        (v) => `${v} percent of zone height`
      );
      syncSliderPair(
        card,
        '.mech-bc-fw-range',
        '.mech-bc-fw-val',
        zoneGeometry.barcodeFacadeWidth ?? 3.0,
        (v) => `${v.toFixed(1)} m`,
        (v) => `${v.toFixed(1)} meters`
      );
      syncSliderPair(
        card,
        '.mech-bc-lw-range',
        '.mech-bc-lw-val',
        zoneGeometry.barcodeLouverWidth ?? 2.0,
        (v) => `${v.toFixed(1)} m`,
        (v) => `${v.toFixed(1)} meters`
      );
      syncSliderPair(
        card,
        '.mech-bc-span-range',
        '.mech-bc-span-val',
        Math.round((zoneGeometry.barcodeSpanRatio ?? 1.0) * 100),
        (v) => `${v}%`,
        (v) => `${v} percent of zone width`
      );
    }
  }

  function buildTaperGroupCards(building) {
    if (!taperGroupsListEl) return;
    taperGroupsListEl.innerHTML = '';
    const groups = building.taperGroups || [];
    if (taperGroupsEmptyEl) taperGroupsEmptyEl.hidden = groups.length > 0;

    for (const taperGroup of groups) {
      const card = document.createElement('div');
      card.className = 'taper-group-card';
      card.dataset.groupId = taperGroup.key;

      const head = document.createElement('div');
      head.className = 'taper-group-head';
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'taper-group-name-input';
      nameInput.maxLength = 32;
      nameInput.value = taperGroup.name;
      nameInput.setAttribute('aria-label', 'Taper set name');
      nameInput.addEventListener('input', () => {
        if (nameInput.value.trim()) {
          callbacks.onUpdateTaperGroup?.(taperGroup.key, { name: nameInput.value });
        }
      });
      nameInput.addEventListener('blur', () => callbacks.onSync());

      const modeSelect = document.createElement('select');
      modeSelect.className = 'zone-divider-select';
      modeSelect.setAttribute('aria-label', `${taperGroup.name} rule mode`);
      for (const [val, txt] of [
        ['angle', 'Angle (°)'],
        ['targetTopWidth', 'Fit Top Width (m)'],
      ]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        if (taperGroup.mode === val) opt.selected = true;
        modeSelect.appendChild(opt);
      }
      modeSelect.addEventListener('change', () => {
        callbacks.onUpdateTaperGroup?.(taperGroup.key, { mode: modeSelect.value });
      });

      const btnRemoveGrp = document.createElement('button');
      btnRemoveGrp.type = 'button';
      btnRemoveGrp.className = 'btn btn-xs btn-danger';
      btnRemoveGrp.textContent = '×';
      btnRemoveGrp.setAttribute('aria-label', `Delete ${taperGroup.name}`);
      btnRemoveGrp.addEventListener('click', () => callbacks.onRemoveTaperGroup?.(taperGroup.key));

      head.append(nameInput, modeSelect, btnRemoveGrp);
      card.appendChild(head);

      const controls = document.createElement('div');
      controls.className = 'taper-group-controls';

      if (taperGroup.mode === 'targetTopWidth') {
        const topWField = document.createElement('div');
        topWField.className = 'compact-field';
        const twLabel = document.createElement('label');
        twLabel.textContent = 'Target Top Width (m)';
        const twInput = document.createElement('input');
        twInput.type = 'number';
        twInput.className = 'tg-target-top-input';
        twInput.min = String(LIMITS.MIN_ZONE_TOP_WIDTH);
        twInput.max = String(LIMITS.MAX_WIDTH);
        twInput.step = '1';
        twInput.value = String(taperGroup.targetTopWidth ?? 24);
        twInput.addEventListener('input', () => {
          const val = Number(twInput.value);
          if (Number.isFinite(val)) {
            callbacks.onUpdateTaperGroup?.(taperGroup.key, { targetTopWidth: val });
          }
        });
        twInput.addEventListener('blur', () => callbacks.onSync());
        topWField.append(twLabel, twInput);

        const resolved = getTaperGroupResolvedAngle(building, taperGroup.key);
        const solvedBadge = document.createElement('span');
        solvedBadge.className = 'taper-group-badge tg-solved-badge';
        solvedBadge.style.alignSelf = 'end';
        solvedBadge.textContent = `= ${resolved.leftDeg.toFixed(1)}° / side`;
        controls.append(topWField, solvedBadge);
      } else {
        const lField = document.createElement('div');
        lField.className = 'compact-field';
        const lLbl = document.createElement('label');
        lLbl.textContent = taperGroup.symmetric ? 'Taper Angle (°)' : 'Left Taper (°)';
        const lIn = document.createElement('input');
        lIn.type = 'number';
        lIn.className = 'tg-left-deg-input';
        lIn.min = String(LIMITS.MIN_TAPER_DEG);
        lIn.max = String(LIMITS.MAX_TAPER_DEG);
        lIn.step = '0.5';
        lIn.value = String(taperGroup.taperLeftDeg ?? 1);
        lIn.addEventListener('input', () => {
          const val = Number(lIn.value);
          if (Number.isFinite(val)) {
            callbacks.onUpdateTaperGroup?.(taperGroup.key, { taperLeftDeg: val });
          }
        });
        lIn.addEventListener('blur', () => callbacks.onSync());
        lField.append(lLbl, lIn);

        const rField = document.createElement('div');
        rField.className = 'compact-field';
        const rLbl = document.createElement('label');
        rLbl.textContent = 'Right Taper (°)';
        const rIn = document.createElement('input');
        rIn.type = 'number';
        rIn.className = 'tg-right-deg-input';
        rIn.min = String(LIMITS.MIN_TAPER_DEG);
        rIn.max = String(LIMITS.MAX_TAPER_DEG);
        rIn.step = '0.5';
        rIn.value = String(taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg);
        rIn.disabled = Boolean(taperGroup.symmetric);
        rIn.addEventListener('input', () => {
          const val = Number(rIn.value);
          if (Number.isFinite(val)) {
            callbacks.onUpdateTaperGroup?.(taperGroup.key, { taperRightDeg: val });
          }
        });
        rIn.addEventListener('blur', () => callbacks.onSync());
        rField.append(rLbl, rIn);
        controls.append(lField, rField);
      }
      card.appendChild(controls);

      const toggles = document.createElement('div');
      toggles.className = 'taper-group-toggles';
      if (taperGroup.mode === 'angle') {
        const symLabel = document.createElement('label');
        symLabel.className = 'zone-divider-toggle';
        const symCheck = document.createElement('input');
        symCheck.type = 'checkbox';
        symCheck.className = 'tg-symmetric-check';
        symCheck.checked = Boolean(taperGroup.symmetric);
        symCheck.addEventListener('change', () => {
          callbacks.onUpdateTaperGroup?.(taperGroup.key, { symmetric: symCheck.checked });
        });
        const symTxt = document.createElement('span');
        symTxt.textContent = 'Symmetric';
        symLabel.append(symCheck, symTxt);
        toggles.appendChild(symLabel);
      }

      const flushLabel = document.createElement('label');
      flushLabel.className = 'zone-divider-toggle';
      const flushCheck = document.createElement('input');
      flushCheck.type = 'checkbox';
      flushCheck.className = 'tg-flush-check';
      flushCheck.checked = Boolean(taperGroup.followBelow);
      flushCheck.addEventListener('change', () => {
        callbacks.onUpdateTaperGroup?.(taperGroup.key, { followBelow: flushCheck.checked });
      });
      const flushTxt = document.createElement('span');
      flushTxt.textContent = 'Flush Join';
      flushLabel.append(flushCheck, flushTxt);
      toggles.appendChild(flushLabel);
      card.appendChild(toggles);

      const actions = document.createElement('div');
      actions.className = 'taper-group-actions';
      const btnAboveLobby = document.createElement('button');
      btnAboveLobby.type = 'button';
      btnAboveLobby.className = 'btn btn-ghost btn-2xs';
      btnAboveLobby.textContent = 'Apply: Above Lobby';
      btnAboveLobby.addEventListener('click', () => {
        callbacks.onAssignTaperGroup?.(taperGroup.key, { includeLobby: false });
      });
      const btnAllZones = document.createElement('button');
      btnAllZones.type = 'button';
      btnAllZones.className = 'btn btn-ghost btn-2xs';
      btnAllZones.textContent = 'Apply: All (incl. Lobby)';
      btnAllZones.addEventListener('click', () => {
        callbacks.onAssignTaperGroup?.(taperGroup.key, { includeLobby: true });
      });
      actions.append(btnAboveLobby, btnAllZones);
      card.appendChild(actions);

      taperGroupsListEl.appendChild(card);
    }
  }

  function updateTaperGroupCardsInPlace(building) {
    if (!taperGroupsListEl) return;
    const groups = building.taperGroups || [];
    if (taperGroupsEmptyEl) taperGroupsEmptyEl.hidden = groups.length > 0;
    const byKey = new Map(groups.map((g) => [g.key, g]));
    for (const card of taperGroupsListEl.querySelectorAll('.taper-group-card')) {
      const taperGroup = byKey.get(card.dataset.groupId);
      if (!taperGroup) continue;
      syncTaperGroup(card, taperGroup, building);
    }
  }

  function render(selected) {
    lastRenderedBuilding = selected;
    syncStructureSummary(selected);

    const highlightedKey = getHighlightedZoneKey?.() || null;
    const highlightedZone = highlightedKey ? selected.zones.find((z) => z.key === highlightedKey) : null;
    if (zoneHighlightBarEl) {
      zoneHighlightBarEl.hidden = !highlightedZone;
      if (zoneHighlightNameEl && highlightedZone) {
        zoneHighlightNameEl.textContent = highlightedZone.label;
      }
    }

    syncBulkheadControls(selected);

    const taperGroupSignature = `${selected.key}:${(selected.taperGroups || [])
      .map((g) => `${g.key}:${g.mode}:${g.symmetric}`)
      .join(',')}`;
    if (taperGroupSignature !== renderedGroupsSignature) {
      renderedGroupsSignature = taperGroupSignature;
      buildTaperGroupCards(selected);
    } else {
      updateTaperGroupCardsInPlace(selected);
    }

    const positionMode = getZonePositionMode?.() || 'align';
    const sig = `${selected.key}:${positionMode}:${(selected.taperGroups || [])
      .map((g) => `${g.key}:${g.name}`)
      .join(',')}:${selected.zones
      .map((z) => `${z.key}:${z.kind}:${z.mechStyle || ''}:${z.unknownKind || ''}`)
      .join(',')}`;
    if (sig !== renderedZonesSignature) {
      renderedZonesSignature = sig;
      buildZoneCards(selected);
    } else {
      updateZoneCardsInPlace(selected);
    }
  }

  function reset() {
    renderedZonesSignature = '';
    renderedGroupsSignature = '';
  }

  return { render, reset };
}
