<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getEpicCopiesForRarity } from '@/data/moduleOptions'
import { SLOT_MAP } from '@/data/modules'
import type { OptBannerMode, OptimizationResult, OptMode, SavedModuleItem } from '@/types/module'
import { groupSchedulePhases } from '@/utils/optimizer'

const MIN_BUDGET = 20
const MAX_BUDGET = 200000

const props = defineProps<{
  budget: number
  optMode: OptMode
  bannerMode?: OptBannerMode
  hasPickupBanner?: boolean
  bannerLabel?: string
  result: OptimizationResult
  selectedModules: Set<string>
  ownedModules?: SavedModuleItem[]
  saveGems: number | null
}>()

const emit = defineEmits<{
  'update:budget': [value: number]
  'update:optMode': [value: OptMode]
  'update:bannerMode': [value: OptBannerMode]
  copySchedule: [text: string]
}>()

const effectiveBannerMode = computed<OptBannerMode>(() => {
  if (!props.hasPickupBanner) return 'standard'
  return props.bannerMode ?? 'mixed'
})

const showBannerTags = computed(
  () => Boolean(props.hasPickupBanner) && effectiveBannerMode.value !== 'standard',
)

function setBannerMode(mode: OptBannerMode) {
  emit('update:bannerMode', mode)
}

const budgetDraft = ref(String(props.budget))

watch(
  () => props.budget,
  (val) => {
    if (String(val) !== budgetDraft.value) {
      budgetDraft.value = String(val)
    }
  },
)

const ownedCopiesByInfoIndex = computed<Map<number, number>>(() => {
  const map = new Map<number, number>()
  for (const item of props.ownedModules ?? []) {
    const copies = getEpicCopiesForRarity(item.rarity)
    if (copies <= 0) continue
    map.set(item.infoIndex, (map.get(item.infoIndex) ?? 0) + copies)
  }
  return map
})

const epicsInPath = computed(() => {
  const running = new Map<number, number>()
  return props.result.steps
    .filter((s) => s.result.rarity === 'epic' && s.result.module !== null)
    .map((s) => {
      const idx = s.result.module!.infoIndex
      const base = ownedCopiesByInfoIndex.value.get(idx) ?? 0
      const nextAdded = (running.get(idx) ?? 0) + 1
      running.set(idx, nextAdded)
      return {
        ...s,
        ownedAfter: base + nextAdded,
      }
    })
})

const phases = computed(() => groupSchedulePhases(props.result.steps))

function clampBudget(raw: number): number {
  if (Number.isNaN(raw)) return 2000
  return Math.max(MIN_BUDGET, Math.min(MAX_BUDGET, Math.floor(raw)))
}

let inputTimer: number | null = null
function onBudgetInput(event: Event) {
  const valStr = (event.target as HTMLInputElement).value
  budgetDraft.value = valStr
  const parsed = parseInt(valStr, 10)
  if (inputTimer !== null) window.clearTimeout(inputTimer)
  if (!Number.isNaN(parsed) && parsed >= MIN_BUDGET) {
    const next = Math.min(MAX_BUDGET, parsed)
    inputTimer = window.setTimeout(() => {
      emit('update:budget', next)
    }, 180)
  }
}

function commitBudget(): number {
  if (inputTimer !== null) {
    window.clearTimeout(inputTimer)
    inputTimer = null
  }
  const parsed = parseInt(budgetDraft.value, 10)
  const clamped = clampBudget(parsed)
  budgetDraft.value = String(clamped)
  emit('update:budget', clamped)
  return clamped
}

function applySaveGems() {
  if (props.saveGems === null || props.saveGems < MIN_BUDGET) return
  const clamped = clampBudget(Math.floor(props.saveGems / 20) * 20)
  budgetDraft.value = String(clamped)
  emit('update:budget', clamped)
}

function setMode(mode: OptMode) {
  emit('update:optMode', mode)
}

