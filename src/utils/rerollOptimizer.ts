import type {
  RerollBanCompareEntry,
  RerollFirstCheck,
  RerollGuideStep,
  RerollOptResult,
  RerollProgress,
  RerollSearchMode,
  RerollSegment,
  RerollTarget,
  SavedModuleItem,
} from '@/types/module'
import {
  MODULE_EFFECT_GRADES,
  MODULE_EFFECT_RAW_MAX,
  decodeModuleEffectByInfoIndex,
  getModuleMaxGradeIdx,
  getModuleOptionCandidates,
  getModuleOptionNames,
  getModuleRerollCost,
  getModuleUnlockedSlotCount,
} from '@/data/moduleOptions'

export const MODULE_REROLL_PRIME = 0x01000193
export const MODULE_REROLL_MAX_ATTEMPTS = 5000
export const MODULE_REROLL_COUNT_MAX = 200000
export const MODULE_REROLL_OPT_NODE_LIMIT = 1000000
export const MODULE_REROLL_OPT_NODE_LIMIT_OPTIONS = [400000, 1000000, 2000000, 5000000] as const

const mulInt32 = (a: number, b: number): number => Math.imul(a, b) | 0

export function moduleRerollSeedBase(guid: string, infoIndex: number, rerollCounter: number): number {
  let h = 0x811c9dc5 | 0
  const g = String(guid || '')
  for (let i = 0; i < g.length; i++) {
    h = mulInt32(h ^ g.charCodeAt(i), MODULE_REROLL_PRIME)
  }
  let t = mulInt32((Number(infoIndex) || 0) ^ h, MODULE_REROLL_PRIME)
  t = (t ^ (Number(rerollCounter) || 0)) | 0
  const seed = mulInt32(t, MODULE_REROLL_PRIME)
  return t !== 0 ? seed : 1
}

export function moduleRerollAttemptSeed(base: number, attemptId: number): number {
  let t = mulInt32((base ^ (attemptId + 1)) | 0, MODULE_REROLL_PRIME)
  if (t === -2147483648) t = 2147483647
  return Math.abs(t)
}

export function createNetRandom(seed: number): { nextDouble: () => number; next: (m: number) => number } {
  const MBIG = 2147483647
  const MSEED = 161803398
  const S = new Array<number>(56).fill(0)
  const sub = seed === -2147483648 ? 2147483647 : Math.abs(seed)
  let mj = MSEED - sub
  let mk = 1
  S[55] = mj
  for (let i = 1; i < 55; i++) {
    const ii = (21 * i) % 55
    S[ii] = mk
    mk = mj - mk
    if (mk < 0) mk += MBIG
    mj = S[ii]!
  }
  for (let k = 1; k < 5; k++) {
    for (let i = 1; i < 56; i++) {
      S[i] = S[i]! - S[1 + ((i + 30) % 55)]!
      if (S[i]! < 0) S[i] = S[i]! + MBIG
    }
  }
  let inext = 0
  let inextp = 21
  const internalSample = (): number => {
    let i = inext
    let p = inextp
    if (++i >= 56) i = 1
    if (++p >= 56) p = 1
    let r = S[i]! - S[p]!
    if (r === MBIG) r--
    if (r < 0) r += MBIG
    S[i] = r
    inext = i
    inextp = p
    return r
  }
  const sample = (): number => internalSample() * (1.0 / MBIG)
  return {
    nextDouble: sample,
    next: (m: number) => Math.floor(sample() * m),
  }
}

export function moduleRerollRollRarity(moduleRarity: number, v: number): number {
  const mr = Number(moduleRarity) || 0
  if (mr < 4) return mr >= 2 && v <= 0.388 ? 2 : 1
  if (mr < 6) return v > 0.138 ? (v <= 0.388 ? 2 : 1) : 4
  if (mr < 8) return v > 0.038 ? (v > 0.138 ? (v <= 0.388 ? 2 : 1) : 4) : 6
  if (mr < 10) {
    return v <= 0.013 ? 8 : v > 0.038 ? (v > 0.138 ? (v <= 0.388 ? 2 : 1) : 4) : 6
  }
  return v <= 0.003
    ? 10
    : v <= 0.013
      ? 8
      : v > 0.038
        ? v > 0.138
          ? v <= 0.388
            ? 2
            : 1
          : 4
        : 6
}

const nameByRawCache = new Map<number, Map<number, string>>()

function getNameByRaw(infoIndex: number): Map<number, string> {
  const cached = nameByRawCache.get(infoIndex)
  if (cached) return cached
  const m = new Map<number, string>()
  for (let raw = 1; raw <= MODULE_EFFECT_RAW_MAX; raw++) {
    const d = decodeModuleEffectByInfoIndex(infoIndex, raw)
    if (d && d.optionName) m.set(raw, d.optionName)
  }
  nameByRawCache.set(infoIndex, m)
  return m
}

export type ModuleRerollSimFn = (
  rerollCounter: number,
  before: number[],
  locked: boolean[],
) => number[]

export interface CreateModuleRerollSimParams {
  infoIndex: number
  guid: string
  rarity: number
  bannedNames: Set<string>
  hiddenNames: string[]
  isV30: boolean
}

export function createModuleRerollSim(params: CreateModuleRerollSimParams): ModuleRerollSimFn {
  const { infoIndex, guid, rarity, bannedNames, hiddenNames, isV30 } = params
  const cands = getModuleOptionCandidates(infoIndex, isV30)
  const nameByRaw = getNameByRaw(infoIndex)

  const poolByRar = new Map<number, number[]>()
  for (const c of cands) {
    let arr = poolByRar.get(c.rarity)
    if (!arr) {
      arr = []
      poolByRar.set(c.rarity, arr)
    }
    arr.push(c.raw)
  }

  const nameIds = new Map<string, number>()
  const nameIdByRaw = new Uint32Array(MODULE_EFFECT_RAW_MAX + 1)
  for (const [raw, name] of nameByRaw) {
    let id = nameIds.get(name)
    if (id === undefined) {
      id = nameIds.size + 1
      nameIds.set(name, id)
    }
    nameIdByRaw[raw] = id
  }

  const bannedNameIds = new Set<number>()
  for (const name of bannedNames) {
    const id = nameIds.get(name)
    if (id !== undefined) bannedNameIds.add(id)
  }
  for (const name of hiddenNames) {
    const id = nameIds.get(name)
    if (id !== undefined) bannedNameIds.add(id)
  }

  const seenNames = new Uint32Array(nameIds.size + 1)
  let generation = 0

  let guidHash = 0x811c9dc5 | 0
  const guidText = String(guid || '')
  for (let i = 0; i < guidText.length; i++) {
    guidHash = mulInt32(guidHash ^ guidText.charCodeAt(i), MODULE_REROLL_PRIME)
  }
  const categoryHash = mulInt32((Number(infoIndex) || 0) ^ guidHash, MODULE_REROLL_PRIME)

  const drawsByCounter = new Map<number, { base: number; values: number[] }>()

  return (rerollCounter: number, before: number[], locked: boolean[]): number[] => {
    let draws = drawsByCounter.get(rerollCounter)
    if (!draws) {
      const mixed = (categoryHash ^ (Number(rerollCounter) || 0)) | 0
      draws = {
        base: mixed !== 0 ? mulInt32(mixed, MODULE_REROLL_PRIME) : 1,
        values: [],
      }
      if (drawsByCounter.size >= 10000) {
        const firstKey = drawsByCounter.keys().next().value
        if (firstKey !== undefined) drawsByCounter.delete(firstKey)
      }
      drawsByCounter.set(rerollCounter, draws)
    }

    generation = (generation + 1) >>> 0
    if (!generation) {
      seenNames.fill(0)
      generation = 1
    }

    const cur = before.slice()
    for (let i = 0; i < before.length; i++) {
      const raw = Number(before[i])
      if (!(raw > 0)) continue
      if (locked[i]) {
        seenNames[nameIdByRaw[raw] || 0] = generation
      } else {
        cur[i] = -1
      }
    }

    let attempt = 0
    for (let slot = 0; slot < before.length; slot++) {
      if (locked[slot]) continue
      if (!(Number(before[slot]) > 0)) continue
      for (let k = 0; k < MODULE_REROLL_MAX_ATTEMPTS; k++) {
        if (attempt === draws.values.length) {
          const rng = createNetRandom(moduleRerollAttemptSeed(draws.base, attempt))
          const pool = poolByRar.get(moduleRerollRollRarity(rarity, rng.nextDouble()))
          draws.values.push(pool && pool.length ? pool[rng.next(pool.length)]! : -1)
        }
        const cand = draws.values[attempt]!
        attempt++
        if (cand < 0) continue
        const candNameId = nameIdByRaw[cand]!
        if (
          bannedNameIds.has(candNameId) ||
          seenNames[candNameId] === generation ||
          cand === Number(before[slot])
        ) {
          continue
        }
        cur[slot] = cand
        seenNames[candNameId] = generation
        break
      }
    }
    return cur
  }
}

