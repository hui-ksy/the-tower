import uwTablesJson from '@/data/uwTables.json'
import {
  MODULE_EFFECT_GRADES,
  MODULE_EFFECT_VALUES,
  decodeModuleEffectByInfoIndex,
} from '@/data/moduleOptions'
import type { BotId, ParsedSaveInfo, SavedModuleItem } from '@/types/module'

interface UwTableEntry {
  val: string
  cost: number
}

interface UwTableDef {
  id: number
  name: string
  short: string
  stats: string[]
  tables: UwTableEntry[][]
}

const UW_TABLES = uwTablesJson as UwTableDef[]
const UW_TABLE_MAP = new Map<number, UwTableDef>(UW_TABLES.map((u) => [u.id, u]))

export const MVN_INFO_INDEX = 37
export const GCOMP_INFO_INDEX = 29

export const UNIQUE_GRADE_LABELS = ['에픽', '전설', '신화', '선조'] as const
export type UniqueGradeIndex = 0 | 1 | 2 | 3

export const MVN_DELTAS: readonly [number, number, number, number] = [20, 10, 1, -10]
export const GCOMP_REDUCTIONS: readonly [number, number, number, number] = [10, 13, 17, 20]

export const RECOVERY_PACKAGE_CARD_VALUES = [0, 15, 18, 21, 24, 27, 30, 33] as const
export const WAVE_ACCEL_CARD_VALUES = [0, 30, 34, 38, 42, 46, 50, 54] as const

// Absolute indices into saveInfo.progress.researchLevels (= SECTION_LAYOUT relIdx + 30)
export const LAB_ABS_IDX = {
  PACKAGE_AFTER_BOSS: 26, // -4 + 30
  CF_DURATION: 53, // 23 + 30 (max 30, +1s/lv)
  GT_DURATION: 61, // 31 + 30 (max 20, +1s/lv)
  RECOVERY_PKG_CHANCE: 101, // 71 + 30 (max 20, +0.4%/lv)
  FLAME_BOT_CD: 102, // 72 + 30 (max 25, -1s/lv)
  THUNDER_BOT_CD: 103, // 73 + 30 (max 25, -1s/lv)
  GOLDEN_BOT_CD: 104, // 74 + 30 (max 25, -1s/lv)
  AMPLIFY_BOT_CD: 105, // 75 + 30 (max 25, -1s/lv)
  GOLDEN_BOT_DUR: 108, // 78 + 30 (max 20, +0.5s/lv)
  AMPLIFY_BOT_DUR: 109, // 79 + 30 (max 20, +0.5s/lv)
  BOT_BOT_CD: 228, // 198 + 30 (max 25, -1s/lv)
  BOT_BOT_DUR: 229, // 199 + 30 (max 20, +0.5s/lv)
} as const

export interface UwConfigMeta {
  id: number
  name: string
  short: string
  color: string
  isPermaTracked: boolean
  isCoinUw: boolean
  inMvnGroup: boolean
  durSubstatName?: string
  cdSubstatName?: string
  qtySubstatName?: string
}

export const TRACKED_UW_METAS: readonly UwConfigMeta[] = [
  {
    id: 5,
    name: '황금 타워',
    short: 'GT',
    color: '#fbbf24',
    isPermaTracked: true,
    isCoinUw: true,
    inMvnGroup: true,
    durSubstatName: '황금 타워 지속 시간',
    cdSubstatName: '황금 타워 쿨다운',
  },
  {
    id: 7,
    name: '블랙홀',
    short: 'BH',
    color: '#c084fc',
    isPermaTracked: true,
    isCoinUw: true,
    inMvnGroup: true,
    durSubstatName: '블랙홀 지속 시간',
    cdSubstatName: '블랙홀 쿨다운',
  },
  {
    id: 2,
    name: '죽음의 파동',
    short: 'DW',
    color: '#fb7185',
    isPermaTracked: true,
    isCoinUw: true,
    inMvnGroup: true,
    qtySubstatName: '죽음의 파동 수량',
    cdSubstatName: '죽음의 파동 쿨다운',
  },
  {
    id: 3,
    name: '크로노 필드',
    short: 'CF',
    color: '#38bdf8',
    isPermaTracked: true,
    isCoinUw: false,
    inMvnGroup: false,
    durSubstatName: '크로노 필드 지속 시간',
    cdSubstatName: '크로노 필드 쿨다운',
  },
  {
    id: 6,
    name: '유독성 늪',
    short: 'PS',
    color: '#34d399',
    isPermaTracked: true,
    isCoinUw: false,
    inMvnGroup: false,
    durSubstatName: '유독성 늪 지속시간',
    cdSubstatName: '유독성 늪 쿨다운',
  },
  {
    id: 1,
    name: '스마트 미사일',
    short: 'SM',
    color: '#f97316',
    isPermaTracked: false,
    isCoinUw: false,
    inMvnGroup: false,
    cdSubstatName: '스마트 미사일 쿨다운',
  },
  {
    id: 4,
    name: '내부 지뢰',
    short: 'ILM',
    color: '#2dd4bf',
    isPermaTracked: false,
    isCoinUw: false,
    inMvnGroup: false,
    cdSubstatName: '내부 지뢰 쿨다운',
  },
] as const

export interface BotConfigMeta {
  id: BotId
  name: string
  short: string
  color: string
  instant: boolean
}

export const BOT_METAS: readonly BotConfigMeta[] = [
  { id: 'golden', name: '황금 봇', short: 'GB', color: '#eab308', instant: false },
  { id: 'amplify', name: '증폭 봇', short: 'AB', color: '#ef4444', instant: false },
  { id: 'thunder', name: '천둥 봇', short: 'TB', color: '#06b6d4', instant: false },
  { id: 'flame', name: '화염 봇', short: 'FB', color: '#f97316', instant: true },
  { id: 'bot', name: '봇 봇', short: 'BB', color: '#a855f7', instant: false },
] as const

export interface UwSimulationParams {
  perkEnabled: boolean
  includeAssistSubstats: boolean
  coreAssistEffPct: number
  genAssistEffPct: number
  mvnEnabled: boolean
  mvnGrade: UniqueGradeIndex
  gcompEnabled: boolean
  gcompGrade: UniqueGradeIndex
  pkgChancePct: number
  bossPackage: boolean
  waveSec: number
  hideNonCoinUws: boolean
}

