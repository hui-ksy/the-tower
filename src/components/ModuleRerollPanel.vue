<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { SLOTS, SLOT_MAP } from '@/data/modules'
import {
  MODULE_BAN_MAX_LEVELS,
  MODULE_EFFECT_GRADES,
  decodeModuleEffectByInfoIndex,
  getModuleBannedNamesFromIds,
  getModuleDisplayName,
  getModuleMaxGradeIdx,
  getModuleOptionCandidates,
  getModuleOptionNames,
  getModuleRarityName,
  getModuleUnlockedSlotCount,
} from '@/data/moduleOptions'
import type {
  ModuleEquippedRole,
  RerollBanCompareEntry,
  RerollOptResult,
  RerollProgress,
  RerollSearchMode,
  RerollTarget,
  SaveRerollData,
  SavedModuleItem,
  SlotId,
} from '@/types/module'
import {
  buildRerollGuideSteps,
  computeFirstRollCheck,
  computeHiddenOptionNames,
  formatRerollGuideText,
  startRerollOptimization,
  type RerollJobHandle,
} from '@/utils/rerollOptimizer'

const props = defineProps<{
  reroll: SaveRerollData
}>()

const emit = defineEmits<{
  (e: 'copy-guide', text: string): void
}>()

const ROLE_ORDER: Record<ModuleEquippedRole, number> = {
  equipped: 0,
  assist: 1,
  inventory: 2,
}

const ROLE_LABEL: Record<ModuleEquippedRole, string> = {
  equipped: '장착',
  assist: '어시스트',
  inventory: '보유',
}

const GRADE_CLASS = [
  'grade-normal',
  'grade-rare',
  'grade-epic',
  'grade-legend',
  'grade-mythic',
  'grade-ancestral',
] as const

const SEARCH_MODES: { value: RerollSearchMode; label: string; desc: string }[] = [
  { value: 'balanced', label: '균형 탐색 (추천)', desc: '빠른 비교 후 정밀 탐색으로 최적 비용 도출' },
  { value: 'fast', label: '빠른 비교', desc: '우선순위 기반 빠른 경로 탐색 (초고속)' },
  { value: 'events', label: '비용 우선', desc: '핵심 분기 중심의 비용 최소화 탐색' },
  { value: 'full', label: '전체 탐색', desc: '모든 분기를 탐색하여 최저 비용 보장' },
]

const MAX_ROLL_OPTIONS = [1000, 5000, 10000, 30000, 50000, 100000, 200000] as const

const PHASE_LABELS: Record<RerollProgress['phase'], string> = {
  skip: '시작 구간 건너뛰기',
  ban: '밴 조합 비교 탐색',
  orders: '빠른 경로 탐색',
  bound: '비용 상한선 계산',
  cost: '최저 비용 정밀 탐색',
  'next-window': '다음 구간 비교 탐색',
}

// --- Module selection & filtering ---
const slotFilter = ref<'all' | SlotId>('all')
const selectedGuid = ref<string>('')

const sortedModules = computed<SavedModuleItem[]>(() => {
  return [...props.reroll.modules].sort((a, b) => {
    const rDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
    if (rDiff !== 0) return rDiff
    if (b.rarity !== a.rarity) return b.rarity - a.rarity
    if (b.level !== a.level) return b.level - a.level
    return getModuleDisplayName(a.infoIndex).localeCompare(getModuleDisplayName(b.infoIndex), 'ko')
  })
})

const filteredModules = computed<SavedModuleItem[]>(() => {
  if (slotFilter.value === 'all') return sortedModules.value
  return sortedModules.value.filter((m) => m.slot === slotFilter.value)
})

const selectedModule = computed<SavedModuleItem | null>(() => {
  if (!sortedModules.value.length) return null
  return sortedModules.value.find((m) => m.guid === selectedGuid.value) ?? sortedModules.value[0]!
})

// --- Target options ---
const targets = ref<RerollTarget[]>([])
const newTargetName = ref<string>('')
const newTargetGrade = ref<number>(5)

// --- Ban settings ---
const simBanLevel = ref<number>(0)
const compareBans = ref<boolean>(false)
const selectedBanCounts = ref<number[]>([])
const manualBans = ref<Set<string>>(new Set())

// --- Search controls ---
const searchMode = ref<RerollSearchMode>('balanced')
const maxRolls = ref<number>(10000)
const showAdvanced = ref<boolean>(false)
const skipStart = ref<boolean>(false)
const skipCount = ref<number>(5000)
const autoSkip = ref<boolean>(false)

// --- Execution state ---
let currentJob: RerollJobHandle | null = null
const isRunning = ref<boolean>(false)
const progress = ref<RerollProgress | null>(null)
const result = ref<RerollOptResult | null>(null)
const bestByBanCount = ref<Record<number, RerollBanCompareEntry>>({})
const banTopList = ref<RerollBanCompareEntry[]>([])
const showTopList = ref<boolean>(false)
const statusMessage = ref<string>('')
const errorMessage = ref<string>('')

// --- Derived module metadata ---
const unlockedSlots = computed(() =>
  selectedModule.value ? getModuleUnlockedSlotCount(selectedModule.value.level) : 0,
)

const maxGradeIdx = computed(() =>
  selectedModule.value ? getModuleMaxGradeIdx(selectedModule.value.rarity) : 5,
)

const availableGrades = computed(() =>
  MODULE_EFFECT_GRADES.slice(0, maxGradeIdx.value + 1).map((label, idx) => ({ idx, label })),
)

const optionNames = computed<string[]>(() => {
  if (!selectedModule.value) return []
  return getModuleOptionNames(selectedModule.value.infoIndex, props.reroll.isV30)
})

const optionCandidates = computed(() => {
  if (!selectedModule.value) return []
  return getModuleOptionCandidates(selectedModule.value.infoIndex, props.reroll.isV30)
})

const hiddenOptionNames = computed<string[]>(() => {
  if (!selectedModule.value) return []
  return computeHiddenOptionNames(selectedModule.value, props.reroll.isV30)
})

const visibleSubstats = computed(() => {
  const mod = selectedModule.value
  if (!mod) return []
  const count = Math.min(mod.effects.length, unlockedSlots.value)
  return Array.from({ length: count }, (_, idx) => {
    const raw = Number(mod.effects[idx] || 0)
    const decoded = raw > 0 ? decodeModuleEffectByInfoIndex(mod.infoIndex, raw) : null
    return {
      slotNum: idx + 1,
      raw,
      decoded,
      locked: !!mod.effectLocked[idx],
    }
  })
})

const hiddenSubstats = computed(() => {
  const mod = selectedModule.value
  if (!mod || !props.reroll.isV30) return []
  const out: { slotNum: number; raw: number; decoded: ReturnType<typeof decodeModuleEffectByInfoIndex> }[] = []
  for (let i = unlockedSlots.value; i < mod.effects.length; i++) {
    const raw = Number(mod.effects[i] || 0)
    if (raw > 0 && mod.effectLocked[i]) {
      out.push({
        slotNum: i + 1,
        raw,
        decoded: decodeModuleEffectByInfoIndex(mod.infoIndex, raw),
      })
    }
  }
  return out
})

const saveBanResearchLevel = computed(() => {
  if (!selectedModule.value) return 0
  return Math.max(0, props.reroll.banResearchLevels[selectedModule.value.slot] ?? 0)
})

const maxBanResearchLevel = computed(() => {
  if (!selectedModule.value) return 0
  return MODULE_BAN_MAX_LEVELS[selectedModule.value.slot] ?? 0
})

const effectiveBanLimit = computed(() =>
  Math.max(0, Math.min(maxBanResearchLevel.value, simBanLevel.value)),
)

const allBanCounts = computed<number[]>(() => {
  const out: number[] = []
  for (let k = 0; k <= effectiveBanLimit.value; k++) out.push(k)
  return out
})

const allBanCountsSelected = computed(
  () =>
    allBanCounts.value.length > 0 &&
    allBanCounts.value.every((k) => selectedBanCounts.value.includes(k)),
)

const targetNameSet = computed(() => new Set(targets.value.map((t) => t.name)))

