import {
  COMMON_INDEXES,
  MODULE_BY_INDEX,
  MODULES,
  RARE_INDEXES,
  STANDARD_EPIC_INDEXES,
  slotByInfoIndex,
} from '@/data/modules'
import type {
  BaselineEpic,
  CustomEpicModule,
  EarliestEpicHit,
  ModuleItem,
  OptBannerMode,
  OptimizationResult,
  OptMode,
  ParsedSaveInfo,
  PathStep,
  PullBanner,
  PullRarity,
  PullResult,
  PullRuleOverrides,
  SchedulePhase,
  SlotId,
  VerifyPullResult,
} from '@/types/module'

export interface EngineContext {
  seed: string
  epicPity: number
  rarePity: number
  versionNumber: number | null
  fiveStarIndexes: number[]
  rules?: PullRuleOverrides
}

const LS_KEY_RULE_OVERRIDES = 'the_tower_pull_rule_overrides_v1'

export const DEFAULT_SUBSTAT_DRAWS: Record<PullRarity, number> = {
  common: 2,
  rare: 8,
  epic: 12,
}

export function createDefaultRuleOverrides(): PullRuleOverrides {
  return {
    extraEpics: [],
    featuredIndexes: [],
    featuredPct: 0,
    pityConsumesRarityRoll: 'auto',
    substatDraws: { ...DEFAULT_SUBSTAT_DRAWS },
    streamOffset: 0,
  }
}

export function isDefaultRuleOverrides(rules: PullRuleOverrides): boolean {
  const hasActiveFeatured = rules.featuredIndexes.length > 0 && rules.featuredPct > 0
  return (
    rules.extraEpics.length === 0 &&
    !hasActiveFeatured &&
    rules.pityConsumesRarityRoll === 'auto' &&
    rules.substatDraws.common === DEFAULT_SUBSTAT_DRAWS.common &&
    rules.substatDraws.rare === DEFAULT_SUBSTAT_DRAWS.rare &&
    rules.substatDraws.epic === DEFAULT_SUBSTAT_DRAWS.epic &&
    rules.streamOffset === 0
  )
}

export function loadRuleOverrides(): PullRuleOverrides {
  const def = createDefaultRuleOverrides()
  try {
    const raw = window.localStorage.getItem(LS_KEY_RULE_OVERRIDES)
    if (!raw) return def
    const parsed = JSON.parse(raw) as Partial<PullRuleOverrides>
    const extraEpics: CustomEpicModule[] = Array.isArray(parsed.extraEpics)
      ? parsed.extraEpics
          .filter(
            (e): e is CustomEpicModule =>
              e != null &&
              typeof e.infoIndex === 'number' &&
              Number.isInteger(e.infoIndex) &&
              e.infoIndex > 0 &&
              typeof e.name === 'string' &&
              e.name.trim().length > 0 &&
              (e.slot === 'cannon' || e.slot === 'armor' || e.slot === 'generator' || e.slot === 'core'),
          )
          .map((e) => ({ infoIndex: e.infoIndex, slot: e.slot, name: e.name.trim() }))
      : []
    const featuredIndexes = Array.isArray(parsed.featuredIndexes)
      ? parsed.featuredIndexes.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0)
      : []
    const featuredPct =
      typeof parsed.featuredPct === 'number' && Number.isFinite(parsed.featuredPct)
        ? Math.max(0, Math.min(100, parsed.featuredPct))
        : 0
    const pityConsumesRarityRoll =
      parsed.pityConsumesRarityRoll === 'yes' || parsed.pityConsumesRarityRoll === 'no'
        ? parsed.pityConsumesRarityRoll
        : 'auto'
    const clampDraw = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(30, Math.floor(val))) : fallback
    const substatDraws = {
      common: clampDraw(parsed.substatDraws?.common, DEFAULT_SUBSTAT_DRAWS.common),
      rare: clampDraw(parsed.substatDraws?.rare, DEFAULT_SUBSTAT_DRAWS.rare),
      epic: clampDraw(parsed.substatDraws?.epic, DEFAULT_SUBSTAT_DRAWS.epic),
    }
    const streamOffset =
      typeof parsed.streamOffset === 'number' && Number.isFinite(parsed.streamOffset)
        ? Math.max(0, Math.min(32, Math.floor(parsed.streamOffset)))
        : 0
    return {
      extraEpics,
      featuredIndexes,
      featuredPct,
      pityConsumesRarityRoll,
      substatDraws,
      streamOffset,
    }
  } catch {
    return def
  }
}

