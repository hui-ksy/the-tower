<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BotId, ParsedSaveInfo } from '@/types/module'
import {
  GCOMP_REDUCTIONS,
  MVN_DELTAS,
  UNIQUE_GRADE_LABELS,
  buildTimelineRows,
  computeBotRows,
  computeGCompMeanFactor,
  computeSyncOverlap,
  computeUwRows,
  createInitialBotAdjustments,
  createInitialSimParams,
  createInitialUwAdjustments,
  detectModuleStatus,
  formatSec,
  getCoreSubstatOptions,
  getGeneratorPkgSubstatOptions,
  type BotAdjustment,
  type SyncOverlapResult,
  type UniqueGradeIndex,
  type UwAdjustment,
  type UwSimulationParams,
} from '@/utils/uwTimeline'

const props = defineProps<{
  saveInfo: ParsedSaveInfo
}>()

const detected = computed(() => detectModuleStatus(props.saveInfo))

const params = ref<UwSimulationParams>(createInitialSimParams(props.saveInfo))
const uwAdjustments = ref<Record<number, UwAdjustment>>(createInitialUwAdjustments(props.saveInfo))
const botAdjustments = ref<Record<BotId, BotAdjustment>>(createInitialBotAdjustments(props.saveInfo))
const genPkgSubstatOverride = ref<number | null>(null)
const assistGenPkgSubstatOverride = ref<number | null>(null)
const pkgLabLvOverride = ref<number | null>(null)
const genPkgSubstatOptions = getGeneratorPkgSubstatOptions()

const effectivePkgLabLv = computed(() =>
  pkgLabLvOverride.value !== null ? pkgLabLvOverride.value : detected.value.labPkgLv,
)

function recomputePkgChance(): void {
  const labPct = effectivePkgLabLv.value * 0.4
  const mainPkg =
    genPkgSubstatOverride.value !== null
      ? genPkgSubstatOverride.value
      : detected.value.mainGenPkgSubstatPct
  const assistRawPkg =
    assistGenPkgSubstatOverride.value !== null
      ? assistGenPkgSubstatOverride.value
      : detected.value.assistGenPkgRawPct
  const genEff = Math.max(0, Math.min(1, Number(params.value.genAssistEffPct ?? 0) / 100))
  const assistPkg = params.value.includeAssistSubstats ? assistRawPkg * genEff : 0
  params.value.pkgChancePct = Number(
    Math.min(100, 30 + detected.value.cardPkgPct + labPct + mainPkg + assistPkg).toFixed(1),
  )
}

function resetToSave(): void {
  params.value = createInitialSimParams(props.saveInfo)
  uwAdjustments.value = createInitialUwAdjustments(props.saveInfo)
  botAdjustments.value = createInitialBotAdjustments(props.saveInfo)
  genPkgSubstatOverride.value = null
  assistGenPkgSubstatOverride.value = null
  pkgLabLvOverride.value = null
}

function setPkgLabLv(nextLv: number): void {
  const clamped = Math.max(0, Math.min(20, Math.floor(nextLv)))
  pkgLabLvOverride.value = clamped === detected.value.labPkgLv ? null : clamped
  recomputePkgChance()
}

function adjustPkgLabLv(delta: number): void {
  setPkgLabLv(effectivePkgLabLv.value + delta)
}

function selectInputText(event: FocusEvent): void {
  ;(event.target as HTMLInputElement | null)?.select()
}

function onLabLevelInput(event: Event, maxLv: number, apply: (lv: number) => void): void {
  const raw = (event.target as HTMLInputElement).value.trim()
  if (raw === '') return
  const parsed = Number(raw)
  if (!Number.isFinite(parsed)) return
  apply(Math.max(0, Math.min(maxLv, Math.floor(parsed))))
}

function onLabLevelCommit(
  event: Event,
  currentLv: number,
  maxLv: number,
  apply: (lv: number) => void,
): void {
  const el = event.target as HTMLInputElement
  const raw = el.value.trim()
  const parsed = raw === '' ? Number.NaN : Number(raw)
  if (!Number.isFinite(parsed)) {
    el.value = String(currentLv)
    return
  }
  const clamped = Math.max(0, Math.min(maxLv, Math.floor(parsed)))
  apply(clamped)
  el.value = String(clamped)
}

function onGenPkgSubstatChange(event: Event): void {
  const raw = (event.target as HTMLSelectElement).value
  genPkgSubstatOverride.value = raw === 'save' ? null : Number(raw)
  recomputePkgChance()
}

function onAssistGenPkgSubstatChange(event: Event): void {
  const raw = (event.target as HTMLSelectElement).value
  assistGenPkgSubstatOverride.value = raw === 'save' ? null : Number(raw)
  recomputePkgChance()
}

function onUwModSubstatChange(
  uwId: number,
  kind: 'dur' | 'cd' | 'assistDur' | 'assistCd',
  event: Event,
): void {
  const cur = uwAdjustments.value[uwId]
  if (!cur) return
  const raw = (event.target as HTMLSelectElement).value
  const nextVal = raw === 'save' ? null : Number(raw)
  if (kind === 'dur') cur.modDurOverride = nextVal
  else if (kind === 'cd') cur.modCdOverride = nextVal
  else if (kind === 'assistDur') cur.assistModDurOverride = nextVal
  else cur.assistModCdOverride = nextVal
}

watch(
  () => props.saveInfo,
  () => {
    resetToSave()
  },
)

// Recompute package chance whenever assist toggle or generator assist efficiency changes
watch(
  () => [params.value.includeAssistSubstats, params.value.genAssistEffPct] as const,
  () => {
    recomputePkgChance()
  },
)

const uwRows = computed(() => computeUwRows(props.saveInfo, params.value, uwAdjustments.value))
const permaUwRows = computed(() => uwRows.value.filter((u) => u.meta.isPermaTracked))
const extraTimelineUwRows = computed(() => uwRows.value.filter((u) => !u.meta.isPermaTracked))
const botRows = computed(() => computeBotRows(props.saveInfo, botAdjustments.value))

const currentStones = computed(() => Math.max(0, Math.floor(Number(props.saveInfo.progress?.stones ?? 0))))
const totalStoneDelta = computed(() =>
  uwRows.value.reduce((sum, u) => sum + u.totalStoneDelta, 0),
)
const remainingStones = computed(() => currentStones.value - totalStoneDelta.value)

const gcompMeanFactor = computed(() =>
  params.value.gcompEnabled
    ? computeGCompMeanFactor(params.value.gcompGrade, params.value.pkgChancePct, params.value.waveSec)
    : 1,
)

const timeline = computed(() =>
  buildTimelineRows(uwRows.value, botRows.value, params.value.hideNonCoinUws),
)

// Sync overlap chips
const syncGtBh = computed<SyncOverlapResult>(() => {
  const gt = uwRows.value.find((u) => u.meta.id === 5)
  const bh = uwRows.value.find((u) => u.meta.id === 7)
  if (!gt?.enabled || !bh?.enabled) {
    return { available: false, cycleOverlapPct: 0, gtOverlapPct: 0, cycleSec: 0 }
  }
  return computeSyncOverlap([
    { duration: gt.effectiveDuration, cooldown: gt.effectiveCooldown },
    { duration: bh.effectiveDuration, cooldown: bh.effectiveCooldown },
  ])
})