const targetWarnings = computed<string[]>(() => {
  const mod = selectedModule.value
  if (!mod || !targets.value.length) return []
  const warns: string[] = []
  if (targets.value.length > unlockedSlots.value) {
    warns.push(
      `목표 개수(${targets.value.length}개)가 해금된 옵션 슬롯(${unlockedSlots.value}개)을 초과했습니다.`,
    )
  }
  const hiddenConflicts = targets.value
    .filter(
      (t) =>
        hiddenOptionNames.value.includes(t.name) &&
        !visibleSubstats.value.some(
          (s) => s.decoded && s.decoded.optionName === t.name && s.decoded.gradeIndex >= t.grade,
        ),
    )
    .map((t) => t.name)
  if (hiddenConflicts.length) {
    warns.push(
      `미해금 슬롯에 잠긴 동일 옵션(${hiddenConflicts.join(', ')})이 있어 새로 등장할 수 없습니다.`,
    )
  }
  const impossible = targets.value
    .filter(
      (t) =>
        !optionCandidates.value.some(
          (c) => c.name === t.name && c.gradeIndex >= t.grade && c.gradeIndex <= maxGradeIdx.value,
        ),
    )
    .map((t) => `${t.name}(${MODULE_EFFECT_GRADES[t.grade] ?? ''})`)
  if (impossible.length) {
    warns.push(`현재 모듈 등급에서 나올 수 없는 목표가 있습니다: ${impossible.join(', ')}`)
  }
  return warns
})

const canStartSearch = computed(
  () =>
    selectedModule.value !== null &&
    targets.value.length > 0 &&
    targetWarnings.value.length === 0 &&
    (!compareBans.value || effectiveBanLimit.value === 0 || selectedBanCounts.value.length > 0),
)

// --- Results derived data ---
const sortedBanCountRows = computed<RerollBanCompareEntry[]>(() => {
  return Object.values(bestByBanCount.value).sort((a, b) => a.banCount - b.banCount)
})

const bestOverallBanEntry = computed<RerollBanCompareEntry | null>(() => {
  if (!sortedBanCountRows.value.length) return null
  return sortedBanCountRows.value.reduce((best, cur) =>
    cur.cost < best.cost || (cur.cost === best.cost && cur.rolls < best.rolls) ? cur : best,
  )
})

const zeroBanCost = computed<number | null>(() => {
  const entry = bestByBanCount.value[0]
  return entry ? entry.cost : null
})

const appliedBansList = computed<string[]>(() => {
  if (!result.value) return []
  return result.value.recommendedBans ?? result.value.appliedBans ?? []
})

const isRecommendedDifferentFromManual = computed(() => {
  if (!result.value) return false
  const rec = appliedBansList.value.slice().sort().join('|')
  const man = [...manualBans.value].sort().join('|')
  return rec !== man
})

const firstRollCheck = computed(() => {
  if (!selectedModule.value || !result.value) return null
  return computeFirstRollCheck(
    selectedModule.value,
    result.value,
    manualBans.value,
    props.reroll.isV30,
  )
})

const guideSteps = computed(() => {
  if (!selectedModule.value || !result.value) return []
  return buildRerollGuideSteps(selectedModule.value, result.value)
})

const shardDiff = computed(() => {
  if (!result.value) return 0
  return props.reroll.rerollShards - result.value.cost
})

// --- Helpers ---
function getGradeClass(gradeIndex: number): string {
  return GRADE_CLASS[gradeIndex] ?? GRADE_CLASS[0]
}

function getOptionMinGrade(optionName: string): number {
  const matching = optionCandidates.value.filter(
    (c) => c.name === optionName && c.gradeIndex <= maxGradeIdx.value,
  )
  if (!matching.length) return 0
  return Math.min(...matching.map((c) => c.gradeIndex))
}

function getAvailableGradesForOption(optionName: string) {
  const minG = getOptionMinGrade(optionName)
  return availableGrades.value.filter((g) => g.idx >= minG)
}

let activeRunId = 0

function cancelJob() {
  activeRunId++
  if (currentJob) {
    currentJob.cancel()
    currentJob = null
  }
  isRunning.value = false
}

function clearResults() {
  progress.value = null
  result.value = null
  bestByBanCount.value = {}
  banTopList.value = []
  showTopList.value = false
  statusMessage.value = ''
  errorMessage.value = ''
}

function loadSaveBansForModule(mod: SavedModuleItem) {
  const ids = props.reroll.substatBans[mod.slot] ?? []
  const names = getModuleBannedNamesFromIds(ids)
  const validOptions = new Set(getModuleOptionNames(mod.infoIndex, props.reroll.isV30))
  const hidden = new Set(computeHiddenOptionNames(mod, props.reroll.isV30))
  const limit = effectiveBanLimit.value
  const filtered = names.filter(
    (nm) => validOptions.has(nm) && !hidden.has(nm) && !targetNameSet.value.has(nm),
  )
  manualBans.value = new Set(filtered.slice(0, limit))
}

function syncForSelectedModule(mod: SavedModuleItem | null) {
  cancelJob()
  clearResults()
  targets.value = []
  if (!mod) {
    newTargetName.value = ''
    newTargetGrade.value = 5
    simBanLevel.value = 0
    compareBans.value = false
    selectedBanCounts.value = []
    manualBans.value = new Set()
    return
  }

  const maxG = getModuleMaxGradeIdx(mod.rarity)
  const names = getModuleOptionNames(mod.infoIndex, props.reroll.isV30)
  newTargetName.value = names[0] ?? ''
  newTargetGrade.value = maxG

  const saveLvl = Math.max(
    0,
    Math.min(MODULE_BAN_MAX_LEVELS[mod.slot] ?? 0, props.reroll.banResearchLevels[mod.slot] ?? 0),
  )
  simBanLevel.value = saveLvl
  compareBans.value = saveLvl > 0
  selectedBanCounts.value = Array.from({ length: saveLvl + 1 }, (_, i) => i)

  loadSaveBansForModule(mod)
}

// Auto-select first module on load / save change
watch(
  () => props.reroll,
  () => {
    const first = sortedModules.value[0]
    if (!first) {
      selectedGuid.value = ''
      syncForSelectedModule(null)
      return
    }
    const existing = sortedModules.value.find((m) => m.guid === selectedGuid.value)
    if (existing) {
      syncForSelectedModule(existing)
    } else {
      selectedGuid.value = first.guid
      syncForSelectedModule(first)
    }
  },
  { immediate: true },
)

watch(selectedGuid, (guid, prev) => {
  if (guid === prev) return
  const mod = sortedModules.value.find((m) => m.guid === guid) ?? null
  syncForSelectedModule(mod)
})

// Reset selectedBanCounts when effectiveBanLimit changes
watch(effectiveBanLimit, (limit) => {
  selectedBanCounts.value = Array.from({ length: limit + 1 }, (_, i) => i)
  compareBans.value = limit > 0
  if (manualBans.value.size > limit) {
    manualBans.value = new Set([...manualBans.value].slice(0, limit))
  }
})

// Keep newTargetGrade valid when newTargetName changes
watch(newTargetName, (name) => {
  if (!name) return
  const minG = getOptionMinGrade(name)
  if (newTargetGrade.value < minG) {
    newTargetGrade.value = Math.min(maxGradeIdx.value, minG)
  }
  if (newTargetGrade.value > maxGradeIdx.value) {
    newTargetGrade.value = maxGradeIdx.value
  }
})

onUnmounted(() => {
  cancelJob()
})

// --- Actions ---
function selectModule(mod: SavedModuleItem) {
  if (selectedGuid.value === mod.guid) return
  selectedGuid.value = mod.guid
}

function addTarget() {
  const name = newTargetName.value
  if (!name || targetNameSet.value.has(name)) return
  const minG = getOptionMinGrade(name)
  const grade = Math.max(minG, Math.min(maxGradeIdx.value, newTargetGrade.value))
  targets.value.push({ name, grade })

  // Remove from manual bans if present
  if (manualBans.value.has(name)) {
    const next = new Set(manualBans.value)
    next.delete(name)
    manualBans.value = next
  }

  // Advance dropdown to next unchosen option
  const nextAvail = optionNames.value.find((n) => !targetNameSet.value.has(n))
  if (nextAvail) {
    newTargetName.value = nextAvail
    newTargetGrade.value = maxGradeIdx.value
  }
}