function buildScheduleText(): string {
  const res = props.result
  const bannerTag =
    effectiveBannerMode.value === 'mixed'
      ? `표준+픽업 자동 조합 (${props.bannerLabel ?? '픽업 배너'})`
      : effectiveBannerMode.value === 'pickup'
        ? (props.bannerLabel ?? '픽업 배너')
        : '표준 배너'
  const lines = [
    `[더 타워 모듈 최적 경로 · ${bannerTag}] 목표 ${res.targetCount}개 / 전체 ${res.epicCount}개 / ${res.bestGems}보석(${res.bestPulls}뽑)`,
    ...phases.value.map((p, idx) => {
      const count = p.items.length
      const range =
        p.start === p.end ? `${p.start}뽑 (${count}번)` : `${p.start}~${p.end}뽑 (${count}번)`
      const bannerName = p.banner === 'pickup' ? '픽업 배너' : '표준 배너'
      const banMode = p.banOn ? '방어구 3종 금지 ON' : '금지 OFF'
      const modeLabel = showBannerTags.value ? `${bannerName} · ${banMode}` : banMode
      const epics = p.items
        .filter((i) => i.result.rarity === 'epic' && i.result.module)
        .map((i) => `${i.result.module!.name}(@${i.step}뽑/${(i.step * 20).toLocaleString()}보석)`)
        .join(', ')
      return `${idx + 1}. ${range} [${modeLabel}]${epics ? ' -> 에픽: ' + epics : ''}`
    }),
  ]
  return lines.join('\n')
}
</script>

