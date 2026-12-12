import { MODULES_BY_SLOT, SLOTS } from '@/data/modules'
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

export function hashStringToUint32(str: string, salt = 0): number {
  let h = (2166136261 ^ salt) >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 0x9e3779b9
}

export function createPRNGStream(seedStr: string, length: number): Float64Array {
  // Direct Unity Xorshift128 4-uint32 state from playerInfo.dat (moduleRandom: s0,s1,s2,s3)
  const stateMatch = seedStr.trim().match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/)
  if (stateMatch) {
    let x = Number(stateMatch[1]) >>> 0
    let y = Number(stateMatch[2]) >>> 0
    let z = Number(stateMatch[3]) >>> 0
    let w = Number(stateMatch[4]) >>> 0
    const floats = new Float64Array(length)
    for (let i = 0; i < length; i++) {
      let t = x >>> 0
      t = (t ^ (t << 11)) >>> 0
      t = (t ^ (t >>> 8)) >>> 0
      x = y
      y = z
      z = w
      w = ((w >>> 0) ^ (w >>> 19) ^ t) >>> 0
      floats[i] = (w & 0x7fffff) / 8388608
    }
    return floats
  }

  let x = hashStringToUint32(seedStr, 1)
  let y = hashStringToUint32(seedStr, 2)
  let z = hashStringToUint32(seedStr, 3)
  let w = hashStringToUint32(seedStr, 4)

  for (let i = 0; i < 16; i++) {
    const t = x ^ (x << 11)
    x = y
    y = z
    z = w
    w = (w ^ (w >>> 19) ^ (t ^ (t >>> 8))) >>> 0
  }

  const floats = new Float64Array(length)
  for (let i = 0; i < length; i++) {
    const t = x ^ (x << 11)
    x = y
    y = z
    z = w
    w = (w ^ (w >>> 19) ^ (t ^ (t >>> 8))) >>> 0
    floats[i] = w / 4294967296
  }
  return floats
}

export function simulateSinglePull(
  stream: Float64Array,
  offset: number,
  pity: number,
  banOn: boolean,
  banShift: number,
): PullResult {
  let cur = offset
  const rRarity = stream[cur++]!
  let rarity: PullRarity = 'common'
  let nextPity = pity + 1

  if (nextPity >= 150 || rRarity < 0.025) {
    rarity = 'epic'
    nextPity = 0
  } else if (rRarity < 0.315) {
    rarity = 'rare'
  }

  const rSlot = stream[cur++]!
  const slotIdx = Math.min(3, Math.floor(rSlot * 4))
  const slotId = SLOTS[slotIdx]!.id

  let moduleObj = null
  if (rarity === 'epic') {
    const rMod = stream[cur++]!
    const pool = MODULES_BY_SLOT[slotId]
    moduleObj = pool[Math.min(pool.length - 1, Math.floor(rMod * pool.length))]!
  }

  let shifted = false
  if (banOn && slotId === 'armor' && rarity !== 'epic') {
    cur += banShift
    shifted = true
  }

  return {
    rarity,
    slotId,
    module: moduleObj,
    nextOffset: cur,
    nextPity,
    shifted,
  }
}

export function computeBaseline(
  seed: string,
  initialPity: number,
  banShift: number,
  count: number,
): BaselineEpic[] {
  const needed = Math.max(4000, count * (4 + banShift) + 500)
  const stream = createPRNGStream(seed, needed)
  let offset = 0
  let pity = initialPity
  const epics: BaselineEpic[] = []

  for (let i = 1; i <= count; i++) {
    const res = simulateSinglePull(stream, offset, pity, false, banShift)
    offset = res.nextOffset
    pity = res.nextPity
    if (res.rarity === 'epic' && res.module) {
      epics.push({
        pull: i,
        gems: i * 20,
        module: res.module,
      })
    }
  }
  return epics
}

interface DPNode {
  offset: number
  pity: number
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
  seed: string,
  initialPity: number,
  banShift: number,
  budgetGems: number,
  optMode: OptMode,
  selectedSet: Set<string>,
): OptimizationResult {
  const maxPulls = Math.max(1, Math.floor(budgetGems / 20))
  const needed = Math.max(4000, maxPulls * (4 + banShift) + 500)
  const stream = createPRNGStream(seed, needed)

  const earliestEpic: Record<string, EarliestEpicHit> = {}
  let frontier = new Map<string, DPNode>()
  const startNode: DPNode = {
    offset: 0,
    pity: initialPity,
    targetCount: 0,
    epicCount: 0,
    toggles: 0,
    lastBan: false,
    parent: null,
    actionBan: false,
    pullResult: null,
    step: 0,
  }
  frontier.set(`0_${initialPity}`, startNode)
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
        const res = simulateSinglePull(stream, node.offset, node.pity, banOn, banShift)
        const isEpic = res.rarity === 'epic' && res.module !== null
        const isTarget = isEpic && selectedSet.has(res.module!.id)
        const toggled = step > 1 && banOn !== node.lastBan ? 1 : 0

        const nextNode: DPNode = {
          offset: res.nextOffset,
          pity: res.nextPity,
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

        const key = `${nextNode.offset}_${nextNode.pity}`
        const existing = nextFrontier.get(key)
        if (!existing || isBetterSameStep(nextNode, existing)) {
          nextFrontier.set(key, nextNode)
        }
      }
    }

    if (nextFrontier.size > 1800) {
      const sorted = Array.from(nextFrontier.values()).sort((a, b) =>
        isBetterSameStep(a, b) ? -1 : 1,
      )
      frontier = new Map()
      for (let i = 0; i < 1200; i++) {
        const n = sorted[i]!
        frontier.set(`${n.offset}_${n.pity}`, n)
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
