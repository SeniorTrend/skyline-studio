import type { Config } from './document.js'
import type { SerializedTimeline } from './history.js'
import type { ZoneDefaults, InheritanceOptions } from './domain.js'

export type Store = ReturnType<typeof import('../buildingStore.js').createBuildingStore>
export type Preferences = {
  defaults?: ZoneDefaults
  lastZoneGlobal?: NonNullable<InheritanceOptions['lastZoneGlobal']>
}
export type CommandOptions = {
  store: Store
  uiPrefs?: { get: () => Preferences, update: (_patch: Preferences) => void }
}
export type SessionOptions = {
  workspace: ReturnType<typeof import('../storage.js').createWorkspaceStorage>
  historyStorage: {
    load: (_key: string) => Promise<SerializedTimeline | null>
    save: (_key: string, _data: SerializedTimeline) => Promise<void>
    clearSave: (_key: string) => Promise<void>
  }
  store: Store
  getConfig: () => Config
  getSelection?: () => string | null
  onStatusChange?: (_status: string) => void
  onHistoryChange?: () => void
  onRestore?: (_direction: string, _label: string) => void
  onError?: (_message: string) => void
}
export type Selection = ReturnType<typeof import('../app/editorSelection.js').createEditorSelection>
