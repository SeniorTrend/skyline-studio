// Canonical document data. Lengths are metres and angles are degrees.
import type { BUILDING_LAYERS, FACADE_SCREENS, HEIGHT_DISTRIBUTIONS, MECH_STYLES, ZONE_DIVIDER_MODES, ZONE_KINDS } from '../constants.js'

export type ZoneKind = typeof ZONE_KINDS[number]
export type AddedKind = Exclude<ZoneKind, 'lobby'>
export type FloorSettings = { floors: number, floorHeight: number }
export type Footprint = { width: number | null, offsetRatio: number }
export type Taper = { taperLeftDeg: number, taperRightDeg: number }
export type ZoneProfile = Taper & { taperGroupKey: string | null, followBelow: boolean }
export type MechanicalAppearance = {
  mechStyle: typeof MECH_STYLES[number]
  barWidthRatio: number
  barHeightRatio: number
  barcodeFacadeWidth: number
  barcodeLouverWidth: number
  barcodeSpanRatio: number
}
export type ZoneBase = FloorSettings & Footprint & ZoneProfile & {
  key: string
  label: string
  dividerMode: typeof ZONE_DIVIDER_MODES[number]
  facadeScreen?: typeof FACADE_SCREENS[number]
  unknownKind?: string
}

// v1 files carry inactive settings when switching kind. Consumers must narrow
// the kind before reading mechanical properties.
export type Zone = ZoneBase & (
  | { kind: 'occupied' | 'lobby' }
  | ({ kind: 'mechanical' } & MechanicalAppearance)
)
export type ZoneTemplate = FloorSettings & Partial<Footprint & ZoneProfile & MechanicalAppearance> & {
  dividerMode?: ZoneBase['dividerMode']
}
export type ZoneDefaults = Partial<{
  inheritLastZone: boolean
  inheritSetbacks: boolean
  inheritTapering: boolean
  allowInheritedOverhangs: boolean
  mechStyle: MechanicalAppearance['mechStyle']
  mechFloors: number
  mechFloorHeight: number
  occupiedFloors: number
  occupiedFloorHeight: number
}>
type Templates = Partial<Record<AddedKind, ZoneTemplate | null>>
export type InheritanceOptions = {
  building?: Building | null
  kind?: AddedKind
  rememberedZone?: Zone | null
  lastZoneByBuilding?: Record<string, Templates> | null
  lastZoneGlobal?: Templates | null
  lastCreatedZone?: Partial<Footprint> | null
  defaults?: ZoneDefaults | null
}

// Both modes retain the last settings for the other mode when switching.
export type TaperGroup = Taper & {
  key: string
  name: string
  followBelow: boolean
  symmetric: boolean
  targetTopWidth: number
} & ({ mode: 'angle' } | { mode: 'targetTopWidth' })

export type Bulkhead = Taper & {
  parapet?: boolean
  width: number
  height: number
  offsetRatio: number
  integrateEquilateral: boolean
  apexTriangle: boolean
  integratedFloors: number
}

// Each authored field has one owner. The flat intersection preserves existing callers.
export type BuildingGeneral = {
  key: string
  name: string
  layer: string
  x: number
  width: number
  hidden: boolean
  locked: boolean
  siteWidthLocked: boolean
  userEdited: boolean
  hasCustomName: boolean
}
export type BuildingFacade = { tone: string }
export type BuildingZones = {
  showZoneDividers: boolean
  zones: Zone[]
}
export type BuildingStructure = {
  taperGroups: TaperGroup[]
  bulkhead: Bulkhead
}

export type AuthoredBuilding = BuildingGeneral & BuildingZones & BuildingStructure & BuildingFacade

// Records entering normalization may be partial or contain numeric strings.
type Input<T> = { [K in keyof T]?: number extends T[K] ? string | T[K] : T[K] }
export type ZoneInput = Input<ZoneBase & MechanicalAppearance> & { kind?: string }
export type GeneralInput = Omit<Partial<BuildingGeneral>, 'layer'> & {
  layer?: string | number
}
export type StructureInput = {
  showZoneDividers?: boolean
  height?: number
  floorHeight?: number
  lobbyHeight?: number
  zones?: ZoneInput[]
  bulkhead?: Input<Bulkhead>
  taperGroups?: Input<TaperGroup>[]
  floors?: Pick<Floor, 'index' | 'lit'>[]
}
export type BuildingInput = GeneralInput & StructureInput & Partial<BuildingFacade>
export type TaperInput = Input<TaperGroup>
export type BulkheadInput = Input<Bulkhead>

// Derived values are regenerated on load. Editor selections never enter these records.
export type Span = { xLeft: number, xRight: number, width: number }
export type HorizontalEnvelope = Span & {
  offsetRatio: number
  segments: Span[]
  voids: Span[]
}
export type Elevation = { yBottom: number, yTop: number, height: number }
export type Profile = {
  baseLeft: number
  baseRight: number
  topLeft: number
  topRight: number
  yBottom: number
  yTop: number
  xLeft?: number
  xRight?: number
}
export type ZoneGeometry = Zone & HorizontalEnvelope & Profile & Elevation & {
  zoneIndex: number
  taperStartIndex: number | null
  baseWidth: number
  topWidth: number
  effectiveFollowBelow: boolean
  minX: number
  maxX: number
}
export type BulkheadGeometry = Profile & Elevation & {
  x: number
  width: number
  baseWidth: number
  topWidth: number
  isTriangle: boolean
  isIntegrated: boolean
  integratedFloors: number
}
export type Floor = Span & Elevation & {
  index: number
  zoneKey: string
  zoneIndex: number
  zoneLabel: string
  zoneKind: ZoneKind
  topLeft: number
  topRight: number
  isLobby: boolean
  isMechanical: boolean
  inIntegratedCrown: boolean
  lit: boolean
}
export type ResolvedStructure = BuildingStructure & BuildingZones & {
  floors: Floor[]
  zoneGeometries: ZoneGeometry[]
  height: number
  totalHeight: number
  lobbyHeight: number
  floorHeight: number
  hasMechanical: boolean
}
export type Building = BuildingGeneral & BuildingFacade & ResolvedStructure
export type GeneratorConfig = {
  count: number
  minHeight: number
  maxHeight: number
  distribution: typeof HEIGHT_DISTRIBUTIONS[number]
  mean: number
  stdDev: number
  includeBackgroundLayer: boolean
  seed: string
}
export type GeneratorInput = Omit<Input<GeneratorConfig>, 'seed'> & { seed?: string | number }
export type GeneratorLayer = typeof BUILDING_LAYERS[number]
export type RandomSource = () => number
export type GeneratorSettings = GeneratorInput & { rng?: RandomSource }
export type GeneratorOptions = number | GeneratorSettings
