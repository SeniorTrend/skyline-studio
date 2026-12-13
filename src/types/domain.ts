// Canonical document data. Lengths are metres and angles are degrees.
export type ZoneKind = 'lobby' | 'occupied' | 'mechanical'
export type AddedKind = Exclude<ZoneKind, 'lobby'>
export type FloorSettings = { floors: number, floorHeight: number }
export type Footprint = { width: number | null, offsetRatio: number }
export type Taper = { taperLeftDeg: number, taperRightDeg: number }
export type ZoneProfile = Taper & { taperGroupKey: string | null, followBelow: boolean }
export type MechanicalAppearance = {
  mechStyle: 'barcode' | 'bar' | 'louver'
  barWidthRatio: number
  barHeightRatio: number
  barcodeFacadeWidth: number
  barcodeLouverWidth: number
  barcodeSpanRatio: number
}
export type ZoneBase = FloorSettings & Footprint & ZoneProfile & {
  key: string
  label: string
  dividerMode: 'none' | 'top' | 'bottom' | 'both'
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
  width: number
  height: number
  offsetRatio: number
  integrateEquilateral: boolean
  apexTriangle: boolean
  integratedFloors: number
}

export type AuthoredBuilding = {
  key: string
  name: string
  layer: string
  x: number
  width: number
  tone: string
  hidden: boolean
  locked: boolean
  showZoneDividers: boolean
  siteWidthLocked: boolean
  userEdited: boolean
  hasCustomName: boolean
  zones: Zone[]
  taperGroups: TaperGroup[]
  bulkhead: Bulkhead
}

// Records entering normalization may be partial or contain numeric strings.
type Input<T> = { [K in keyof T]?: number extends T[K] ? string | T[K] : T[K] }
export type ZoneInput = Input<ZoneBase & MechanicalAppearance> & { kind?: string }
export type BuildingInput = Omit<Partial<AuthoredBuilding>, 'zones' | 'bulkhead' | 'taperGroups' | 'layer'> & {
  layer?: string | number
  height?: number
  floorHeight?: number
  lobbyHeight?: number
  zones?: ZoneInput[]
  bulkhead?: Input<Bulkhead>
  taperGroups?: Input<TaperGroup>[]
  floors?: Pick<Floor, 'index' | 'lit'>[]
}
export type TaperInput = Input<TaperGroup>
export type BulkheadInput = Input<Bulkhead>

// Derived values are regenerated on load. Editor selections never enter these records.
export type Span = { xLeft: number, xRight: number, width: number }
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
export type ZoneGeometry = Zone & Span & Profile & Elevation & {
  zoneIndex: number
  baseWidth: number
  topWidth: number
  effectiveFollowBelow: boolean
  minX: number
  maxX: number
  segments: Span[]
  voids: Span[]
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
export type Building = AuthoredBuilding & {
  floors: Floor[]
  zoneGeometries: ZoneGeometry[]
  height: number
  totalHeight: number
  lobbyHeight: number
  floorHeight: number
  hasMechanical: boolean
}
export type GeneratorConfig = {
  count: number
  minHeight: number
  maxHeight: number
  distribution: 'normal' | 'uniform' | 'skyline'
  mean: number
  stdDev: number
  includeBackgroundLayer: boolean
  seed: string
}
export type GeneratorInput = Omit<Input<GeneratorConfig>, 'seed'> & { seed?: string | number }
export type GeneratorOptions = number | (GeneratorInput & { rng?: () => number })