const syncGtBhDw = computed<SyncOverlapResult>(() => {
  const gt = uwRows.value.find((u) => u.meta.id === 5)
  const bh = uwRows.value.find((u) => u.meta.id === 7)
  const dw = uwRows.value.find((u) => u.meta.id === 2)
  if (!gt?.enabled || !bh?.enabled || !dw?.enabled) {
    return { available: false, cycleOverlapPct: 0, gtOverlapPct: 0, cycleSec: 0 }
  }
  return computeSyncOverlap([
    { duration: gt.effectiveDuration, cooldown: gt.effectiveCooldown },
    { duration: bh.effectiveDuration, cooldown: bh.effectiveCooldown },
    { duration: dw.effectiveDuration, cooldown: dw.effectiveCooldown },
  ])
})

const syncGtBhGb = computed<SyncOverlapResult>(() => {
  if (params.value.gcompEnabled) {
    return {
      available: false,
      asyncReason: '은압 사용중 (비동기)',
      cycleOverlapPct: 0,
      gtOverlapPct: 0,
      cycleSec: 0,
    }
  }
  const gt = uwRows.value.find((u) => u.meta.id === 5)
  const bh = uwRows.value.find((u) => u.meta.id === 7)
  const gb = botRows.value.find((b) => b.meta.id === 'golden')
  if (!gt?.enabled || !bh?.enabled || !gb?.enabled) {
    return { available: false, cycleOverlapPct: 0, gtOverlapPct: 0, cycleSec: 0 }
  }
  return computeSyncOverlap([
    { duration: gt.effectiveDuration, cooldown: gt.effectiveCooldown },
    { duration: bh.effectiveDuration, cooldown: bh.effectiveCooldown },
    { duration: gb.effectiveDuration, cooldown: gb.effectiveCooldown },
  ])
})

function adjustUwDurLv(uwId: number, delta: number): void {
  const cur = uwAdjustments.value[uwId]
  const row = uwRows.value.find((u) => u.meta.id === uwId)
  if (!cur || !row) return
  const nextLv = Math.max(0, Math.min(row.maxDurLv, row.durLv + delta))
  cur.durLvDelta = nextLv - row.baseDurLv
}

function adjustUwCdLv(uwId: number, delta: number): void {
  const cur = uwAdjustments.value[uwId]
  const row = uwRows.value.find((u) => u.meta.id === uwId)
  if (!cur || !row) return
  const nextLv = Math.max(0, Math.min(row.maxCdLv, row.cdLv + delta))
  cur.cdLvDelta = nextLv - row.baseCdLv
}

function setUwLabDur(uwId: number, nextLv: number): void {
  const cur = uwAdjustments.value[uwId]
  const row = uwRows.value.find((u) => u.meta.id === uwId)
  if (!cur || !row || row.maxLabDurLv <= 0) return
  const clamped = Math.max(0, Math.min(row.maxLabDurLv, Math.floor(nextLv)))
  cur.labDurDelta = clamped - row.baseLabDurLv
}

function adjustUwLabDur(uwId: number, delta: number): void {
  const row = uwRows.value.find((u) => u.meta.id === uwId)
  if (!row) return
  setUwLabDur(uwId, row.labDurLv + delta)
}

function toggleUwEnabled(uwId: number): void {
  const cur = uwAdjustments.value[uwId]
  if (!cur) return
  cur.enabled = !cur.enabled
}

function adjustBotDurLv(botId: BotId, delta: number): void {
  const cur = botAdjustments.value[botId]
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!cur || !row || row.maxDurLv <= 0) return
  const nextLv = Math.max(0, Math.min(row.maxDurLv, row.durLv + delta))
  cur.durLvDelta = nextLv - row.baseDurLv
}

function adjustBotCdLv(botId: BotId, delta: number): void {
  const cur = botAdjustments.value[botId]
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!cur || !row) return
  const nextLv = Math.max(0, Math.min(row.maxCdLv, row.cdLv + delta))
  cur.cdLvDelta = nextLv - row.baseCdLv
}

function setBotLabDur(botId: BotId, nextLv: number): void {
  const cur = botAdjustments.value[botId]
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!cur || !row || row.maxLabDurLv <= 0) return
  const clamped = Math.max(0, Math.min(row.maxLabDurLv, Math.floor(nextLv)))
  cur.labDurDelta = clamped - row.baseLabDurLv
}

function adjustBotLabDur(botId: BotId, delta: number): void {
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!row) return
  setBotLabDur(botId, row.labDurLv + delta)
}

function setBotLabCd(botId: BotId, nextLv: number): void {
  const cur = botAdjustments.value[botId]
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!cur || !row) return
  const clamped = Math.max(0, Math.min(row.maxLabCdLv, Math.floor(nextLv)))
  cur.labCdDelta = clamped - row.baseLabCdLv
}

function adjustBotLabCd(botId: BotId, delta: number): void {
  const row = botRows.value.find((b) => b.meta.id === botId)
  if (!row) return
  setBotLabCd(botId, row.labCdLv + delta)
}

function toggleBotEnabled(botId: BotId): void {
  const cur = botAdjustments.value[botId]
  if (!cur) return
  cur.enabled = !cur.enabled
}

function formatSignedDelta(val: number, unit = 's'): string {
  if (val === 0) return ''
  const sign = val > 0 ? '+' : ''
  return `${sign}${val}${unit}`
}

function mvnGradeOptionLabel(idx: UniqueGradeIndex): string {
  const d = MVN_DELTAS[idx]
  const sign = d > 0 ? '+' : ''
  return `${UNIQUE_GRADE_LABELS[idx]} (${sign}${d}s)`
}

function gcompGradeOptionLabel(idx: UniqueGradeIndex): string {
  return `${UNIQUE_GRADE_LABELS[idx]} (-${GCOMP_REDUCTIONS[idx]}s)`
}

function roleLabel(role: 'equipped' | 'assist' | null): string {
  if (role === 'equipped') return '장착 감지'
  if (role === 'assist') return '어시스트 감지'
  return ''
}

const GRADE_INDICES: readonly UniqueGradeIndex[] = [0, 1, 2, 3]
</script>

