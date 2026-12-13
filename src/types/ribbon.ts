import type { EditorActions } from './editor.js'
import type { PreferencePatch } from './studio.js'
import type { PanelKey, Scope } from './controllers.js'

export type Listen = Scope['listen']
export type Bind = (_name: string, _run: () => void) => void
export type Availability = ReturnType<ReturnType<typeof import('../app/skylineCommands.js').createSkylineCommands>['getSelectionAvailability']>
export type Generator = ReturnType<typeof import('../ui/generatorPanel.js').createGeneratorPanelController>
export interface RibbonActions {
  files: ReturnType<typeof import('../ui/filesPanel.js').createFilesPanelController>
  editor: EditorActions
  generator: Generator
  tooltips: ReturnType<typeof import('../ui/tooltips.js').createTooltipController>
  changePrefs(_patch: PreferencePatch): void
  openSettings(): void
  openAbout(): void
  openShortcuts(): void
  startTour(): void
  undo(): void
  redo(): void
  copy(): void
  cut(): void
  paste(): void
  requestClearAll(): void
  requestRandomize(): void
  requestRestoreDefault(): void
  openGenerator(): void
  toggleSidebar(): void
  toggleEditor(): void
  toggleWindowMode(_panel: PanelKey): void
  toggleAllPanelsMode(): void
  resetWindowLayout(): void
  toggleFpsCounter(): void
  toggleMeasureMode(): void
  toggleTracePanel(): void
  exportBuildingPng(): void
  exportBuildingSvg(): void
  exportMapPng(): void
}