function removeTarget(index: number) {
  targets.value.splice(index, 1)
}

function updateTargetGrade(index: number, grade: number) {
  const t = targets.value[index]
  if (!t) return
  t.grade = grade
}

function adjustSimBanLevel(delta: number) {
  simBanLevel.value = Math.max(0, Math.min(maxBanResearchLevel.value, simBanLevel.value + delta))
}

function resetSimBanLevel() {
  simBanLevel.value = Math.min(maxBanResearchLevel.value, saveBanResearchLevel.value)
}

function toggleBanCount(k: number) {
  if (selectedBanCounts.value.includes(k)) {
    selectedBanCounts.value = selectedBanCounts.value.filter((x) => x !== k)
  } else {
    selectedBanCounts.value = [...selectedBanCounts.value, k].sort((a, b) => a - b)
  }
}

function toggleAllBanCounts() {
  if (allBanCountsSelected.value) {
    selectedBanCounts.value = []
  } else {
    selectedBanCounts.value = [...allBanCounts.value]
  }
}

function isOptionBanDisabled(name: string): boolean {
  if (targetNameSet.value.has(name)) return true
  if (hiddenOptionNames.value.includes(name)) return true
  if (!manualBans.value.has(name) && manualBans.value.size >= effectiveBanLimit.value) return true
  return false
}

function toggleManualBan(name: string) {
  if (targetNameSet.value.has(name) || hiddenOptionNames.value.includes(name)) return
  const next = new Set(manualBans.value)
  if (next.has(name)) {
    next.delete(name)
  } else {
    if (next.size >= effectiveBanLimit.value) return
    next.add(name)
  }
  manualBans.value = next
}

function applySaveBans() {
  if (!selectedModule.value) return
  loadSaveBansForModule(selectedModule.value)
}

function clearManualBans() {
  manualBans.value = new Set()
}

async function applyBanSetToManual(bans: string[]) {
  if (bans.length > effectiveBanLimit.value) {
    simBanLevel.value = Math.min(maxBanResearchLevel.value, bans.length)
    await nextTick()
  }
  manualBans.value = new Set(bans)
  compareBans.value = false
  statusMessage.value =
    bans.length > 0
      ? `수동 밴에 [${bans.join(', ')}] (${bans.length}개)을 적용했습니다. 필요 시 다시 탐색할 수 있습니다.`
      : '수동 밴을 [밴 없음 (0개)]으로 적용했습니다. 필요 시 다시 탐색할 수 있습니다.'
}

function startSearch() {
  const mod = selectedModule.value
  if (!mod || !canStartSearch.value) return
  cancelJob()
  clearResults()
  isRunning.value = true
  const runId = ++activeRunId

  const useCompareBans = compareBans.value && effectiveBanLimit.value > 0

  currentJob = startRerollOptimization({
    mod,
    targets: targets.value.map((t) => ({ ...t })),
    bans: new Set(manualBans.value),
    banLimit: effectiveBanLimit.value,
    compareBans: useCompareBans,
    compareBanCounts: useCompareBans ? [...selectedBanCounts.value] : undefined,
    searchMode: searchMode.value,
    maxRolls: maxRolls.value,
    skipStart: skipStart.value,
    skipCount: skipStart.value ? Math.max(1, Math.floor(skipCount.value || 5000)) : 0,
    autoSkip: searchMode.value === 'balanced' && autoSkip.value,
    discount: props.reroll.rerollDiscount,
    isV30: props.reroll.isV30,
    onProgress: (p) => {
      if (runId !== activeRunId) return
      progress.value = p
    },
    onResult: (res) => {
      if (runId !== activeRunId) return
      result.value = res
      if (res.bestByBanCount) {
        bestByBanCount.value = { ...res.bestByBanCount }
      }
    },
    onBanTopList: (list) => {
      if (runId !== activeRunId) return
      banTopList.value = list
    },
    onBanCountBest: (map) => {
      if (runId !== activeRunId) return
      bestByBanCount.value = { ...map }
    },
    onDone: (finalRes, msg) => {
      if (runId !== activeRunId) return
      isRunning.value = false
      currentJob = null
      if (finalRes) {
        result.value = finalRes
        if (finalRes.bestByBanCount) {
          bestByBanCount.value = { ...finalRes.bestByBanCount }
        }
      }
      statusMessage.value = msg
    },
    onError: (msg) => {
      if (runId !== activeRunId) return
      isRunning.value = false
      currentJob = null
      errorMessage.value = msg
    },
  })
}

function stopSearch() {
  if (!currentJob) return
  currentJob.cancel()
}

function handleCopyGuide() {
  if (!selectedModule.value || !result.value || !guideSteps.value.length) return
  const text = formatRerollGuideText(selectedModule.value, result.value, guideSteps.value)
  emit('copy-guide', text)
}

function decodeSlot(raw: number) {
  if (!selectedModule.value || !(raw > 0)) return null
  return decodeModuleEffectByInfoIndex(selectedModule.value.infoIndex, raw)
}

function isTargetSatisfiedEffect(raw: number): boolean {
  const d = decodeSlot(raw)
  if (!d) return false
  const targetList = result.value?.targets ?? targets.value
  return targetList.some((t) => t.name === d.optionName && d.gradeIndex >= t.grade)
}

function formatSearchModeLabel(mode: RerollOptResult['searchMode']): string {
  if (mode === 'bans') return '밴 비교 탐색'
  return SEARCH_MODES.find((m) => m.value === mode)?.label ?? mode
}
</script>