export interface DetectedModuleStatus {
  mvnRole: 'equipped' | 'assist' | null
  mvnGrade: UniqueGradeIndex
  gcompRole: 'equipped' | 'assist' | null
  gcompGrade: UniqueGradeIndex
  coreAssistEffPct: number
  genAssistEffPct: number
  labPkgLv: number
  cardPkgPct: number
  mainGenPkgSubstatPct: number
  assistGenPkgRawPct: number
  basePkgWithoutGenSubstatPct: number
  basePkgChancePct: number
  assistPkgSubstatPct: number
  baseWaveSec: number
}

export interface SubstatGradeOption {
  gradeIdx: number // -1 = none (0)
  label: string
  value: number
}

export function getCoreSubstatOptions(optionName: string | undefined): SubstatGradeOption[] {
  const out: SubstatGradeOption[] = [{ gradeIdx: -1, label: '없음 (0)', value: 0 }]
  if (!optionName) return out
  const vals = MODULE_EFFECT_VALUES.core?.[optionName]
  if (!vals) return out
  for (let i = 0; i < vals.length; i++) {
    const raw = vals[i]
    if (!raw) continue
    const num = parseNumericValue(raw)
    if (num === null) continue
    out.push({
      gradeIdx: i,
      label: `${MODULE_EFFECT_GRADES[i]} (${raw})`,
      value: num,
    })
  }
  return out
}

export function getGeneratorPkgSubstatOptions(): SubstatGradeOption[] {
  const out: SubstatGradeOption[] = [{ gradeIdx: -1, label: '없음 (0%)', value: 0 }]
  const vals = MODULE_EFFECT_VALUES.generator?.['패키지 확률']
  if (!vals) return out
  for (let i = 0; i < vals.length; i++) {
    const raw = vals[i]
    if (!raw) continue
    const num = parseNumericValue(raw)
    if (num === null) continue
    out.push({
      gradeIdx: i,
      label: `${MODULE_EFFECT_GRADES[i]} (+${raw})`,
      value: num,
    })
  }
  return out
}

export interface UwAdjustment {
  durLvDelta: number
  cdLvDelta: number
  labDurDelta: number
  /** null = use save's main core substat; otherwise override main core substat value */
  modDurOverride: number | null
  /** null = use save's main core substat; otherwise override main core substat value */
  modCdOverride: number | null
  /** null = use save's assist core substat raw value; otherwise override raw value before assist eff % */
  assistModDurOverride: number | null
  /** null = use save's assist core substat raw value; otherwise override raw value before assist eff % */
  assistModCdOverride: number | null
  enabled: boolean
}

export interface BotAdjustment {
  durLvDelta: number
  cdLvDelta: number
  labDurDelta: number
  labCdDelta: number
  enabled: boolean
}

export interface GCompSimResult {
  avgUptimePct: number
  worstUptimePct: number
  anyDownRatioPct: number
  avgGapSec: number
  isPerma: boolean
}

export type PermaStatus = 'perma_exact' | 'perma_gcomp' | 'gap'

export interface ComputedUwRow {
  meta: UwConfigMeta
  unlocked: boolean
  enabled: boolean
  baseDurLv: number
  durLv: number
  maxDurLv: number
  baseCdLv: number
  cdLv: number
  maxCdLv: number
  baseLabDurLv: number
  labDurLv: number
  maxLabDurLv: number
  durStoneDelta: number
  cdStoneDelta: number
  totalStoneDelta: number
  nextDurStoneCost: number | null
  nextCdStoneCost: number | null
  baseDuration: number
  labDuration: number
  perkDuration: number
  modDuration: number
  durDelta: number
  effectiveDuration: number
  baseCooldown: number
  modCooldown: number
  cdDelta: number
  preMvnCooldown: number
  mvnCooldown: number
  mvnApplied: boolean
  effectiveCooldown: number
  gcompApplied: boolean
  status: PermaStatus
  uptimePct: number
  gapSec: number
  shortfallText: string
  gcompSim: GCompSimResult | null
  dwTotalQty?: number
}

export interface ComputedBotRow {
  meta: BotConfigMeta
  unlocked: boolean
  enabled: boolean
  baseDurLv: number
  durLv: number
  maxDurLv: number
  baseCdLv: number
  cdLv: number
  maxCdLv: number
  baseLabDurLv: number
  labDurLv: number
  maxLabDurLv: number
  baseLabCdLv: number
  labCdLv: number
  maxLabCdLv: number
  medalDelta: number
  nextDurMedalCost: number | null
  nextCdMedalCost: number | null
  baseDuration: number
  effectiveDuration: number
  baseCooldown: number
  effectiveCooldown: number
  uptimePct: number
}

export interface TimelineSegment {
  start: number
  end: number
  leftPct: number
  widthPct: number
}

export interface TimelineRow {
  key: string
  kind: 'uw' | 'bot'
  name: string
  short: string
  color: string
  duration: number
  cooldown: number
  isPerma: boolean
  isGcompScaled: boolean
  segments: TimelineSegment[]
}

export interface SyncOverlapResult {
  available: boolean
  asyncReason?: string
  cycleOverlapPct: number
  gtOverlapPct: number
  cycleSec: number
}

export function parseNumericValue(raw: string | null | undefined): number | null {
  if (!raw) return null
  const cleaned = raw.replace(/[^0-9.-]/g, '')
  if (!cleaned) return null
  const n = Number.parseFloat(cleaned)
  return Number.isFinite(n) ? n : null
}

export function getUwStatMaxLevel(uwId: number, statIdx: number): number {
  const def = UW_TABLE_MAP.get(uwId)
  const table = def?.tables[statIdx]
  if (!table || table.length === 0) return 0
  for (let i = table.length - 1; i >= 0; i--) {
    if (parseNumericValue(table[i]?.val) !== null) return i
  }
  return 0
}

