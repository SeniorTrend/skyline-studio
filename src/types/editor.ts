import type { AddedKind, Building, BuildingFacade, BuildingGeneral, BulkheadInput } from './domain.js'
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
type Controls = ReturnType<typeof import('../ui/studio/mountEditor.js').editorControls>
export type EditorOptions = Controls & {
  callbacks: EditorCallbacks
  getHighlightedZoneKey(): string | null
  getZonePositionMode(): ZonePosition
}
type Selection = { getCurrentBuildingKey(): string | null }
type Edit<Fields> = {
  onUpdate(_patch: Partial<Fields>): void
  onSync(): void
}
export type GeneralTabOptions = Controls['general'] & Selection & {
  callbacks: Edit<Omit<BuildingGeneral, 'key' | 'locked' | 'hidden'>> & Pick<EditorActions, 'onRerollName'>
}
export type FacadeTabOptions = Controls['facade'] & Selection & {
  callbacks: Edit<BuildingFacade>
}
export type ZoneFieldCallbacks = Pick<EditorCallbacks, 'onSync' | 'onUpdateZone'>
export type StructureTabOptions = Controls['structure'] & Selection & {
  callbacks: Edit<{ bulkhead: BulkheadInput }> & Pick<EditorCallbacks,
    'onAddTaperGroup' | 'onUpdateTaperGroup' | 'onRemoveTaperGroup' | 'onAssignTaperGroup'>
}
export type ZonesTabOptions = Controls['zones'] & Selection &
  Pick<EditorOptions, 'getHighlightedZoneKey' | 'getZonePositionMode'> & {
    callbacks: ZoneFieldCallbacks & Pick<EditorCallbacks,
      'onHighlightZone' | 'onAddZone' | 'onMoveZone' | 'onRemoveZone'>
  }

export interface ZoneCardState {
  building: Building
  positionMode: ZonePosition
  zoneIndex: number
  groupLayout: string[][]
}