<template>
  <section v-if="reroll.modules.length === 0" class="card-surface empty-notice">
    <h2 class="empty-notice-title">세이브 파일에서 모듈을 찾을 수 없습니다</h2>
    <p class="empty-notice-desc">
      보유 중이거나 장착된 모듈 데이터가 포함된 <code>playerInfo.dat</code> 파일을 불러와 주세요.
    </p>
  </section>

  <div v-else class="reroll-root">
    <!-- 1. Top Bar & Module Selector -->
    <section class="card-surface section-stack">
      <div class="top-header">
        <div>
          <h2 class="section-title">
            모듈 옵션 최적 뽑기
            <span class="title-badge">시드 결정론 시뮬레이터</span>
          </h2>
          <p class="section-sub">
            세이브 파일의 실제 모듈 시드와 리롤 카운터를 기반으로 최저 파편 비용의 잠금 순서와 최적 밴 조합을 탐색합니다.
          </p>
        </div>

        <div class="summary-chips">
          <div class="stat-chip">
            <span class="stat-chip-label">보유 리롤 파편</span>
            <span class="stat-chip-val emerald mono">{{ reroll.rerollShards.toLocaleString() }}</span>
          </div>
          <div class="stat-chip">
            <span class="stat-chip-label">볼트 리롤 할인</span>
            <span class="stat-chip-val sky mono">-{{ (reroll.rerollDiscount * 100).toFixed(1) }}%</span>
          </div>
          <div class="stat-chip">
            <span class="stat-chip-label">규칙 버전</span>
            <span class="stat-chip-val accent mono">{{ reroll.isV30 ? 'v30+' : 'pre-v30' }}</span>
          </div>
        </div>
      </div>

      <!-- Slot Filter Pills -->
      <div class="slot-filter-row" role="tablist" aria-label="모듈 슬롯 필터">
        <button
          type="button"
          class="filter-pill"
          :class="{ active: slotFilter === 'all' }"
          @click="slotFilter = 'all'"
        >
          전체 <span class="pill-count">{{ sortedModules.length }}</span>
        </button>
        <button
          v-for="s in SLOTS"
          :key="s.id"
          type="button"
          class="filter-pill"
          :class="{ active: slotFilter === s.id }"
          @click="slotFilter = s.id"
        >
          <span class="slot-dot" :class="s.dotClass"></span>
          {{ s.name }}
          <span class="pill-count">{{ sortedModules.filter((m) => m.slot === s.id).length }}</span>
        </button>
      </div>

      <!-- Owned Modules Compact Scrollable Grid -->
      <div class="module-grid">
        <button
          v-for="mod in filteredModules"
          :key="mod.guid"
          type="button"
          class="module-card"
          :class="{ active: selectedModule?.guid === mod.guid }"
          @click="selectModule(mod)"
        >
          <div class="module-card-top">
            <span class="role-badge" :class="`role-${mod.role}`">{{ ROLE_LABEL[mod.role] }}</span>
            <span class="slot-badge" :class="SLOT_MAP[mod.slot].badgeClass">
              {{ SLOT_MAP[mod.slot].name }}
            </span>
            <span class="module-rarity">{{ getModuleRarityName(mod.rarity) }}</span>
          </div>
          <div class="module-name">{{ getModuleDisplayName(mod.infoIndex) }}</div>
          <div class="module-meta mono">
            <span>Lv.{{ mod.level }}</span>
            <span class="meta-dot">·</span>
            <span>카운터 {{ mod.rerollCounter.toLocaleString() }}</span>
          </div>
        </button>
      </div>

      <!-- Selected Module Current Substats -->
      <div v-if="selectedModule" class="current-substats-box">
        <div class="substats-header">
          <div class="substats-title-group">
            <span class="slot-dot" :class="SLOT_MAP[selectedModule.slot].dotClass"></span>
            <strong class="substats-mod-name">{{ getModuleDisplayName(selectedModule.infoIndex) }}</strong>
            <span class="substats-mod-meta">
              {{ getModuleRarityName(selectedModule.rarity) }} · Lv.{{ selectedModule.level }} · 해금 슬롯
              {{ unlockedSlots }}칸 · 카운터 {{ selectedModule.rerollCounter.toLocaleString() }}
            </span>
          </div>
        </div>

        <div class="substat-slots">
          <div v-for="slot in visibleSubstats" :key="slot.slotNum" class="substat-pill">
            <span class="slot-idx mono">{{ slot.slotNum }}</span>
            <template v-if="slot.decoded">
              <span class="grade-badge" :class="getGradeClass(slot.decoded.gradeIndex)">
                {{ slot.decoded.gradeName }}
              </span>
              <span class="substat-opt-name">{{ slot.decoded.optionName }}</span>
              <span v-if="slot.decoded.valueText" class="substat-opt-val mono">
                {{ slot.decoded.valueText }}
              </span>
            </template>
            <span v-else class="substat-empty">비어 있음</span>
            <span v-if="slot.locked" class="lock-icon" title="세이브 기준 잠금됨">🔒</span>
          </div>
        </div>

        <div v-if="hiddenSubstats.length > 0" class="hidden-substats-note">
          <span class="hidden-label">미해금 슬롯에 잠긴 옵션 (중복 등장 제외):</span>
          <span v-for="h in hiddenSubstats" :key="h.slotNum" class="hidden-chip">
            {{ h.slotNum }}번
            <template v-if="h.decoded">
              {{ h.decoded.gradeName }} {{ h.decoded.optionName }}
            </template>
            <template v-else>#{{ h.raw }}</template>
          </span>
        </div>
      </div>
    </section>

    <!-- 2. Configuration Grid (2 cols desktop, 1 col mobile) -->
    <div v-if="selectedModule" class="config-grid">
      <!-- Left: Target Options -->
      <section class="card-surface section-stack">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">목표 옵션 설정</h3>
            <p class="panel-sub">원하는 옵션과 최소 등급을 추가하세요 (최대 {{ unlockedSlots }}개).</p>
          </div>
          <span class="count-badge mono">{{ targets.length }} / {{ unlockedSlots }}</span>
        </div>

        <div class="target-add-row">
          <select v-model="newTargetName" class="field-select target-select" aria-label="목표 옵션 선택">
            <option
              v-for="name in optionNames"
              :key="name"
              :value="name"
              :disabled="targetNameSet.has(name)"
            >
              {{ name }}{{ targetNameSet.has(name) ? ' (추가됨)' : '' }}
            </option>
          </select>

          <select v-model.number="newTargetGrade" class="field-select grade-select" aria-label="최소 등급 선택">
            <option
              v-for="g in getAvailableGradesForOption(newTargetName)"
              :key="g.idx"
              :value="g.idx"
            >
              {{ g.label }} 이상
            </option>
          </select>

          <button
            type="button"
            class="primary-sm-btn"
            :disabled="!newTargetName || targetNameSet.has(newTargetName)"
            @click="addTarget"
          >
            추가
          </button>
        </div>

        <div v-if="targets.length === 0" class="empty-inline">
          아직 추가된 목표 옵션이 없습니다. 위에서 옵션을 선택하고 추가해 주세요.
        </div>

        <div v-else class="target-list">
          <div v-for="(t, idx) in targets" :key="t.name" class="target-row">
            <span class="target-order mono">{{ idx + 1 }}</span>
            <span class="target-name">{{ t.name }}</span>
            <select
              class="field-select inline-grade-select"
              :value="t.grade"
              aria-label="목표 최소 등급"
              @change="updateTargetGrade(idx, Number(($event.target as HTMLSelectElement).value))"
            >
              <option
                v-for="g in getAvailableGradesForOption(t.name)"
                :key="g.idx"
                :value="g.idx"
              >
                {{ g.label }} 이상
              </option>
            </select>
            <button
              type="button"
              class="icon-remove-btn"
              title="목표 제거"
              @click="removeTarget(idx)"
            >
              ×
            </button>
          </div>
        </div>

        <div v-if="targetWarnings.length > 0" class="warn-box">
          <div v-for="(w, i) in targetWarnings" :key="i">⚠ {{ w }}</div>
        </div>
      </section>

      <!-- Right: Option Bans & Ban Count Optimization -->
      <section class="card-surface section-stack">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">옵션 밴(금지) &amp; 밴 개수별 최적화</h3>
            <p class="panel-sub">
              {{ SLOT_MAP[selectedModule.slot].name }} 금지 연구: 세이브 기준
              <strong class="text-light">{{ saveBanResearchLevel }} / {{ maxBanResearchLevel }}</strong>
            </p>
          </div>

          <div class="ban-level-ctrl">
            <button
              type="button"
              class="step-btn"
              :disabled="simBanLevel <= 0"
              @click="adjustSimBanLevel(-1)"
            >
              -
            </button>
            <span class="ban-level-val mono">{{ effectiveBanLimit }}개</span>
            <button
              type="button"
              class="step-btn"
              :disabled="simBanLevel >= maxBanResearchLevel"
              @click="adjustSimBanLevel(1)"
            >
              +
            </button>
            <button
              v-if="simBanLevel !== saveBanResearchLevel"
              type="button"
              class="ghost-xs-btn"
              @click="resetSimBanLevel"
            >
              세이브 기준
            </button>
          </div>
        </div>

        <!-- Auto Compare Bans Toggle & Counts -->
        <div class="compare-bans-box">
          <label class="toggle-row" :class="{ disabled: effectiveBanLimit === 0 }">
            <input
              v-model="compareBans"
              type="checkbox"
              :disabled="effectiveBanLimit === 0"
            />
            <span class="toggle-label">밴 조합 자동 비교 (최적 밴 찾기)</span>
          </label>
          <p class="helper-text">
            밴을 덜 채우거나 다른 옵션을 밴하면 결정론적 난수 시퀀스가 달라져 파편 비용이 크게 줄어들 수 있습니다.
          </p>

          <div v-if="compareBans && effectiveBanLimit > 0" class="ban-count-chips">
            <button
              type="button"
              class="count-chip"
              :class="{ active: allBanCountsSelected }"
              @click="toggleAllBanCounts"
            >
              전체
            </button>
            <button
              v-for="k in allBanCounts"
              :key="k"
              type="button"
              class="count-chip"
              :class="{ active: selectedBanCounts.includes(k) }"
              @click="toggleBanCount(k)"
            >
              {{ k }}개 밴
            </button>
          </div>
        </div>

        <!-- Manual Ban Editor -->
        <div class="manual-ban-section">
          <div class="manual-ban-head">
            <span class="manual-ban-title">
              수동 옵션 밴
              <span class="mono muted-inline">({{ manualBans.size }} / {{ effectiveBanLimit }})</span>
            </span>
            <div class="manual-ban-actions">
              <button type="button" class="ghost-xs-btn" @click="applySaveBans">
                세이브 밴 불러오기
              </button>
              <button
                type="button"
                class="ghost-xs-btn"
                :disabled="manualBans.size === 0"
                @click="clearManualBans"
              >
                전체 해제
              </button>
            </div>
          </div>

          <div class="ban-pills">
            <button
              v-for="name in optionNames"
              :key="name"
              type="button"
              class="ban-pill"
              :class="{
                selected: manualBans.has(name),
                'is-target': targetNameSet.has(name),
                'is-hidden': hiddenOptionNames.includes(name),
              }"
              :disabled="isOptionBanDisabled(name)"
              @click="toggleManualBan(name)"
            >
              {{ name }}
              <span v-if="targetNameSet.has(name)" class="pill-tag">목표</span>
              <span v-else-if="hiddenOptionNames.includes(name)" class="pill-tag">미해금 잠김</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- 3. Search Controls & Execution -->
    <section v-if="selectedModule" class="card-surface section-stack">
      <div class="search-controls-row">
        <div class="control-group">
          <span class="field-label">탐색 모드</span>
          <div class="mode-toggle" role="group" aria-label="탐색 모드">
            <button
              v-for="m in SEARCH_MODES"
              :key="m.value"
              type="button"
              class="mode-toggle-btn"
              :class="{ active: searchMode === m.value }"
              :title="m.desc"
              :disabled="isRunning"
              @click="searchMode = m.value"
            >
              {{ m.label }}
            </button>
          </div>
        </div>

        <div class="control-group">
          <label class="field-label" for="reroll-max-rolls">최대 탐색 회차</label>
          <select
            id="reroll-max-rolls"
            v-model.number="maxRolls"
            class="field-select rolls-select"
            :disabled="isRunning"
          >
            <option v-for="n in MAX_ROLL_OPTIONS" :key="n" :value="n">
              {{ n.toLocaleString() }}회
            </option>
          </select>
        </div>

        <div class="control-actions">
          <button
            type="button"
            class="ghost-sm-btn"
            @click="showAdvanced = !showAdvanced"
          >
            고급 설정 {{ showAdvanced ? '▲' : '▼' }}
          </button>

          <button
            v-if="!isRunning"
            type="button"
            class="cta-btn"
            :disabled="!canStartSearch"
            @click="startSearch"
          >
            최적 루트 탐색 시작
          </button>
          <button
            v-else
            type="button"
            class="stop-btn"
            @click="stopSearch"
          >
            탐색 중지
          </button>
        </div>
      </div>

      <!-- Advanced Collapsible -->
      <div v-if="showAdvanced" class="advanced-bar">
        <label class="toggle-row">
          <input v-model="skipStart" type="checkbox" :disabled="isRunning" />
          <span class="toggle-label">시작 건너뛰기 (초반 N회 무잠금 스킵)</span>
        </label>
        <input
          v-if="skipStart"
          v-model.number="skipCount"
          type="number"
          min="1"
          max="199999"
          step="500"
          class="field-input skip-input"
          :disabled="isRunning"
          aria-label="건너뛸 회차"
        />
        <label v-if="searchMode === 'balanced'" class="toggle-row">
          <input v-model="autoSkip" type="checkbox" :disabled="isRunning" />
          <span class="toggle-label">자동 구간 비교 (균형 탐색 전용)</span>
        </label>
      </div>

      <!-- Error / Status Banners -->
      <div v-if="errorMessage" class="error-box">{{ errorMessage }}</div>
      <div v-else-if="statusMessage && !isRunning" class="status-box">{{ statusMessage }}</div>

      <!-- Real-time Progress Panel -->
      <div v-if="isRunning && progress" class="progress-panel">
        <div class="progress-top">
          <div class="progress-phase">
            <span class="pulse-dot"></span>
            <strong>{{ PHASE_LABELS[progress.phase] }}</strong>
            <span v-if="progress.checkedBans !== undefined" class="phase-extra mono">
              ({{ progress.checkedBans.toLocaleString() }}개 조합 비교)
            </span>
          </div>
          <div class="progress-stats mono">
            <span>{{ progress.elapsedSec.toFixed(1) }}s</span>
            <span>·</span>
            <span>{{ progress.roll.toLocaleString() }} / {{ progress.maxRolls.toLocaleString() }}회</span>
            <template v-if="progress.bestCost !== null">
              <span>·</span>
              <span class="emerald">현재 최적 {{ progress.bestCost.toLocaleString() }} 파편</span>
            </template>
          </div>
        </div>

        <div class="progress-bar-track">
          <div
            class="progress-bar-fill"
            :style="{
              width: `${Math.min(100, Math.round((progress.roll / Math.max(1, progress.maxRolls)) * 100))}%`,
            }"
          ></div>
        </div>

        <div class="progress-details">
          <div v-if="progress.currentBans !== undefined" class="progress-detail-row">
            <span class="detail-label">테스트 중인 밴:</span>
            <span class="detail-val">
              {{ progress.currentBans.length ? progress.currentBans.join(', ') : '밴 없음 (0개)' }}
            </span>
          </div>
          <div v-if="progress.missing.length > 0" class="progress-detail-row">
            <span class="detail-label">미달성 목표:</span>
            <span class="detail-val">
              {{
                progress.missing
                  .map((t) => `${t.name}(${MODULE_EFFECT_GRADES[t.grade] ?? ''}+)`)
                  .join(', ')
              }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. Results Area -->
    <template v-if="selectedModule">
      <!-- 4-1. Ban Count Comparison Card -->
      <section v-if="sortedBanCountRows.length > 0" class="card-surface section-stack">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">
              밴 개수별 최적 루트 비교
              <span class="title-badge">0개 ~ {{ effectiveBanLimit }}개</span>
            </h3>
            <p class="panel-sub">
              밴 개수별로 가장 적은 파편이 드는 조합을 비교합니다. 원하는 행의 밴을 바로 수동 밴에 적용할 수 있습니다.
            </p>
          </div>
          <button
            v-if="banTopList.length > 0"
            type="button"
            class="ghost-sm-btn"
            @click="showTopList = !showTopList"
          >
            상위 추천 TOP {{ banTopList.length }} {{ showTopList ? '▲' : '▼' }}
          </button>
        </div>

        <div class="table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th>밴 개수</th>
                <th>최적 밴 조합</th>
                <th class="num-col">필요 파편</th>
                <th class="num-col">리롤 회차</th>
                <th class="action-col">적용</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in sortedBanCountRows"
                :key="row.banCount"
                :class="{
                  'best-row':
                    bestOverallBanEntry !== null &&
                    row.banCount === bestOverallBanEntry.banCount,
                }"
              >
                <td class="ban-count-cell">
                  <span class="mono">{{ row.banCount }}개 밴</span>
                  <span
                    v-if="
                      bestOverallBanEntry !== null &&
                      row.banCount === bestOverallBanEntry.banCount
                    "
                    class="best-badge"
                  >
                    최적
                  </span>
                </td>
                <td>
                  <div class="ban-chip-list">
                    <span v-if="row.bans.length === 0" class="muted-text">밴 없음</span>
                    <span v-for="b in row.bans" :key="b" class="mini-ban-chip">{{ b }}</span>
                  </div>
                </td>
                <td class="num-col mono">
                  <div class="cost-cell">
                    <strong>{{ row.cost.toLocaleString() }}</strong>
                    <span
                      v-if="zeroBanCost !== null && row.banCount > 0"
                      class="cost-diff"
                      :class="row.cost <= zeroBanCost ? 'diff-save' : 'diff-more'"
                    >
                      {{ row.cost <= zeroBanCost ? '' : '+' }}{{ (row.cost - zeroBanCost).toLocaleString() }}
                    </span>
                  </div>
                </td>
                <td class="num-col mono">{{ row.rolls.toLocaleString() }}회</td>
                <td class="action-col">
                  <button
                    type="button"
                    class="apply-ban-btn"
                    @click="applyBanSetToManual(row.bans)"
                  >
                    이 밴 적용
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Optional Collapsible TOP 5 -->
        <div v-if="showTopList && banTopList.length > 0" class="top-list-box">
          <div class="top-list-title">상위 추천 밴 조합 TOP {{ banTopList.length }}</div>
          <div class="top-list-items">
            <div v-for="(item, idx) in banTopList" :key="idx" class="top-list-row">
              <span class="top-rank mono">#{{ idx + 1 }}</span>
              <span class="top-count mono">{{ item.banCount }}개</span>
              <div class="ban-chip-list top-bans">
                <span v-if="item.bans.length === 0" class="muted-text">밴 없음</span>
                <span v-for="b in item.bans" :key="b" class="mini-ban-chip">{{ b }}</span>
              </div>
              <span class="mono top-cost">{{ item.cost.toLocaleString() }} 파편</span>
              <span class="mono top-rolls">{{ item.rolls.toLocaleString() }}회</span>
              <button
                type="button"
                class="apply-ban-btn"
                @click="applyBanSetToManual(item.bans)"
              >
                적용
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 4-2. Optimal Route Summary Card -->
      <section v-if="result" class="card-surface section-stack">
        <div class="result-summary-top">
          <div class="result-metrics">
            <div class="metric-block">
              <span class="metric-label">예상 필요 파편</span>
              <div class="metric-val-row">
                <span
                  class="metric-big mono"
                  :class="shardDiff >= 0 ? 'emerald' : 'rose'"
                >
                  {{ result.cost.toLocaleString() }}
                </span>
                <span
                  class="budget-pill mono"
                  :class="shardDiff >= 0 ? 'budget-ok' : 'budget-short'"
                >
                  {{ shardDiff >= 0 ? `여유 +${shardDiff.toLocaleString()}` : `부족 ${shardDiff.toLocaleString()}` }}
                </span>
              </div>
            </div>

            <div class="metric-divider"></div>

            <div class="metric-block">
              <span class="metric-label">총 리롤 회차</span>
              <span class="metric-med mono">{{ result.rolls.toLocaleString() }}회</span>
            </div>

            <div class="metric-divider"></div>

            <div class="metric-block">
              <span class="metric-label">탐색 기준</span>
              <div class="mode-badges">
                <span class="title-badge">{{ formatSearchModeLabel(result.searchMode) }}</span>
                <span v-if="result.approximate" class="approx-badge">근사 탐색</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Applied Bans -->
        <div class="applied-bans-row">
          <span class="detail-label">적용된 밴 ({{ appliedBansList.length }}개):</span>
          <div class="ban-chip-list">
            <span v-if="appliedBansList.length === 0" class="muted-text">밴 없음</span>
            <span v-for="b in appliedBansList" :key="b" class="mini-ban-chip">{{ b }}</span>
          </div>
          <button
            v-if="isRecommendedDifferentFromManual"
            type="button"
            class="ghost-xs-btn"
            @click="applyBanSetToManual(appliedBansList)"
          >
            추천 밴을 수동 밴에 적용
          </button>
        </div>

        <!-- Final Achieved Options -->
        <div class="final-slots-box">
          <div class="final-slots-title">최종 달성 옵션 (카운터 {{ (result.counter + result.rolls).toLocaleString() }})</div>
          <div class="substat-slots">
            <div
              v-for="(raw, idx) in result.eff.slice(0, unlockedSlots)"
              :key="idx"
              class="substat-pill"
              :class="{ 'is-target-hit': isTargetSatisfiedEffect(raw) }"
            >
              <span class="slot-idx mono">{{ idx + 1 }}</span>
              <template v-if="decodeSlot(raw)">
                <span class="grade-badge" :class="getGradeClass(decodeSlot(raw)!.gradeIndex)">
                  {{ decodeSlot(raw)!.gradeName }}
                </span>
                <span class="substat-opt-name">{{ decodeSlot(raw)!.optionName }}</span>
                <span v-if="decodeSlot(raw)!.valueText" class="substat-opt-val mono">
                  {{ decodeSlot(raw)!.valueText }}
                </span>
              </template>
              <span v-else class="substat-empty">-</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 4-3. First Roll Verification Card -->
      <section v-if="result && firstRollCheck" class="card-surface section-stack">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">
              1회차 시드 검증
              <span class="title-badge">인게임 일치 확인</span>
            </h3>
            <p class="panel-sub">
              위 밴 설정과 초기 잠금 상태로 인게임에서 딱 1회 리롤했을 때 아래 옵션이 동일하게 나오면 시드가 정확히 일치합니다.
            </p>
          </div>
          <span class="lock-state-badge">
            초기 잠금:
            {{
              firstRollCheck.locks.some(Boolean)
                ? firstRollCheck.locks
                    .map((l, i) => (l ? `${i + 1}번` : null))
                    .filter(Boolean)
                    .join('·')
                : '없음'
            }}
          </span>
        </div>

        <div class="substat-slots">
          <div
            v-for="(raw, idx) in firstRollCheck.effects.slice(0, unlockedSlots)"
            :key="idx"
            class="substat-pill"
          >
            <span class="slot-idx mono">{{ idx + 1 }}</span>
            <template v-if="decodeSlot(raw)">
              <span class="grade-badge" :class="getGradeClass(decodeSlot(raw)!.gradeIndex)">
                {{ decodeSlot(raw)!.gradeName }}
              </span>
              <span class="substat-opt-name">{{ decodeSlot(raw)!.optionName }}</span>
              <span v-if="decodeSlot(raw)!.valueText" class="substat-opt-val mono">
                {{ decodeSlot(raw)!.valueText }}
              </span>
            </template>
            <span v-else class="substat-empty">-</span>
            <span v-if="firstRollCheck.locks[idx]" class="lock-icon" title="잠금 유지">🔒</span>
          </div>
        </div>
      </section>

      <!-- 4-4. Step-by-step In-Game Execution Guide -->
      <section v-if="result && guideSteps.length > 0" class="card-surface section-stack">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">단계별 인게임 실행 가이드</h3>
            <p class="panel-sub">
              각 단계의 잠금 슬롯을 맞춘 뒤 지정된 회차까지 리롤하고, 정지 시점 옵션이 일치하는지 확인하세요.
            </p>
          </div>
          <button type="button" class="copy-btn" @click="handleCopyGuide">
            가이드 복사
          </button>
        </div>

        <div class="guide-list">
          <div
            v-for="step in guideSteps"
            :key="step.stepIndex"
            class="guide-step-card"
            :class="{ 'guide-step-final': step.isFinal }"
          >
            <div class="guide-step-head">
              <div class="guide-step-title">
                <span class="step-num-badge mono">{{ step.stepIndex }}단계</span>
                <strong class="step-range mono">
                  {{ step.from.toLocaleString() }} ~ {{ step.to.toLocaleString() }}회
                </strong>
                <span class="step-count mono">({{ step.count.toLocaleString() }}회)</span>
                <span v-if="step.isFinal" class="final-badge">목표 완료</span>
              </div>

              <div class="step-cost mono">
                회당 {{ step.eachCost.toLocaleString() }} · 소계
                <strong>{{ step.segmentCost.toLocaleString() }}</strong> 파편
              </div>
            </div>

            <div class="guide-locks-row">
              <span class="lock-pill">
                🔒 잠금 슬롯:
                <strong>
                  {{ step.lockedSlots.length ? step.lockedSlots.map((s) => `${s}번`).join('·') : '없음' }}
                </strong>
              </span>
              <span v-if="step.newlyLockedSlots.length" class="change-pill change-lock">
                + {{ step.newlyLockedSlots.map((s) => `${s}번`).join('·') }} 잠금
              </span>
              <span v-if="step.newlyUnlockedSlots.length" class="change-pill change-unlock">
                - {{ step.newlyUnlockedSlots.map((s) => `${s}번`).join('·') }} 해제
              </span>
            </div>

            <div class="guide-stop-effects">
              <span class="stop-label">정지 시점 옵션:</span>
              <div class="stop-chips">
                <span
                  v-for="(raw, i) in step.stopEffects"
                  :key="i"
                  class="stop-chip"
                  :class="{ 'is-target-hit': isTargetSatisfiedEffect(raw) }"
                >
                  <span class="mono stop-idx">{{ i + 1 }}.</span>
                  <template v-if="decodeSlot(raw)">
                    <span class="grade-badge sm" :class="getGradeClass(decodeSlot(raw)!.gradeIndex)">
                      {{ decodeSlot(raw)!.gradeName }}
                    </span>
                    <span>{{ decodeSlot(raw)!.optionName }}</span>
                    <span v-if="decodeSlot(raw)!.valueText" class="mono stop-val">
                      {{ decodeSlot(raw)!.valueText }}
                    </span>
                  </template>
                  <span v-else>-</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.reroll-root {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.section-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.empty-notice {
  text-align: center;
  padding: 40px 20px;
}

.empty-notice-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #ffffff;
}