export function getUwStatValue(uwId: number, statIdx: number, level: number): number {
  const def = UW_TABLE_MAP.get(uwId)
  const table = def?.tables[statIdx]
  if (!table || table.length === 0) return 0

  const safeLevel = Math.max(0, Math.floor(Number(level) || 0))
  const clamped = Math.min(safeLevel, table.length - 1)

  for (let i = clamped; i >= 0; i--) {
    const num = parseNumericValue(table[i]?.val)
    if (num !== null) return num
  }
  return 0
}

export function computeUwStoneDelta(
  uwId: number,
  statIdx: number,
  baseLv: number,
  targetLv: number,
): number {
  const def = UW_TABLE_MAP.get(uwId)
  const table = def?.tables[statIdx]
  if (!table || table.length === 0 || baseLv === targetLv) return 0
  const maxLv = getUwStatMaxLevel(uwId, statIdx)
  const from = Math.max(0, Math.min(maxLv, Math.floor(baseLv)))
  const to = Math.max(0, Math.min(maxLv, Math.floor(targetLv)))
  if (from === to) return 0

  let sum = 0
  if (to > from) {
    for (let lv = from + 1; lv <= to; lv++) {
      sum += Number(table[lv]?.cost ?? 0)
    }
    return sum
  } else {
    for (let lv = to + 1; lv <= from; lv++) {
      sum += Number(table[lv]?.cost ?? 0)
    }
    return -sum
  }
}

export function getUwNextUpgradeCost(
  uwId: number,
  statIdx: number,
  currentLv: number,
): number | null {
  const maxLv = getUwStatMaxLevel(uwId, statIdx)
  if (currentLv >= maxLv) return null
  const def = UW_TABLE_MAP.get(uwId)
  const table = def?.tables[statIdx]
  if (!table) return null
  return Number(table[currentLv + 1]?.cost ?? 0)
}

export function rarityToUniqueGrade(rarity: number): UniqueGradeIndex {
  const r = Math.floor(Number(rarity) || 0)
  if (r >= 10) return 3
  if (r >= 8) return 2
  if (r >= 6) return 1
  return 0
}

function collectModuleSubstats(
  mod: SavedModuleItem | undefined,
  multiplier = 1,
): Record<string, number> {
  const totals: Record<string, number> = {}
  if (!mod || !Array.isArray(mod.effects) || multiplier <= 0) return totals

  for (const raw of mod.effects) {
    if (!raw || raw <= 0) continue
    const decoded = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
    if (!decoded || !decoded.optionName) continue
    const val = parseNumericValue(decoded.valueText)
    if (val === null) continue
    totals[decoded.optionName] = (totals[decoded.optionName] ?? 0) + val * multiplier
  }
  return totals
}

function mergeSubstats(
  main: Record<string, number>,
  assist: Record<string, number>,
  includeAssist: boolean,
): Record<string, number> {
  if (!includeAssist) return { ...main }
  const out: Record<string, number> = { ...main }
  for (const [k, v] of Object.entries(assist)) {
    out[k] = (out[k] ?? 0) + v
  }
  return out
}

export function detectModuleStatus(saveInfo: ParsedSaveInfo): DetectedModuleStatus {
  const modules = saveInfo.reroll?.modules ?? []
  const equippedCore = modules.find((m) => m.slot === 'core' && m.role === 'equipped')
  const assistCore = modules.find((m) => m.slot === 'core' && m.role === 'assist')
  const equippedGen = modules.find((m) => m.slot === 'generator' && m.role === 'equipped')
  const assistGen = modules.find((m) => m.slot === 'generator' && m.role === 'assist')

  let mvnRole: 'equipped' | 'assist' | null = null
  let mvnGrade: UniqueGradeIndex = 3
  if (equippedCore?.infoIndex === MVN_INFO_INDEX) {
    mvnRole = 'equipped'
    mvnGrade = rarityToUniqueGrade(equippedCore.rarity)
  } else if (assistCore?.infoIndex === MVN_INFO_INDEX) {
    mvnRole = 'assist'
    mvnGrade = rarityToUniqueGrade(assistCore.rarity)
  }

  let gcompRole: 'equipped' | 'assist' | null = null
  let gcompGrade: UniqueGradeIndex = 3
  if (equippedGen?.infoIndex === GCOMP_INFO_INDEX) {
    gcompRole = 'equipped'
    gcompGrade = rarityToUniqueGrade(equippedGen.rarity)
  } else if (assistGen?.infoIndex === GCOMP_INFO_INDEX) {
    gcompRole = 'assist'
    gcompGrade = rarityToUniqueGrade(assistGen.rarity)
  }

  const coreAssistEffPct = Number(saveInfo.analytics?.assistSubstatEffPct?.core ?? 0)
  const genAssistEffPct = Number(saveInfo.analytics?.assistSubstatEffPct?.generator ?? 0)

  const recCardLv = Math.max(
    0,
    Math.min(7, Math.floor(Number(saveInfo.analytics?.recoveryPackageCardLevel ?? 0))),
  )
  const cardPkg = RECOVERY_PACKAGE_CARD_VALUES[recCardLv] ?? 0
  const labPkgLv = Math.max(
    0,
    Math.min(20, Math.floor(Number(saveInfo.progress?.researchLevels?.[LAB_ABS_IDX.RECOVERY_PKG_CHANCE] ?? 0))),
  )
  const labPkg = labPkgLv * 0.4

  const mainGenSubs = collectModuleSubstats(equippedGen, 1)
  const assistGenRawSubs = collectModuleSubstats(assistGen, 1)
  const mainGenPkgSubstatPct = mainGenSubs['패키지 확률'] ?? 0
  const assistGenPkgRawPct = assistGenRawSubs['패키지 확률'] ?? 0
  const assistPkgSubstatPct = assistGenPkgRawPct * Math.max(0, genAssistEffPct / 100)
  const basePkgWithoutGenSubstatPct = Number(Math.min(100, 30 + labPkg + cardPkg).toFixed(1))

  const basePkgChancePct = Number(
    Math.min(100, basePkgWithoutGenSubstatPct + mainGenPkgSubstatPct).toFixed(1),
  )

  const waveCardLv = Math.max(
    0,
    Math.min(7, Math.floor(Number(saveInfo.analytics?.waveAcceleratorCardLevel ?? 0))),
  )
  const waveAccelPct = WAVE_ACCEL_CARD_VALUES[waveCardLv] ?? 0
  const baseWaveSec = Number((26 + 9 * (1 - waveAccelPct / 100)).toFixed(2))

  return {
    mvnRole,
    mvnGrade,
    gcompRole,
    gcompGrade,
    coreAssistEffPct,
    genAssistEffPct,
    labPkgLv,
    cardPkgPct: cardPkg,
    mainGenPkgSubstatPct,
    assistGenPkgRawPct,
    basePkgWithoutGenSubstatPct,
    basePkgChancePct,
    assistPkgSubstatPct,
    baseWaveSec,
  }
}

