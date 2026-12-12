export type SlotId = 'cannon' | 'armor' | 'generator' | 'core'

export interface SlotInfo {
  id: SlotId
  name: string
  color: 'rose' | 'sky' | 'amber' | 'purple'
  badgeClass: string
  dotClass: string
}

export interface ModuleItem {
  id: string
  slot: SlotId
  name: string
}

export type PullRarity = 'common' | 'rare' | 'epic'

export interface PullResult {
  rarity: PullRarity
  slotId: SlotId
  module: ModuleItem | null
  nextOffset: number
  nextPity: number
  shifted: boolean
}

export interface BaselineEpic {
  pull: number
  gems: number
  module: ModuleItem
}

export type OptMode = 'target_first' | 'epic_first'

export interface PathStep {
  step: number
  banOn: boolean
  result: PullResult
}

export interface SchedulePhase {
  start: number
  end: number
  banOn: boolean
  items: PathStep[]
}

export interface EarliestEpicHit {
  pull: number
  gems: number
  module: ModuleItem
}

export interface OptimizationResult {
  maxPulls: number
  budgetGems: number
  bestPulls: number
  bestGems: number
  targetCount: number
  epicCount: number
  toggles: number
  steps: PathStep[]
  earliestEpic: Record<string, EarliestEpicHit>
}

export interface ParsedSaveInfo {
  fileName: string
  fileSize: number
  method: string
  totalKeys: number
  hasRealRngState: boolean
  seed: string
  pity: number | null
  gems: number | null
  versionNumber: number | null
  summaryText: string
}

export interface ToastMessage {
  id: number
  message: string
  type: 'info' | 'success' | 'warn'
}