export function saveRuleOverrides(rules: PullRuleOverrides): void {
  try {
    window.localStorage.setItem(LS_KEY_RULE_OVERRIDES, JSON.stringify(rules))
  } catch {
    // Ignore storage quota errors
  }
}

export function getAllEpicModules(rules?: PullRuleOverrides): ModuleItem[] {
  const extra = rules?.extraEpics ?? []
  if (!extra.length) return MODULES
  const existingIndexes = new Set(MODULES.map((m) => m.infoIndex))
  const customItems: ModuleItem[] = extra
    .filter((e) => !existingIndexes.has(e.infoIndex))
    .map((e) => ({
      id: `custom_${e.infoIndex}`,
      infoIndex: e.infoIndex,
      slot: e.slot,
      name: e.name,
    }))
  return [...MODULES, ...customItems]
}

const MODULE_PULL_EPIC_RATE = 2.5
const MODULE_PULL_RARE_EDGE = 2.5 + 29.0 // 31.5%
const MODULE_PITY_EPIC = 150
const MODULE_PITY_RARE = 10
const MODULE_PULL_PITY_ROLL_VERSION = 1286
const MODULE_CHANCE_ANCESTRAL_MULT = 0.25
const MODULE_CHANCE_CAP = 50

export function hashStringToUint32(str: string, salt = 0): number {
  let h = (2166136261 ^ salt) >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 0x9e3779b9
}

// Precompute Unity Xorshift128 roll100 stream: ((nextState & 0x7fffff) / 8388608) * 100
export function createRoll100Stream(seedStr: string, length: number): Float64Array {
  const stateMatch = seedStr.trim().match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/)
  let s0: number
  let s1: number
  let s2: number
  let s3: number

  if (stateMatch) {
    s0 = Number(stateMatch[1]) >>> 0
    s1 = Number(stateMatch[2]) >>> 0
    s2 = Number(stateMatch[3]) >>> 0
    s3 = Number(stateMatch[4]) >>> 0
  } else {
    s0 = hashStringToUint32(seedStr, 1)
    s1 = hashStringToUint32(seedStr, 2)
    s2 = hashStringToUint32(seedStr, 3)
    s3 = hashStringToUint32(seedStr, 4)
  }

  const rolls = new Float64Array(length)
  for (let i = 0; i < length; i++) {
    let t = s0 >>> 0
    t = (t ^ (t << 11)) >>> 0
    t = (t ^ (t >>> 8)) >>> 0
    s0 = s1
    s1 = s2
    s2 = s3
    s3 = ((s3 >>> 0) ^ (s3 >>> 19) ^ t) >>> 0
    rolls[i] = ((s3 & 0x7fffff) / 8388608) * 100
  }
  return rolls
}

interface Band {
  idx: number
  upto: number
}