export function createInitialSimParams(saveInfo: ParsedSaveInfo): UwSimulationParams {
  const detected = detectModuleStatus(saveInfo)
  const includeAssistSubstats = true
  const pkgChancePct = Number(
    Math.min(
      100,
      detected.basePkgChancePct + (includeAssistSubstats ? detected.assistPkgSubstatPct : 0),
    ).toFixed(1),
  )

  const bossPackage = Number(saveInfo.progress?.researchLevels?.[LAB_ABS_IDX.PACKAGE_AFTER_BOSS] ?? 0) > 0

  return {
    perkEnabled: true,
    includeAssistSubstats,
    coreAssistEffPct: detected.coreAssistEffPct,
    genAssistEffPct: detected.genAssistEffPct,
    mvnEnabled: detected.mvnRole !== null,
    mvnGrade: detected.mvnGrade,
    gcompEnabled: detected.gcompRole !== null,
    gcompGrade: detected.gcompGrade,
    pkgChancePct,
    bossPackage,
    waveSec: detected.baseWaveSec,
    hideNonCoinUws: false,
  }
}

export function createInitialUwAdjustments(saveInfo: ParsedSaveInfo): Record<number, UwAdjustment> {
  const out: Record<number, UwAdjustment> = {}
  const uwUnlocked = saveInfo.progress?.uwUnlocked ?? []
  const uwOn = saveInfo.analytics?.uwOn ?? []

  for (const meta of TRACKED_UW_METAS) {
    const unlocked = Boolean(uwUnlocked[meta.id])
    const isOn = unlocked && uwOn[meta.id] !== false
    out[meta.id] = {
      durLvDelta: 0,
      cdLvDelta: 0,
      labDurDelta: 0,
      modDurOverride: null,
      modCdOverride: null,
      assistModDurOverride: null,
      assistModCdOverride: null,
      enabled: isOn,
    }
  }
  return out
}

export function createInitialBotAdjustments(saveInfo: ParsedSaveInfo): Record<BotId, BotAdjustment> {
  const out = {} as Record<BotId, BotAdjustment>
  const savedBots = saveInfo.analytics?.bots ?? []
  const byId = new Map(savedBots.map((b) => [b.id, b]))

  for (const meta of BOT_METAS) {
    const saved = byId.get(meta.id)
    out[meta.id] = {
      durLvDelta: 0,
      cdLvDelta: 0,
      labDurDelta: 0,
      labCdDelta: 0,
      enabled: Boolean(saved?.unlocked && saved?.active),
    }
  }
  return out
}

function botMedalStepCost(fromLv: number): number {
  return 100 + 40 * Math.max(0, Math.floor(fromLv))
}

function computeBotMedalDelta(baseLv: number, targetLv: number): number {
  if (baseLv === targetLv) return 0
  let sum = 0
  if (targetLv > baseLv) {
    for (let lv = baseLv; lv < targetLv; lv++) sum += botMedalStepCost(lv)
    return sum
  } else {
    for (let lv = targetLv; lv < baseLv; lv++) sum += botMedalStepCost(lv)
    return -sum
  }
}

/**
 * Deterministic Monte Carlo simulation for GComp UW uptime.
 * 60 runs x 600 waves using LCG seed 20260917.
 */
export function simulateUwUptime(
  durationSec: number,
  cooldownSec: number,
  gcompReductionSec: number,
  pkgChancePct: number,
  waveSec: number,
  bossPackage: boolean,
  runs = 60,
  waves = 600,
  seed = 20260917,
): GCompSimResult {
  const dur = Math.max(0, durationSec)
  const cd = Math.max(1, cooldownSec)
  const wSec = Math.max(5, waveSec)
  const gcRed = Math.max(0, gcompReductionSec)
  const pkgProb = Math.max(0, Math.min(1, pkgChancePct / 100))

  if (dur <= 0) {
    return {
      avgUptimePct: 0,
      worstUptimePct: 0,
      anyDownRatioPct: 100,
      avgGapSec: cd,
      isPerma: false,
    }
  }

  if (dur >= cd) {
    return {
      avgUptimePct: 100,
      worstUptimePct: 100,
      anyDownRatioPct: 0,
      avgGapSec: 0,
      isPerma: true,
    }
  }

  let lcgState = seed >>> 0
  const nextRand = (): number => {
    lcgState = (Math.imul(1664525, lcgState) + 1013904223) >>> 0
    return lcgState / 4294967296
  }

  const totalRunTime = waves * wSec
  const maxQueuedDur = dur * 2

  let sumUptimePct = 0
  let worstUptimePct = 100
  let runsWithGap = 0
  let totalGapTimeAllRuns = 0
  let totalGapEventsAllRuns = 0

  for (let r = 0; r < runs; r++) {
    let activeRem = dur
    let cdRem = cd
    let totalActive = 0
    let runGapTime = 0
    let inGap = false

    for (let w = 1; w <= waves; w++) {
      let rem = wSec

      while (rem > 1e-9) {
        if (cdRem <= 1e-9) {
          activeRem = Math.min(maxQueuedDur, activeRem + dur)
          cdRem = cd
          inGap = false
        }

        const step = Math.min(rem, cdRem)
        if (activeRem >= step) {
          totalActive += step
          activeRem -= step
        } else {
          if (activeRem > 0) {
            totalActive += activeRem
          }
          const gapPart = step - activeRem
          if (gapPart > 1e-9) {
            runGapTime += gapPart
            if (!inGap) {
              totalGapEventsAllRuns++
              inGap = true
            }
          }
          activeRem = 0
        }

        cdRem -= step
        rem -= step

        if (cdRem <= 1e-9) {
          activeRem = Math.min(maxQueuedDur, activeRem + dur)
          cdRem = cd
          inGap = false
        }
      }

      // End-of-wave Recovery Package check
      const isBossWave = bossPackage && w % 10 === 0
      const gotPackage = isBossWave || nextRand() < pkgProb
      if (gotPackage) {
        cdRem = Math.max(0, cdRem - gcRed)
        if (cdRem <= 1e-9) {
          activeRem = Math.min(maxQueuedDur, activeRem + dur)
          cdRem = cd
          inGap = false
        }
      }
    }

    const uptimePct = Math.min(100, (totalActive / totalRunTime) * 100)
    sumUptimePct += uptimePct
    if (uptimePct < worstUptimePct) worstUptimePct = uptimePct
    if (runGapTime > 1e-4) {
      runsWithGap++
      totalGapTimeAllRuns += runGapTime
    }
  }

  const avgUptimePct = sumUptimePct / runs
  const anyDownRatioPct = (runsWithGap / runs) * 100
  const avgGapSec =
    totalGapEventsAllRuns > 0 ? totalGapTimeAllRuns / totalGapEventsAllRuns : 0
  const isPerma = avgUptimePct >= 99.95 && worstUptimePct >= 99.5

  return {
    avgUptimePct,
    worstUptimePct,
    anyDownRatioPct,
    avgGapSec,
    isPerma,
  }
}

