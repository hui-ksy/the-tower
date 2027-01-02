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

export interface CustomEpicModule {
  infoIndex: number
  slot: SlotId
  name: string
}

export type PityRollMode = 'auto' | 'yes' | 'no'

export interface PullRuleOverrides {
  extraEpics: CustomEpicModule[]
  featuredIndexes: number[]
  featuredPct: number
  pityConsumesRarityRoll: PityRollMode
  substatDraws: {
    common: number
    rare: number
    epic: number
  }
  streamOffset: number
}

export type VerifyStatus =
  | 'exact_match'
  | 'same_seed'
  | 'seed_shifted'
  | 'seed_mismatch'
  | 'invalid_input'

export interface VerifyPullResult {
  status: VerifyStatus
  pullCount: number
  autoDetected: boolean
  banOn: boolean
  expectedSeed: string
  actualSeed: string
  expectedOffset: number
  matchedOffset: number | null
  offsetDelta: number | null
  predictedPulls: PullResult[]
  predictedEpics: BaselineEpic[]
  expectedPity: number
  actualPity: number | null
  pityMatch: boolean | null
  expectedRarePity: number
  actualRarePity: number | null
  rarePityMatch: boolean | null
  beforeVersion: number | null
  afterVersion: number | null
  versionChanged: boolean
  unknownIndexes: number[]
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

export type PullBanner = 'standard' | 'pickup'

export type OptBannerMode = 'standard' | 'pickup' | 'mixed'

export interface PathStep {
  step: number
  banOn: boolean
  banner: PullBanner
  result: PullResult
}

export interface SchedulePhase {
  start: number
  end: number
  banOn: boolean
  banner: PullBanner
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
  bannerSwitches: number
  bannerMode: OptBannerMode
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

export type ModuleEquippedRole = 'equipped' | 'assist' | 'inventory'

export interface SavedModuleItem {
  guid: string
  infoIndex: number
  slot: SlotId
  name: string
  rarity: number
  level: number
  effects: number[]
  effectLocked: boolean[]
  rerollCounter: number
  role: ModuleEquippedRole
}

export interface SaveRerollData {
  modules: SavedModuleItem[]
  rerollShards: number
  rerollDiscount: number
  substatBans: Record<SlotId, number[]>
  banResearchLevels: Record<SlotId, number>
  isV30: boolean
}

export interface BattleRunDetails {
  highestCpm?: number
  damageDealt?: number
  totalEnemies?: number
  totalElites?: number
  totalBoss?: number
  wavesSkipped?: number
  attackLevelSkips?: number
  healthLevelSkips?: number
  deathDefy?: number
  gemsThisRound?: number
  coinsGoldenTower?: number
  coinsBlackHole?: number
  coinsDeathWave?: number
  coinsSpotlight?: number
  coinsGoldenBot?: number
  coinsCriticalCoin?: number
  coinsWaveSkip?: number
}

export interface BattleHistoryEntry {
  id: string
  dateMs: number
  dateIso: string | null
  tier: number
  wave: number
  realTimeSec: number
  gameTimeSec: number
  coins: number
  cells: number
  rerollShards: number
  coinsPerHour: number
  cellsPerHour: number
  rerollShardsPerHour: number
  isTournament: boolean
  dissonanceType?: number // 0 = 일반, 1 = 공격, 2 = 방어, 3 = 유틸, 4 = 궁무
  killedBy: string
  source: 'save' | 'paste'
  note?: string
  details?: BattleRunDetails
  rawStats?: Record<string, number>
}

export interface TournamentRecordEntry {
  id: string
  tournamentNumber: number
  leagueId: number
  wave: number
  rank: number | null
  dateMs: number
  dateIso: string | null
  fromBattleHistory?: boolean
  note?: string
}

export type BotId = 'golden' | 'amplify' | 'thunder' | 'flame' | 'bot'

export interface BotSavedState {
  id: BotId
  name: string
  unlocked: boolean
  active: boolean
  levels: number[]
}

export interface CardPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  cardIds: number[]
}

export interface ModulePresetSummary {
  index: number
  name: string
  isCurrent: boolean
  primaryGuids: string[]
  assistGuids: string[]
}

export interface GuardianPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  unlocked: boolean
  slotsUnlocked: number
  chips: number[]
}

export interface BotPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  unlocked: boolean
  bots: BotSavedState[]
}

export interface WorkshopPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  workshopCoinsSpent: number
  enhCoinsSpent: number
  attack: number[]
  defense: number[]
  utility: number[]
  enhAttack: number[]
  enhDefense: number[]
  enhUtility: number[]
}

export interface ActiveLabSlotInfo {
  slot: number
  absIdx: number
  active: boolean
  speed: number
  speedUpRemSec: number
  percentComplete: number
  completeDateMs: number
}

export interface TierDissonanceWaves {
  damage: number[]
  health: number[]
  coin: number[]
  ult: number[]
}

export interface BattleSliderSettings {
  rangeLevelSelected: number | null
  shockwaveSizeLevelSelected: number | null
  swampRangeLevelSelected: number | null
  workshopOrbDistanceM: number
  innerOrbDistanceM: number
  damageAdjustmentLog: number | null
  targetPriority: number
  targetPriorityList: number[]
}