.empty-notice-desc {
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

/* Top header & summary chips */
.top-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-subtle);
}

@media (min-width: 900px) {
  .top-header {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }
}

.section-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #ffffff;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.title-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 7px;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #a5b4fc;
}

.approx-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 7px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fcd34d;
}

.section-sub {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.summary-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.stat-chip {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 12px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.stat-chip-label {
  font-size: 10px;
  color: var(--text-muted);
}

.stat-chip-val {
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
}

.emerald { color: var(--emerald); }
.sky { color: var(--sky); }
.rose { color: var(--rose); }
.accent { color: #a5b4fc; }
.text-light { color: #e2e8f0; }

/* Slot filter pills */
.slot-filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 9px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.filter-pill:hover {
  color: #ffffff;
  border-color: var(--border-strong);
}

.filter-pill.active {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(129, 140, 248, 0.55);
  color: #ffffff;
}

.pill-count {
  font-size: 11px;
  color: var(--text-muted);
}

.filter-pill.active .pill-count {
  color: #c7d2fe;
}

/* Owned modules grid */
.module-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 8px;
  max-height: 215px;
  overflow-y: auto;
  padding-right: 4px;
}

.module-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 11px;
  border-radius: 11px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
}

.module-card:hover {
  border-color: var(--border-strong);
  background: rgba(19, 28, 51, 0.72);
}

.module-card.active {
  background: rgba(79, 70, 229, 0.18);
  border-color: rgba(129, 140, 248, 0.7);
  box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.25);
}

.module-card-top {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.role-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
}

.role-equipped {
  background: rgba(16, 185, 129, 0.18);
  color: #6ee7b7;
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.role-assist {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.35);
}

.role-inventory {
  background: rgba(100, 116, 139, 0.2);
  color: #cbd5e1;
  border: 1px solid rgba(100, 116, 139, 0.3);
}

.module-rarity {
  margin-left: auto;
  font-size: 10px;
  font-weight: 600;
  color: var(--text-secondary);
}

.module-name {
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.module-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-secondary);
}