<template>
  <div class="uw-tl-wrapper">
    <!-- Control Bar -->
    <section class="card-surface control-card">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">궁극무기 무한 가동(Perma) · 모듈 · 봇 통합 타임라인</h2>
          <p class="panel-sub">
            멀티버스 넥서스(멀넥) · 은하 압축기(은압) · 특전 · 봇 주기를 가상 시뮬레이션하여 무한 가동 조건과 중첩 구간을 계산합니다.
          </p>
        </div>
        <button type="button" class="reset-btn" @click="resetToSave">
          세이브 기준 초기화
        </button>
      </div>

      <!-- Row 1: Single-line Basic Options + Stones -->
      <div class="basic-options-bar">
        <div class="basic-options-left">
          <label class="switch-chip compact" :class="{ active: params.perkEnabled }">
            <input v-model="params.perkEnabled" type="checkbox" />
            <span>특전(Perk)</span>
            <span class="chip-hint">BH +12s · CF +5s · DW +1</span>
          </label>

          <label class="switch-chip compact" :class="{ active: params.includeAssistSubstats }">
            <input v-model="params.includeAssistSubstats" type="checkbox" />
            <span>어시스트 부옵션</span>
          </label>

          <div v-if="params.includeAssistSubstats" class="assist-eff-inputs mono">
            <label class="eff-field">
              <span>코어</span>
              <input
                v-model.number="params.coreAssistEffPct"
                type="number"
                min="0"
                max="100"
                step="1"
                class="eff-input"
              />
              <span>%</span>
            </label>
            <label class="eff-field">
              <span>제너</span>
              <input
                v-model.number="params.genAssistEffPct"
                type="number"
                min="0"
                max="100"
                step="1"
                class="eff-input"
              />
              <span>%</span>
            </label>
          </div>
        </div>

        <div class="stone-summary-bar mono">
          <span class="stone-chip">
            보유 스톤 <strong class="text-emerald">◬ {{ currentStones.toLocaleString() }}</strong>
          </span>
          <span v-if="totalStoneDelta !== 0" class="stone-chip" :class="remainingStones < 0 ? 'stone-chip-short' : 'stone-chip-ok'">
            변경 {{ totalStoneDelta > 0 ? '+' : '' }}{{ totalStoneDelta.toLocaleString() }}
            <span class="stone-sep">·</span>
            {{ remainingStones >= 0 ? `잔여 ${remainingStones.toLocaleString()}` : `부족 ${Math.abs(remainingStones).toLocaleString()}` }}
          </span>
        </div>
      </div>

      <!-- Row 2: MVN (50%) + GComp (50%) -->
      <div class="ctrl-modules-grid">
        <!-- Multiverse Nexus -->
        <div class="ctrl-box">
          <div class="ctrl-box-head">
            <span class="ctrl-box-title">멀티버스 넥서스 (멀넥 · 코어)</span>
            <span v-if="detected.mvnRole" class="detected-pill">{{ roleLabel(detected.mvnRole) }}</span>
          </div>
          <div class="mod-ctrl-row">
            <label class="switch-chip compact" :class="{ active: params.mvnEnabled }">
              <input v-model="params.mvnEnabled" type="checkbox" />
              <span>{{ params.mvnEnabled ? 'ON' : 'OFF' }}</span>
            </label>
            <div class="grade-seg" role="group" aria-label="멀넥 등급">
              <button
                v-for="g in GRADE_INDICES"
                :key="g"
                type="button"
                class="seg-btn"
                :class="{ active: params.mvnGrade === g }"
                :disabled="!params.mvnEnabled"
                @click="params.mvnGrade = g"
              >
                {{ mvnGradeOptionLabel(g) }}
              </button>
            </div>
          </div>
          <p class="mod-helper">
            활성화된 GT · BH · DW의 쿨다운 평균에 등급별 보정({{ mvnGradeOptionLabel(params.mvnGrade) }})을 더해 동기화합니다.
          </p>
        </div>

        <!-- Galaxy Compressor -->
        <div class="ctrl-box">
          <div class="ctrl-box-head">
            <span class="ctrl-box-title">은하 압축기 (은압 · 제너레이터)</span>
            <div class="head-badges">
              <span v-if="detected.gcompRole" class="detected-pill">{{ roleLabel(detected.gcompRole) }}</span>
              <span v-if="params.gcompEnabled" class="factor-pill mono">
                쿨 계수 ×{{ gcompMeanFactor.toFixed(3) }}
              </span>
            </div>
          </div>

          <div class="gcomp-body">
            <div class="mod-ctrl-row">
              <label class="switch-chip compact" :class="{ active: params.gcompEnabled }">
                <input v-model="params.gcompEnabled" type="checkbox" />
                <span>{{ params.gcompEnabled ? 'ON' : 'OFF' }}</span>
              </label>
              <div class="grade-seg" role="group" aria-label="은압 등급">
                <button
                  v-for="g in GRADE_INDICES"
                  :key="g"
                  type="button"
                  class="seg-btn"
                  :class="{ active: params.gcompGrade === g }"
                  :disabled="!params.gcompEnabled"
                  @click="params.gcompGrade = g"
                >
                  {{ gcompGradeOptionLabel(g) }}
                </button>
              </div>
            </div>

            <div class="gcomp-sliders" :class="{ dimmed: !params.gcompEnabled }">
              <label class="num-field">
                <span class="num-label">패키지 확률 (%)</span>
                <div class="num-input-wrap">
                  <input
                    v-model.number="params.pkgChancePct"
                    type="range"
                    min="0"
                    max="100"
                    step="0.5"
                    :disabled="!params.gcompEnabled"
                  />
                  <input
                    v-model.number="params.pkgChancePct"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    class="num-box mono"
                    :disabled="!params.gcompEnabled"
                  />
                </div>
              </label>

              <label class="num-field">
                <span class="num-label">웨이브 시간 (초)</span>
                <div class="num-input-wrap">
                  <input
                    v-model.number="params.waveSec"
                    type="range"
                    min="20"
                    max="40"
                    step="0.1"
                    :disabled="!params.gcompEnabled"
                  />
                  <input
                    v-model.number="params.waveSec"
                    type="number"
                    min="10"
                    max="60"
                    step="0.1"
                    class="num-box mono"
                    :disabled="!params.gcompEnabled"
                  />
                </div>
              </label>

              <label class="switch-chip compact" :class="{ active: params.bossPackage && params.gcompEnabled }">
                <input
                  v-model="params.bossPackage"
                  type="checkbox"
                  :disabled="!params.gcompEnabled"
                />
                <span>보스 후 패키지</span>
              </label>

              <label class="substat-select-field">
                <span class="num-label">패키지 부옵션</span>
                <select
                  class="substat-select mono"
                  :value="genPkgSubstatOverride === null ? 'save' : String(genPkgSubstatOverride)"
                  :disabled="!params.gcompEnabled"
                  @change="onGenPkgSubstatChange"
                >
                  <option value="save">세이브 (+{{ detected.mainGenPkgSubstatPct }}%)</option>
                  <option
                    v-for="opt in genPkgSubstatOptions"
                    :key="opt.gradeIdx"
                    :value="String(opt.value)"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>

              <label v-if="params.includeAssistSubstats" class="substat-select-field">
                <span class="num-label">어시 패키지</span>
                <select
                  class="substat-select mono"
                  :value="assistGenPkgSubstatOverride === null ? 'save' : String(assistGenPkgSubstatOverride)"
                  :disabled="!params.gcompEnabled"
                  @change="onAssistGenPkgSubstatChange"
                >
                  <option value="save">세이브 (+{{ detected.assistGenPkgRawPct }}%)</option>
                  <option
                    v-for="opt in genPkgSubstatOptions"
                    :key="opt.gradeIdx"
                    :value="String(opt.value)"
                  >
                    {{ opt.label }}
                  </option>
                </select>
              </label>

              <div class="pkg-lab-ctrl">
                <span class="num-label">패키지 연구</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="!params.gcompEnabled || effectivePkgLabLv <= 0"
                  @click="adjustPkgLabLv(-1)"
                >
                  -
                </button>
                <span class="lab-input-wrap">
                  <input
                    type="number"
                    min="0"
                    max="20"
                    step="1"
                    class="lab-lv-input lab-lv-input-xs mono"
                    :class="{ 'is-max': effectivePkgLabLv >= 20 }"
                    :value="effectivePkgLabLv"
                    :disabled="!params.gcompEnabled"
                    aria-label="패키지 연구 레벨"
                    @focus="selectInputText"
                    @input="onLabLevelInput($event, 20, setPkgLabLv)"
                    @change="onLabLevelCommit($event, effectivePkgLabLv, 20, setPkgLabLv)"
                    @blur="onLabLevelCommit($event, effectivePkgLabLv, 20, setPkgLabLv)"
                    @keydown.enter="($event.target as HTMLInputElement).blur()"
                  />
                  <button
                    type="button"
                    class="lab-max-btn mono"
                    :disabled="!params.gcompEnabled || effectivePkgLabLv >= 20"
                    title="클릭 시 MAX(20) 적용"
                    @click="setPkgLabLv(20)"
                  >
                    /20
                  </button>
                </span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="!params.gcompEnabled || effectivePkgLabLv >= 20"
                  @click="adjustPkgLabLv(1)"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 1: Perma Calculator -->
    <section class="card-surface section-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">1. 무한 가동(Perma) 계산기</h3>
          <p class="section-sub">
            각 UW의 지속시간/쿨다운을 <span class="mono">-/+</span>로 가상 조절해 무한 가동까지 필요한 스펙을 확인하세요. (세이브 원본은 변경되지 않습니다)
          </p>
        </div>
        <span v-if="params.gcompEnabled" class="mc-pill mono">
          몬테카를로 60런 × 600웨이브
        </span>
      </div>

      <div class="perma-grid">
        <article
          v-for="row in permaUwRows"
          :key="row.meta.id"
          class="perma-card"
          :class="[`status-${row.status}`, { disabled: !row.enabled }]"
        >
          <div class="perma-card-top">
            <div class="uw-id-group">
              <button
                type="button"
                class="uw-enable-dot"
                :style="{ backgroundColor: row.enabled ? row.meta.color : '#475569' }"
                :title="row.enabled ? '비활성화' : '활성화'"
                @click="toggleUwEnabled(row.meta.id)"
              />
              <span class="uw-short mono" :style="{ color: row.meta.color }">{{ row.meta.short }}</span>
              <span class="uw-name">{{ row.meta.name }}</span>
              <span v-if="!row.unlocked" class="locked-tag">미해금</span>
              <span v-if="row.mvnApplied" class="mvn-tag">멀넥</span>
            </div>

            <span class="status-badge" :class="`badge-${row.status}`">
              <template v-if="row.status === 'perma_exact'">완전 무한 (100%)</template>
              <template v-else-if="row.status === 'perma_gcomp'">
                은압 무한 ({{ row.uptimePct.toFixed(1) }}%)
              </template>
              <template v-else>
                <template v-if="row.gcompSim && row.gapSec <= 0.05">
                  빈틈 발생 (평균 {{ row.gcompSim.avgGapSec.toFixed(1) }}s)
                </template>
                <template v-else>
                  빈틈 발생 ({{ row.gapSec.toFixed(1) }}s)
                </template>
              </template>
            </span>
          </div>

          <!-- Key Metrics -->
          <div class="metric-row">
            <div class="metric-cell">
              <span class="metric-label">실효 지속시간</span>
              <strong class="metric-val mono">{{ formatSec(row.effectiveDuration) }}</strong>
              <span class="metric-break mono">
                <template v-if="row.meta.id === 2">
                  {{ row.dwTotalQty }}파동 × 4s
                </template>
                <template v-else>
                  기본 {{ formatSec(row.baseDuration) }}
                  <template v-if="row.labDuration > 0"> +연구 {{ row.labDuration }}s</template>
                  <template v-if="row.perkDuration > 0"> +특전 {{ row.perkDuration }}s</template>
                  <template v-if="row.modDuration !== 0"> +모듈 {{ formatSec(row.modDuration) }}</template>
                </template>
                <template v-if="row.durDelta !== 0">
                  <em class="delta-accent"> ({{ formatSignedDelta(row.durDelta) }})</em>
                </template>
              </span>
            </div>

            <div class="metric-cell">
              <span class="metric-label">기본 / 모듈 쿨다운</span>
              <strong class="metric-val mono">
                {{ formatSec(row.preMvnCooldown) }}
                <template v-if="row.mvnApplied">
                  <span class="arrow">→</span>
                  <span class="text-purple">{{ formatSec(row.mvnCooldown) }}</span>
                </template>
              </strong>
              <span class="metric-break mono">
                원본 {{ formatSec(row.baseCooldown) }}
                <template v-if="row.modCooldown !== 0"> {{ formatSignedDelta(Number(row.modCooldown.toFixed(1))) }}</template>
                <template v-if="row.cdDelta !== 0">
                  <em class="delta-accent"> ({{ formatSignedDelta(row.cdDelta) }})</em>
                </template>
              </span>
            </div>

            <div class="metric-cell">
              <span class="metric-label">{{ row.gcompApplied ? '은압 평균 쿨다운' : '실효 가동률' }}</span>
              <strong class="metric-val mono" :class="row.gcompApplied ? 'text-sky' : ''">
                <template v-if="row.gcompApplied">
                  {{ formatSec(row.effectiveCooldown) }}
                </template>
                <template v-else>
                  {{ row.uptimePct.toFixed(1) }}%
                </template>
              </strong>
              <span class="metric-break mono">
                <template v-if="row.gcompApplied">
                  가동률 {{ row.uptimePct.toFixed(1) }}%
                </template>
                <template v-else>
                  주기 {{ formatSec(row.mvnCooldown) }}
                </template>
              </span>
            </div>
          </div>

          <!-- Quick Virtual Adjusters (Level-clamped with Stone costs) -->
          <div class="adj-bar">
            <div class="adj-group">
              <span class="adj-label">
                {{ row.meta.id === 2 ? '수량' : '지속' }}
                <span class="lv-tag mono">
                  {{ row.durLv >= row.maxDurLv ? 'MAX' : `Lv.${row.durLv}/${row.maxDurLv}` }}
                </span>
              </span>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.durLv <= 0"
                @click="adjustUwDurLv(row.meta.id, -1)"
              >
                -
              </button>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.durLv >= row.maxDurLv"
                :title="row.nextDurStoneCost !== null ? `다음 업글: ${row.nextDurStoneCost} 스톤` : '최대 레벨'"
                @click="adjustUwDurLv(row.meta.id, 1)"
              >
                +{{ row.nextDurStoneCost !== null ? ` (◬${row.nextDurStoneCost})` : '' }}
              </button>
            </div>

            <div class="adj-group">
              <span class="adj-label">
                쿨다운
                <span class="lv-tag mono">
                  {{ row.cdLv >= row.maxCdLv ? 'MAX' : `Lv.${row.cdLv}/${row.maxCdLv}` }}
                </span>
              </span>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.cdLv <= 0"
                title="쿨다운 레벨 다운 (쿨 증가)"
                @click="adjustUwCdLv(row.meta.id, -1)"
              >
                -
              </button>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.cdLv >= row.maxCdLv"
                :title="row.nextCdStoneCost !== null ? `쿨다운 1단계 업글: ${row.nextCdStoneCost} 스톤` : '만렙 (더 이상 줄일 수 없음)'"
                @click="adjustUwCdLv(row.meta.id, 1)"
              >
                +{{ row.nextCdStoneCost !== null ? ` (◬${row.nextCdStoneCost})` : '' }}
              </button>
            </div>

            <div v-if="row.maxLabDurLv > 0" class="adj-group">
              <span class="adj-label">연구</span>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.labDurLv <= 0"
                @click="adjustUwLabDur(row.meta.id, -1)"
              >
                -
              </button>
              <span class="lab-input-wrap">
                <input
                  type="number"
                  min="0"
                  :max="row.maxLabDurLv"
                  step="1"
                  class="lab-lv-input mono"
                  :class="{ 'is-max': row.labDurLv >= row.maxLabDurLv }"
                  :value="row.labDurLv"
                  :aria-label="`${row.meta.name} 연구 레벨`"
                  @focus="selectInputText"
                  @input="onLabLevelInput($event, row.maxLabDurLv, (lv) => setUwLabDur(row.meta.id, lv))"
                  @change="onLabLevelCommit($event, row.labDurLv, row.maxLabDurLv, (lv) => setUwLabDur(row.meta.id, lv))"
                  @blur="onLabLevelCommit($event, row.labDurLv, row.maxLabDurLv, (lv) => setUwLabDur(row.meta.id, lv))"
                  @keydown.enter="($event.target as HTMLInputElement).blur()"
                />
                <button
                  type="button"
                  class="lab-max-btn mono"
                  :disabled="row.labDurLv >= row.maxLabDurLv"
                  :title="`클릭 시 MAX(${row.maxLabDurLv}) 적용`"
                  @click="setUwLabDur(row.meta.id, row.maxLabDurLv)"
                >
                  /{{ row.maxLabDurLv }}
                </button>
              </span>
              <button
                type="button"
                class="adj-btn mono"
                :disabled="row.labDurLv >= row.maxLabDurLv"
                @click="adjustUwLabDur(row.meta.id, 1)"
              >
                +
              </button>
            </div>

            <span v-if="row.totalStoneDelta !== 0" class="card-stone-delta mono">
              ◬ {{ row.totalStoneDelta > 0 ? '+' : '' }}{{ row.totalStoneDelta.toLocaleString() }}
            </span>
          </div>

          <!-- Core Module Substat Virtual Overrides -->
          <div class="mod-substat-bar">
            <label
              v-if="row.meta.durSubstatName || row.meta.qtySubstatName"
              class="substat-select-inline"
            >
              <span class="adj-label">모듈 {{ row.meta.id === 2 ? '수량' : '지속' }}</span>
              <select
                class="substat-select mono"
                :value="uwAdjustments[row.meta.id]?.modDurOverride === null || uwAdjustments[row.meta.id]?.modDurOverride === undefined ? 'save' : String(uwAdjustments[row.meta.id]!.modDurOverride)"
                @change="onUwModSubstatChange(row.meta.id, 'dur', $event)"
              >
                <option value="save">세이브 기준</option>
                <option
                  v-for="opt in getCoreSubstatOptions(row.meta.durSubstatName ?? row.meta.qtySubstatName)"
                  :key="opt.gradeIdx"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </option>
              </select>
            </label>

            <label v-if="row.meta.cdSubstatName" class="substat-select-inline">
              <span class="adj-label">모듈 쿨다운</span>
              <select
                class="substat-select mono"
                :value="uwAdjustments[row.meta.id]?.modCdOverride === null || uwAdjustments[row.meta.id]?.modCdOverride === undefined ? 'save' : String(uwAdjustments[row.meta.id]!.modCdOverride)"
                @change="onUwModSubstatChange(row.meta.id, 'cd', $event)"
              >
                <option value="save">세이브 기준</option>
                <option
                  v-for="opt in getCoreSubstatOptions(row.meta.cdSubstatName)"
                  :key="opt.gradeIdx"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </option>
              </select>
            </label>
          </div>

          <!-- Assist Core Module Substat Virtual Overrides -->
          <div v-if="params.includeAssistSubstats" class="mod-substat-bar mod-substat-bar-assist">
            <label
              v-if="row.meta.durSubstatName || row.meta.qtySubstatName"
              class="substat-select-inline"
            >
              <span class="adj-label">어시 {{ row.meta.id === 2 ? '수량' : '지속' }}</span>
              <select
                class="substat-select mono"
                :value="uwAdjustments[row.meta.id]?.assistModDurOverride === null || uwAdjustments[row.meta.id]?.assistModDurOverride === undefined ? 'save' : String(uwAdjustments[row.meta.id]!.assistModDurOverride)"
                @change="onUwModSubstatChange(row.meta.id, 'assistDur', $event)"
              >
                <option value="save">세이브 기준</option>
                <option
                  v-for="opt in getCoreSubstatOptions(row.meta.durSubstatName ?? row.meta.qtySubstatName)"
                  :key="opt.gradeIdx"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </option>
              </select>
            </label>

            <label v-if="row.meta.cdSubstatName" class="substat-select-inline">
              <span class="adj-label">어시 쿨다운</span>
              <select
                class="substat-select mono"
                :value="uwAdjustments[row.meta.id]?.assistModCdOverride === null || uwAdjustments[row.meta.id]?.assistModCdOverride === undefined ? 'save' : String(uwAdjustments[row.meta.id]!.assistModCdOverride)"
                @change="onUwModSubstatChange(row.meta.id, 'assistCd', $event)"
              >
                <option value="save">세이브 기준</option>
                <option
                  v-for="opt in getCoreSubstatOptions(row.meta.cdSubstatName)"
                  :key="opt.gradeIdx"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </option>
              </select>
            </label>
          </div>

          <!-- GComp Monte Carlo Details -->
          <div v-if="row.gcompSim" class="mc-strip">
            <div class="mc-item">
              <span>평균 가동률</span>
              <strong class="mono">{{ row.gcompSim.avgUptimePct.toFixed(2) }}%</strong>
            </div>
            <div class="mc-item">
              <span>최저 런</span>
              <strong class="mono">{{ row.gcompSim.worstUptimePct.toFixed(2) }}%</strong>
            </div>
            <div class="mc-item">
              <span>빈틈 발생 런</span>
              <strong class="mono">{{ row.gcompSim.anyDownRatioPct.toFixed(1) }}%</strong>
            </div>
            <div class="mc-item">
              <span>평균 빈틈</span>
              <strong class="mono">{{ row.gcompSim.avgGapSec.toFixed(2) }}s</strong>
            </div>
          </div>

          <!-- Shortfall Hint -->
          <div class="shortfall-line" :class="`hint-${row.status}`">
            {{ row.shortfallText }}
          </div>
        </article>
      </div>
    </section>

    <!-- Section 2: Combined Timeline -->
    <section class="card-surface section-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">2. UW + 모듈 + 봇 통합 타임라인</h3>
          <p class="section-sub">
            활성화된 궁극무기와 봇의 발동 구간을 0초 ~ {{ timeline.horizonSec }}초 범위에서 동시 비교합니다.
          </p>
        </div>

        <label class="switch-chip compact" :class="{ active: params.hideNonCoinUws }">
          <input v-model="params.hideNonCoinUws" type="checkbox" />
          <span>비코인 UW 숨기기 (SM/CF/ILM/PS)</span>
        </label>
      </div>

      <!-- Sync Overlap Summary Chips -->
      <div class="sync-strip">
        <div class="sync-chip">
          <span class="sync-title">GT + BH 중첩</span>
          <template v-if="syncGtBh.available">
            <strong class="sync-val mono text-amber">{{ syncGtBh.cycleOverlapPct.toFixed(1) }}%</strong>
            <span class="sync-sub mono">GT 중 {{ syncGtBh.gtOverlapPct.toFixed(1) }}% · 주기 {{ formatSec(syncGtBh.cycleSec) }}</span>
          </template>
          <span v-else class="sync-muted">비활성</span>
        </div>

        <div class="sync-chip">
          <span class="sync-title">GT + BH + DW 중첩</span>
          <template v-if="syncGtBhDw.available">
            <strong class="sync-val mono text-rose">{{ syncGtBhDw.cycleOverlapPct.toFixed(1) }}%</strong>
            <span class="sync-sub mono">GT 중 {{ syncGtBhDw.gtOverlapPct.toFixed(1) }}% · 주기 {{ formatSec(syncGtBhDw.cycleSec) }}</span>
          </template>
          <span v-else class="sync-muted">비활성</span>
        </div>

        <div class="sync-chip">
          <span class="sync-title">GT + BH + 황금 봇 중첩</span>
          <template v-if="syncGtBhGb.asyncReason">
            <strong class="sync-val sync-warn">{{ syncGtBhGb.asyncReason }}</strong>
            <span class="sync-sub">은압은 봇 쿨다운에 미적용</span>
          </template>
          <template v-else-if="syncGtBhGb.available">
            <strong class="sync-val mono text-emerald">{{ syncGtBhGb.cycleOverlapPct.toFixed(1) }}%</strong>
            <span class="sync-sub mono">GT 중 {{ syncGtBhGb.gtOverlapPct.toFixed(1) }}% · 주기 {{ formatSec(syncGtBhGb.cycleSec) }}</span>
          </template>
          <span v-else class="sync-muted">비활성</span>
        </div>
      </div>

      <!-- Extra UWs (SM / ILM) & Bots Selector / Adjusters -->
      <div class="entities-bar">
        <div v-if="!params.hideNonCoinUws" class="extra-uw-row">
          <span class="entities-label">보조 UW</span>
          <button
            v-for="u in extraTimelineUwRows"
            :key="u.meta.id"
            type="button"
            class="entity-pill"
            :class="{ active: u.enabled }"
            @click="toggleUwEnabled(u.meta.id)"
          >
            <span class="dot" :style="{ backgroundColor: u.meta.color }" />
            <span>{{ u.meta.name }} ({{ u.meta.short }})</span>
            <span class="mono pill-meta">{{ formatSec(u.effectiveCooldown) }}</span>
            <span v-if="!u.unlocked" class="locked-mini">미해금</span>
          </button>
        </div>

        <div class="bot-controls-grid">
          <div
            v-for="b in botRows"
            :key="b.meta.id"
            class="bot-card"
            :class="{ active: b.enabled }"
          >
            <div class="bot-card-head">
              <label class="bot-toggle">
                <input
                  type="checkbox"
                  :checked="b.enabled"
                  @change="toggleBotEnabled(b.meta.id)"
                />
                <span class="dot" :style="{ backgroundColor: b.meta.color }" />
                <span class="bot-name">{{ b.meta.name }}</span>
              </label>
              <span v-if="b.medalDelta !== 0" class="bot-medal-delta mono">
                🏅{{ b.medalDelta > 0 ? '+' : '' }}{{ b.medalDelta.toLocaleString() }}
              </span>
              <span v-else-if="!b.unlocked" class="locked-mini">미해금</span>
            </div>

            <div class="bot-stats mono">
              <span>지속 {{ formatSec(b.effectiveDuration) }}</span>
              <span>쿨 {{ formatSec(b.effectiveCooldown) }}</span>
            </div>
            <div v-if="b.labDurLv > 0 || b.labCdLv > 0" class="bot-lab-note mono">
              <span v-if="b.labDurLv > 0">지속연구 +{{ (b.labDurLv * 0.5).toFixed(1) }}s</span>
              <span v-if="b.labCdLv > 0">쿨연구 -{{ b.labCdLv }}s</span>
            </div>

            <div class="bot-adj-row">
              <div v-if="!b.meta.instant" class="mini-adj">
                <span>지속</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.durLv <= 0"
                  @click="adjustBotDurLv(b.meta.id, -1)"
                >
                  -
                </button>
                <span class="mono">{{ b.durLv >= b.maxDurLv ? 'MAX' : `${b.durLv}/${b.maxDurLv}` }}</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.durLv >= b.maxDurLv"
                  :title="b.nextDurMedalCost !== null ? `+0.5s (${b.nextDurMedalCost} 메달)` : '만렙'"
                  @click="adjustBotDurLv(b.meta.id, 1)"
                >
                  +{{ b.nextDurMedalCost !== null ? `(${b.nextDurMedalCost})` : '' }}
                </button>
              </div>
              <div class="mini-adj">
                <span>쿨(-3s)</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.cdLv <= 0"
                  @click="adjustBotCdLv(b.meta.id, -1)"
                >
                  -
                </button>
                <span class="mono">{{ b.cdLv >= b.maxCdLv ? 'MAX' : `${b.cdLv}/${b.maxCdLv}` }}</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.cdLv >= b.maxCdLv"
                  :title="b.nextCdMedalCost !== null ? `-3s (${b.nextCdMedalCost} 메달)` : '만렙'"
                  @click="adjustBotCdLv(b.meta.id, 1)"
                >
                  +{{ b.nextCdMedalCost !== null ? `(${b.nextCdMedalCost})` : '' }}
                </button>
              </div>
            </div>

            <div class="bot-adj-row bot-lab-adj-row">
              <div v-if="b.maxLabDurLv > 0" class="mini-adj">
                <span>지속연구</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.labDurLv <= 0"
                  @click="adjustBotLabDur(b.meta.id, -1)"
                >
                  -
                </button>
                <span class="lab-input-wrap">
                  <input
                    type="number"
                    min="0"
                    :max="b.maxLabDurLv"
                    step="1"
                    class="lab-lv-input lab-lv-input-xs mono"
                    :class="{ 'is-max': b.labDurLv >= b.maxLabDurLv }"
                    :value="b.labDurLv"
                    :aria-label="`${b.meta.name} 지속연구 레벨`"
                    @focus="selectInputText"
                    @input="onLabLevelInput($event, b.maxLabDurLv, (lv) => setBotLabDur(b.meta.id, lv))"
                    @change="onLabLevelCommit($event, b.labDurLv, b.maxLabDurLv, (lv) => setBotLabDur(b.meta.id, lv))"
                    @blur="onLabLevelCommit($event, b.labDurLv, b.maxLabDurLv, (lv) => setBotLabDur(b.meta.id, lv))"
                    @keydown.enter="($event.target as HTMLInputElement).blur()"
                  />
                  <button
                    type="button"
                    class="lab-max-btn mono"
                    :disabled="b.labDurLv >= b.maxLabDurLv"
                    :title="`클릭 시 MAX(${b.maxLabDurLv}) 적용`"
                    @click="setBotLabDur(b.meta.id, b.maxLabDurLv)"
                  >
                    /{{ b.maxLabDurLv }}
                  </button>
                </span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.labDurLv >= b.maxLabDurLv"
                  @click="adjustBotLabDur(b.meta.id, 1)"
                >
                  +
                </button>
              </div>
              <div class="mini-adj">
                <span>쿨연구</span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.labCdLv <= 0"
                  @click="adjustBotLabCd(b.meta.id, -1)"
                >
                  -
                </button>
                <span class="lab-input-wrap">
                  <input
                    type="number"
                    min="0"
                    :max="b.maxLabCdLv"
                    step="1"
                    class="lab-lv-input lab-lv-input-xs mono"
                    :class="{ 'is-max': b.labCdLv >= b.maxLabCdLv }"
                    :value="b.labCdLv"
                    :aria-label="`${b.meta.name} 쿨연구 레벨`"
                    @focus="selectInputText"
                    @input="onLabLevelInput($event, b.maxLabCdLv, (lv) => setBotLabCd(b.meta.id, lv))"
                    @change="onLabLevelCommit($event, b.labCdLv, b.maxLabCdLv, (lv) => setBotLabCd(b.meta.id, lv))"
                    @blur="onLabLevelCommit($event, b.labCdLv, b.maxLabCdLv, (lv) => setBotLabCd(b.meta.id, lv))"
                    @keydown.enter="($event.target as HTMLInputElement).blur()"
                  />
                  <button
                    type="button"
                    class="lab-max-btn mono"
                    :disabled="b.labCdLv >= b.maxLabCdLv"
                    :title="`클릭 시 MAX(${b.maxLabCdLv}) 적용`"
                    @click="setBotLabCd(b.meta.id, b.maxLabCdLv)"
                  >
                    /{{ b.maxLabCdLv }}
                  </button>
                </span>
                <button
                  type="button"
                  class="adj-btn-xs mono"
                  :disabled="b.labCdLv >= b.maxLabCdLv"
                  @click="adjustBotLabCd(b.meta.id, 1)"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Visual Timeline Chart -->
      <div v-if="timeline.rows.length === 0" class="empty-timeline">
        표시할 궁극무기 또는 봇이 없습니다. 위에서 항목을 활성화하세요.
      </div>
      <div v-else class="timeline-board">
        <!-- Time Axis Header -->
        <div class="tl-axis-row">
          <div class="tl-label-col axis-title">항목 (지속 / 쿨)</div>
          <div class="tl-track-col tl-axis-track">
            <span
              v-for="tick in timeline.ticks"
              :key="tick"
              class="tl-tick mono"
              :style="{ left: `${(tick / timeline.horizonSec) * 100}%` }"
            >
              {{ tick }}s
            </span>
          </div>
        </div>

        <!-- Timeline Rows -->
        <div v-for="tRow in timeline.rows" :key="tRow.key" class="tl-row">
          <div class="tl-label-col">
            <div class="tl-row-name">
              <span class="dot" :style="{ backgroundColor: tRow.color }" />
              <strong>{{ tRow.short }}</strong>
              <span class="tl-full-name">{{ tRow.name }}</span>
              <span v-if="tRow.isPerma" class="perma-mini">무한</span>
            </div>
            <div class="tl-row-meta mono">
              {{ formatSec(tRow.duration) }} / {{ formatSec(tRow.cooldown) }}
              <span v-if="tRow.isGcompScaled" class="gcomp-mini">은압</span>
            </div>
          </div>

          <div class="tl-track-col">
            <div class="tl-track">
              <!-- Gridlines -->
              <span
                v-for="tick in timeline.ticks"
                :key="tick"
                class="tl-gridline"
                :style="{ left: `${(tick / timeline.horizonSec) * 100}%` }"
              />

              <!-- Active Bars -->
              <div
                v-for="(seg, idx) in tRow.segments"
                :key="idx"
                class="tl-bar"
                :class="{ 'is-perma': tRow.isPerma }"
                :style="{
                  left: `${seg.leftPct}%`,
                  width: `${seg.widthPct}%`,
                  backgroundColor: tRow.color,
                }"
                :title="`${tRow.name}: ${formatSec(seg.start)} ~ ${formatSec(seg.end)}`"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.uw-tl-wrapper {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.panel-head,
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.panel-title {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--text-primary);
}

