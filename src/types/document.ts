import type {
  AuthoredBuilding, Building, BuildingInput, BuildingGeneral, BuildingZones, BuildingStructure, BuildingFacade,
  GeneratorConfig, GeneratorInput,
} from './domain.js'

export type BuildingSections = {
  general: BuildingGeneral
  zones: BuildingZones
  structure: BuildingStructure
  facade: BuildingFacade
}

type Camera = { zoom: number, offsetX: number, offsetY: number }
export type Config = { camera: Camera | null, randomConfig: GeneratorConfig }
export type ConfigInput = { camera?: Camera | null, randomConfig?: GeneratorInput }
export type DocumentInput = {
  key?: string
  name?: string
  updatedAt?: string
  buildings?: BuildingInput[]
  config?: ConfigInput
}
export type WorkspaceInput = {
  activeSaveKey?: string
  defaultSaveKey?: string
  autosave?: boolean
  saves: DocumentInput[]
}
export type ImportResult =
  | { kind: 'save', data: DocumentInput, warnings: string[] }
  | { kind: 'workspace', data: WorkspaceInput, warnings: string[] }

export type SkylineDocument<T = AuthoredBuilding> = {
  key: string
  name: string
  updatedAt: string
  buildings: T[]
  config: Config
  importWarnings?: string[]
}
export type ResolvedDocument = SkylineDocument<Building>
export type Workspace = {
  schemaVersion: number
  appVersion: string
  activeSaveKey: string
  defaultSaveKey: string
  autosave: boolean
  saves: SkylineDocument[]
}
export type WorkspaceAdapter = {
  getItem: (_key: string) => string | null
  setItem: (_key: string, _value: string) => void
  removeItem?: (_key: string) => void
}