export function computeGCompMeanFactor(
  gcompGrade: UniqueGradeIndex,
  pkgChancePct: number,
  waveSec: number,
): number {
  const gcReduction = GCOMP_REDUCTIONS[gcompGrade] ?? 10
  const expectedReduction = gcReduction * Math.max(0, Math.min(1, pkgChancePct / 100))
  const wSec = Math.max(5, waveSec)
  return wSec / (wSec + expectedReduction)
}

export function computeUwRows(
  saveInfo: ParsedSaveInfo,
  params: UwSimulationParams,
  adjustments: Record<number, UwAdjustment>,
): ComputedUwRow[] {
  const uwUnlocked = saveInfo.progress?.uwUnlocked ?? []
  const uwLevels = saveInfo.progress?.uwLevels ?? []
  const researchLevels = saveInfo.progress?.researchLevels ?? []

  const modules = saveInfo.reroll?.modules ?? []
  const equippedCore = modules.find((m) => m.slot === 'core' && m.role === 'equipped')
  const assistCore = modules.find((m) => m.slot === 'core' && m.role === 'assist')
  const coreAssistEff = Math.max(0, Math.min(1, Number(params.coreAssistEffPct ?? 0) / 100))

  const mainCoreSubstats = collectModuleSubstats(equippedCore, 1)
  const assistCoreRawSubstats = collectModuleSubstats(assistCore, 1)

  const resolveSubstat = (
    optName: string | undefined,
    mainOverride: number | null,
    assistRawOverride: number | null,
  ): number => {
    if (!optName) return 0
    const mainVal = mainOverride !== null ? mainOverride : (mainCoreSubstats[optName] ?? 0)
    if (!params.includeAssistSubstats) return mainVal
    const assistRaw = assistRawOverride !== null ? assistRawOverride : (assistCoreRawSubstats[optName] ?? 0)
    return mainVal + assistRaw * coreAssistEff
  }

  // First pass: base duration & pre-MVN cooldown for every tracked UW
  const draft = TRACKED_UW_METAS.map((meta) => {
    const unlocked = Boolean(uwUnlocked[meta.id])
    const adj = adjustments[meta.id] ?? {
      durLvDelta: 0,
      cdLvDelta: 0,
      labDurDelta: 0,
      modDurOverride: null,
      modCdOverride: null,
      assistModDurOverride: null,
      assistModCdOverride: null,
      enabled: unlocked,
    }

    let durStatIdx: number | null = null
    let cdStatIdx = 2
    let baseDurLv = 0
    let maxDurLv = 0
    let baseCdLv = 0
    let maxCdLv = 0
    let baseLabDurLv = 0
    let maxLabDurLv = 0

    let perkDuration = 0
    let modDuration = 0
    let modCooldown = 0
    let dwModQtyVal = 0
    let dwTotalQty: number | undefined

    if (meta.id === 5) {
      durStatIdx = 1
      cdStatIdx = 2
      baseDurLv = Math.max(0, Math.floor(Number(uwLevels[16] ?? 0)))
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[17] ?? 0)))
      baseLabDurLv = Math.max(0, Math.min(20, Math.floor(Number(researchLevels[LAB_ABS_IDX.GT_DURATION] ?? 0))))
      maxLabDurLv = 20
      modDuration = resolveSubstat(meta.durSubstatName, adj.modDurOverride, adj.assistModDurOverride)
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 7) {
      durStatIdx = 1
      cdStatIdx = 2
      baseDurLv = Math.max(0, Math.floor(Number(uwLevels[22] ?? 0)))
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[23] ?? 0)))
      perkDuration = params.perkEnabled ? 12 : 0
      modDuration = resolveSubstat(meta.durSubstatName, adj.modDurOverride, adj.assistModDurOverride)
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 3) {
      durStatIdx = 0
      cdStatIdx = 2
      baseDurLv = Math.max(0, Math.floor(Number(uwLevels[9] ?? 0)))
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[11] ?? 0)))
      baseLabDurLv = Math.max(0, Math.min(30, Math.floor(Number(researchLevels[LAB_ABS_IDX.CF_DURATION] ?? 0))))
      maxLabDurLv = 30
      perkDuration = params.perkEnabled ? 5 : 0
      modDuration = resolveSubstat(meta.durSubstatName, adj.modDurOverride, adj.assistModDurOverride)
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 2) {
      durStatIdx = 1
      cdStatIdx = 2
      baseDurLv = Math.max(0, Math.floor(Number(uwLevels[7] ?? 0)))
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[8] ?? 0)))
      perkDuration = params.perkEnabled ? 4 : 0
      dwModQtyVal = Math.floor(resolveSubstat(meta.qtySubstatName, adj.modDurOverride, adj.assistModDurOverride))
      modDuration = dwModQtyVal * 4
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 6) {
      durStatIdx = 1
      cdStatIdx = 2
      baseDurLv = Math.max(0, Math.floor(Number(uwLevels[19] ?? 0)))
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[20] ?? 0)))
      modDuration = resolveSubstat(meta.durSubstatName, adj.modDurOverride, adj.assistModDurOverride)
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 1) {
      cdStatIdx = 2
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[5] ?? 0)))
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    } else if (meta.id === 4) {
      cdStatIdx = 2
      baseCdLv = Math.max(0, Math.floor(Number(uwLevels[14] ?? 0)))
      modCooldown = resolveSubstat(meta.cdSubstatName, adj.modCdOverride, adj.assistModCdOverride)
    }

    maxDurLv = durStatIdx !== null ? getUwStatMaxLevel(meta.id, durStatIdx) : 0
    maxCdLv = getUwStatMaxLevel(meta.id, cdStatIdx)

    const clampedBaseDurLv = Math.min(baseDurLv, maxDurLv)
    const clampedBaseCdLv = Math.min(baseCdLv, maxCdLv)

    const durLv =
      durStatIdx !== null
        ? Math.max(0, Math.min(maxDurLv, clampedBaseDurLv + Math.trunc(adj.durLvDelta)))
        : 0
    const cdLv = Math.max(0, Math.min(maxCdLv, clampedBaseCdLv + Math.trunc(adj.cdLvDelta)))
    const labDurLv =
      maxLabDurLv > 0
        ? Math.max(0, Math.min(maxLabDurLv, baseLabDurLv + Math.trunc(adj.labDurDelta)))
        : 0

    let saveBaseDuration = 0.5
    let targetBaseDuration = 0.5
    if (durStatIdx !== null) {
      if (meta.id === 2) {
        const saveQty = getUwStatValue(2, 1, clampedBaseDurLv)
        const targetQty = getUwStatValue(2, 1, durLv)
        saveBaseDuration = saveQty * 4
        targetBaseDuration = targetQty * 4
        dwTotalQty = targetQty + (params.perkEnabled ? 1 : 0) + dwModQtyVal
      } else {
        saveBaseDuration = getUwStatValue(meta.id, durStatIdx, clampedBaseDurLv)
        targetBaseDuration = getUwStatValue(meta.id, durStatIdx, durLv)
      }
    }

    const saveBaseCooldown = getUwStatValue(meta.id, cdStatIdx, clampedBaseCdLv)
    const targetBaseCooldown = getUwStatValue(meta.id, cdStatIdx, cdLv)

    const durStoneDelta =
      durStatIdx !== null ? computeUwStoneDelta(meta.id, durStatIdx, clampedBaseDurLv, durLv) : 0
    const cdStoneDelta = computeUwStoneDelta(meta.id, cdStatIdx, clampedBaseCdLv, cdLv)
    const totalStoneDelta = durStoneDelta + cdStoneDelta

    const nextDurStoneCost =
      durStatIdx !== null ? getUwNextUpgradeCost(meta.id, durStatIdx, durLv) : null
    const nextCdStoneCost = getUwNextUpgradeCost(meta.id, cdStatIdx, cdLv)

    const durDelta = Number((targetBaseDuration - saveBaseDuration + (labDurLv - baseLabDurLv)).toFixed(1))
    const cdDelta = Number((targetBaseCooldown - saveBaseCooldown).toFixed(1))

    const effectiveDuration = Math.max(
      0.5,
      targetBaseDuration + labDurLv + perkDuration + modDuration,
    )
    const preMvnCooldown = Math.max(1, targetBaseCooldown + modCooldown)

    return {
      meta,
      unlocked,
      enabled: adj.enabled,
      baseDurLv: clampedBaseDurLv,
      durLv,
      maxDurLv,
      baseCdLv: clampedBaseCdLv,
      cdLv,
      maxCdLv,
      baseLabDurLv,
      labDurLv,
      maxLabDurLv,
      durStoneDelta,
      cdStoneDelta,
      totalStoneDelta,
      nextDurStoneCost,
      nextCdStoneCost,
      baseDuration: targetBaseDuration,
      labDuration: labDurLv,
      perkDuration,
      modDuration,
      durDelta,
      effectiveDuration,
      baseCooldown: targetBaseCooldown,
      modCooldown,
      cdDelta,
      preMvnCooldown,
      dwTotalQty,
    }
  })

  // MVN sync across active UWs in {GT(5), BH(7), DW(2)}
  const mvnActiveCools = draft
    .filter((d) => d.meta.inMvnGroup && d.enabled)
    .map((d) => d.preMvnCooldown)

  const mvnDelta = MVN_DELTAS[params.mvnGrade] ?? 0
  const mvnSyncedCool =
    params.mvnEnabled && mvnActiveCools.length > 0
      ? Math.max(
          1,
          mvnActiveCools.reduce((sum, v) => sum + v, 0) / mvnActiveCools.length + mvnDelta,
        )
      : null

  const gcompFactor = params.gcompEnabled
    ? computeGCompMeanFactor(params.gcompGrade, params.pkgChancePct, params.waveSec)
    : 1
  const gcompReduction = GCOMP_REDUCTIONS[params.gcompGrade] ?? 10

  return draft.map((d) => {
    const mvnApplied = Boolean(d.meta.inMvnGroup && d.enabled && mvnSyncedCool !== null)
    const mvnCooldown = mvnApplied ? mvnSyncedCool! : d.preMvnCooldown
    const gcompApplied = params.gcompEnabled
    const effectiveCooldown = Math.max(1, mvnCooldown * gcompFactor)

    let gcompSim: GCompSimResult | null = null
    if (d.meta.isPermaTracked && gcompApplied) {
      gcompSim = simulateUwUptime(
        d.effectiveDuration,
        mvnCooldown,
        gcompReduction,
        params.pkgChancePct,
        params.waveSec,
        params.bossPackage,
      )
    }

    let status: PermaStatus
    let uptimePct: number
    let gapSec: number
    let shortfallText: string

    if (d.effectiveDuration >= mvnCooldown) {
      status = 'perma_exact'
      uptimePct = 100
      gapSec = 0
      shortfallText = '모듈 효과 없이도 완전 무한 가동 중'
    } else if (gcompSim && gcompSim.isPerma) {
      status = 'perma_gcomp'
      uptimePct = gcompSim.avgUptimePct
      gapSec = gcompSim.avgGapSec
      shortfallText = `은압 기준 안정적 무한 가동 (최저 ${gcompSim.worstUptimePct.toFixed(1)}%)`
    } else {
      status = 'gap'
      if (gcompSim) {
        uptimePct = gcompSim.avgUptimePct
        gapSec = Math.max(0, effectiveCooldown - d.effectiveDuration)
        if (gapSec > 0.05) {
          shortfallText = `무한까지 지속 +${gapSec.toFixed(1)}s 또는 실효 쿨다운 -${gapSec.toFixed(1)}s 필요`
        } else {
          const directGap = Math.max(0, mvnCooldown - d.effectiveDuration)
          shortfallText = `패키지 RNG 빈틈 발생 (평균 ${gcompSim.avgGapSec.toFixed(1)}s) · 지속 +1~2s 또는 패키지 확률 상향 권장 (완전 무한까지 +${directGap.toFixed(1)}s)`
        }
      } else {
        gapSec = Math.max(0, mvnCooldown - d.effectiveDuration)
        uptimePct = Math.min(100, (d.effectiveDuration / mvnCooldown) * 100)
        shortfallText = `무한까지 지속 +${gapSec.toFixed(1)}s 또는 쿨다운 -${gapSec.toFixed(1)}s 필요`
      }
    }

    return {
      ...d,
      mvnCooldown,
      mvnApplied,
      effectiveCooldown,
      gcompApplied,
      status,
      uptimePct,
      gapSec,
      shortfallText,
      gcompSim,
    }
  })
}

