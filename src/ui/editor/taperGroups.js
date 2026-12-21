// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { numberField } from './numberField.js';
import { getTaperGroupResolvedAngle } from '../../buildingGeometry.js';
import { LIMITS } from '../../constants.js';

/** @param {Editor.StructureTabOptions} options */
export function createTaperGroups({ taperGroupsListEl, taperGroupsEmptyEl, callbacks }) {
  let renderedGroupsSignature = '';

  /**
   * @param {HTMLElement} card
   * @param {Domain.TaperGroup} taperGroup
   * @param {Domain.Building} building
   */
  function syncTaperGroup(card, taperGroup, building) {
    card.querySelector('.zone-divider-select')?.setAttribute('aria-label', `${taperGroup.name} rule mode`);
    card.querySelector('.btn-danger')?.setAttribute('aria-label', `Delete ${taperGroup.name}`);
    const nameIn = /** @type {HTMLInputElement | null} */ (card.querySelector('.taper-group-name-input'));
    if (nameIn && document.activeElement !== nameIn) nameIn.value = taperGroup.name;
    const lIn = /** @type {HTMLInputElement | null} */ (card.querySelector('.tg-left-deg-input'));
    if (lIn && document.activeElement !== lIn) lIn.value = String(taperGroup.taperLeftDeg);
    const rIn = /** @type {HTMLInputElement | null} */ (card.querySelector('.tg-right-deg-input'));
    if (rIn && document.activeElement !== rIn) {
      rIn.value = String(taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg);
    }
    const twIn = /** @type {HTMLInputElement | null} */ (card.querySelector('.tg-target-top-input'));
    if (twIn && document.activeElement !== twIn) twIn.value = String(taperGroup.targetTopWidth);
    const solvedBadge = card.querySelector('.tg-solved-badge');
    if (solvedBadge) {
      const resolved = getTaperGroupResolvedAngle(building, taperGroup.key);
      solvedBadge.textContent = `= ${resolved.leftDeg.toFixed(1)}° / side`;
    }
    const flushCheck = /** @type {HTMLInputElement | null} */ (card.querySelector('.tg-flush-check'));
    if (flushCheck) flushCheck.checked = Boolean(taperGroup.followBelow);
  }

  /** @param {Domain.Building} building */
  function buildTaperGroupCards(building) {
    if (!taperGroupsListEl) return;
    taperGroupsListEl.innerHTML = '';
    const groups = building.taperGroups || [];
    if (taperGroupsEmptyEl) taperGroupsEmptyEl.hidden = groups.length > 0;

    for (const taperGroup of groups) {
      const card = document.createElement('div');
      card.className = 'taper-group-card';
      card.dataset.groupKey = taperGroup.key;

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
        callbacks.onUpdateTaperGroup?.(taperGroup.key, { mode: /** @type {Domain.TaperGroup['mode']} */ (modeSelect.value) });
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
        const target = numberField({
          key: `target-width-${taperGroup.key}`, label: 'Target Top Width (m)', className: 'tg-target-top-input',
          min: LIMITS.MIN_ZONE_TOP_WIDTH, max: LIMITS.MAX_WIDTH, step: 1, value: taperGroup.targetTopWidth,
        }, value => callbacks.onUpdateTaperGroup?.(taperGroup.key, { targetTopWidth: value }), callbacks.onSync);
        const resolved = getTaperGroupResolvedAngle(building, taperGroup.key);
        const solvedBadge = document.createElement('span');
        solvedBadge.className = 'taper-group-badge tg-solved-badge';
        solvedBadge.style.alignSelf = 'end';
        solvedBadge.textContent = `= ${resolved.leftDeg.toFixed(1)}° / side`;
        controls.append(target.field, solvedBadge);
      } else {
        const left = numberField({
          key: `taper-set-left-${taperGroup.key}`, label: taperGroup.symmetric ? 'Taper Angle (°)' : 'Left Taper (°)',
          className: 'tg-left-deg-input', min: LIMITS.MIN_TAPER_DEG, max: LIMITS.MAX_TAPER_DEG,
          step: 0.5, value: taperGroup.taperLeftDeg,
        }, value => callbacks.onUpdateTaperGroup?.(taperGroup.key, { taperLeftDeg: value }), callbacks.onSync);
        const right = numberField({
          key: `taper-set-right-${taperGroup.key}`, label: 'Right Taper (°)', className: 'tg-right-deg-input',
          min: LIMITS.MIN_TAPER_DEG, max: LIMITS.MAX_TAPER_DEG, step: 0.5,
          value: taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg,
          disabled: Boolean(taperGroup.symmetric),
        }, value => callbacks.onUpdateTaperGroup?.(taperGroup.key, { taperRightDeg: value }), callbacks.onSync);
        controls.append(left.field, right.field);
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

  /** @param {Domain.Building} building */
  function updateTaperGroupCardsInPlace(building) {
    if (!taperGroupsListEl) return;
    const groups = building.taperGroups || [];
    if (taperGroupsEmptyEl) taperGroupsEmptyEl.hidden = groups.length > 0;
    const byKey = new Map(groups.map((g) => [g.key, g]));
    for (const card of /** @type {NodeListOf<HTMLElement>} */ (taperGroupsListEl.querySelectorAll('.taper-group-card'))) {
      const taperGroup = byKey.get(card.dataset.groupKey || '');
      if (!taperGroup) continue;
      syncTaperGroup(card, taperGroup, building);
    }
  }

  /** @param {Domain.Building} selected */
  function render(selected) {
    const taperGroupSignature = `${selected.key}:${(selected.taperGroups || [])
      .map((g) => `${g.key}:${g.mode}:${g.symmetric}`)
      .join(',')}`;
    if (taperGroupSignature !== renderedGroupsSignature) {
      renderedGroupsSignature = taperGroupSignature;
      buildTaperGroupCards(selected);
    } else {
      updateTaperGroupCardsInPlace(selected);
    }
  }

  function reset() {
    taperGroupsListEl?.replaceChildren();
    renderedGroupsSignature = '';
  }

  return { render, reset };
}
