import type { Config, SkylineDocument } from './document.js'
import type { AddedKind } from './domain.js'
import type { Selection, Store } from './session.js'
import type { UiPreferences } from './studio.js'
import type { Camera } from './view.js'

export type PanelState = Pick<UiPreferences, 'windows' | 'sidebarOpen' | 'sidebarTab'> & {
  editorOpen: boolean
  sheetExpanded: boolean
}
export type PanelKey = keyof PanelState['windows']
export type Scope = ReturnType<typeof import('../ui/controllerScope.js').createControllerScope>
type Windows = ReturnType<typeof import('../ui/studio/mountWindows.js').mountWindows>
type Session = ReturnType<typeof import('../app/workspaceSession.js').createWorkspaceSession>
type Commands = ReturnType<typeof import('../app/skylineCommands.js').createSkylineCommands>
type Ribbon = ReturnType<typeof import('../ui/ribbon.js').createRibbonController>
type Drafting = ReturnType<typeof import('../ui/studio/mountDrafting.js').mountDrafting>

// Each Studio controller declares the subset of dependencies it accepts with Pick.
export interface StudioServices {
  scope: Scope
  store: Store
  commands: Commands
  edits: ReturnType<typeof import('../app/buildingEdits.js').createBuildingEdits>
  selection: Selection
  session: Session
  workspaceStorage: ReturnType<typeof import('../storage.js').createWorkspaceStorage>
  historyStorage: ReturnType<typeof import('../history/historyStorage.js').createHistoryStorage>
  uiPrefs: ReturnType<typeof import('../uiPrefs.js').createUiPrefsStore>
  panelState: PanelState
  initialSave: SkylineDocument
  isRibbonUi: boolean
  getRibbon(): Ribbon | null
  getSelection(): string | null
  selectBuilding(_key: string | null, _options?: {openEditor?: boolean, ensureVisible?: boolean}): void
  addInheritedZoneToBuilding(_key: string, _kind: AddedKind): boolean
  markBuildingsChanged: Session['markBuildingsChanged']
  persistActiveNow: Session['persistActiveNow']
  scheduleAutosave: Session['scheduleAutosave']
  beforeSwitch(): void
  loadSaveIntoRuntime(_save: SkylineDocument): void
  getCurrentConfigSnapshot(): Config
  getEffectiveBackdrop(): 'dusk' | 'daylight'
  systemHighContrastMq: {matches: boolean}
  getCamera(): Camera
  setCamera(_camera: Camera): void
  resizeCanvas(_initial?: boolean): void
  canvas: HTMLCanvasElement
  canvasViewport: HTMLElement
  requestRender(): void
  drawFrame(): void
  isMobilePortrait(): boolean
  syncAllViews(): void
  clearHighlight(): boolean
  clearHover(_key: string): void
  openSettings(): void
  announce(_message: string): void
  toggleFpsCounter(): void
  reframeDefault(): void
  toggleMeasureMode: Drafting['toggleMeasureMode']
  toggleTracePanel: Drafting['toggleTracePanel']
  setWindowOpen: Windows['setWindowOpen']
  setSidebarTab: Windows['setSidebarTab']
  toggleAllPanelsMode: Windows['toggleAllPanelsMode']
  windows: Windows
  getWindows(): Windows
  getDialogs(): StudioServices['dialogs']
  dialogs: ReturnType<typeof import('../ui/dialogs.js').createDialogsController>
  filesUI: ReturnType<typeof import('../ui/filesPanel.js').createFilesPanelController>
  editorUI: { panelEl: HTMLElement, btnExpand: HTMLElement }
  quickTour: ReturnType<typeof import('../ui/tour.js').createQuickTourController>
  buildings: ReturnType<typeof import('../ui/studio/buildingActions.js').buildingActions>
  camera: ReturnType<typeof import('../ui/studio/mountCamera.js').mountCamera>
  drafting: Drafting
  exports: ReturnType<typeof import('../ui/studio/mountExports.js').mountExports>
}