export function computeBotRows(
  saveInfo: ParsedSaveInfo,
  adjustments: Record<BotId, BotAdjustment>,
): ComputedBotRow[] {
  const savedBots = saveInfo.analytics?.bots ?? []
  const byId = new Map(savedBots.map((b) => [b.id, b]))
  const researchLevels = saveInfo.progress?.researchLevels ?? []

  return BOT_METAS.map((meta) => {
    const saved = byId.get(meta.id)
    const levels = saved?.levels ?? [0, 0, 0, 0]
    const unlocked = Boolean(saved?.unlocked)
    const adj = adjustments[meta.id] ?? {
      durLvDelta: 0,
      cdLvDelta: 0,
      labDurDelta: 0,
      labCdDelta: 0,
      enabled: false,
    }

    const maxCdLv = 15
    const maxLabCdLv = 25
    let maxDurLv = 0
    let maxLabDurLv = 0
    let baseDurLv = 0
    let baseCdLv = Math.max(0, Math.min(maxCdLv, Math.floor(Number(levels[2] ?? 0))))
    let baseLabDurLv = 0
    let baseLabCdLv = 0
    let baseStartDur = 20
    let baseStartCd = 120

    if (meta.id === 'golden') {
      maxDurLv = 30
      maxLabDurLv = 20
      baseDurLv = Math.max(0, Math.min(maxDurLv, Math.floor(Number(levels[3] ?? 0))))
      baseLabDurLv = Math.max(0, Math.min(maxLabDurLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.GOLDEN_BOT_DUR] ?? 0))))
      baseLabCdLv = Math.max(0, Math.min(maxLabCdLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.GOLDEN_BOT_CD] ?? 0))))
    } else if (meta.id === 'amplify') {
      maxDurLv = 30
      maxLabDurLv = 20
      baseDurLv = Math.max(0, Math.min(maxDurLv, Math.floor(Number(levels[3] ?? 0))))
      baseLabDurLv = Math.max(0, Math.min(maxLabDurLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.AMPLIFY_BOT_DUR] ?? 0))))
      baseLabCdLv = Math.max(0, Math.min(maxLabCdLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.AMPLIFY_BOT_CD] ?? 0))))
    } else if (meta.id === 'thunder') {
      maxDurLv = 20
      maxLabDurLv = 0
      baseStartDur = 5
      baseDurLv = Math.max(0, Math.min(maxDurLv, Math.floor(Number(levels[0] ?? 0))))
      baseLabCdLv = Math.max(0, Math.min(maxLabCdLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.THUNDER_BOT_CD] ?? 0))))
    } else if (meta.id === 'flame') {
      maxDurLv = 0
      maxLabDurLv = 0
      baseStartDur = 1
      baseStartCd = 75
      baseLabCdLv = Math.max(0, Math.min(maxLabCdLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.FLAME_BOT_CD] ?? 0))))
    } else {
      maxDurLv = 30
      maxLabDurLv = 20
      baseDurLv = Math.max(0, Math.min(maxDurLv, Math.floor(Number(levels[3] ?? 0))))
      baseLabDurLv = Math.max(0, Math.min(maxLabDurLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.BOT_BOT_DUR] ?? 0))))
      baseLabCdLv = Math.max(0, Math.min(maxLabCdLv, Math.floor(Number(researchLevels[LAB_ABS_IDX.BOT_BOT_CD] ?? 0))))
    }

    const durLv = maxDurLv > 0 ? Math.max(0, Math.min(maxDurLv, baseDurLv + Math.trunc(adj.durLvDelta))) : 0
    const cdLv = Math.max(0, Math.min(maxCdLv, baseCdLv + Math.trunc(adj.cdLvDelta)))
    const labDurLv = maxLabDurLv > 0 ? Math.max(0, Math.min(maxLabDurLv, baseLabDurLv + Math.trunc(adj.labDurDelta))) : 0
    const labCdLv = Math.max(0, Math.min(maxLabCdLv, baseLabCdLv + Math.trunc(adj.labCdDelta)))

    const baseDuration = meta.instant ? 1 : baseStartDur + 0.5 * baseDurLv + 0.5 * baseLabDurLv
    const effectiveDuration = meta.instant ? 1 : baseStartDur + 0.5 * durLv + 0.5 * labDurLv
    const baseCooldown = Math.max(1, baseStartCd - 3 * baseCdLv - baseLabCdLv)
    const effectiveCooldown = Math.max(1, baseStartCd - 3 * cdLv - labCdLv)

    const medalDelta =
      (maxDurLv > 0 ? computeBotMedalDelta(baseDurLv, durLv) : 0) +
      computeBotMedalDelta(baseCdLv, cdLv)
    const nextDurMedalCost = maxDurLv > 0 && durLv < maxDurLv ? botMedalStepCost(durLv) : null
    const nextCdMedalCost = cdLv < maxCdLv ? botMedalStepCost(cdLv) : null

    return {
      meta,
      unlocked,
      enabled: adj.enabled,
      baseDurLv,
      durLv,
      maxDurLv,
      baseCdLv,
      cdLv,
      maxCdLv,
      baseLabDurLv,
      labDurLv,
      maxLabDurLv,
      baseLabCdLv,
      labCdLv,
      maxLabCdLv,
      medalDelta,
      nextDurMedalCost,
      nextCdMedalCost,
      baseDuration,
      effectiveDuration,
      baseCooldown,
      effectiveCooldown,
      uptimePct: Math.min(100, (effectiveDuration / effectiveCooldown) * 100),
    }
  })
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y !== 0) {
    const t = x % y
    x = y
    y = t
  }
  return x || 1
}