<template>
  <section class="card-surface optimizer-section">
    <div class="section-top">
      <div>
        <h2 class="section-title">
          전략 최적화
          <span class="title-badge">방어구 3종 금지 ON/OFF</span>
          <span
            v-if="effectiveBannerMode === 'mixed'"
            class="title-badge title-badge-mixed"
          >
            표준 + 픽업 자동 선택
          </span>
          <span
            v-else-if="effectiveBannerMode === 'pickup'"
            class="title-badge title-badge-pickup"
          >
            {{ bannerLabel }}
          </span>
          <span v-else class="title-badge title-badge-std">표준 배너</span>
        </h2>
        <p class="section-sub">
          <template v-if="effectiveBannerMode === 'mixed'">
            예산 내에서 매 회차 <strong class="text-light">표준 배너 / 픽업 배너</strong> 선택과
            <strong class="text-light">방어구 3종 금지 ON/OFF</strong>를 함께 조합해 목표 에픽에 맞는 최적 순서를 탐색합니다.
          </template>
          <template v-else>
            예산 내에서 매 회차 <strong class="text-light">금지 해제 / 방어구 3종 금지(체력 재생·방어 %·절대 방어)</strong>
            전환을 조합해 최적의 뽑기 순서를 탐색합니다.
          </template>
        </p>
      </div>

      <div class="controls">
        <div class="field">
          <div class="field-label-row">
            <label class="field-label" for="input-budget">
              투자 보석 예산 ({{ Math.floor(budget / 20).toLocaleString() }}뽑)
            </label>
            <button
              v-if="saveGems !== null && saveGems >= 20"
              type="button"
              class="save-gem-btn"
              @click="applySaveGems"
            >
              보유 {{ saveGems.toLocaleString() }}💎
            </button>
          </div>
          <input
            id="input-budget"
            type="number"
            step="20"
            :min="MIN_BUDGET"
            :max="MAX_BUDGET"
            :value="budgetDraft"
            class="field-input budget-input"
            @input="onBudgetInput"
            @blur="commitBudget"
            @keyup.enter="commitBudget"
          />
          <span class="field-hint">최대 200,000보석 (10,000뽑)</span>
        </div>
        <div v-if="hasPickupBanner" class="field">
          <span class="field-label">배너 전략</span>
          <div class="mode-toggle" role="group" aria-label="최적화 배너 전략">
            <button
              type="button"
              class="mode-toggle-btn"
              :class="{ 'active-mixed': effectiveBannerMode === 'mixed' }"
              @click="setBannerMode('mixed')"
            >
              표준+픽업 자동
            </button>
            <button
              type="button"
              class="mode-toggle-btn"
              :class="{ active: effectiveBannerMode === 'standard' }"
              @click="setBannerMode('standard')"
            >
              표준만
            </button>
            <button
              type="button"
              class="mode-toggle-btn"
              :class="{ 'active-pickup': effectiveBannerMode === 'pickup' }"
              @click="setBannerMode('pickup')"
            >
              픽업만
            </button>
          </div>
          <span class="field-hint">
            <template v-if="effectiveBannerMode === 'mixed'">
              목표 에픽에 맞춰 표준·픽업 배너를 회차별로 자동 선택
            </template>
            <template v-else-if="effectiveBannerMode === 'pickup'">
              {{ bannerLabel }} 단독 탐색
            </template>
            <template v-else>표준 배너 단독 탐색</template>
          </span>
        </div>
        <div class="field">
          <span class="field-label">최적화 우선순위</span>
          <div class="mode-toggle" role="group" aria-label="최적화 우선순위">
            <button
              type="button"
              class="mode-toggle-btn"
              :class="{ active: optMode === 'target_first' }"
              @click="setMode('target_first')"
            >
              목표 에픽 최다
            </button>
            <button
              type="button"
              class="mode-toggle-btn"
              :class="{ active: optMode === 'epic_first' }"
              @click="setMode('epic_first')"
            >
              전체 에픽 최다
            </button>
          </div>
          <span class="field-hint">
            <template v-if="optMode === 'target_first'">
              {{
                selectedModules.size === 0
                  ? '체크한 목표 모듈이 없어 전체 에픽 기준으로 탐색합니다.'
                  : `체크한 목표 ${selectedModules.size}종 최다 획득 → 최소 보석`
              }}
            </template>
            <template v-else>종류 무관, 에픽 총 개수 최다 획득 → 최소 보석</template>
          </span>
        </div>
      </div>
    </div>

    <div v-if="result.epicCount === 0" class="empty-box">
      예산 {{ result.budgetGems.toLocaleString() }}보석({{ result.maxPulls }}뽑) 내에서는 어떤 경로로도
      에픽 모듈이 등장하지 않습니다. 예산을 늘려 다시 탐색해 보세요.
    </div>

    <template v-else>
      <div
        v-if="selectedModules.size > 0 && result.targetCount === 0"
        class="notice-box"
      >
        현재 예산 {{ result.budgetGems.toLocaleString() }}보석({{ result.maxPulls }}뽑) 내에서는
        선택한 목표 모듈({{ selectedModules.size }}종)이 등장하는 경로가 없어 전체 에픽 최다 경로를 표시합니다.
        예산을 늘려 다시 탐색해 보세요.
      </div>
      <div class="summary-card">
        <div class="summary-top">
          <div class="summary-metrics">
            <span class="metric-target">목표 {{ result.targetCount }}개</span>
            <span class="sep">·</span>
            <span class="metric-cost">
              {{ result.bestGems.toLocaleString() }}보석 ({{ result.bestPulls }}뽑)
            </span>
            <span class="sep">·</span>
            <span class="metric-meta">
              전체 에픽 {{ result.epicCount }}개 · 금지 전환 {{ result.toggles }}회
              <template v-if="effectiveBannerMode === 'mixed'">
                · 배너 전환 {{ result.bannerSwitches }}회
              </template>
            </span>
          </div>
          <button
            type="button"
            class="copy-btn"
            @click="emit('copySchedule', buildScheduleText())"
          >
            스케줄 복사
          </button>
        </div>

        <div class="epic-chain">
          <template v-for="(item, idx) in epicsInPath" :key="item.step">
            <span v-if="idx > 0" class="chain-arrow">→</span>
            <span
              class="chain-chip"
              :class="{ 'chain-chip-target': selectedModules.has(item.result.module!.id) }"
            >
              <span class="slot-dot" :class="SLOT_MAP[item.result.module!.slot].dotClass"></span>
              {{ item.result.module!.name }}
              <span class="chain-owned-after mono">{{ item.ownedAfter }}개</span>
              <span
                v-if="effectiveBannerMode === 'mixed'"
                class="chain-banner-tag"
                :class="item.banner === 'pickup' ? 'chain-banner-pickup' : 'chain-banner-std'"
              >
                {{ item.banner === 'pickup' ? '픽업' : '표준' }}
              </span>
              <span class="chain-step">@{{ item.step }}뽑 · {{ (item.step * 20).toLocaleString() }}💎</span>
            </span>
          </template>
        </div>
      </div>

      <div class="phase-list">
        <div
          v-for="(phase, idx) in phases"
          :key="`${phase.start}-${phase.end}-${phase.banner}-${phase.banOn}`"
          class="phase-card"
          :class="{
            'phase-card-ban': phase.banOn,
            'phase-card-pickup': showBannerTags && phase.banner === 'pickup',
          }"
        >
          <div class="phase-header">
            <div class="phase-title-group">
              <span class="phase-range">
                {{ idx + 1 }}.
                {{
                  phase.start === phase.end
                    ? `${phase.start}번째 뽑기 (${phase.items.length}번)`
                    : `${phase.start}~${phase.end}번째 뽑기 (${phase.items.length}번)`
                }}
              </span>
              <span
                v-if="showBannerTags"
                class="banner-badge"
                :class="phase.banner === 'pickup' ? 'banner-pickup' : 'banner-std'"
              >
                {{ phase.banner === 'pickup' ? '픽업 배너' : '표준 배너' }}
              </span>
              <span v-if="phase.banOn" class="ban-badge ban-on">
                방어구 금지 ON: 체력 재생, 방어 %, 절대 방어
              </span>
              <span v-else class="ban-badge ban-off">방어구 금지 OFF (금지 없음)</span>
            </div>
            <span
              v-if="phase.items.some((i) => i.result.shifted)"
              class="shift-count"
            >
              난수 분기 ⚡ {{ phase.items.filter((i) => i.result.shifted).length }}회 발생
            </span>
          </div>

          <div class="phase-items">
            <template v-if="phase.items.length <= 60">
              <template v-for="(item, itemIdx) in phase.items" :key="item.step">
                <span v-if="itemIdx > 0" class="item-slash">/</span>
                <span
                  v-if="item.result.rarity === 'epic' && item.result.module"
                  class="item-epic"
                  :class="{
                    'item-epic-target': selectedModules.has(item.result.module.id),
                  }"
                >
                  {{ item.step }}. ★{{ item.result.module.name }}(에픽)
                </span>
                <span v-else class="item-normal">
                  {{ item.step }}. {{ SLOT_MAP[item.result.slotId].name }}({{
                    item.result.rarity === 'rare' ? '희귀' : '일반'
                  }})<span v-if="item.result.shifted" class="shift-mark" title="난수 시프트 발생">⚡</span>
                </span>
              </template>
            </template>
            <template v-else>
              <template
                v-for="item in phase.items.filter((i) => i.result.rarity === 'epic' && i.result.module)"
                :key="item.step"
              >
                <span
                  class="item-epic"
                  :class="{
                    'item-epic-target': selectedModules.has(item.result.module!.id),
                  }"
                >
                  {{ item.step }}. ★{{ item.result.module!.name }}(에픽)
                </span>
              </template>
              <span class="item-normal">
                일반/희귀
                {{ phase.items.filter((i) => i.result.rarity !== 'epic').length.toLocaleString() }}회
                (총 {{ phase.items.length.toLocaleString() }}뽑 구간)
              </span>
            </template>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.optimizer-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section-top {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-subtle);
}