export function computeHiddenOptionNames(mod: SavedModuleItem, isV30: boolean): string[] {
  if (!isV30) return []
  const openSlots = getModuleUnlockedSlotCount(mod.level)
  const namesByRaw = getNameByRaw(mod.infoIndex)
  const hidden = new Set<string>()
  // v30.0.1+: 미해금 칸도 잠기지 않았으면 다시 뽑을 수 있고, 잠긴 미해금 칸과 같은 옵션만 중복 제외된다.
  for (let slot = openSlots; slot < mod.effects.length; slot++) {
    const raw = Number(mod.effects[slot] || 0)
    if (raw > 0 && mod.effectLocked[slot]) {
      const nm = namesByRaw.get(raw)
      if (nm) hidden.add(nm)
    }
  }
  return [...hidden].sort()
}

function getVisibleEffects(mod: SavedModuleItem): number[] {
  const openSlots = getModuleUnlockedSlotCount(mod.level)
  return mod.effects.map((raw, i) => (i < openSlots ? Number(raw || 0) : 0))
}

function getUnavailableHiddenTargets(
  mod: SavedModuleItem,
  visibleEffects: number[],
  hiddenNames: string[],
  targets: RerollTarget[],
): string[] {
  if (!hiddenNames.length) return []
  return targets
    .filter(
      (t) =>
        hiddenNames.includes(t.name) &&
        !visibleEffects.some((raw) => {
          if (!(raw > 0)) return false
          const d = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
          return d !== null && d.optionName === t.name && d.gradeIndex >= t.grade
        }),
    )
    .map((t) => t.name)
}

export function computeFirstRollCheck(
  mod: SavedModuleItem,
  result: RerollOptResult,
  bans: Set<string>,
  isV30: boolean,
): RerollFirstCheck | null {
  if (!result.segs.length || !(result.rolls > 0)) return null
  const visibleEffects = getVisibleEffects(mod)
  const mask = result.segs[0]!.mask
  const locks = visibleEffects.map((_, i) => !!(mask & (1 << i)))
  const effectiveBans =
    result.recommendedBans !== undefined
      ? new Set(result.recommendedBans)
      : result.appliedBans !== undefined
        ? new Set(result.appliedBans)
        : bans
  const hiddenNames = computeHiddenOptionNames(mod, isV30)
  const sim = createModuleRerollSim({
    infoIndex: mod.infoIndex,
    guid: mod.guid,
    rarity: mod.rarity,
    bannedNames: effectiveBans,
    hiddenNames,
    isV30,
  })
  const effects = sim(mod.rerollCounter, visibleEffects, locks)
  return { locks, effects }
}

export interface RerollOptParams {
  mod: SavedModuleItem
  targets: RerollTarget[]
  bans: Set<string>
  banLimit: number
  compareBans: boolean
  compareBanCounts?: number[]
  searchMode: RerollSearchMode
  maxRolls: number
  skipStart?: boolean
  skipCount?: number
  autoSkip?: boolean
  autoSkipStep?: number
  autoSkipCount?: number
  nodeLimit?: number
  discount: number
  isV30: boolean
  onProgress?: (progress: RerollProgress) => void
  onResult?: (result: RerollOptResult) => void
  onBanTopList?: (topList: RerollBanCompareEntry[]) => void
  onBanCountBest?: (bestByCount: Record<number, RerollBanCompareEntry>) => void
  onDone?: (result: RerollOptResult | null, message: string) => void
  onError?: (message: string) => void
}

export interface RerollJobHandle {
  cancel: () => void
}

interface SearchNode {
  c: number
  n: number
  eff: number[]
  L: number
  lk: number
  p: SearchNode | null
  G?: number
  key?: string
}

interface PrefixState {
  eff: number[]
  n: number
  c: number
}

interface AutoSkipState {
  sim: ModuleRerollSimFn
  prefix: PrefixState | null
  bestResult: RerollOptResult | null
  window: number
  start: number
  end: number
  step: number
  maxSkips: number
}

interface InternalRunOptions {
  bannedOverride?: Set<string>
  recommendedBans?: string[]
  comparedBanCount?: number
  bestByBanCount?: Record<number, RerollBanCompareEntry>
  seedResult?: RerollOptResult | null
  windowStart?: number
  autoState?: AutoSkipState | null
  suppressResultEmit?: boolean
  onSingleDone?: (res: RerollOptResult | null, msg: string) => void
}

function popcount(m: number): number {
  let c = 0
  let v = m >>> 0
  while (v) {
    c += v & 1
    v >>>= 1
  }
  return c
}

function computeSearchBounds(
  params: RerollOptParams,
  autoSkipActive: boolean,
  skipOverride?: number,
): { skipRolls: number; searchRolls: number; maxRolls: number } {
  const skipRolls =
    skipOverride !== undefined
      ? Math.max(0, Math.min(MODULE_REROLL_COUNT_MAX - 1, Math.floor(Number(skipOverride) || 0)))
      : params.skipStart
        ? Math.max(
            1,
            Math.min(MODULE_REROLL_COUNT_MAX - 1, Math.floor(Number(params.skipCount) || 5000)),
          )
        : 0
  const limit = autoSkipActive ? 10000 : MODULE_REROLL_COUNT_MAX
  const searchRolls = Math.max(
    1,
    Math.min(limit, MODULE_REROLL_COUNT_MAX - skipRolls, Math.floor(Number(params.maxRolls) || 10000)),
  )
  return { skipRolls, searchRolls, maxRolls: skipRolls + searchRolls }
}

export function startRerollOptimization(params: RerollOptParams): RerollJobHandle {
  const job = { cancelled: false }
  const handle: RerollJobHandle = {
    cancel: () => {
      job.cancelled = true
    },
  }

  const { mod, isV30, discount } = params
  const targets = params.targets.filter((t) => t && t.name).map((t) => ({ name: t.name, grade: Number(t.grade) || 0 }))
  const visibleEffects = getVisibleEffects(mod)
  const openSlotCount = getModuleUnlockedSlotCount(mod.level)
  const visible = visibleEffects.map((raw, i) => raw > 0 && i < openSlotCount)
  const hiddenNames = computeHiddenOptionNames(mod, isV30)
  const candidates = getModuleOptionCandidates(mod.infoIndex, isV30)
  const maxGrade = getModuleMaxGradeIdx(mod.rarity)

  // Common validation
  if (!mod.guid || !(mod.infoIndex > 0) || !visibleEffects.some((x) => x > 0)) {
    params.onError?.('선택한 모듈의 GUID 또는 옵션 정보가 올바르지 않습니다.')
    return handle
  }
  if (!targets.length) {
    params.onError?.('원하는 옵션을 하나 이상 고르세요.')
    return handle
  }
  const hiddenTargets = getUnavailableHiddenTargets(mod, visibleEffects, hiddenNames, targets)
  if (hiddenTargets.length) {
    params.onError?.(
      `미해금 칸의 잠긴 옵션과 중복되어 새로 뽑을 수 없는 목표입니다: ${hiddenTargets.join(', ')}`,
    )
    return handle
  }
  const targetNamesList = targets.map((t) => t.name)
  const targetNameSet = new Set(targetNamesList)
  if (targetNameSet.size !== targetNamesList.length) {
    params.onError?.('같은 옵션을 두 번 고를 수 없습니다.')
    return handle
  }
  if (targets.length > visible.filter(Boolean).length) {
    params.onError?.('목표 개수가 열린 옵션 슬롯보다 많습니다.')
    return handle
  }
  const impossible = targets.filter(
    (t) =>
      !candidates.some(
        (c) => c.name === t.name && c.gradeIndex >= t.grade && c.gradeIndex <= maxGrade,
      ),
  )
  if (impossible.length) {
    params.onError?.(
      `현재 모듈 등급에서 나올 수 없는 목표입니다: ${impossible.map((t) => t.name).join(', ')}`,
    )
    return handle
  }

  if (params.compareBans) {
    runBanComparison(params, job, visibleEffects, visible, hiddenNames, targets)
  } else {
    const bannedPick = targetNamesList.filter((nm) => params.bans.has(nm))
    if (bannedPick.length) {
      params.onError?.(`금지된 옵션은 목표로 쓸 수 없습니다: ${bannedPick.join(', ')}`)
      return handle
    }
    void runSingleSearch(params, job, visibleEffects, visible, hiddenNames, targets, {})
  }

  return handle
}

