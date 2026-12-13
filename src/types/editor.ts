import type { AddedKind, Building } from './domain.js'
import type { UiPreferences } from './studio.js'

export type ZonePosition = UiPreferences['defaults']['zonePositionMode']
export type EditorActions = ReturnType<typeof import('../app/editorActions.js').createEditorActions> & {
  onSync(): void
  onRerollName(): void
  onAddZone(_kind: AddedKind): void
  onDuplicate(): void
  onRemove(): void
}

export type EditorCallbacks = EditorActions & {
  onHighlightZone(_key: string | null): void
  onRequestClose(): void
  onToggleExpand(): void
}
export type EditorOptions = ReturnType<typeof import('../ui/studio/mountEditor.js').editorControls> & {
  callbacks: EditorCallbacks
  getHighlightedZoneKey(): string | null
  getZonePositionMode(): ZonePosition
}
export type TabOptions = EditorOptions & { getCurrentBuildingKey(): string | null }
export interface ZoneCardState {
  building: Building
  positionMode: ZonePosition
  highlightedKey: string | null
  groupLayout: string[][]
}