.meta-dot {
  color: #475569;
}

/* Current Substats Box */
.current-substats-box {
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.substats-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.substats-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.substats-mod-name {
  font-size: 13px;
  color: #ffffff;
}

.substats-mod-meta {
  font-size: 11px;
  color: var(--text-secondary);
}

.substat-slots {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.substat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 8px;
  background: rgba(19, 28, 51, 0.78);
  border: 1px solid var(--border-subtle);
  font-size: 12px;
}

.substat-pill.is-target-hit {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.45);
}

.slot-idx {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
}

.substat-opt-name {
  color: #e2e8f0;
  font-weight: 500;
}

.substat-opt-val {
  color: #94a3b8;
  font-size: 11px;
}

.substat-empty {
  color: var(--text-muted);
  font-size: 11px;
}

.lock-icon {
  font-size: 11px;
}

/* Grade badges */
.grade-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid transparent;
}

.grade-badge.sm {
  padding: 0 5px;
  font-size: 10px;
}

.grade-normal {
  background: rgba(100, 116, 139, 0.22);
  color: #cbd5e1;
  border-color: rgba(148, 163, 184, 0.35);
}

.grade-rare {
  background: rgba(14, 165, 233, 0.18);
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.35);
}

.grade-epic {
  background: rgba(168, 85, 247, 0.18);
  color: #d8b4fe;
  border-color: rgba(192, 132, 252, 0.38);
}