function buildBands(
  indexes: readonly number[],
  fiveStarSet: Set<number>,
  isEpic: boolean,
  featuredOverride?: Map<number, number>,
): Band[] {
  const n = indexes.length
  if (!n) return []

  const chance = new Map<number, number>()
  const fixedIndexes: number[] = []
  let fixedTotal = 0

  if (isEpic && featuredOverride && featuredOverride.size > 0) {
    for (const i of indexes) {
      const pct = featuredOverride.get(i)
      if (pct !== undefined && pct > 0) {
        chance.set(i, pct)
        fixedIndexes.push(i)
        fixedTotal += pct
      }
    }
  }

  const fixedSet = new Set(fixedIndexes)
  const remainingIndexes = indexes.filter((i) => !fixedSet.has(i))

  if (fixedTotal > 100 || (remainingIndexes.length === 0 && fixedTotal > 0)) {
    const scale = 100 / fixedTotal
    for (const i of fixedIndexes) {
      chance.set(i, (chance.get(i) ?? 0) * scale)
    }
    fixedTotal = 100
  }

  const remainingPct = Math.max(0, 100 - fixedTotal)

  if (remainingIndexes.length > 0 && remainingPct > 0) {
    const base = remainingPct / remainingIndexes.length
    const normal = remainingIndexes.filter((i) => !fiveStarSet.has(i))
    const reduced = normal.length ? remainingIndexes.filter((i) => fiveStarSet.has(i)) : []

    for (const i of reduced) chance.set(i, base * MODULE_CHANCE_ANCESTRAL_MULT)
    if (!normal.length) {
      for (const i of remainingIndexes) chance.set(i, base)
    } else {
      const freed = base * (1 - MODULE_CHANCE_ANCESTRAL_MULT) * reduced.length
      const normalVal = base + freed / normal.length
      for (const i of normal) chance.set(i, normalVal)
    }

    if (isEpic && normal.length === 1 && reduced.length) {
      const only = normal[0]!
      const cap = Math.min(MODULE_CHANCE_CAP, remainingPct)
      const excess = (chance.get(only) ?? 0) - cap
      if (excess > 0) {
        chance.set(only, cap)
        for (const i of reduced) {
          chance.set(i, (chance.get(i) ?? 0) + excess / reduced.length)
        }
      }
    }
  }

  let acc = 0
  const out = indexes.map((idx) => {
    acc += chance.get(idx) ?? 0
    return { idx, upto: acc }
  })
  if (out.length) out[out.length - 1]!.upto = 100
  return out
}

function pickFromBands(bands: Band[], roll: number): number {
  for (const b of bands) {
    if (roll < b.upto) return b.idx
  }
  return bands[bands.length - 1]!.idx
}

interface PullBands {
  common: Band[]
  rare: Band[]
  epic: Band[]
  moduleByIndex: Record<number, ModuleItem>
  slotOverride: Record<number, SlotId>
}

function createPullBands(fiveStarIndexes: number[], rules?: PullRuleOverrides): PullBands {
  const fiveSet = new Set(fiveStarIndexes)
  const allEpics = getAllEpicModules(rules)
  const moduleByIndex: Record<number, ModuleItem> = { ...MODULE_BY_INDEX }
  const slotOverride: Record<number, SlotId> = {}
  const epicIndexSet = new Set<number>(STANDARD_EPIC_INDEXES)

  for (const m of allEpics) {
    moduleByIndex[m.infoIndex] = m
    slotOverride[m.infoIndex] = m.slot
    epicIndexSet.add(m.infoIndex)
  }

  const featuredSet = new Set<number>()
  const featuredOverride = new Map<number, number>()
  if (rules && rules.featuredPct > 0 && rules.featuredIndexes.length > 0) {
    for (const idx of rules.featuredIndexes) {
      if (epicIndexSet.has(idx)) {
        featuredSet.add(idx)
        featuredOverride.set(idx, rules.featuredPct)
      }
    }
  }

  // Match Unity APK / TD Lab ordering: non-featured epics descending, then featured epics descending
  const allEpicIndexes = Array.from(epicIndexSet)
  const epicOrdered = allEpicIndexes
    .filter((i) => !featuredSet.has(i))
    .sort((a, b) => b - a)
    .concat(allEpicIndexes.filter((i) => featuredSet.has(i)).sort((a, b) => b - a))

  return {
    common: buildBands(COMMON_INDEXES, fiveSet, false),
    rare: buildBands(RARE_INDEXES, fiveSet, false),
    epic: buildBands(epicOrdered, fiveSet, true, featuredOverride),
    moduleByIndex,
    slotOverride,
  }
}

function pityConsumesRarityRoll(versionNumber: number | null, rules?: PullRuleOverrides): boolean {
  if (rules?.pityConsumesRarityRoll === 'yes') return true
  if (rules?.pityConsumesRarityRoll === 'no') return false
  const v = Number(versionNumber || 0)
  return !(v > 0 && v < MODULE_PULL_PITY_ROLL_VERSION)
}

function getSubstatDraws(rules?: PullRuleOverrides): Record<PullRarity, number> {
  if (!rules) return DEFAULT_SUBSTAT_DRAWS
  return rules.substatDraws
}