function runBanComparison(
  params: RerollOptParams,
  job: { cancelled: boolean },
  visibleEffects: number[],
  visible: boolean[],
  hiddenNames: string[],
  targets: RerollTarget[],
): void {
  const { mod, isV30, discount } = params
  const targetNameSet = new Set(targets.map((t) => t.name))
  const candidates = getModuleOptionCandidates(mod.infoIndex, isV30)
  const maxGrade = getModuleMaxGradeIdx(mod.rarity)

  const wanted = new Set<number>()
  for (const c of candidates) {
    if (
      c.gradeIndex <= maxGrade &&
      targets.some((t) => t.name === c.name && c.gradeIndex >= t.grade)
    ) {
      wanted.add(c.raw)
    }
  }
  // Also include currently equipped visible raws if they satisfy targets
  for (const raw of visibleEffects) {
    if (!(raw > 0)) continue
    const d = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
    if (d && targets.some((t) => t.name === d.optionName && d.gradeIndex >= t.grade)) {
      wanted.add(raw)
    }
  }

  const eligible = getModuleOptionNames(mod.infoIndex, isV30).filter(
    (name) => !targetNameSet.has(name) && !hiddenNames.includes(name),
  )
  const maxAllowedBans = Math.max(0, Math.min(Math.floor(params.banLimit || 0), eligible.length))

  let countsToTest: number[]
  if (params.compareBanCounts && params.compareBanCounts.length > 0) {
    const uniq = new Set<number>()
    for (const rawK of params.compareBanCounts) {
      const k = Math.floor(Number(rawK))
      if (Number.isInteger(k) && k >= 0 && k <= maxAllowedBans) uniq.add(k)
    }
    countsToTest = [...uniq].sort((a, b) => a - b)
  } else {
    countsToTest = []
    for (let k = 0; k <= maxAllowedBans; k++) countsToTest.push(k)
  }

  if (!countsToTest.length) {
    params.onError?.('비교할 금지 개수 또는 금지 연구 레벨을 먼저 설정해 주세요.')
    return
  }

  const initial = [...params.bans].filter((n) => eligible.includes(n)).slice(0, maxAllowedBans)

  function* combinations(start: number, chosen: string[], targetCount: number): Generator<string[]> {
    if (chosen.length === targetCount) {
      yield chosen
      return
    }
    for (let i = start; i <= eligible.length - (targetCount - chosen.length); i++) {
      yield* combinations(i + 1, [...chosen, eligible[i]!], targetCount)
    }
  }

  function* plans(): Generator<string[]> {
    // 1. Evaluate current ban setup first if its size is in countsToTest
    if (countsToTest.includes(initial.length)) {
      yield initial
    }
    // 2. For each requested count k, try filled + 1-swap neighbors first
    for (const k of countsToTest) {
      if (k === 0) {
        yield []
        continue
      }
      const filledK = [...initial, ...eligible.filter((n) => !initial.includes(n))].slice(0, k)
      yield filledK
      for (let i = 0; i < filledK.length; i++) {
        for (const name of eligible) {
          if (!filledK.includes(name)) {
            yield filledK.map((n, j) => (j === i ? name : n))
          }
        }
      }
    }
    // 3. Exhaustive combinations for each requested count k
    for (const k of countsToTest) {
      if (k === 0) continue
      yield* combinations(0, [], k)
    }
  }

  const priority = targets.map((t) => t.name)
  const orders: (string[] | null)[] = [null]
  const seenOrders = new Set<string>()
  for (const order of [priority, priority.slice().reverse()]) {
    for (let i = 0; i < order.length; i++) {
      const rotated = [...order.slice(i), ...order.slice(0, i)]
      const key = JSON.stringify(rotated)
      if (!seenOrders.has(key)) {
        seenOrders.add(key)
        orders.push(rotated)
      }
    }
  }

  const byRaw = getNameByRaw(mod.infoIndex)
  const iterator = plans()
  const seen = new Set<string>()
  const bounds = computeSearchBounds(params, false)
  const maxRolls = bounds.maxRolls

  const S = visibleEffects.length
  const costByCount: number[] = []
  for (let k = 0; k <= S; k++) costByCount.push(getModuleRerollCost(k, discount))
  const locksByMask = new Map<number, boolean[]>()
  const maskToLocks = (m: number): boolean[] => {
    let arr = locksByMask.get(m)
    if (!arr) {
      arr = Array.from({ length: S }, (_, i) => !!(m & (1 << i)))
      locksByMask.set(m, arr)
    }
    return arr
  }
  const noLocks = maskToLocks(0)
  const skipEach = costByCount[0]!

  const REFINE_TOP_PER_COUNT = 3
  const bestByCount: Record<number, RerollBanCompareEntry> = {}
  const topByCount: Record<number, RerollBanCompareEntry[]> = {}
  let topList: RerollBanCompareEntry[] = []
  let overallBest: RerollOptResult | null = null

  let bans: string[] = []
  let sim: ModuleRerollSimFn | null = null
  let policy = 0
  let eff = visibleEffects.slice()
  let mask = 0
  let roll = 0
  let cost = 0
  let segs: { from: number; to: number; mask: number; effAtStart: number[] }[] = []
  let checked = 0
  let lastStatus = 0
  let processed = 0
  let rollsChecked = 0
  let prefixEff = visibleEffects.slice()
  let prefixRoll = 0
  const started = Date.now()

  const resetPath = () => {
    eff = prefixEff.slice()
    mask = 0
    roll = prefixRoll
    cost = prefixRoll * skipEach
    segs = prefixRoll
      ? [{ from: 1, to: prefixRoll, mask: 0, effAtStart: visibleEffects.slice() }]
      : []
  }

  const updateTopList = (entry: RerollBanCompareEntry) => {
    const sig = entry.bans.slice().sort().join('|')
    const idx = topList.findIndex((e) => e.bans.slice().sort().join('|') === sig)
    if (idx >= 0) {
      const prev = topList[idx]!
      if (entry.cost < prev.cost || (entry.cost === prev.cost && entry.rolls < prev.rolls)) {
        topList[idx] = entry
      }
    } else {
      topList.push(entry)
    }
    topList.sort((a, b) => a.cost - b.cost || a.rolls - b.rolls)
    if (topList.length > 5) topList = topList.slice(0, 5)
    params.onBanTopList?.(topList.slice())
  }

  const updateTopByCount = (entry: RerollBanCompareEntry) => {
    const k = entry.banCount
    const list = topByCount[k] ?? (topByCount[k] = [])
    const sig = entry.bans.slice().sort().join('|')
    const idx = list.findIndex((e) => e.bans.slice().sort().join('|') === sig)
    if (idx >= 0) {
      const prev = list[idx]!
      if (entry.cost < prev.cost || (entry.cost === prev.cost && entry.rolls < prev.rolls)) {
        list[idx] = entry
      }
    } else {
      list.push(entry)
    }
    list.sort((a, b) => a.cost - b.cost || a.rolls - b.rolls)
    if (list.length > REFINE_TOP_PER_COUNT) list.length = REFINE_TOP_PER_COUNT
  }

  const finish = () => {
    if (!job.cancelled && params.searchMode !== 'fast') {
      const sortedCounts = Object.keys(bestByCount)
        .map((k) => Number(k))
        .sort((a, b) => a - b)

      const refineTargets: { k: number; bans: string[] }[] = []
      const seenRefine = new Set<string>()
      for (const k of sortedCounts) {
        const candidatesForK = topByCount[k]?.length ? topByCount[k]! : [bestByCount[k]!]
        for (const entry of candidatesForK) {
          const sig = `${k}|${entry.bans.slice().sort().join('|')}`
          if (seenRefine.has(sig)) continue
          seenRefine.add(sig)
          refineTargets.push({ k, bans: entry.bans.slice() })
        }
      }

      if (!refineTargets.length) {
        refineTargets.push({ k: initial.length, bans: initial.slice() })
      }

      let globalBest: RerollOptResult | null = overallBest
        ? { ...overallBest, comparedBanCount: checked, bestByBanCount: { ...bestByCount } }
        : null
      let refineIdx = 0

      const runNextRefine = () => {
        if (job.cancelled || refineIdx >= refineTargets.length) {
          const finalResult: RerollOptResult | null = globalBest
            ? { ...globalBest, comparedBanCount: checked, bestByBanCount: { ...bestByCount } }
            : null
          const doneMsg = job.cancelled
            ? '중지했습니다. 지금까지 찾은 최소 비용 경로입니다.'
            : `금지 조합 ${checked.toLocaleString('en-US')}개 비교 및 밴 개수별(${sortedCounts.map((k) => `${k}개`).join(' · ')}) 상위 ${refineTargets.length}개 후보 정밀 탐색을 완료했습니다.`
          params.onDone?.(finalResult, doneMsg)
          return
        }

        const item = refineTargets[refineIdx++]!
        const wrappedParams: RerollOptParams = {
          ...params,
          onProgress: (p) => {
            params.onProgress?.({
              ...p,
              checkedBans: checked,
              currentBans: item.bans.slice(),
              bestBans: globalBest?.recommendedBans?.slice() ?? p.bestBans,
              bestCost:
                globalBest && p.bestCost != null
                  ? Math.min(globalBest.cost, p.bestCost)
                  : (globalBest?.cost ?? p.bestCost),
            })
          },
        }
        void runSingleSearch(wrappedParams, job, visibleEffects, visible, hiddenNames, targets, {
          bannedOverride: new Set(item.bans),
          recommendedBans: item.bans.slice(),
          comparedBanCount: checked,
          bestByBanCount: bestByCount,
          seedResult: undefined,
          suppressResultEmit: true,
          onSingleDone: (refined) => {
            if (refined) {
              const refinedEntry: RerollBanCompareEntry = {
                banCount: item.k,
                bans: item.bans.slice(),
                cost: refined.cost,
                rolls: refined.rolls,
                segs: refined.segs,
              }
              updateTopList(refinedEntry)
              const existing = bestByCount[item.k]
              if (
                !existing ||
                refined.cost < existing.cost ||
                (refined.cost === existing.cost && refined.rolls < existing.rolls)
              ) {
                bestByCount[item.k] = refinedEntry
                params.onBanCountBest?.({ ...bestByCount })
              }
              if (
                !globalBest ||
                refined.cost < globalBest.cost ||
                (refined.cost === globalBest.cost && refined.rolls < globalBest.rolls)
              ) {
                globalBest = {
                  ...refined,
                  recommendedBans: item.bans.slice(),
                  comparedBanCount: checked,
                  bestByBanCount: { ...bestByCount },
                }
                params.onResult?.(globalBest)
              } else if (globalBest) {
                globalBest = {
                  ...globalBest,
                  bestByBanCount: { ...bestByCount },
                }
              }
            }
            setTimeout(runNextRefine, 0)
          },
        })
      }

      runNextRefine()
      return
    }
    const finalResult: RerollOptResult | null = overallBest
      ? { ...overallBest, comparedBanCount: checked, bestByBanCount: { ...bestByCount } }
      : null
    const msg = `금지 추천 ${job.cancelled ? '중지' : '비교 완료'} · ${checked.toLocaleString('en-US')}개 조합 비교 · 빠른 경로 기준이며 최저 비용을 보장하지 않습니다.`
    params.onDone?.(finalResult, msg)
  }

  const tick = () => {
    if (job.cancelled) {
      finish()
      return
    }
    const until = Date.now() + 40
    while (Date.now() < until) {
      processed++
      if (!sim) {
        const next = iterator.next()
        if (next.done) {
          finish()
          return
        }
        const signature = JSON.stringify(next.value.slice().sort())
        if (seen.has(signature)) continue
        seen.add(signature)
        bans = next.value
        sim = createModuleRerollSim({
          infoIndex: mod.infoIndex,
          guid: mod.guid,
          rarity: mod.rarity,
          bannedNames: new Set(bans),
          hiddenNames,
          isV30,
        })
        policy = 0
        prefixEff = visibleEffects.slice()
        prefixRoll = 0
        resetPath()
        checked++
      }

      if (prefixRoll < bounds.skipRolls) {
        prefixEff = sim(mod.rerollCounter + prefixRoll, prefixEff, noLocks)
        prefixRoll++
        rollsChecked++
        eff = prefixEff
        roll = prefixRoll
        cost = prefixRoll * skipEach
        if (prefixRoll === bounds.skipRolls) resetPath()
        continue
      }

      let good = 0
      for (let i = 0; i < S; i++) {
        if (visible[i] && wanted.has(eff[i]!)) good |= 1 << i
      }

      const heldNames = new Set<string>()
      for (let i = 0; i < S; i++) {
        if (good & (1 << i)) {
          const nm = byRaw.get(eff[i]!)
          if (nm) heldNames.add(nm)
        }
      }

      const k = bans.length
      const countBest = bestByCount[k]

      if (heldNames.size >= targetNameSet.size) {
        const isBetterForCount =
          !countBest ||
          cost < countBest.cost ||
          (cost === countBest.cost && roll < countBest.rolls)

        const fullSegs: RerollSegment[] = segs.map((s) => {
          const each = costByCount[popcount(s.mask)]!
          return {
            from: s.from,
            to: s.to,
            mask: s.mask,
            effAtStart: s.effAtStart.slice(),
            each,
            cost: each * (s.to - s.from + 1),
          }
        })

        const entry: RerollBanCompareEntry = {
          banCount: k,
          bans: bans.slice(),
          cost,
          rolls: roll,
          segs: fullSegs,
        }

        if (isBetterForCount) {
          bestByCount[k] = entry
          params.onBanCountBest?.({ ...bestByCount })
        }

        updateTopByCount(entry)
        updateTopList(entry)

        if (
          !overallBest ||
          cost < overallBest.cost ||
          (cost === overallBest.cost && roll < overallBest.rolls)
        ) {
          overallBest = {
            guid: mod.guid,
            counter: mod.rerollCounter,
            rolls: roll,
            cost,
            eff: eff.slice(),
            segs: fullSegs,
            targets: targets.map((t) => ({ ...t })),
            banSig: bans.slice().sort().join('|'),
            appliedBans: bans.slice(),
            recommendedBans: bans.slice(),
            searchMode: 'bans',
            approximate: true,
            ...(bounds.skipRolls ? { skipRolls: bounds.skipRolls } : {}),
            comparedBanCount: checked,
            bestByBanCount: { ...bestByCount },
          }
          params.onResult?.(overallBest)
        }

        policy++
        resetPath()
      } else if (
        roll >= maxRolls ||
        (params.searchMode === 'fast'
          ? countBest && cost >= countBest.cost
          : topByCount[k] &&
            topByCount[k]!.length >= REFINE_TOP_PER_COUNT &&
            cost >= topByCount[k]![REFINE_TOP_PER_COUNT - 1]!.cost)
      ) {
        // Keep up to top-N candidates per ban count k so refinement doesn't miss better Dijkstra/autoSkip routes!
        policy++
        resetPath()
      } else {
        const order = orders[policy]
        if (!order) {
          mask = good
        } else {
          mask = mask & good
          for (const name of order) {
            let slot = -1
            for (let i = 0; i < S; i++) {
              if ((good & (1 << i)) && byRaw.get(eff[i]!) === name) {
                slot = i
                break
              }
            }
            if (slot < 0) break
            mask |= 1 << slot
          }
        }
        const locks = maskToLocks(mask)
        const each = costByCount[popcount(mask)]!
        const prevSeg = segs[segs.length - 1]
        if (prevSeg && prevSeg.mask === mask) {
          prevSeg.to = roll + 1
        } else {
          segs.push({ from: roll + 1, to: roll + 1, mask, effAtStart: eff.slice() })
        }
        eff = sim(mod.rerollCounter + roll, eff, locks)
        roll++
        cost += each
        rollsChecked++
      }

      if (policy >= orders.length) sim = null
    }

    const now = Date.now()
    if (now - lastStatus >= 150) {
      lastStatus = now
      const held = new Set<string>()
      for (let i = 0; i < S; i++) {
        if (visible[i] && wanted.has(eff[i]!)) {
          const nm = byRaw.get(eff[i]!)
          if (nm) held.add(nm)
        }
      }
      const missing = targets.filter((t) => !held.has(t.name))
      const lockedSlots: number[] = []
      for (let i = 0; i < S; i++) {
        if (mask & (1 << i)) lockedSlots.push(i + 1)
      }
      params.onProgress?.({
        phase: prefixRoll < bounds.skipRolls ? 'skip' : 'ban',
        roll,
        maxRolls,
        cost,
        bestCost: overallBest?.cost ?? null,
        held: held.size,
        targetCount: targetNameSet.size,
        lockedSlots,
        missing: missing.map((t) => ({ ...t })),
        processed,
        rollsChecked,
        elapsedSec: (now - started) / 1000,
        checkedBans: checked,
        currentBans: bans.slice(),
        bestBans: overallBest?.recommendedBans?.slice(),
        policy: Math.min(policy + 1, orders.length),
        policies: orders.length,
      })
    }

    setTimeout(tick, 0)
  }

  setTimeout(tick, 0)
}

