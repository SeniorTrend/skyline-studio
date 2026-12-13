// @ts-check
import { createQuickTourController } from '../tour.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'isRibbonUi' | 'panelState' | 'setWindowOpen' | 'setSidebarTab' | 'uiPrefs'>} options
 */
export function mountTour({ isRibbonUi, panelState, setWindowOpen, setSidebarTab, uiPrefs }) {
  return createQuickTourController({
    getSteps: () => [
      {
        selector: '#canvas-viewport',
        placement: 'center',
        title: 'Welcome to Skyline Studio',
        body: 'Skyline Studio is a 1:1 metric architectural skyline design tool. Compose city skylines up to 1 km tall, sculpt multi-zone towers with lobbies, occupied stories, and mechanical floors, and explore procedural urban silhouettes.',
      },
      {
        selector: '#canvas-viewport',
        placement: 'center',
        title: '1:1 Metric Elevation Canvas',
        body: 'Every meter equals 1 CSS pixel at 1× scale. Scroll to zoom 1×–2×, drag empty sky to pan, double-click sky to place a tower, or right-click anywhere for quick actions.',
      },
      {
        selector: '#btn-add-building',
        placement: 'bottom',
        title: 'Add New Towers',
        body: 'Click here anytime to add a multi-zone building with a compulsory roof bulkhead onto the skyline.',
      },
      {
        selector: '#workspace-sidebar',
        placement: 'right',
        title: 'Searchable Buildings Outliner',
        body: 'Search towers by name, filter Foreground/Background layers, switch between Tree & Divided views, or float & drag this window anywhere.',
        beforeShow: () => {
          if (!panelState.sidebarOpen) setWindowOpen('sidebar', true);
          setSidebarTab('buildings', false);
        },
      },
      {
        selector: isRibbonUi ? '#btn-file-start' : '#tab-files',
        placement: 'bottom',
        title: 'Autosaved Files & Exports',
        body: isRibbonUi
          ? 'Click the File Start Menu to switch between browser savefiles, toggle autosave, or export JSON, XML, and Workspace ZIP archives.'
          : 'Open the Files tab to manage multiple autosaved browser savefiles or export your skyline as JSON, XML, or a full Workspace ZIP.',
      },
      {
        selector: '#btn-toggle-editor',
        placement: 'bottom',
        title: 'Multi-Zone Building Editor',
        body: 'Click any tower (or toggle Editor) to edit width, facade tone, roof bulkhead, and vertical Occupied & Mechanical zones. Float it to drag anywhere.',
      },
      {
        selector: '#btn-open-settings',
        placement: 'bottom',
        title: 'Theme, Compass & Defaults',
        body: 'Configure Light/Dark themes, Slate Dusk backdrop, East–West compass orientation, zone inheritance defaults, or replay this Quick Tour anytime.',
      },
    ],
    onFinish: () => {
      uiPrefs.update({ onboardingDone: true });
    },
  });
}