export function simulateSinglePull(
  stream: Float64Array,
  offset: number,
  epicPity: number,
  rarePity: number,
  banOn: boolean,
  bands: PullBands,
  consumePityRarityRoll: boolean,
  substatDrawsMap: Record<PullRarity, number> = DEFAULT_SUBSTAT_DRAWS,
): PullResult {
  let cur = offset
  let nextEpicPity = epicPity + 1
  let nextRarePity = rarePity + 1

  const forcedEpic = nextEpicPity >= MODULE_PITY_EPIC
  const forcedRare = !forcedEpic && nextRarePity >= MODULE_PITY_RARE

  let rarity: PullRarity
  if (forcedEpic) {
    rarity = 'epic'
    if (consumePityRarityRoll) cur += 1
  } else if (forcedRare) {
    rarity = 'rare'
    if (consumePityRarityRoll) cur += 1
  } else {
    const rRarity = stream[cur++]!
    if (rRarity < MODULE_PULL_EPIC_RATE) rarity = 'epic'
    else if (rRarity < MODULE_PULL_RARE_EDGE) rarity = 'rare'
    else rarity = 'common'
  }

  const rMod = stream[cur++]!
  const infoIndex = pickFromBands(bands[rarity], rMod)
  const slotId = bands.slotOverride[infoIndex] ?? slotByInfoIndex(infoIndex)
  const moduleObj = rarity === 'epic' ? (bands.moduleByIndex[infoIndex] ?? null) : null

  // RollEmptyEffects substat RNG consumption:
  // Common Armor with all 3 common substats banned has an empty common pool -> skips 1 RNG draw!
  const shifted = banOn && rarity === 'common' && slotId === 'armor'
  const baseDraws = substatDrawsMap[rarity]
  const substatDraws = Math.max(0, baseDraws - (shifted && baseDraws > 0 ? 1 : 0))
  cur += substatDraws

  if (rarity === 'epic') nextEpicPity = 0
  if (rarity === 'rare') nextRarePity = 0

  return {
    rarity,
    slotId,
    infoIndex,
    module: moduleObj,
    nextOffset: cur,
    nextPity: nextEpicPity,
    nextRarePity,
    forcedEpic,
    shifted,
  }
}

export function computeBaseline(
  ctx: EngineContext,
  count: number,
  banOn = false,
): BaselineEpic[] {
  const substatDraws = getSubstatDraws(ctx.rules)
  const maxDrawsPerPull = Math.max(substatDraws.common, substatDraws.rare, substatDraws.epic) + 2
  const startOffset = ctx.rules?.streamOffset ?? 0
  const needed = Math.max(4000, count * maxDrawsPerPull + startOffset + 500)
  const stream = createRoll100Stream(ctx.seed, needed)
  const bands = createPullBands(ctx.fiveStarIndexes, ctx.rules)
  const consumePity = pityConsumesRarityRoll(ctx.versionNumber, ctx.rules)

  let offset = startOffset
  let epicPity = ctx.epicPity
  let rarePity = ctx.rarePity
  const epics: BaselineEpic[] = []

  for (let i = 1; i <= count; i++) {
    const res = simulateSinglePull(
      stream,
      offset,
      epicPity,
      rarePity,
      banOn,
      bands,
      consumePity,
      substatDraws,
    )
    offset = res.nextOffset
    epicPity = res.nextPity
    rarePity = res.nextRarePity
    if (res.rarity === 'epic' && res.module) {
      epics.push({
        pull: i,
        gems: i * 20,
        module: res.module,
        forcedEpic: res.forcedEpic,
      })
    }
  }
  return epics
}

interface DPNode {
  offset: number
  epicPity: number
  rarePity: number
  targetCount: number
  epicCount: number
  toggles: number
  bannerSwitches: number
  lastBan: boolean
  lastBanner: PullBanner
  parent: DPNode | null
  actionBan: boolean
  actionBanner: PullBanner
  pullResult: PullResult | null
  step: number
}

