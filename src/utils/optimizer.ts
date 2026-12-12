import {
  COMMON_INDEXES,
  MODULE_BY_INDEX,
  RARE_INDEXES,
  STANDARD_EPIC_INDEXES,
  slotByInfoIndex,
} from '@/data/modules'
import type {
  BaselineEpic,
  EarliestEpicHit,
  OptimizationResult,
  OptMode,
  PathStep,
  PullRarity,
  PullResult,
  SchedulePhase,
} from '@/types/module'

export interface EngineContext {
  seed: string
  epicPity: number
  rarePity: number
  versionNumber: number | null
  fiveStarIndexes: number[]
}

const MODULE_PULL_EPIC_RATE = 2.5
const MODULE_PULL_RARE_EDGE = 2.5 + 29.0 // 31.5%
const MODULE_PITY_EPIC = 150
const MODULE_PITY_RARE = 10
const MODULE_PULL_PITY_ROLL_VERSION = 1286
const MODULE_CHANCE_ANCESTRAL_MULT = 0.25
const MODULE_CHANCE_CAP = 50

// Substat slot count per module rarity: Common=1, Rare=4, Epic=6
// Each substat slot consumes 2 RNG draws (grade + option), EXCEPT when the eligible pool is empty
// (e.g. Common Armor with all 3 common substats banned -> consumes 1 RNG draw instead of 2).
const SUBSTAT_SLOTS: Record<PullRarity, number> = {
  common: 1,
  rare: 4,
  epic: 6,
}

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

