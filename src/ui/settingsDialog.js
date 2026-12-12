// General Settings dialog controller (Theme, Canvas Backdrop, Sidebar Layout, Defaults, Experimental).

export function createSettingsDialogController({
  dialogEl,
  btnClose,
  btnDone,
  btnResetPrefs,
  btnClearHistory,
  btnSettingsAbout,
  btnSettingsShortcuts,
  btnSettingsTour,
  themeBtns,
  systemHintEl,
  selectBackdrop,
  selectCompass,
  selectLayout,
  inputDefaultOccH,
  inputDefaultMechH,
  selectDefaultMechStyle,
  selectZonePositionMode,
  inheritanceInputs,
  inputHighContrast,
  inputFocusMode,
  inputCrispFloors,
  inputHoverCallouts,
  inputShowFps,
  onChangePrefs,
  onResetPrefs,
  onClearHistory,
  onOpenAbout,
  onOpenShortcuts,
  onStartTour,
}) {
  function sync(prefs, systemIsDark) {
    for (const btn of themeBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeChoice === prefs.theme));
    }
    if (systemHintEl) {
      systemHintEl.textContent = `System is currently ${systemIsDark ? 'dark' : 'light'}`;
    }
    selectBackdrop.value = prefs.canvasBackdrop;
    if (selectCompass) selectCompass.value = prefs.compassFacing || 'north';
    selectLayout.value = prefs.layoutMode;
    inputDefaultOccH.value = String(prefs.defaults.occupiedFloorHeight);
    inputDefaultMechH.value = String(prefs.defaults.mechFloorHeight);
    selectDefaultMechStyle.value = prefs.defaults.mechStyle;
    if (selectZonePositionMode) {
      selectZonePositionMode.value = prefs.defaults.zonePositionMode || 'align';
    }
    for (const [key, input] of Object.entries(inheritanceInputs)) {
      input.checked = prefs.defaults[key];
    }
    inheritanceInputs.allowInheritedOverhangs.disabled = !prefs.defaults.inheritSetbacks;
    if (inputHighContrast) inputHighContrast.checked = Boolean(prefs.accessibility?.highContrast);
    if (inputFocusMode) inputFocusMode.checked = Boolean(prefs.accessibility?.focusMode);
    inputCrispFloors.checked = Boolean(prefs.experimental.crispFloorLines);
    inputHoverCallouts.checked = Boolean(prefs.experimental.hoverCallouts);
    if (inputShowFps) inputShowFps.checked = Boolean(prefs.experimental.showFps);
  }

  for (const btn of themeBtns) {
    btn.addEventListener('click', () => {
      onChangePrefs({ theme: btn.dataset.themeChoice });
    });
  }

  selectBackdrop.addEventListener('change', () => {
    onChangePrefs({ canvasBackdrop: selectBackdrop.value });
  });

  if (selectCompass) {
    selectCompass.addEventListener('change', () => {
      onChangePrefs({ compassFacing: selectCompass.value });
    });
  }

  selectLayout.addEventListener('change', () => {
    onChangePrefs({ layoutMode: selectLayout.value });
  });

  inputDefaultOccH.addEventListener('change', () => {
    const v = Number(inputDefaultOccH.value);
    if (Number.isFinite(v)) onChangePrefs({ defaults: { occupiedFloorHeight: v } });
  });

  inputDefaultMechH.addEventListener('change', () => {
    const v = Number(inputDefaultMechH.value);
    if (Number.isFinite(v)) onChangePrefs({ defaults: { mechFloorHeight: v } });
  });

  selectDefaultMechStyle.addEventListener('change', () => {
    onChangePrefs({ defaults: { mechStyle: selectDefaultMechStyle.value } });
  });

  if (selectZonePositionMode) {
    selectZonePositionMode.addEventListener('change', () => {
      onChangePrefs({ defaults: { zonePositionMode: selectZonePositionMode.value } });
    });
  }

  for (const [key, input] of Object.entries(inheritanceInputs)) {
    input.addEventListener('change', () => onChangePrefs({ defaults: { [key]: input.checked } }));
  }

  if (inputHighContrast) {
    inputHighContrast.addEventListener('change', () => {
      onChangePrefs({ accessibility: { highContrast: inputHighContrast.checked } });
    });
  }

  if (inputFocusMode) {
    inputFocusMode.addEventListener('change', () => {
      onChangePrefs({ accessibility: { focusMode: inputFocusMode.checked } });
    });
  }

  inputCrispFloors.addEventListener('change', () => {
    onChangePrefs({ experimental: { crispFloorLines: inputCrispFloors.checked } });
  });

  inputHoverCallouts.addEventListener('change', () => {
    onChangePrefs({ experimental: { hoverCallouts: inputHoverCallouts.checked } });
  });

  if (inputShowFps) {
    inputShowFps.addEventListener('change', () => {
      onChangePrefs({ experimental: { showFps: inputShowFps.checked } });
    });
  }

  btnResetPrefs.addEventListener('click', () => {
    onResetPrefs();
  });

  btnClearHistory?.addEventListener('click', () => {
    onClearHistory?.();
  });

  btnSettingsAbout?.addEventListener('click', () => {
    dialogEl.close();
    onOpenAbout?.();
  });

  btnSettingsShortcuts?.addEventListener('click', () => {
    dialogEl.close();
    onOpenShortcuts?.();
  });

  btnSettingsTour?.addEventListener('click', () => {
    dialogEl.close();
    onStartTour?.();
  });

  btnClose.addEventListener('click', () => dialogEl.close());
  btnDone.addEventListener('click', () => dialogEl.close());
  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl) dialogEl.close();
  });

  return {
    changePrefs: onChangePrefs,
    open(prefs, systemIsDark) {
      sync(prefs, systemIsDark);
      if (!dialogEl.open) dialogEl.showModal();
    },
    sync,
  };
}