@media (min-width: 1024px) {
  .section-top {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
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
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #a5b4fc;
}

.title-badge-pickup {
  background: rgba(168, 85, 247, 0.2);
  border-color: rgba(192, 132, 252, 0.45);
  color: #e9d5ff;
}

.title-badge-mixed {
  background: linear-gradient(90deg, rgba(79, 70, 229, 0.28), rgba(168, 85, 247, 0.3));
  border-color: rgba(192, 132, 252, 0.5);
  color: #f3e8ff;
}

.title-badge-std {
  background: rgba(30, 41, 59, 0.85);
  border-color: rgba(100, 116, 139, 0.35);
  color: #cbd5e1;
}

.section-sub {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.text-light {
  color: #e2e8f0;
  font-weight: 500;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 14px;
  flex-shrink: 0;
}

.field {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}

.field-label-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 20px;
}

.field-label {
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 20px;
}

.field-hint {
  font-size: 10px;
  color: var(--text-muted);
}

.mode-toggle {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  height: 38px;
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
  padding: 0 12px;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.mode-toggle-btn:hover {
  color: #ffffff;
}

.mode-toggle-btn.active {
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.8);
}

.mode-toggle-btn.active-pickup {
  background: rgba(168, 85, 247, 0.3);
  color: #f3e8ff;
  box-shadow: 0 4px 12px -4px rgba(168, 85, 247, 0.6);
}

.mode-toggle-btn.active-mixed {
  background: linear-gradient(90deg, #4f46e5, #9333ea);
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(147, 51, 234, 0.7);
}

.save-gem-btn {
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid rgba(56, 189, 248, 0.3);
  background: rgba(14, 165, 233, 0.14);
  color: #7dd3fc;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
}

.save-gem-btn:hover {
  background: rgba(14, 165, 233, 0.25);
}

.notice-box {
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(120, 53, 15, 0.24);
  border: 1px solid rgba(245, 158, 11, 0.32);
  color: #fde68a;
  font-size: 12px;
  line-height: 1.45;
}

.field-input {
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.field-input:focus {
  border-color: var(--accent);
}

.budget-input {
  width: 150px;
  font-weight: 600;
}

.empty-box {
  padding: 24px;
  text-align: center;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  font-size: 12px;
  color: var(--text-secondary);
}

.summary-card {
  border-radius: 14px;
  background: var(--bg-inner);
  border: 1px solid rgba(99, 102, 241, 0.3);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.summary-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.summary-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.metric-target {
  font-size: 0.96rem;
  font-weight: 800;
  color: #6ee7b7;
}

.metric-cost {
  font-size: 0.9rem;
  font-weight: 700;
  color: #ffffff;
}

.metric-meta {
  font-size: 12px;
  color: #cbd5e1;
}

.sep {
  color: #475569;
}

.copy-btn {
  padding: 6px 12px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid var(--border-strong);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
}

.copy-btn:hover {
  background: rgba(51, 65, 85, 0.9);
}

.epic-chain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.chain-arrow {
  color: #475569;
  font-size: 12px;
}

.chain-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  background: rgba(19, 28, 51, 0.9);
  border: 1px solid var(--border-strong);
  color: #cbd5e1;
}

.chain-chip-target {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16, 185, 129, 0.4);
  color: #6ee7b7;
}

.chain-step {
  font-size: 10px;
  opacity: 0.8;
}

.chain-owned-after {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(245, 158, 11, 0.2);
  color: #fde68a;
}

.chain-banner-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 5px;
}

.chain-banner-pickup {
  background: rgba(168, 85, 247, 0.28);
  color: #e9d5ff;
}

.chain-banner-std {
  background: rgba(71, 85, 105, 0.45);
  color: #cbd5e1;
}

.phase-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.phase-card {
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.78);
  border: 1px solid var(--border-subtle);
  padding: 12px 14px;
}