export function runPathOptimization(
  ctx: EngineContext,
  budgetGems: number,
  optMode: OptMode,
  selectedSet: Set<string>,
  options?: {
    bannerMode?: OptBannerMode
  },
): OptimizationResult {
  const maxPulls = Math.max(1, Math.floor(budgetGems / 20))
  const substatDraws = getSubstatDraws(ctx.rules)
  const maxDrawsPerPull = Math.max(substatDraws.common, substatDraws.rare, substatDraws.epic) + 2
  const startOffset = ctx.rules?.streamOffset ?? 0
  const needed = Math.max(4000, maxPulls * maxDrawsPerPull + startOffset + 500)
  const stream = createRoll100Stream(ctx.seed, needed)

  const hasPickup = Boolean(
    ctx.rules && ctx.rules.featuredIndexes.length > 0 && ctx.rules.featuredPct > 0,
  )
  const effectiveBannerMode: OptBannerMode = hasPickup
    ? (options?.bannerMode ?? 'mixed')
    : 'standard'
  const allowedBanners: PullBanner[] =
    effectiveBannerMode === 'mixed'
      ? ['standard', 'pickup']
      : effectiveBannerMode === 'pickup'
        ? ['pickup']
        : ['standard']
  const isMixed = allowedBanners.length > 1

  const standardRules: PullRuleOverrides | undefined = ctx.rules
    ? { ...ctx.rules, featuredIndexes: [], featuredPct: 0 }
    : undefined
  const standardBands = createPullBands(ctx.fiveStarIndexes, standardRules)
  const pickupBands = hasPickup ? createPullBands(ctx.fiveStarIndexes, ctx.rules) : standardBands
  const consumePity = pityConsumesRarityRoll(ctx.versionNumber, ctx.rules)

  const earliestEpic: Record<string, EarliestEpicHit> = {}
  let frontier = new Map<string, DPNode>()
  const initialBanner: PullBanner = allowedBanners[0]!
  const startNode: DPNode = {
    offset: startOffset,
    epicPity: ctx.epicPity,
    rarePity: ctx.rarePity,
    targetCount: 0,
    epicCount: 0,
    toggles: 0,
    bannerSwitches: 0,
    lastBan: false,
    lastBanner: initialBanner,
    parent: null,
    actionBan: false,
    actionBanner: initialBanner,
    pullResult: null,
    step: 0,
  }
  frontier.set(
    isMixed
      ? `${startOffset}_${ctx.epicPity}_${ctx.rarePity}_${initialBanner}`
      : `${startOffset}_${ctx.epicPity}_${ctx.rarePity}`,
    startNode,
  )
  let bestOverall = startNode

  function isBetter(a: DPNode, b: DPNode): boolean {
    if (optMode === 'target_first') {
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
    } else {
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
    }
    if (a.step !== b.step) return a.step < b.step
    if (a.toggles !== b.toggles) return a.toggles < b.toggles
    return a.bannerSwitches < b.bannerSwitches
  }

  function isBetterSameStep(a: DPNode, b: DPNode): boolean {
    if (optMode === 'target_first') {
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
    } else {
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
    }
    if (a.toggles !== b.toggles) return a.toggles < b.toggles
    return a.bannerSwitches < b.bannerSwitches
  }

  for (let step = 1; step <= maxPulls; step++) {
    const nextFrontier = new Map<string, DPNode>()

    for (const node of frontier.values()) {
      for (const banOn of [false, true]) {
        let nonEpicCache: PullResult | null = null

        for (const banner of allowedBanners) {
          const res: PullResult =
            nonEpicCache !== null
              ? nonEpicCache
              : simulateSinglePull(
                  stream,
                  node.offset,
                  node.epicPity,
                  node.rarePity,
                  banOn,
                  banner === 'pickup' ? pickupBands : standardBands,
                  consumePity,
                  substatDraws,
                )
          if (nonEpicCache === null && res.rarity !== 'epic') {
            nonEpicCache = res
          }

          const isEpic = res.rarity === 'epic' && res.module !== null
          const isTarget = isEpic && selectedSet.has(res.module!.id)
          const toggled = step > 1 && banOn !== node.lastBan ? 1 : 0
          const switched = step > 1 && banner !== node.lastBanner ? 1 : 0

          const nextNode: DPNode = {
            offset: res.nextOffset,
            epicPity: res.nextPity,
            rarePity: res.nextRarePity,
            targetCount: node.targetCount + (isTarget ? 1 : 0),
            epicCount: node.epicCount + (isEpic ? 1 : 0),
            toggles: node.toggles + toggled,
            bannerSwitches: node.bannerSwitches + switched,
            lastBan: banOn,
            lastBanner: banner,
            parent: node,
            actionBan: banOn,
            actionBanner: banner,
            pullResult: res,
            step,
          }

          if (isEpic && res.module && !earliestEpic[res.module.id]) {
            earliestEpic[res.module.id] = {
              pull: step,
              gems: step * 20,
              module: res.module,
            }
          }

          if (isBetter(nextNode, bestOverall)) {
            bestOverall = nextNode
          }

          const key = isMixed
            ? `${nextNode.offset}_${nextNode.epicPity}_${nextNode.rarePity}_${nextNode.lastBanner}`
            : `${nextNode.offset}_${nextNode.epicPity}_${nextNode.rarePity}`
          const existing = nextFrontier.get(key)
          if (!existing || isBetterSameStep(nextNode, existing)) {
            nextFrontier.set(key, nextNode)
          }
        }
      }
    }

    const beamTrigger = maxPulls <= 500 ? 2000 : maxPulls <= 2000 ? 520 : 220
    const beamKeep = maxPulls <= 500 ? 1400 : maxPulls <= 2000 ? 360 : 150

    if (nextFrontier.size > beamTrigger) {
      const sorted = Array.from(nextFrontier.values()).sort((a, b) =>
        isBetterSameStep(a, b) ? -1 : 1,
      )
      frontier = new Map()
      for (let i = 0; i < beamKeep; i++) {
        const n = sorted[i]!
        const key = isMixed
          ? `${n.offset}_${n.epicPity}_${n.rarePity}_${n.lastBanner}`
          : `${n.offset}_${n.epicPity}_${n.rarePity}`
        frontier.set(key, n)
      }
    } else {
      frontier = nextFrontier
    }
  }

  const steps: PathStep[] = []
  let curr: DPNode | null = bestOverall
  while (curr && curr.step > 0 && curr.pullResult) {
    steps.push({
      step: curr.step,
      banOn: curr.actionBan,
      banner: curr.actionBanner,
      result: curr.pullResult,
    })
    curr = curr.parent
  }
  steps.reverse()

  return {
    maxPulls,
    budgetGems,
    bestPulls: bestOverall.step,
    bestGems: bestOverall.step * 20,
    targetCount: bestOverall.targetCount,
    epicCount: bestOverall.epicCount,
    toggles: bestOverall.toggles,
    bannerSwitches: bestOverall.bannerSwitches,
    bannerMode: effectiveBannerMode,
    steps,
    earliestEpic,
  }
}

