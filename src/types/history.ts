import type { AuthoredBuilding } from './domain.js'

export type Snapshot = AuthoredBuilding[]
export type Delta = {
  added: Snapshot
  removed: Snapshot
  updated: { key: string, before: AuthoredBuilding, after: AuthoredBuilding }[]
  prevOrder: string[]
  nextOrder: string[]
}
export type Metadata = Record<string, unknown>
export interface Revision {
  key: string
  parentKey: string | null
  childKeys: string[]
  label: string
  timestamp: number
  meta: Metadata
  snapshot: Snapshot | null
  delta: Delta | null
}
export interface Transaction {
  label: string
  startBuildings: Snapshot
  latestBuildings: Snapshot
  latestMeta: Metadata
}
export interface SerializedTimeline {
  rootKey: string
  headKey: string
  nextSeq: number
  nodes: Revision[]
}

export interface HistoryAdapter {
  get(_key: string): Promise<unknown>
  set(_key: string, _value: unknown): Promise<unknown>
  delete(_key: string): Promise<unknown>
  clear(): Promise<unknown>
}