.grade-legend {
  background: rgba(245, 158, 11, 0.18);
  color: #fcd34d;
  border-color: rgba(251, 191, 36, 0.4);
}

.grade-mythic {
  background: rgba(244, 63, 94, 0.18);
  color: #fda4af;
  border-color: rgba(251, 113, 133, 0.4);
}

.grade-ancestral {
  background: rgba(16, 185, 129, 0.2);
  color: #6ee7b7;
  border-color: rgba(52, 211, 153, 0.45);
}

.hidden-substats-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-subtle);
  font-size: 11px;
}

.hidden-label {
  color: #fbbf24;
  font-weight: 600;
}

.hidden-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.28);
  color: #fde68a;
}

/* Config Grid */
.config-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}

@media (min-width: 1024px) {
  .config-grid {
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.panel-title {
  margin: 0;
  font-size: 0.94rem;
  font-weight: 700;
  color: #ffffff;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.panel-sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.count-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 7px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  color: #cbd5e1;
}

/* Targets */
.target-add-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.field-select,
.field-input {
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  color: #ffffff;
  font-size: 12px;
  outline: none;
}

.field-select:focus,
.field-input:focus {
  border-color: var(--accent);
}

.target-select {
  flex: 1 1 170px;
  min-width: 0;
}

.grade-select {
  width: 112px;
}

.inline-grade-select {
  height: 30px;
  font-size: 11px;
  padding: 0 8px;
}

.primary-sm-btn {
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: 9px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
}

.primary-sm-btn:hover:not(:disabled) {
  background: #6366f1;
}

.primary-sm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.empty-inline {
  padding: 18px 14px;
  text-align: center;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px dashed var(--border-subtle);
  font-size: 12px;
  color: var(--text-muted);
}

.target-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.target-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.target-order {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: rgba(99, 102, 241, 0.18);
  color: #a5b4fc;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.target-name {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: #f1f5f9;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-remove-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: transparent;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.icon-remove-btn:hover {
  background: rgba(244, 63, 94, 0.16);
  border-color: rgba(244, 63, 94, 0.4);
  color: #fda4af;
}

.warn-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(120, 53, 15, 0.25);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fde68a;
  font-size: 12px;
  line-height: 1.5;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* Ban level & compare controls */
.ban-level-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.step-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--bg-inner);
  color: #e2e8f0;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.step-btn:hover:not(:disabled) {
  background: var(--bg-elevated);
}

.step-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.ban-level-val {
  min-width: 34px;
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
}

.ghost-xs-btn {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: rgba(30, 41, 59, 0.65);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.ghost-xs-btn:hover:not(:disabled) {
  background: rgba(51, 65, 85, 0.85);
  color: #ffffff;
}

.ghost-xs-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ghost-sm-btn {
  height: 36px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: rgba(30, 41, 59, 0.7);
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ghost-sm-btn:hover {
  background: rgba(51, 65, 85, 0.85);
  color: #ffffff;
}

.compare-bans-box {
  padding: 11px 12px;
  border-radius: 11px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
}

.toggle-row.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.toggle-label {
  font-size: 12px;
  font-weight: 600;
  color: #f1f5f9;
}

.helper-text {
  margin: 0;
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 1.45;
}

.ban-count-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 4px;
}

.count-chip {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: rgba(19, 28, 51, 0.65);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.count-chip:hover {
  color: #ffffff;
}

.count-chip.active {
  background: rgba(99, 102, 241, 0.24);
  border-color: rgba(129, 140, 248, 0.65);
  color: #e0e7ff;
}

/* Manual bans */
.manual-ban-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.manual-ban-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.manual-ban-title {
  font-size: 12px;
  font-weight: 700;
  color: #e2e8f0;
}

.muted-inline {
  color: var(--text-secondary);
  font-weight: 500;
}

.manual-ban-actions {
  display: flex;
  gap: 6px;
}

.ban-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-height: 165px;
  overflow-y: auto;
  padding-right: 2px;
}

.ban-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.12s ease;
}