.section-title {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--text-primary);
}

.panel-sub,
.section-sub {
  margin: 4px 0 0;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.reset-btn {
  padding: 7px 12px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.reset-btn:hover {
  background: var(--accent-soft);
  border-color: var(--accent);
}

/* Basic Options Bar (Single Row) + 50/50 Module Grid */
.basic-options-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.basic-options-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.stone-summary-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
}

.stone-chip {
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  font-weight: 600;
}

.stone-chip-ok {
  border-color: rgba(52, 211, 153, 0.4);
  background: rgba(6, 78, 59, 0.25);
  color: #6ee7b7;
}

.stone-chip-short {
  border-color: rgba(251, 113, 133, 0.45);
  background: rgba(127, 29, 29, 0.25);
  color: #fda4af;
}

.stone-sep {
  margin: 0 4px;
  opacity: 0.6;
}

.ctrl-modules-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 900px) {
  .ctrl-modules-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.mod-helper {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.lv-tag {
  margin-left: 3px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(15, 23, 42, 0.75);
  color: #cbd5e1;
  font-size: 0.68rem;
}

.card-stone-delta {
  margin-left: auto;
  font-size: 0.74rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  border: 1px solid rgba(52, 211, 153, 0.35);
}

.bot-lab-note {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.68rem;
  color: #7dd3fc;
}

.adj-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.mod-substat-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-top: 2px;
}

.substat-select-inline,
.substat-select-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.substat-select {
  height: 26px;
  padding: 0 7px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: rgba(15, 23, 42, 0.85);
  color: #e2e8f0;
  font-size: 0.72rem;
  outline: none;
  cursor: pointer;
}

.substat-select:focus {
  border-color: var(--accent);
}

.substat-select:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pkg-lab-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.lab-input-wrap {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.lab-lv-input {
  width: 38px;
  height: 23px;
  padding: 0 4px;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 0.72rem;
  font-weight: 600;
  text-align: center;
  outline: none;
  -moz-appearance: textfield;
  appearance: textfield;
}

.lab-lv-input::-webkit-inner-spin-button,
.lab-lv-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.lab-lv-input-xs {
  width: 34px;
  height: 21px;
  font-size: 0.68rem;
}

.lab-lv-input:focus {
  border-color: var(--accent);
  background: rgba(15, 23, 42, 1);
}

.lab-lv-input.is-max {
  color: #fde68a;
  border-color: rgba(251, 191, 36, 0.45);
}

.lab-lv-input:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.lab-max-btn {
  border: none;
  background: transparent;
  padding: 0 2px;
  color: var(--text-muted);
  font-size: 0.68rem;
  cursor: pointer;
  transition: color 0.12s;
}

.lab-max-btn:hover:not(:disabled) {
  color: #fde68a;
  text-decoration: underline;
}

.lab-max-btn:disabled {
  cursor: default;
  opacity: 0.65;
}

.bot-lab-adj-row {
  padding-top: 3px;
  border-top: 1px dashed rgba(148, 163, 184, 0.14);
}

.adj-btn-xs:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.assist-eff-inputs {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.eff-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.eff-input {
  width: 48px;
  height: 26px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 0.74rem;
  text-align: right;
  outline: none;
}

.eff-input:focus {
  border-color: var(--accent);
}

.mod-substat-bar-assist {
  opacity: 0.92;
}

.bot-medal-delta {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(251, 191, 36, 0.16);
  color: #fde68a;
  border: 1px solid rgba(251, 191, 36, 0.35);
}

.ctrl-box {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ctrl-box-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ctrl-box-title {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.head-badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.detected-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 600;
  background: var(--emerald-soft);
  color: var(--emerald);
  border: 1px solid rgba(52, 211, 153, 0.35);
}

.factor-pill,
.mc-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  background: rgba(56, 189, 248, 0.14);
  color: var(--sky);
  border: 1px solid rgba(56, 189, 248, 0.3);
}

.toggle-row,
.mod-ctrl-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.switch-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 9px;
  border: 1px solid var(--border-subtle);
  background: rgba(15, 23, 42, 0.65);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}

.switch-chip.compact {
  padding: 5px 9px;
  font-size: 0.75rem;
}

.switch-chip input {
  accent-color: var(--accent);
  margin: 0;
}

.switch-chip.active {
  border-color: rgba(99, 102, 241, 0.55);
  background: var(--accent-soft);
  color: var(--text-primary);
}

.chip-hint {
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--text-muted);
}

.switch-chip.active .chip-hint {
  color: #c7d2fe;
}

.grade-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.seg-btn {
  padding: 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: rgba(15, 23, 42, 0.6);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}

.seg-btn.active {
  border-color: rgba(192, 132, 252, 0.6);
  background: rgba(168, 85, 247, 0.18);
  color: #e9d5ff;
}

.seg-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.gcomp-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gcomp-sliders {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.gcomp-sliders.dimmed {
  opacity: 0.45;
}

.num-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 190px;
}

.num-label {
  font-size: 0.72rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.num-input-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.num-input-wrap input[type='range'] {
  width: 115px;
  accent-color: var(--sky);
}

.num-box {
  width: 66px;
  padding: 4px 6px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: rgba(15, 23, 42, 0.9);
  color: var(--text-primary);
  font-size: 0.78rem;
  text-align: right;
}

/* Section 1: Perma Grid */
.perma-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 960px) {
  .perma-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.perma-card {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.15s, opacity 0.15s;
}

.perma-card.status-perma_exact {
  border-color: rgba(52, 211, 153, 0.35);
}

.perma-card.status-perma_gcomp {
  border-color: rgba(56, 189, 248, 0.35);
}

.perma-card.disabled {
  opacity: 0.52;
}

.perma-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.uw-id-group {
  display: flex;
  align-items: center;
  gap: 7px;
}

.uw-enable-dot {
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: none;
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
}

.uw-short {
  font-size: 0.82rem;
  font-weight: 800;
}

.uw-name {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
}

.locked-tag,
.locked-mini {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 0.66rem;
  font-weight: 600;
  background: rgba(100, 116, 139, 0.22);
  color: var(--text-secondary);
}

.mvn-tag {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 0.66rem;
  font-weight: 700;
  background: rgba(168, 85, 247, 0.18);
  color: #d8b4fe;
  border: 1px solid rgba(168, 85, 247, 0.35);
}

.status-badge {
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
}

.badge-perma_exact {
  background: var(--emerald-soft);
  color: var(--emerald);
  border: 1px solid rgba(52, 211, 153, 0.4);
}

.badge-perma_gcomp {
  background: rgba(56, 189, 248, 0.16);
  color: var(--sky);
  border: 1px solid rgba(56, 189, 248, 0.4);
}

.badge-gap {
  background: var(--rose-soft);
  color: var(--rose);
  border: 1px solid rgba(251, 113, 133, 0.38);
}

.metric-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.metric-cell {
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid var(--border-subtle);
  border-radius: 9px;
  padding: 7px 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.metric-label {
  font-size: 0.68rem;
  color: var(--text-muted);
}

.metric-val {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
}

.metric-break {
  font-size: 0.66rem;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.delta-accent {
  font-style: normal;
  color: var(--amber);
}

.arrow {
  color: var(--text-muted);
  margin: 0 3px;
}

.text-purple { color: var(--purple); }
.text-sky { color: var(--sky); }
.text-amber { color: var(--amber); }
.text-rose { color: var(--rose); }
.text-emerald { color: var(--emerald); }

.adj-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.adj-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.adj-label {
  font-size: 0.72rem;
  color: var(--text-muted);
  margin-right: 2px;
}

.adj-btn,
.adj-btn-xs {
  border: 1px solid var(--border-strong);
  background: rgba(30, 41, 59, 0.75);
  color: var(--text-primary);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  transition: background 0.12s, border-color 0.12s;
}

.adj-btn {
  padding: 3px 7px;
  font-size: 0.72rem;
}

.adj-btn-xs {
  padding: 2px 5px;
  font-size: 0.68rem;
}

.adj-btn:hover,
.adj-btn-xs:hover {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.mc-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  padding: 7px 9px;
  border-radius: 9px;
  background: rgba(14, 165, 233, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.2);
}

.mc-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.68rem;
  color: var(--text-secondary);
}

.mc-item strong {
  font-size: 0.78rem;
  color: var(--text-primary);
}

.shortfall-line {
  font-size: 0.76rem;
  font-weight: 600;
  padding: 6px 9px;
  border-radius: 8px;
}

.hint-perma_exact {
  background: rgba(16, 185, 129, 0.1);
  color: var(--emerald);
}

.hint-perma_gcomp {
  background: rgba(56, 189, 248, 0.1);
  color: var(--sky);
}

.hint-gap {
  background: rgba(244, 63, 94, 0.1);
  color: #fda4af;
}

/* Section 2: Sync Chips & Bots */
.sync-strip {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
  margin-bottom: 14px;
}

@media (min-width: 720px) {
  .sync-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.sync-chip {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 11px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sync-title {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.sync-val {
  font-size: 1rem;
  font-weight: 800;
}

.sync-warn {
  font-size: 0.84rem;
  color: var(--amber);
}

.sync-sub {
  font-size: 0.7rem;
  color: var(--text-muted);
}

.sync-muted {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.entities-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
}

.extra-uw-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.entities-label {
  font-size: 0.74rem;
  font-weight: 700;
  color: var(--text-muted);
}

.entity-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 9px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.entity-pill.active {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
}

.pill-meta {
  font-size: 0.7rem;
  color: var(--text-muted);
}

.bot-controls-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 8px;
}

.bot-card {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  opacity: 0.65;
  transition: opacity 0.15s, border-color 0.15s;
}

.bot-card.active {
  opacity: 1;
  border-color: var(--border-strong);
}

.bot-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.bot-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-primary);
}

.bot-toggle input {
  accent-color: var(--accent);
  margin: 0;
}

.bot-stats {
  display: flex;
  justify-content: space-between;
  font-size: 0.72rem;
  color: var(--text-secondary);
}

.bot-adj-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mini-adj {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.68rem;
  color: var(--text-muted);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  display: inline-block;
}

/* Visual Timeline Board */
.empty-timeline {
  padding: 24px;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.84rem;
  background: var(--bg-inner);
  border-radius: 12px;
  border: 1px dashed var(--border-subtle);
}

.timeline-board {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-x: auto;
}

.tl-axis-row,
.tl-row {
  display: grid;
  grid-template-columns: 155px minmax(360px, 1fr);
  align-items: center;
  gap: 12px;
}

.tl-axis-row {
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-subtle);
}

.axis-title {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--text-muted);
}

.tl-axis-track {
  position: relative;
  height: 18px;
}

.tl-tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 0.68rem;
  color: var(--text-muted);
  white-space: nowrap;
}