async function prepareSkipPrefix(
  mod: SavedModuleItem,
  visibleEffects: number[],
  sim: ModuleRerollSimFn,
  skipRolls: number,
  eachCost: number,
  job: { cancelled: boolean },
  startedAt: number,
  targetCount: number,
  targets: RerollTarget[],
  onProgress?: (p: RerollProgress) => void,
  initial?: PrefixState | null,
): Promise<PrefixState | null> {
  const locks = visibleEffects.map(() => false)
  const reusable = initial && initial.n <= skipRolls
  let eff = reusable ? initial.eff.slice() : visibleEffects.slice()
  let n = reusable ? initial.n : 0
  let lastStatus = 0

  while (n < skipRolls) {
    if (job.cancelled) return null
    const until = Date.now() + 40
    do {
      eff = sim(mod.rerollCounter + n, eff, locks)
      n++
    } while (n < skipRolls && Date.now() < until)

    const now = Date.now()
    if (now - lastStatus >= 150) {
      lastStatus = now
      onProgress?.({
        phase: 'skip',
        roll: n,
        maxRolls: skipRolls,
        cost: n * eachCost,
        bestCost: null,
        held: 0,
        targetCount,
        lockedSlots: [],
        missing: targets.map((t) => ({ ...t })),
        processed: n,
        rollsChecked: n,
        elapsedSec: (now - startedAt) / 1000,
      })
    }

    if (n < skipRolls) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
  }

  return job.cancelled ? null : { eff, n, c: n * eachCost }
}

