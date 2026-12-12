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
  infoIndex: number
  slot: SlotId
  name: string
}

export type PullRarity = 'common' | 'rare' | 'epic'

export interface PullResult {
  rarity: PullRarity
  slotId: SlotId
  infoIndex: number
  module: ModuleItem | null
  nextOffset: number
  nextPity: number
  nextRarePity: number
  forcedEpic: boolean
  shifted: boolean
}

export interface BaselineEpic {
  pull: number
  gems: number
  module: ModuleItem
  forcedEpic: boolean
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

export interface SaveProgressData {
  coins: number | null
  stones: number | null
  researchLevels: number[]
  labSpeedUpSpeed: number[]
  uwUnlocked: boolean[]
  uwLevels: number[]
  workshopAttack: number[]
  workshopDefense: number[]
  workshopUtility: number[]
  enhAttack: number[]
  enhDefense: number[]
  enhUtility: number[]
}

export interface ParsedSaveInfo {
  fileName: string
  fileSize: number
  method: string
  totalKeys: number
  hasRealRngState: boolean
  seed: string
  pity: number | null
  rarePity: number | null
  gems: number | null
  versionNumber: number | null
  fiveStarIndexes: number[]
  progress: SaveProgressData
  summaryText: string
}

export type RoiGoal = 'eecon' | 'ehp' | 'edamage'
export type RoiCategory = 'lab' | 'uw' | 'workshop'

export interface UpgradeRecommendation {
  id: string
  category: RoiCategory
  name: string
  subLabel: string
  currentLevel: number
  maxLevel: number
  currentValueText: string
  nextValueText: string
  costText: string
  affordable?: boolean
  gainPct: number
  score: number
  tier: 'S' | 'A' | 'B'
  note?: string
}

export interface ToastMessage {
  id: number
  message: string
  type: 'info' | 'success' | 'warn'
}