.tl-tick:first-child {
  transform: translateX(0);
}

.tl-tick:last-child {
  transform: translateX(-100%);
}

.tl-label-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tl-row-name {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.78rem;
  color: var(--text-primary);
}

.tl-full-name {
  color: var(--text-secondary);
  font-size: 0.74rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tl-row-meta {
  font-size: 0.68rem;
  color: var(--text-muted);
  padding-left: 13px;
}

.perma-mini {
  padding: 0 5px;
  border-radius: 4px;
  font-size: 0.62rem;
  font-weight: 700;
  background: var(--emerald-soft);
  color: var(--emerald);
}

.gcomp-mini {
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 0.62rem;
  background: rgba(56, 189, 248, 0.16);
  color: var(--sky);
}

.tl-track {
  position: relative;
  height: 24px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.1);
  overflow: hidden;
}

.tl-gridline {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(148, 163, 184, 0.08);
  pointer-events: none;
}

.tl-bar {
  position: absolute;
  top: 3px;
  bottom: 3px;
  border-radius: 4px;
  opacity: 0.9;
  transition: left 0.15s ease, width 0.15s ease;
}

.tl-bar.is-perma {
  top: 2px;
  bottom: 2px;
  opacity: 0.82;
  background-image: repeating-linear-gradient(
    -45deg,
    rgba(255, 255, 255, 0.12),
    rgba(255, 255, 255, 0.12) 6px,
    transparent 6px,
    transparent 12px
  );
}

.tl-bar:hover {
  opacity: 1;
  filter: brightness(1.15);
}
</style>
