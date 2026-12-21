import type { Building, AddedKind, ZoneTemplate, ZoneDefaults } from './domain.js'
import type { ZONE_POSITION_MODES } from '../constants.js'

export type Panel = {
  open: boolean
  mode: 'floating' | 'docked'
  x: number | null
  y: number | null
  width: number | null
  height: number | null
}
export interface UiPreferences {
  hierarchyOpen: boolean
  hierarchySide: 'left' | 'right'
  diagnosticsPosition: { x: number, y: number } | null
  interfaceScale: number
  theme: 'light' | 'dark' | 'system'
  canvasBackdrop: 'auto' | 'dusk' | 'daylight'
  compassFacing: 'north' | 'south'
  layoutMode: Panel['mode']
  sidebarOpen: boolean
  sidebarTab: 'buildings' | 'files' | 'generate'
  windows: { sidebar: Panel, editor: Panel }
  onboardingDone: boolean
  hideReminderSeen: boolean
  layerFilter: string
  allViewMode: string
  subtreeOpen: { foreground: boolean, background: boolean }
  defaults: Required<ZoneDefaults> & { zonePositionMode: typeof ZONE_POSITION_MODES[number] }
  accessibility: { highContrast: boolean, focusMode: boolean }
  experimental: { crispFloorLines: boolean, hoverCallouts: boolean, showFps: boolean }
  lastZoneGlobal: Record<AddedKind, ZoneTemplate | null>
}

type KeyAction = (_key: string) => void
export interface OutlinerOptions {
  countEl: HTMLElement
  listContainerEl: HTMLElement
  emptyEl: HTMLElement
  searchInputEl: HTMLInputElement | null
  btnClearSearch: HTMLElement | null
  filterBtns: HTMLElement[]
  allModeRowEl: HTMLElement
  allModeBtns: HTMLElement[]
  btnClearAll: HTMLButtonElement
  initialPrefs: UiPreferences | null
  onPrefsChange: ((_patch: PreferencePatch) => void) | null
  onSelect: KeyAction
  onDelete: KeyAction
  onToggleHidden: KeyAction
  onToggleLocked: KeyAction
  onContextMenu: (_building: Building, _event: MouseEvent) => void
  onRequestClearAll: () => void
}

export type PreferencePatch = Partial<Omit<UiPreferences,
  'windows' | 'defaults' | 'experimental' | 'accessibility' | 'lastZoneGlobal' | 'subtreeOpen'>> & {
  windows?: Partial<Record<keyof UiPreferences['windows'], Partial<Panel>>>
  defaults?: Partial<UiPreferences['defaults']>
  experimental?: Partial<UiPreferences['experimental']>
  accessibility?: Partial<UiPreferences['accessibility']>
  lastZoneGlobal?: Partial<UiPreferences['lastZoneGlobal']>
  subtreeOpen?: Partial<UiPreferences['subtreeOpen']>
}
export type PaletteAction = {label: string, category?: string, shortcut?: string, run(): void}
export type MenuItem =
  | {type: 'divider'}
  | {type?: 'command', label: string, icon?: string, shortcut?: string, disabled?: boolean, danger?: boolean, action(): void}
export type SaveActions = {
  getFreshActiveSave(): import('./document.js').SkylineDocument
  getFreshWorkspace(): import('./document.js').Workspace
  onSaveNow(): void
  onToggleAutosave(_enabled: boolean): void
  onRenameActive(_name: string): void
  onSwitchSave: KeyAction
  onCreateBlank(): void
  onCloneCurrent(): void
  onDeleteSave: KeyAction
  onDeleteSaves(_keys: string[]): void
  onReorderSave(_key: string, _index: number): void
  onImportJson(_text: string): void
  onAnnounce(_message: string): void
}