.ban-pill:hover:not(:disabled) {
  color: #ffffff;
  border-color: var(--border-strong);
}

.ban-pill.selected {
  background: rgba(244, 63, 94, 0.18);
  border-color: rgba(251, 113, 133, 0.5);
  color: #fda4af;
  font-weight: 600;
}

.ban-pill.is-target {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(16, 185, 129, 0.3);
  color: #6ee7b7;
}

.ban-pill.is-hidden {
  background: rgba(245, 158, 11, 0.1);
  border-color: rgba(245, 158, 11, 0.25);
  color: #fcd34d;
}

.ban-pill:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.pill-tag {
  font-size: 9px;
  font-weight: 700;
  opacity: 0.85;
}

/* Search Controls */
.search-controls-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.mode-toggle {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
}

.mode-toggle-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.mode-toggle-btn:hover:not(:disabled) {
  color: #ffffff;
}

.mode-toggle-btn.active {
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.8);
}

.mode-toggle-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.rolls-select {
  width: 130px;
  font-weight: 600;
}

.control-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.cta-btn {
  height: 38px;
  padding: 0 18px;
  border: none;
  border-radius: 10px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 6px 18px -6px rgba(79, 70, 229, 0.85);
  transition: background 0.15s ease;
}

.cta-btn:hover:not(:disabled) {
  background: #6366f1;
}

.cta-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
}

.stop-btn {
  height: 38px;
  padding: 0 18px;
  border: 1px solid rgba(244, 63, 94, 0.5);
  border-radius: 10px;
  background: rgba(244, 63, 94, 0.2);
  color: #fda4af;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.stop-btn:hover {
  background: rgba(244, 63, 94, 0.3);
}

.advanced-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.skip-input {
  width: 110px;
  height: 30px;
}

.error-box {
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(159, 18, 57, 0.24);
  border: 1px solid rgba(244, 63, 94, 0.4);
  color: #fecdd3;
  font-size: 12px;
}

.status-box {
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(19, 28, 51, 0.78);
  border: 1px solid rgba(99, 102, 241, 0.3);
  color: #c7d2fe;
  font-size: 12px;
}

/* Progress Panel */
.progress-panel {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid rgba(99, 102, 241, 0.35);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.progress-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.progress-phase {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #ffffff;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: #818cf8;
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.phase-extra {
  color: var(--text-secondary);
  font-size: 11px;
}

.progress-stats {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #cbd5e1;
}

.progress-bar-track {
  height: 6px;
  border-radius: 9999px;
  background: rgba(30, 41, 59, 0.85);
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #4f46e5, #818cf8);
  transition: width 0.15s ease;
}

.progress-details {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
}

.progress-detail-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.detail-label {
  color: var(--text-muted);
  font-weight: 600;
}

.detail-val {
  color: #cbd5e1;
}

/* Comparison Table */
.table-wrap {
  overflow-x: auto;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
}

.compare-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.compare-table th {
  text-align: left;
  padding: 10px 12px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}

.compare-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-subtle);
  vertical-align: middle;
}

.compare-table tbody tr:last-child td {
  border-bottom: none;
}

.compare-table tbody tr.best-row {
  background: rgba(16, 185, 129, 0.08);
}

.num-col {
  text-align: right !important;
  white-space: nowrap;
}

.action-col {
  text-align: right !important;
  white-space: nowrap;
}

.ban-count-cell {
  white-space: nowrap;
  font-weight: 700;
  color: #ffffff;
}

.best-badge {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.22);
  border: 1px solid rgba(52, 211, 153, 0.45);
  color: #6ee7b7;
  font-size: 10px;
  font-weight: 700;
}

.ban-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.mini-ban-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(244, 63, 94, 0.14);
  border: 1px solid rgba(244, 63, 94, 0.3);
  color: #fda4af;
  font-size: 11px;
  font-weight: 600;
}

.muted-text {
  color: var(--text-muted);
  font-size: 11px;
}

.cost-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cost-diff {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 5px;
}

.diff-save {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}

.diff-more {
  background: rgba(244, 63, 94, 0.14);
  color: #fda4af;
}

.apply-ban-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid rgba(99, 102, 241, 0.4);
  background: rgba(99, 102, 241, 0.16);
  color: #c7d2fe;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.apply-ban-btn:hover {
  background: rgba(99, 102, 241, 0.3);
  color: #ffffff;
}

/* Top 5 list */
.top-list-box {
  padding: 12px;
  border-radius: 11px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.top-list-title {
  font-size: 12px;
  font-weight: 700;
  color: #e2e8f0;
}

.top-list-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.top-list-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(19, 28, 51, 0.55);
  font-size: 12px;
}

.top-rank {
  font-weight: 700;
  color: #a5b4fc;
  width: 24px;
}

.top-count {
  color: var(--text-secondary);
  font-size: 11px;
}

.top-bans {
  flex: 1;
}

.top-cost {
  font-weight: 700;
  color: #ffffff;
}

.top-rolls {
  color: var(--text-secondary);
  font-size: 11px;
}

/* Result Summary Card */
.result-summary-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.result-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.metric-block {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.metric-label {
  font-size: 11px;
  color: var(--text-muted);
}

.metric-val-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.metric-big {
  font-size: 1.35rem;
  font-weight: 800;
}

.metric-med {
  font-size: 1.05rem;
  font-weight: 700;
  color: #ffffff;
}

.metric-divider {
  width: 1px;
  height: 30px;
  background: var(--border-subtle);
}

.budget-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
}

.budget-ok {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.35);
  color: #6ee7b7;
}

.budget-short {
  background: rgba(244, 63, 94, 0.16);
  border: 1px solid rgba(251, 113, 133, 0.35);
  color: #fda4af;
}

.mode-badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.applied-bans-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  font-size: 12px;
}

.final-slots-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.final-slots-title {
  font-size: 12px;
  font-weight: 700;
  color: #cbd5e1;
}

/* First Roll Check */
.lock-state-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 4px 9px;
  border-radius: 7px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  color: #cbd5e1;
}

/* Guide Steps */
.copy-btn {
  padding: 6px 12px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid var(--border-strong);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.copy-btn:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.guide-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.guide-step-card {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.guide-step-final {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(6, 78, 59, 0.14);
}

.guide-step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.guide-step-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.step-num-badge {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(99, 102, 241, 0.2);
  color: #c7d2fe;
  font-size: 11px;
  font-weight: 700;
}

.step-range {
  font-size: 13px;
  color: #ffffff;
}

.step-count {
  font-size: 11px;
  color: var(--text-secondary);
}

.final-badge {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.22);
  border: 1px solid rgba(52, 211, 153, 0.45);
  color: #6ee7b7;
  font-size: 10px;
  font-weight: 700;
}

.step-cost {
  font-size: 12px;
  color: #cbd5e1;
}

.guide-locks-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}

.lock-pill {
  padding: 3px 8px;
  border-radius: 6px;
  background: rgba(19, 28, 51, 0.85);
  border: 1px solid var(--border-subtle);
  color: #cbd5e1;
}

.change-pill {
  padding: 2px 7px;
  border-radius: 6px;
  font-weight: 700;
}

.change-lock {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.35);
  color: #6ee7b7;
}

.change-unlock {
  background: rgba(244, 63, 94, 0.14);
  border: 1px solid rgba(251, 113, 133, 0.35);
  color: #fda4af;
}

.guide-stop-effects {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.stop-label {
  font-size: 11px;
  color: var(--text-muted);
}

.stop-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.stop-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 7px;
  background: rgba(19, 28, 51, 0.72);
  border: 1px solid var(--border-subtle);
  font-size: 11px;
  color: #e2e8f0;
}

.stop-chip.is-target-hit {
  background: rgba(16, 185, 129, 0.16);
  border-color: rgba(52, 211, 153, 0.45);
}

.stop-idx {
  color: var(--text-muted);
  font-size: 10px;
}

.stop-val {
  color: var(--text-secondary);
  font-size: 10px;
}
</style>