async function runSingleSearch(
  params: RerollOptParams,
  job: { cancelled: boolean },
  visibleEffects: number[],
  visible: boolean[],
  hiddenNames: string[],
  targets: RerollTarget[],
  opts: InternalRunOptions,
): Promise<void> {
  const { mod, isV30, discount } = params
  const bans = opts.bannedOverride ?? params.bans
  const banSig = [...bans].sort().join('|')
  const appliedBans = [...bans]

  const autoSkipActive = params.searchMode === 'balanced' && params.autoSkip !== false
  const bounds = computeSearchBounds(params, autoSkipActive, opts.windowStart)

  const sim =
    opts.autoState?.sim ??
    createModuleRerollSim({
      infoIndex: mod.infoIndex,
      guid: mod.guid,
      rarity: mod.rarity,
      bannedNames: bans,
      hiddenNames,
      isV30,
    })

  const stepVal = Number(params.autoSkipStep)
  const autoState: AutoSkipState | null =
    opts.autoState ??
    (autoSkipActive
      ? {
          sim,
          prefix: null,
          bestResult: null,
          window: 0,
          start: bounds.skipRolls,
          end: bounds.maxRolls,
          step: [2000, 3000, 5000].includes(stepVal) ? stepVal : 2000,
          maxSkips: Math.max(1, Math.min(5, Math.floor(Number(params.autoSkipCount) || 5))),
        }
      : null)

  const t0 = Date.now()
  const S = visibleEffects.length
  const costByCount: number[] = []
  for (let k = 0; k <= S; k++) costByCount.push(getModuleRerollCost(k, discount))

  const seedResult = opts.seedResult ?? null
  const seedMatches =
    seedResult !== null &&
    seedResult.guid === mod.guid &&
    seedResult.counter === mod.rerollCounter &&
    seedResult.banSig === banSig &&
    (seedResult.skipRolls || 0) === bounds.skipRolls &&
    JSON.stringify(seedResult.targets) === JSON.stringify(targets)

  if (seedMatches && seedResult) {
    if (autoState && (!autoState.bestResult || seedResult.cost < autoState.bestResult.cost)) {
      autoState.bestResult = seedResult
    }
    params.onResult?.(seedResult)
  }

  const prepared = await prepareSkipPrefix(
    mod,
    visibleEffects,
    sim,
    bounds.skipRolls,
    costByCount[0]!,
    job,
    t0,
    targets.length,
    targets,
    params.onProgress,
    autoState?.prefix,
  )

  if (!prepared) {
    params.onDone?.(autoState?.bestResult ?? seedResult, '건너뛰기 준비를 중지했습니다.')
    return
  }
  if (autoState) autoState.prefix = prepared

  const nameByRaw = getNameByRaw(mod.infoIndex)
  const want = new Map<string, number>(targets.map((t) => [t.name, Number(t.grade) || 0]))
  const wantedRaws = new Set<number>()
  const allRaws = new Set<number>([
    ...getModuleOptionCandidates(mod.infoIndex, isV30).map((c) => c.raw),
    ...visibleEffects,
  ])
  for (const raw of allRaws) {
    if (!(raw > 0)) continue
    const nm = nameByRaw.get(raw)
    if (!nm) continue
    const g = want.get(nm)
    if (g === undefined) continue
    const d = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
    if (d && d.gradeIndex >= g) wantedRaws.add(raw)
  }

  const wantedRawFlags = new Uint8Array(MODULE_EFFECT_RAW_MAX + 1)
  wantedRaws.forEach((raw) => {
    if (raw >= 0 && raw <= MODULE_EFFECT_RAW_MAX) wantedRawFlags[raw] = 1
  })

  const goodMask = (eff: number[]): number => {
    let m = 0
    for (let i = 0; i < S; i++) {
      if (!visible[i]) continue
      const r = eff[i]!
      if (r >= 0 && r <= MODULE_EFFECT_RAW_MAX && wantedRawFlags[r]) m |= 1 << i
    }
    return m
  }

  const locksByMask = new Map<number, boolean[]>()
  const maskToLocks = (m: number): boolean[] => {
    let arr = locksByMask.get(m)
    if (!arr) {
      arr = Array.from({ length: S }, (_, i) => !!(m & (1 << i)))
      locksByMask.set(m, arr)
    }
    return arr
  }

  const maxRolls = bounds.maxRolls
  const nodeLimit =
    params.nodeLimit && params.nodeLimit > 0
      ? Math.floor(params.nodeLimit)
      : MODULE_REROLL_OPT_NODE_LIMIT
  const eventSearch = params.searchMode !== 'full'
  const balancedSearch = params.searchMode === 'balanced'
  const fastSearch = balancedSearch || params.searchMode === 'fast'
  const boundedLabel = balancedSearch ? '계속 탐색' : '빠른 후보 비교'

  // Binary min-heap (cost asc, roll count desc)
  const heap: SearchNode[] = []
  const less = (a: SearchNode, b: SearchNode): boolean => a.c < b.c || (a.c === b.c && a.n > b.n)
  const push = (x: SearchNode) => {
    heap.push(x)
    let i = heap.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (!less(heap[i]!, heap[p]!)) break
      const tmp = heap[i]!
      heap[i] = heap[p]!
      heap[p] = tmp
      i = p
    }
  }
  const pop = (): SearchNode => {
    const top = heap[0]!
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < heap.length && less(heap[l]!, heap[m]!)) m = l
        if (r < heap.length && less(heap[r]!, heap[m]!)) m = r
        if (m === i) break
        const tmp = heap[i]!
        heap[i] = heap[m]!
        heap[m] = tmp
        i = m
      }
    }
    return top
  }

  const keyOf = (n: number, L: number, eff: number[], G: number): string => {
    let k = n + '|' + L + '|'
    for (let i = 0; i < S; i++) k += (G & (1 << i) ? eff[i]! : 0) + ','
    return k
  }

  const best = new Map<string, number>()
  const origin: SearchNode = { c: 0, n: 0, eff: visibleEffects.slice(), L: 0, lk: 0, p: null }
  const start: SearchNode = bounds.skipRolls
    ? { c: prepared.c, n: prepared.n, eff: prepared.eff.slice(), L: 0, lk: 0, p: origin }
    : origin
  const G0 = goodMask(start.eff)
  start.G = G0
  start.key = keyOf(start.n, 0, start.eff, G0)
  best.set(start.key, start.c)
  push(start)

  let processed = 0
  let expansion: {
    parent: SearchNode
    sub: number
    good: number
    eff: number[]
    n: number
    cost: number
  } | null = null
  let rollsChecked = 0
  let latestNode: SearchNode = start
  let lastStatusAt = 0
  let incumbent: SearchNode | null = null
  let costUpperBound = Infinity
  let latestResult: RerollOptResult | null = autoState?.bestResult ?? (seedMatches ? seedResult : null)

  if (seedMatches && seedResult) {
    incumbent = origin
    seedResult.segs.forEach((sg, i) => {
      const nextEff = (seedResult.segs[i + 1]?.effAtStart || seedResult.eff).slice()
      incumbent = {
        c: incumbent!.c + sg.cost,
        n: sg.to,
        eff: nextEff,
        L: sg.mask,
        lk: sg.mask,
        p: incumbent,
      }
    })
    costUpperBound = Math.min(costUpperBound, seedResult.cost)
  }

  const saveCandidate = (node: SearchNode | null): RerollOptResult | null => {
    if (!node) return latestResult
    const chain: SearchNode[] = []
    for (let x: SearchNode | null = node; x && x.p; x = x.p) chain.push(x)
    chain.reverse()
    const segs: RerollSegment[] = []
    for (const x of chain) {
      const last = segs[segs.length - 1]
      if (last && last.mask === x.lk) {
        last.to = x.n
      } else {
        segs.push({
          from: x.p!.n + 1,
          to: x.n,
          mask: x.lk,
          effAtStart: x.p!.eff.slice(),
          each: 0,
          cost: 0,
        })
      }
    }
    for (const sg of segs) {
      sg.each = costByCount[popcount(sg.mask)]!
      sg.cost = sg.each * (sg.to - sg.from + 1)
    }

    let updatedBestByBanCount: Record<number, RerollBanCompareEntry> | undefined
    if (opts.bestByBanCount) {
      updatedBestByBanCount = { ...opts.bestByBanCount }
      if (opts.recommendedBans) {
        const k = opts.recommendedBans.length
        const existing = updatedBestByBanCount[k]
        if (
          !existing ||
          node.c < existing.cost ||
          (node.c === existing.cost && node.n < existing.rolls)
        ) {
          updatedBestByBanCount[k] = {
            banCount: k,
            bans: opts.recommendedBans.slice(),
            cost: node.c,
            rolls: node.n,
            segs,
          }
          opts.bestByBanCount[k] = updatedBestByBanCount[k]!
        }
      }
    }

    const result: RerollOptResult = {
      guid: mod.guid,
      counter: mod.rerollCounter,
      rolls: node.n,
      cost: node.c,
      eff: node.eff.slice(),
      segs,
      targets: targets.map((t) => ({ ...t })),
      banSig,
      appliedBans: appliedBans.slice(),
      ...(opts.recommendedBans ? { recommendedBans: opts.recommendedBans.slice() } : {}),
      ...(opts.comparedBanCount !== undefined ? { comparedBanCount: opts.comparedBanCount } : {}),
      ...(updatedBestByBanCount ? { bestByBanCount: updatedBestByBanCount } : {}),
      ...(bounds.skipRolls ? { skipRolls: bounds.skipRolls } : {}),
      searchMode: balancedSearch
        ? 'balanced'
        : fastSearch
          ? 'fast'
          : eventSearch
            ? 'events'
            : 'full',
      ...(fastSearch ? { approximate: true } : {}),
    }

    if (autoState) {
      const bestRes = autoState.bestResult
      if (
        !bestRes ||
        result.cost < bestRes.cost ||
        (result.cost === bestRes.cost && result.rolls < bestRes.rolls)
      ) {
        autoState.bestResult = result
      }
      latestResult = autoState.bestResult
    } else {
      latestResult = result
    }
    costUpperBound = Math.min(costUpperBound, result.cost)
    if (latestResult && !opts.suppressResultEmit) params.onResult?.(latestResult)
    if (updatedBestByBanCount) params.onBanCountBest?.({ ...updatedBestByBanCount })
    return latestResult
  }

  const notifyDone = (res: RerollOptResult | null, msg: string) => {
    if (opts.onSingleDone) {
      opts.onSingleDone(res, msg)
    } else {
      params.onDone?.(res, msg)
    }
  }

  const finish = (node: SearchNode | null, msg?: string) => {
    saveCandidate(node)
    if (autoState) {
      latestResult = autoState.bestResult
      if (
        !job.cancelled &&
        autoState.window < autoState.maxSkips &&
        bounds.maxRolls < MODULE_REROLL_COUNT_MAX
      ) {
        const nextStart = Math.min(
          MODULE_REROLL_COUNT_MAX - bounds.searchRolls,
          bounds.skipRolls + autoState.step,
        )
        if (nextStart > bounds.skipRolls) {
          params.onProgress?.({
            phase: 'next-window',
            roll: bounds.maxRolls,
            maxRolls: bounds.maxRolls,
            cost: autoState.bestResult?.cost ?? 0,
            bestCost: autoState.bestResult?.cost ?? null,
            held: targets.length,
            targetCount: targets.length,
            lockedSlots: [],
            missing: [],
            processed,
            rollsChecked,
            elapsedSec: (Date.now() - t0) / 1000,
            windowIndex: autoState.window + 1,
            totalWindows: autoState.maxSkips + 1,
          })
          setTimeout(() => {
            if (job.cancelled) {
              notifyDone(autoState.bestResult, '중지했습니다. 지금까지 찾은 최소 비용 경로입니다.')
              return
            }
            autoState.window++
            autoState.start = nextStart
            autoState.end = computeSearchBounds(params, true, nextStart).maxRolls
            void runSingleSearch(params, job, visibleEffects, visible, hiddenNames, targets, {
              ...opts,
              autoState,
              windowStart: nextStart,
              seedResult: undefined,
            })
          }, 0)
          return
        }
      }
      const autoMsg = job.cancelled
        ? '중지했습니다. 지금까지 찾은 최소 비용 경로입니다.'
        : autoState.window >= autoState.maxSkips
          ? `자동 건너뛰기 ${autoState.maxSkips}회 완료 · ${autoState.window + 1}개 구간 ${autoState.bestResult ? '최소 비용 경로입니다.' : '안에서 완성 경로를 찾지 못했습니다.'}`
          : '표시 가능한 전체 200,000회 범위의 구간 비교를 완료했습니다.'
      notifyDone(latestResult, autoMsg)
      return
    }

    const finalMsg = node
      ? `${fastSearch ? boundedLabel + ' · 최저 비용 보장 안 함' : eventSearch ? '목표 등장 시 탐색' : '전체 탐색'} · ${processed.toLocaleString('en-US')}개 상태 · ${((Date.now() - t0) / 1000).toFixed(1)}초${msg ? ` · ${msg}` : ''}`
      : msg || '탐색을 완료했습니다.'
    notifyDone(latestResult, finalMsg)
  }

  const windowMeta = autoState
    ? { windowIndex: autoState.window + 1, totalWindows: autoState.maxSkips + 1 }
    : {}

  const tick = () => {
    if (job.cancelled) {
      finish(incumbent, '중지했습니다. 지금까지 찾은 최소 비용 경로입니다.')
      return
    }
    const until = Date.now() + 40
    while ((heap.length || expansion) && Date.now() < until) {
      if (expansion) {
        const x = expansion
        const parent = x.parent
        const locks = maskToLocks(x.sub)
        if (x.cost + costByCount[popcount(x.sub)]! > costUpperBound) {
          expansion =
            x.sub === 0
              ? null
              : {
                  parent,
                  sub: (x.sub - 1) & x.good,
                  good: x.good,
                  eff: parent.eff,
                  n: parent.n,
                  cost: parent.c,
                }
          continue
        }
        x.eff = sim(mod.rerollCounter + x.n, x.eff, locks)
        x.n++
        x.cost += costByCount[popcount(x.sub)]!
        rollsChecked++
        if (balancedSearch && incumbent && x.cost >= incumbent.c) {
          expansion =
            x.sub === 0
              ? null
              : {
                  parent,
                  sub: (x.sub - 1) & x.good,
                  good: x.good,
                  eff: parent.eff,
                  n: parent.n,
                  cost: parent.c,
                }
          continue
        }
        const G2 = goodMask(x.eff)
        if (popcount(G2) >= want.size) costUpperBound = Math.min(costUpperBound, x.cost)
        if (eventSearch && !(G2 & ~x.sub) && x.n < maxRolls) continue
        const k2 = keyOf(x.n, x.sub, x.eff, G2)
        const prev = best.get(k2)
        if (prev === undefined || x.cost < prev) {
          best.set(k2, x.cost)
          push({ c: x.cost, n: x.n, eff: x.eff, G: G2, key: k2, L: x.sub, lk: x.sub, p: parent })
        }
        expansion =
          x.sub === 0
            ? null
            : {
                parent,
                sub: (x.sub - 1) & x.good,
                good: x.good,
                eff: parent.eff,
                n: parent.n,
                cost: parent.c,
              }
        continue
      }

      const cur = pop()
      latestNode = cur
      const G = cur.G!
      if ((best.get(cur.key!) ?? Infinity) < cur.c) continue
      processed++
      if (balancedSearch && incumbent && cur.c >= incumbent.c) continue
      if (popcount(G) >= want.size) {
        if (!balancedSearch) {
          finish(cur)
          return
        }
        incumbent = cur
        saveCandidate(cur)
        continue
      }
      if (!balancedSearch && processed >= nodeLimit) {
        finish(
          null,
          `탐색 한도(${nodeLimit.toLocaleString('en-US')}개 상태)에 도달했습니다. 탐색 한도를 높여 다시 찾거나 최대 회차·목표를 조정해 주세요.`,
        )
        return
      }
      if (cur.n >= maxRolls) continue
      expansion = { parent: cur, sub: G, good: G, eff: cur.eff, n: cur.n, cost: cur.c }
    }

    if (!heap.length && !expansion) {
      if (balancedSearch) {
        finish(incumbent, '후보 경로 비교 완료 · 지금까지 찾은 최소 비용')
        return
      }
      finish(
        null,
        `${maxRolls.toLocaleString('en-US')}회 안에는 ${eventSearch ? '목표 등장 시 잠금을 바꾸는' : '도달하는'} 경로가 없습니다.${eventSearch ? ' 전체 탐색도 확인해 보세요.' : ''}`,
      )
      return
    }

    const now = Date.now()
    if (now - lastStatusAt >= 150) {
      lastStatusAt = now
      const currentEff = expansion ? expansion.eff : latestNode.eff
      const currentN = expansion ? expansion.n : latestNode.n
      const currentCost = expansion ? expansion.cost : latestNode.c
      const currentMask = expansion ? expansion.sub : latestNode.L
      const held = new Set<string>()
      for (let i = 0; i < S; i++) {
        if (visible[i] && wantedRaws.has(currentEff[i]!)) {
          const nm = nameByRaw.get(currentEff[i]!)
          if (nm) held.add(nm)
        }
      }
      const missing = targets.filter((t) => !held.has(t.name))
      const lockedSlots: number[] = []
      for (let i = 0; i < S; i++) {
        if (currentMask & (1 << i)) lockedSlots.push(i + 1)
      }
      params.onProgress?.({
        phase: 'cost',
        roll: currentN,
        maxRolls,
        cost: currentCost,
        bestCost: incumbent?.c ?? autoState?.bestResult?.cost ?? null,
        held: held.size,
        targetCount: want.size,
        lockedSlots,
        missing: missing.map((t) => ({ ...t })),
        processed,
        queued: heap.length,
        rollsChecked,
        elapsedSec: (now - t0) / 1000,
        ...windowMeta,
      })
    }

    setTimeout(tick, 0)
  }

  if (fastSearch) {
    const priority = targets
      .slice()
      .sort((a, b) => Number(b.grade) - Number(a.grade))
      .map((t) => t.name)
    const policies: (string[] | null)[] = [null]
    for (const order of [priority, priority.slice().reverse()]) {
      for (let i = 0; i < order.length; i++) {
        policies.push([...order.slice(i), ...order.slice(0, i)])
      }
    }
    if (balancedSearch) {
      const extra: string[][] = []
      const permute = (prefix: string[], rest: string[]) => {
        if (!rest.length) {
          extra.push(prefix)
          return
        }
        rest.forEach((name, i) =>
          permute([...prefix, name], [...rest.slice(0, i), ...rest.slice(i + 1)]),
        )
      }
      permute([], priority)
      let orderSeed = 0x67452301
      for (let i = extra.length - 1; i > 0; i--) {
        orderSeed = (Math.imul(orderSeed, 1664525) + 1013904223) | 0
        const j = (orderSeed >>> 0) % (i + 1)
        const tmp = extra[i]!
        extra[i] = extra[j]!
        extra[j] = tmp
      }
      const seenPol = new Set(policies.filter(Boolean).map((order) => JSON.stringify(order)))
      for (const order of extra) {
        const key = JSON.stringify(order)
        if (!seenPol.has(key)) {
          policies.push(order)
          seenPol.add(key)
        }
      }
    }

    let policy = 0
    let current = start
    let candidate = incumbent

    const doneFast = (reason: string) => {
      finish(
        candidate,
        candidate
          ? reason
          : `${reason} · 빠른 비교에서는 완성 경로를 찾지 못했습니다. 최대 회차를 늘리거나 비용 우선 탐색을 선택하세요.`,
      )
    }

    const fastTick = () => {
      if (job.cancelled) {
        doneFast('중지 시점까지 찾은 결과')
        return
      }
      const until = Date.now() + 40
      while (policy < policies.length && Date.now() < until) {
        const G = goodMask(current.eff)
        if (popcount(G) >= want.size) {
          if (
            !candidate ||
            current.c < candidate.c ||
            (current.c === candidate.c && current.n < candidate.n)
          ) {
            candidate = current
            incumbent = current
            saveCandidate(current)
          }
          policy++
          current = start
          continue
        }
        if (current.n >= maxRolls || (candidate && current.c >= candidate.c)) {
          policy++
          current = start
          continue
        }
        let mask = current.L & G
        const order = policies[policy]
        if (!order) {
          mask = G
        } else {
          for (const name of order) {
            let slot = -1
            for (let i = 0; i < S; i++) {
              if ((G & (1 << i)) && nameByRaw.get(current.eff[i]!) === name) {
                slot = i
                break
              }
            }
            if (slot < 0) break
            mask |= 1 << slot
          }
        }
        const eff = sim(mod.rerollCounter + current.n, current.eff, maskToLocks(mask))
        const parent = current.p && current.lk === mask ? current.p : current
        current = {
          c: current.c + costByCount[popcount(mask)]!,
          n: current.n + 1,
          eff,
          L: mask,
          lk: mask,
          p: parent,
        }
        processed++
        rollsChecked++
      }

      if (policy >= policies.length) {
        if (balancedSearch) {
          setTimeout(tick, 0)
        } else {
          doneFast(`${policies.length}개 잠금 순서 비교 완료`)
        }
        return
      }

      const now = Date.now()
      if (now - lastStatusAt >= 150) {
        lastStatusAt = now
        const held = new Set<string>()
        for (let i = 0; i < S; i++) {
          if (visible[i] && wantedRaws.has(current.eff[i]!)) {
            const nm = nameByRaw.get(current.eff[i]!)
            if (nm) held.add(nm)
          }
        }
        const missing = targets.filter((t) => !held.has(t.name))
        const lockedSlots: number[] = []
        for (let i = 0; i < S; i++) {
          if (current.L & (1 << i)) lockedSlots.push(i + 1)
        }
        params.onProgress?.({
          phase: 'orders',
          roll: current.n,
          maxRolls,
          cost: current.c,
          bestCost: candidate?.c ?? autoState?.bestResult?.cost ?? null,
          held: held.size,
          targetCount: want.size,
          lockedSlots,
          missing: missing.map((t) => ({ ...t })),
          processed,
          queued: policies.length - policy,
          rollsChecked,
          elapsedSec: (now - t0) / 1000,
          policy: policy + 1,
          policies: policies.length,
          ...windowMeta,
        })
      }

      setTimeout(fastTick, 0)
    }

    setTimeout(fastTick, 0)
    return
  }

  // Exact / Event search: first establish a feasible cost upper bound via lock-order rollouts
  const priority = targets.map((t) => t.name)
  const orders: (string[] | null)[] = [null]
  const seenOrders = new Set<string>()
  for (const order of [priority, priority.slice().reverse()]) {
    for (let i = 0; i < order.length; i++) {
      const rotated = [...order.slice(i), ...order.slice(0, i)]
      const key = JSON.stringify(rotated)
      if (!seenOrders.has(key)) {
        seenOrders.add(key)
        orders.push(rotated)
      }
    }
  }

  let boundOrder = 0
  let boundEff = start.eff
  let boundMask = 0
  let boundRoll = start.n
  let boundCost = start.c

  const boundTick = () => {
    if (job.cancelled) {
      finish(null, '중지했습니다.')
      return
    }
    const until = Date.now() + 40
    while (boundOrder < orders.length && Date.now() < until) {
      const good = goodMask(boundEff)
      if (popcount(good) >= want.size || boundRoll >= maxRolls || boundCost > costUpperBound) {
        if (popcount(good) >= want.size) costUpperBound = Math.min(costUpperBound, boundCost)
        boundOrder++
        boundEff = start.eff
        boundMask = 0
        boundRoll = start.n
        boundCost = start.c
        continue
      }
      const order = orders[boundOrder]
      if (!order) {
        boundMask = good
      } else {
        boundMask = boundMask & good
        for (const name of order) {
          let slot = -1
          for (let i = 0; i < S; i++) {
            if ((good & (1 << i)) && nameByRaw.get(boundEff[i]!) === name) {
              slot = i
              break
            }
          }
          if (slot < 0) break
          boundMask |= 1 << slot
        }
      }
      boundEff = sim(mod.rerollCounter + boundRoll, boundEff, maskToLocks(boundMask))
      boundRoll++
      boundCost += costByCount[popcount(boundMask)]!
      rollsChecked++
    }

    if (boundOrder >= orders.length) {
      setTimeout(tick, 0)
      return
    }

    const now = Date.now()
    if (now - lastStatusAt >= 150) {
      lastStatusAt = now
      const held = new Set<string>()
      for (let i = 0; i < S; i++) {
        if (visible[i] && wantedRawFlags[boundEff[i]!]) {
          const nm = nameByRaw.get(boundEff[i]!)
          if (nm) held.add(nm)
        }
      }
      const missing = targets.filter((t) => !held.has(t.name))
      const lockedSlots: number[] = []
      for (let i = 0; i < S; i++) {
        if (boundMask & (1 << i)) lockedSlots.push(i + 1)
      }
      params.onProgress?.({
        phase: 'bound',
        roll: boundRoll,
        maxRolls,
        cost: boundCost,
        bestCost: Number.isFinite(costUpperBound) ? costUpperBound : null,
        held: held.size,
        targetCount: want.size,
        lockedSlots,
        missing: missing.map((t) => ({ ...t })),
        processed,
        queued: heap.length,
        rollsChecked,
        elapsedSec: (now - t0) / 1000,
        policy: boundOrder + 1,
        policies: orders.length,
      })
    }

    setTimeout(boundTick, 0)
  }

  setTimeout(boundTick, 0)
}