function buildBands(indexes: readonly number[], fiveStarSet: Set<number>, isEpic: boolean): Band[] {
  const n = indexes.length
  if (!n) return []
  const base = 100 / n
  const normal = indexes.filter((i) => !fiveStarSet.has(i))
  const reduced = normal.length ? indexes.filter((i) => fiveStarSet.has(i)) : []

  const chance = new Map<number, number>()
  for (const i of reduced) chance.set(i, base * MODULE_CHANCE_ANCESTRAL_MULT)
  if (!normal.length) {
    for (const i of indexes) chance.set(i, base)
  } else {
    const freed = base * (1 - MODULE_CHANCE_ANCESTRAL_MULT) * reduced.length
    const normalVal = base + freed / normal.length
    for (const i of normal) chance.set(i, normalVal)
  }

  if (isEpic && normal.length === 1 && reduced.length) {
    const only = normal[0]!
    const excess = (chance.get(only) ?? 0) - MODULE_CHANCE_CAP
    if (excess > 0) {
      chance.set(only, MODULE_CHANCE_CAP)
      for (const i of reduced) {
        chance.set(i, (chance.get(i) ?? 0) + excess / reduced.length)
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
}

function createPullBands(fiveStarIndexes: number[]): PullBands {
  const fiveSet = new Set(fiveStarIndexes)
  return {
    common: buildBands(COMMON_INDEXES, fiveSet, false),
    rare: buildBands(RARE_INDEXES, fiveSet, false),
    epic: buildBands(STANDARD_EPIC_INDEXES, fiveSet, true),
  }
}

function pityConsumesRarityRoll(versionNumber: number | null): boolean {
  const v = Number(versionNumber || 0)
  return !(v > 0 && v < MODULE_PULL_PITY_ROLL_VERSION)
}

export function simulateSinglePull(
  stream: Float64Array,
  offset: number,
  epicPity: number,
  rarePity: number,
  banOn: boolean,
  bands: PullBands,
  consumePityRarityRoll: boolean,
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
  const slotId = slotByInfoIndex(infoIndex)
  const moduleObj = rarity === 'epic' ? (MODULE_BY_INDEX[infoIndex] ?? null) : null

  // RollEmptyEffects substat RNG consumption:
  // Common Armor with all 3 common substats banned has an empty common pool -> skips 1 RNG draw!
  const shifted = banOn && rarity === 'common' && slotId === 'armor'
  const substatDraws = SUBSTAT_SLOTS[rarity] * 2 - (shifted ? 1 : 0)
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

export function computeBaseline(ctx: EngineContext, count: number): BaselineEpic[] {
  // Worst case 14 RNG draws per pull (if every pull were Epic)
  const needed = Math.max(4000, count * 14 + 500)
  const stream = createRoll100Stream(ctx.seed, needed)
  const bands = createPullBands(ctx.fiveStarIndexes)
  const consumePity = pityConsumesRarityRoll(ctx.versionNumber)

  let offset = 0
  let epicPity = ctx.epicPity
  let rarePity = ctx.rarePity
  const epics: BaselineEpic[] = []

  for (let i = 1; i <= count; i++) {
    const res = simulateSinglePull(stream, offset, epicPity, rarePity, false, bands, consumePity)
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
  lastBan: boolean
  parent: DPNode | null
  actionBan: boolean
  pullResult: PullResult | null
  step: number
}

export function runPathOptimization(
  ctx: EngineContext,
  budgetGems: number,
  optMode: OptMode,
  selectedSet: Set<string>,
): OptimizationResult {
  const maxPulls = Math.max(1, Math.floor(budgetGems / 20))
  const needed = Math.max(4000, maxPulls * 14 + 500)
  const stream = createRoll100Stream(ctx.seed, needed)
  const bands = createPullBands(ctx.fiveStarIndexes)
  const consumePity = pityConsumesRarityRoll(ctx.versionNumber)

  const earliestEpic: Record<string, EarliestEpicHit> = {}
  let frontier = new Map<string, DPNode>()
  const startNode: DPNode = {
    offset: 0,
    epicPity: ctx.epicPity,
    rarePity: ctx.rarePity,
    targetCount: 0,
    epicCount: 0,
    toggles: 0,
    lastBan: false,
    parent: null,
    actionBan: false,
    pullResult: null,
    step: 0,
  }
  frontier.set(`0_${ctx.epicPity}_${ctx.rarePity}`, startNode)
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
    return a.toggles < b.toggles
  }

  function isBetterSameStep(a: DPNode, b: DPNode): boolean {
    if (optMode === 'target_first') {
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
    } else {
      if (a.epicCount !== b.epicCount) return a.epicCount > b.epicCount
      if (a.targetCount !== b.targetCount) return a.targetCount > b.targetCount
    }
    return a.toggles < b.toggles
  }

  for (let step = 1; step <= maxPulls; step++) {
    const nextFrontier = new Map<string, DPNode>()

    for (const node of frontier.values()) {
      for (const banOn of [false, true]) {
        const res = simulateSinglePull(
          stream,
          node.offset,
          node.epicPity,
          node.rarePity,
          banOn,
          bands,
          consumePity,
        )
        const isEpic = res.rarity === 'epic' && res.module !== null
        const isTarget = isEpic && selectedSet.has(res.module!.id)
        const toggled = step > 1 && banOn !== node.lastBan ? 1 : 0

        const nextNode: DPNode = {
          offset: res.nextOffset,
          epicPity: res.nextPity,
          rarePity: res.nextRarePity,
          targetCount: node.targetCount + (isTarget ? 1 : 0),
          epicCount: node.epicCount + (isEpic ? 1 : 0),
          toggles: node.toggles + toggled,
          lastBan: banOn,
          parent: node,
          actionBan: banOn,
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

        const key = `${nextNode.offset}_${nextNode.epicPity}_${nextNode.rarePity}`
        const existing = nextFrontier.get(key)
        if (!existing || isBetterSameStep(nextNode, existing)) {
          nextFrontier.set(key, nextNode)
        }
      }
    }

    const beamTrigger = maxPulls <= 500 ? 1800 : maxPulls <= 2000 ? 450 : 180
    const beamKeep = maxPulls <= 500 ? 1200 : maxPulls <= 2000 ? 300 : 120

    if (nextFrontier.size > beamTrigger) {
      const sorted = Array.from(nextFrontier.values()).sort((a, b) =>
        isBetterSameStep(a, b) ? -1 : 1,
      )
      frontier = new Map()
      for (let i = 0; i < beamKeep; i++) {
        const n = sorted[i]!
        frontier.set(`${n.offset}_${n.epicPity}_${n.rarePity}`, n)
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
    steps,
    earliestEpic,
  }
}

export function groupSchedulePhases(steps: PathStep[]): SchedulePhase[] {
  if (!steps.length) return []
  const phases: SchedulePhase[] = []
  let current: SchedulePhase | null = null

  for (const s of steps) {
    if (!current || current.banOn !== s.banOn) {
      current = {
        start: s.step,
        end: s.step,
        banOn: s.banOn,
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