.phase-card-pickup {
  border-color: rgba(168, 85, 247, 0.35);
}

.phase-card-ban {
  border-color: rgba(244, 63, 94, 0.3);
}

.banner-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid transparent;
}

.banner-pickup {
  background: rgba(168, 85, 247, 0.2);
  border-color: rgba(192, 132, 252, 0.45);
  color: #e9d5ff;
}

.banner-std {
  background: rgba(59, 130, 246, 0.14);
  border-color: rgba(96, 165, 250, 0.35);
  color: #bfdbfe;
}

.phase-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.phase-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.phase-range {
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
}

.ban-badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid transparent;
}

.ban-on {
  background: rgba(244, 63, 94, 0.15);
  border-color: rgba(244, 63, 94, 0.38);
  color: #fda4af;
  font-weight: 700;
}

.ban-off {
  background: rgba(51, 65, 85, 0.45);
  border-color: rgba(100, 116, 139, 0.45);
  color: #cbd5e1;
  font-weight: 600;
}

.shift-count {
  font-size: 11px;
  font-weight: 600;
  color: #fda4af;
}

.phase-items {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 6px;
  font-size: 11px;
  line-height: 1.5;
}

.item-slash {
  color: #334155;
}

.item-normal {
  color: var(--text-secondary);
}

.shift-mark {
  color: #fb7185;
  font-weight: 700;
}

.item-epic {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 6px;
  font-weight: 700;
  background: rgba(99, 102, 241, 0.22);
  border: 1px solid rgba(99, 102, 241, 0.4);
  color: #c7d2fe;
}

.item-epic-target {
  background: rgba(16, 185, 129, 0.24);
  border-color: rgba(16, 185, 129, 0.45);
  color: #a7f3d0;
}
</style>