export function buildRerollGuideSteps(
  mod: SavedModuleItem,
  result: RerollOptResult,
): RerollGuideStep[] {
  const segs = result.segs
  if (!segs.length) return []
  const openSlots = getModuleUnlockedSlotCount(mod.level)
  const slotCount = Math.min(mod.effects.length, openSlots)

  const maskToSlots = (mask: number): number[] => {
    const out: number[] = []
    for (let i = 0; i < slotCount; i++) {
      if (mask & (1 << i)) out.push(i + 1)
    }
    return out
  }

  return segs.map((seg, idx) => {
    const prevMask = idx === 0 ? 0 : segs[idx - 1]!.mask
    const lockedSlots = maskToSlots(seg.mask)
    const newlyLockedSlots = maskToSlots(seg.mask & ~prevMask)
    const newlyUnlockedSlots = maskToSlots(prevMask & ~seg.mask)
    const isFinal = idx === segs.length - 1
    const stopEffects = (isFinal ? result.eff : segs[idx + 1]!.effAtStart).slice(0, slotCount)
    return {
      stepIndex: idx + 1,
      from: seg.from,
      to: seg.to,
      count: seg.to - seg.from + 1,
      lockedSlots,
      newlyLockedSlots,
      newlyUnlockedSlots,
      eachCost: seg.each,
      segmentCost: seg.cost,
      stopEffects,
      isFinal,
    }
  })
}