export function groupSchedulePhases(steps: PathStep[]): SchedulePhase[] {
  if (!steps.length) return []
  const phases: SchedulePhase[] = []
  let current: SchedulePhase | null = null

  for (const s of steps) {
    if (!current || current.banOn !== s.banOn || current.banner !== s.banner) {
      current = {
        start: s.step,
        end: s.step,
        banOn: s.banOn,
        banner: s.banner,
        items: [s],
      }
      phases.push(current)
    } else {
      current.end = s.step
      current.items.push(s)
    }
  }
  return phases
}

function parseRawSeedTuple(seedStr: string): [number, number, number, number] | null {
  const m = seedStr.trim().match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/)
  if (!m) return null
  return [Number(m[1]) >>> 0, Number(m[2]) >>> 0, Number(m[3]) >>> 0, Number(m[4]) >>> 0]
}

function formatSeedTuple(s0: number, s1: number, s2: number, s3: number): string {
  return `${s0 >>> 0}, ${s1 >>> 0}, ${s2 >>> 0}, ${s3 >>> 0}`
}

export function detectUnknownModuleIndexes(
  saves: Array<ParsedSaveInfo | null | undefined>,
  rules?: PullRuleOverrides,
): number[] {
  const known = new Set<number>([
    ...COMMON_INDEXES,
    ...RARE_INDEXES,
    ...STANDARD_EPIC_INDEXES,
    ...(rules?.extraEpics ?? []).map((e) => e.infoIndex),
  ])
  const unknown = new Set<number>()
  for (const save of saves) {
    if (!save?.reroll?.modules) continue
    for (const m of save.reroll.modules) {
      if (m.infoIndex > 0 && !known.has(m.infoIndex)) {
        unknown.add(m.infoIndex)
      }
    }
  }
  return Array.from(unknown).sort((a, b) => a - b)
}