function lcmCapped(values: number[], cap: number): number {
  let cur = 1
  for (const v of values) {
    const n = Math.max(1, Math.round(v))
    const next = (cur / gcd(cur, n)) * n
    if (next >= cap) return cap
    cur = next
  }
  return Math.min(cap, Math.max(1, Math.round(cur)))
}

/**
 * Computes simultaneous overlap % over LCM cycle (0.1s resolution, capped at 3600s).
 * First item is treated as the reference (e.g. GT) for gtOverlapPct.
 */
export function computeSyncOverlap(
  items: Array<{ duration: number; cooldown: number }>,
): SyncOverlapResult {
  if (items.length < 2) {
    return { available: false, cycleOverlapPct: 0, gtOverlapPct: 0, cycleSec: 0 }
  }

  const parsed = items.map((it) => ({
    durT: Math.max(0, Math.round(it.duration * 10)),
    cdT: Math.max(1, Math.round(it.cooldown * 10)),
  }))

  if (parsed.some((p) => p.durT <= 0)) {
    return { available: false, cycleOverlapPct: 0, gtOverlapPct: 0, cycleSec: 0 }
  }

  const maxTenths = 36000 // 3600.0s cap
  const cycleTenths = lcmCapped(
    parsed.map((p) => p.cdT),
    maxTenths,
  )

  let allActive = 0
  let refActive = 0
  const ref = parsed[0]!

  for (let t = 0; t < cycleTenths; t++) {
    const isRefOn = ref.durT >= ref.cdT || t % ref.cdT < ref.durT
    if (isRefOn) refActive++
    if (!isRefOn) continue

    let allOn = true
    for (let i = 1; i < parsed.length; i++) {
      const p = parsed[i]!
      if (p.durT < p.cdT && t % p.cdT >= p.durT) {
        allOn = false
        break
      }
    }
    if (allOn) allActive++
  }

  const cycleOverlapPct = (allActive / cycleTenths) * 100
  const gtOverlapPct = refActive > 0 ? (allActive / refActive) * 100 : 0

  return {
    available: true,
    cycleOverlapPct,
    gtOverlapPct,
    cycleSec: cycleTenths / 10,
  }
}