export function formatRerollGuideText(
  mod: SavedModuleItem,
  result: RerollOptResult,
  steps: RerollGuideStep[],
): string {
  const fmt = (n: number) => n.toLocaleString('en-US')
  const decodeLabel = (raw: number): string => {
    if (!(raw > 0)) return '-'
    const d = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
    if (!d) return `#${raw}`
    return `${d.gradeName} ${d.optionName}${d.valueText ? ` (${d.valueText})` : ''}`
  }

  const bans = result.recommendedBans ?? result.appliedBans
  const targetsText = result.targets
    .map((t) => `${t.name} (${MODULE_EFFECT_GRADES[t.grade] ?? t.grade} 이상)`)
    .join(', ')

  const lines: string[] = [
    `[모듈 리롤 가이드] ${mod.name} (카운터 ${fmt(result.counter)} 기준)`,
    `목표: ${targetsText}`,
    `적용 금지 (${bans.length}개): ${bans.length ? bans.join(', ') : '없음'}`,
    `총 ${fmt(result.rolls)}회 · 예상 비용 ${fmt(result.cost)} 파편`,
    '',
  ]

  for (const step of steps) {
    const lockText = step.lockedSlots.length ? step.lockedSlots.map((s) => `${s}번`).join('·') : '없음'
    const changeParts: string[] = []
    if (step.newlyUnlockedSlots.length) {
      changeParts.push(`${step.newlyUnlockedSlots.map((s) => `${s}번`).join('·')} 해제`)
    }
    if (step.newlyLockedSlots.length) {
      changeParts.push(`${step.newlyLockedSlots.map((s) => `${s}번`).join('·')} 잠금`)
    }
    const changeSuffix = changeParts.length ? ` [${changeParts.join(' / ')}]` : ''
    lines.push(
      `${step.stepIndex}단계: ${fmt(step.from)}~${fmt(step.to)}회 (${fmt(step.count)}회 · 회당 ${fmt(step.eachCost)} / 소계 ${fmt(step.segmentCost)} 파편)`,
    )
    lines.push(`  잠금 슬롯: ${lockText}${changeSuffix}`)
    const effLine = step.stopEffects.map((raw, i) => `${i + 1}.${decodeLabel(raw)}`).join(' | ')
    lines.push(`  정지 시점 옵션: ${effLine}`)
    if (step.isFinal) {
      lines.push('  → 목표 완료! 더 이상 리롤하지 마세요.')
    }
  }

  return lines.join('\n')
}