export function verifyPullAgainstAfterSave(
  beforeCtx: EngineContext,
  afterSave: ParsedSaveInfo,
  options: {
    pullCount: number | null // null => auto-detect 1..50 pulls
    banOn: boolean
    beforeSave?: ParsedSaveInfo | null
  },
): VerifyPullResult {
  const beforeTuple = parseRawSeedTuple(beforeCtx.seed)
  const afterTuple = parseRawSeedTuple(afterSave.seed)
  const unknownIndexes = detectUnknownModuleIndexes([options.beforeSave, afterSave], beforeCtx.rules)
  const versionChanged =
    beforeCtx.versionNumber !== null &&
    afterSave.versionNumber !== null &&
    beforeCtx.versionNumber !== afterSave.versionNumber

  if (!beforeTuple || !afterTuple) {
    return {
      status: 'invalid_input',
      pullCount: options.pullCount ?? 0,
      autoDetected: options.pullCount === null,
      banOn: options.banOn,
      expectedSeed: '',
      actualSeed: afterSave.seed,
      expectedOffset: 0,
      matchedOffset: null,
      offsetDelta: null,
      predictedPulls: [],
      predictedEpics: [],
      expectedPity: beforeCtx.epicPity,
      actualPity: afterSave.pity,
      pityMatch: null,
      expectedRarePity: beforeCtx.rarePity,
      actualRarePity: afterSave.rarePity,
      rarePityMatch: null,
      beforeVersion: beforeCtx.versionNumber,
      afterVersion: afterSave.versionNumber,
      versionChanged,
      unknownIndexes,
    }
  }

  const substatDraws = getSubstatDraws(beforeCtx.rules)
  const maxDrawsPerPull = Math.max(substatDraws.common, substatDraws.rare, substatDraws.epic) + 2
  const startOffset = beforeCtx.rules?.streamOffset ?? 0
  const maxPullsToCheck = options.pullCount === null ? 50 : Math.max(1, Math.min(200, options.pullCount))
  const searchSteps = Math.max(1200, maxPullsToCheck * maxDrawsPerPull + startOffset + 400)

  // Step Xorshift128 states and locate actualSeed in the stream
  let s0 = beforeTuple[0]
  let s1 = beforeTuple[1]
  let s2 = beforeTuple[2]
  let s3 = beforeTuple[3]
  const rolls = new Float64Array(searchSteps)
  const states: Array<[number, number, number, number]> = [[s0, s1, s2, s3]]
  let matchedOffset: number | null =
    s0 === afterTuple[0] && s1 === afterTuple[1] && s2 === afterTuple[2] && s3 === afterTuple[3] ? 0 : null

  for (let i = 0; i < searchSteps; i++) {
    let t = s0 >>> 0
    t = (t ^ (t << 11)) >>> 0
    t = (t ^ (t >>> 8)) >>> 0
    s0 = s1
    s1 = s2
    s2 = s3
    s3 = ((s3 >>> 0) ^ (s3 >>> 19) ^ t) >>> 0
    rolls[i] = ((s3 & 0x7fffff) / 8388608) * 100
    states.push([s0, s1, s2, s3])
    if (
      matchedOffset === null &&
      s0 === afterTuple[0] &&
      s1 === afterTuple[1] &&
      s2 === afterTuple[2] &&
      s3 === afterTuple[3]
    ) {
      matchedOffset = i + 1
    }
  }

  const actualSeed = formatSeedTuple(afterTuple[0], afterTuple[1], afterTuple[2], afterTuple[3])

  // Identical before & after seed (0 pulls performed)
  if (matchedOffset === 0) {
    return {
      status: 'same_seed',
      pullCount: 0,
      autoDetected: options.pullCount === null,
      banOn: options.banOn,
      expectedSeed: actualSeed,
      actualSeed,
      expectedOffset: 0,
      matchedOffset: 0,
      offsetDelta: 0,
      predictedPulls: [],
      predictedEpics: [],
      expectedPity: beforeCtx.epicPity,
      actualPity: afterSave.pity,
      pityMatch: afterSave.pity !== null ? beforeCtx.epicPity === afterSave.pity : null,
      expectedRarePity: beforeCtx.rarePity,
      actualRarePity: afterSave.rarePity,
      rarePityMatch: afterSave.rarePity !== null ? beforeCtx.rarePity === afterSave.rarePity : null,
      beforeVersion: beforeCtx.versionNumber,
      afterVersion: afterSave.versionNumber,
      versionChanged,
      unknownIndexes,
    }
  }

  const bands = createPullBands(beforeCtx.fiveStarIndexes, beforeCtx.rules)
  const consumePity = pityConsumesRarityRoll(beforeCtx.versionNumber, beforeCtx.rules)

  const simulateN = (n: number) => {
    let offset = startOffset
    let epicPity = beforeCtx.epicPity
    let rarePity = beforeCtx.rarePity
    const pulls: PullResult[] = []
    const epics: BaselineEpic[] = []
    for (let i = 1; i <= n; i++) {
      const res = simulateSinglePull(
        rolls,
        offset,
        epicPity,
        rarePity,
        options.banOn,
        bands,
        consumePity,
        substatDraws,
      )
      offset = res.nextOffset
      epicPity = res.nextPity
      rarePity = res.nextRarePity
      pulls.push(res)
      if (res.rarity === 'epic' && res.module) {
        epics.push({
          pull: i,
          gems: i * 20,
          module: res.module,
          forcedEpic: res.forcedEpic,
        })
      }
    }
    return { offset, epicPity, rarePity, pulls, epics }
  }

  let chosenPullCount = maxPullsToCheck
  let sim = simulateN(chosenPullCount)

  if (options.pullCount === null && matchedOffset !== null) {
    // Auto-detect pull count (1..50): prioritize exact offset match, then closest offset + pity match
    let bestN = 1
    let bestSim = simulateN(1)
    let bestScore = Infinity

    for (let n = 1; n <= 50; n++) {
      const candidate = n === 1 ? bestSim : simulateN(n)
      const offsetDiff = Math.abs(matchedOffset - candidate.offset)
      const pityPenalty =
        afterSave.pity !== null && candidate.epicPity !== afterSave.pity ? 500 : 0
      const rarePityPenalty =
        afterSave.rarePity !== null && candidate.rarePity !== afterSave.rarePity ? 100 : 0
      const score = offsetDiff + pityPenalty + rarePityPenalty
      if (score < bestScore) {
        bestScore = score
        bestN = n
        bestSim = candidate
      }
      if (candidate.offset === matchedOffset && pityPenalty === 0) {
        break
      }
    }
    chosenPullCount = bestN
    sim = bestSim
  }

  const expState = states[sim.offset] ?? states[states.length - 1]!
  const expectedSeed = formatSeedTuple(expState[0], expState[1], expState[2], expState[3])
  const offsetDelta = matchedOffset !== null ? matchedOffset - sim.offset : null

  let status: VerifyPullResult['status']
  if (matchedOffset !== null && offsetDelta === 0) {
    status = 'exact_match'
  } else if (matchedOffset !== null) {
    status = 'seed_shifted'
  } else {
    status = 'seed_mismatch'
  }

  const isAutoMismatch = status === 'seed_mismatch' && options.pullCount === null

  return {
    status,
    pullCount: isAutoMismatch ? 0 : chosenPullCount,
    autoDetected: options.pullCount === null,
    banOn: options.banOn,
    expectedSeed: isAutoMismatch ? '' : expectedSeed,
    actualSeed,
    expectedOffset: isAutoMismatch ? 0 : sim.offset,
    matchedOffset,
    offsetDelta,
    predictedPulls: isAutoMismatch ? [] : sim.pulls,
    predictedEpics: isAutoMismatch ? [] : sim.epics,
    expectedPity: isAutoMismatch ? beforeCtx.epicPity : sim.epicPity,
    actualPity: afterSave.pity,
    pityMatch: afterSave.pity !== null && !isAutoMismatch ? sim.epicPity === afterSave.pity : null,
    expectedRarePity: isAutoMismatch ? beforeCtx.rarePity : sim.rarePity,
    actualRarePity: afterSave.rarePity,
    rarePityMatch:
      afterSave.rarePity !== null && !isAutoMismatch ? sim.rarePity === afterSave.rarePity : null,
    beforeVersion: beforeCtx.versionNumber,
    afterVersion: afterSave.versionNumber,
    versionChanged,
    unknownIndexes,
  }
}