export function buildTimelineRows(
  uwRows: ComputedUwRow[],
  botRows: ComputedBotRow[],
  hideNonCoinUws: boolean,
): { horizonSec: number; ticks: number[]; rows: TimelineRow[] } {
  const activeUws = uwRows.filter(
    (u) => u.enabled && (!hideNonCoinUws || u.meta.isCoinUw),
  )
  const activeBots = botRows.filter((b) => b.enabled)

  const allCools = [
    ...activeUws.map((u) => u.effectiveCooldown),
    ...activeBots.map((b) => b.effectiveCooldown),
  ]

  const maxCool = allCools.length > 0 ? Math.max(...allCools) : 100
  const horizonSec = Math.max(60, Math.ceil((maxCool * 2) / 20) * 20)

  // Prefer 20s ticks (e.g., 0, 20, 40, ..., 200) for typical horizons
  const step = horizonSec <= 320 ? 20 : horizonSec <= 600 ? 40 : 60
  const ticks: number[] = []
  for (let t = 0; t <= horizonSec; t += step) {
    ticks.push(t)
  }
  if (ticks[ticks.length - 1] !== horizonSec) {
    ticks.push(horizonSec)
  }

  const makeSegments = (duration: number, cooldown: number): TimelineSegment[] => {
    if (duration <= 0 || cooldown <= 0) return []
    if (duration >= cooldown) {
      return [{ start: 0, end: horizonSec, leftPct: 0, widthPct: 100 }]
    }
    const segs: TimelineSegment[] = []
    for (let t = 0; t < horizonSec; t += cooldown) {
      const end = Math.min(horizonSec, t + duration)
      segs.push({
        start: t,
        end,
        leftPct: (t / horizonSec) * 100,
        widthPct: Math.max(0.4, ((end - t) / horizonSec) * 100),
      })
    }
    return segs
  }

  const rows: TimelineRow[] = [
    ...activeUws.map((u) => ({
      key: `uw-${u.meta.id}`,
      kind: 'uw' as const,
      name: u.meta.name,
      short: u.meta.short,
      color: u.meta.color,
      duration: u.effectiveDuration,
      cooldown: u.effectiveCooldown,
      isPerma: u.effectiveDuration >= u.effectiveCooldown,
      isGcompScaled: u.gcompApplied,
      segments: makeSegments(u.effectiveDuration, u.effectiveCooldown),
    })),
    ...activeBots.map((b) => ({
      key: `bot-${b.meta.id}`,
      kind: 'bot' as const,
      name: b.meta.name,
      short: b.meta.short,
      color: b.meta.color,
      duration: b.effectiveDuration,
      cooldown: b.effectiveCooldown,
      isPerma: b.effectiveDuration >= b.effectiveCooldown,
      isGcompScaled: false,
      segments: makeSegments(b.effectiveDuration, b.effectiveCooldown),
    })),
  ]

  return { horizonSec, ticks, rows }
}

export function formatSec(sec: number): string {
  if (!Number.isFinite(sec)) return '0s'
  const rounded = Math.round(sec * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`
}