export interface PerkPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  firstSlots: number[]
  banIds: number[]
  autoIds: number[]
}

export interface GlobalPresetSummary {
  index: number
  name: string
  isCurrent: boolean
  workshopIdx: number
  cardsIdx: number
  botsIdx: number
  modulesIdx: number
  guardiansIdx: number
  perksIdx: number | null
}

export interface SaveOverviewStats {
  gameStartedDateIso: string | null
  currencies: {
    coinsCur: number
    coinsTotal: number
    gemsCur: number
    gemsTotal: number
    stonesCur: number
    stonesTotal: number
    cellsCur: number
    cellsTotal: number
    keysCur: number
    keysTotal: number
    keysSpent: number
    medalsCur: number
    medalsTotal: number
    tokensCur: number
    tokensTotal: number
    bitsCur: number
    bitsTotal: number
    rerollCur: number
    rerollTotal: number
  }
  lifetime: {
    totalWavesCompleted: number
    totalEnemiesDestroyed: number
    totalWavesSkipped: number
    researchesComplete: number
    totalFreeUpgrades: number
    totalCoinsSpentWorkshop: number
    totalCoinsSpentResearch: number
    totalDamageDealt: number
  }
  highestCoinsByTier: number[]
  highestCellsByTier: number[]
  roundsByTier: number[]
  cardUnlocked: boolean[]
  cardLevel: number[]
  cardMasteryUnlocked: boolean[]
  cardSlotsUnlocked: number
  cardPresets: CardPresetSummary[]
  modulePresets: ModulePresetSummary[]
  guardianPresets: GuardianPresetSummary[]
  botPresets: BotPresetSummary[]
  workshopPresets: WorkshopPresetSummary[]
  perkPresets: PerkPresetSummary[]
  globalPresets: GlobalPresetSummary[]
  activeLabs: ActiveLabSlotInfo[]
  dissonanceWaves: TierDissonanceWaves
  battleSliders: BattleSliderSettings
  guardianSlotsUnlocked: number
  guardianChipUnlocked: boolean[]
  guardianChipSlot: number[]
  guardianChipLevel: number[]
  perkFirstIndices: number[]
  perkBannedIndices: number[]
  perkAutoPickOrder: number[]
  relicsUnlocked: number[]
  relicsOwnedCount: number
  relicsTotalCount: number
  vaultIsV29: boolean
  vaultV29GroupsCount: number
  vaultV29Upgrades: Array<{ id: number; level: number }>
  vaultHarmonyUnlocked: boolean[]
  vaultPowerUnlocked: boolean[]
  vaultPowerLevels: number[]
}

export interface SaveAnalyticsData {
  battleHistory: BattleHistoryEntry[]
  tournamentRecords: TournamentRecordEntry[]
  highestWaveByTier: number[]
  bots: BotSavedState[]
  currentBotPreset: number
  uwOn: boolean[]
  recoveryPackageCardLevel: number
  waveAcceleratorCardLevel: number
  assistSubstatEffPct: Record<SlotId, number>
  overview: SaveOverviewStats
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
  reroll: SaveRerollData
  analytics: SaveAnalyticsData
  summaryText: string
}

export interface RerollTarget {
  name: string
  grade: number
}

export type RerollSearchMode = 'balanced' | 'fast' | 'events' | 'full'

export interface RerollSegment {
  from: number
  to: number
  mask: number
  effAtStart: number[]
  each: number
  cost: number
}

export interface RerollBanCompareEntry {
  banCount: number
  bans: string[]
  cost: number
  rolls: number
  segs?: RerollSegment[]
}

export interface RerollOptResult {
  guid: string
  counter: number
  rolls: number
  cost: number
  eff: number[]
  segs: RerollSegment[]
  targets: RerollTarget[]
  banSig: string
  appliedBans: string[]
  recommendedBans?: string[]
  searchMode: RerollSearchMode | 'bans'
  approximate?: boolean
  skipRolls?: number
  comparedBanCount?: number
  bestByBanCount?: Record<number, RerollBanCompareEntry>
}

export interface RerollProgress {
  phase: 'skip' | 'ban' | 'orders' | 'bound' | 'cost' | 'next-window'
  roll: number
  maxRolls: number
  cost: number
  bestCost: number | null
  held: number
  targetCount: number
  lockedSlots: number[]
  missing: RerollTarget[]
  processed: number
  queued?: number
  rollsChecked: number
  elapsedSec: number
  checkedBans?: number
  currentBans?: string[]
  bestBans?: string[]
  policy?: number
  policies?: number
  windowIndex?: number
  totalWindows?: number
}

export interface RerollFirstCheck {
  locks: boolean[]
  effects: number[]
}

export interface RerollGuideStep {
  stepIndex: number
  from: number
  to: number
  count: number
  lockedSlots: number[]
  newlyLockedSlots: number[]
  newlyUnlockedSlots: number[]
  eachCost: number
  segmentCost: number
  stopEffects: number[]
  isFinal: boolean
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
