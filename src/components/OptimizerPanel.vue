<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { SLOT_MAP } from '@/data/modules'
import type { OptimizationResult, OptMode } from '@/types/module'
import { groupSchedulePhases } from '@/utils/optimizer'

const MIN_BUDGET = 20
const MAX_BUDGET = 30000

const props = defineProps<{
  budget: number
  optMode: OptMode
  result: OptimizationResult
  selectedModules: Set<string>
  saveGems: number | null
}>()

const emit = defineEmits<{
  'update:budget': [value: number]
  'update:optMode': [value: OptMode]
  run: [budget: number]
  copySchedule: [text: string]
}>()

const budgetDraft = ref(String(props.budget))

watch(
  () => props.budget,
  (val) => {
    if (String(val) !== budgetDraft.value) {
      budgetDraft.value = String(val)
    }
  },
)

const epicsInPath = computed(() =>
  props.result.steps.filter((s) => s.result.rarity === 'epic' && s.result.module !== null),
)

const phases = computed(() => groupSchedulePhases(props.result.steps))

function clampBudget(raw: number): number {
  if (Number.isNaN(raw)) return 2000
  return Math.max(MIN_BUDGET, Math.min(MAX_BUDGET, Math.floor(raw)))
}

function onBudgetInput(event: Event) {
  const valStr = (event.target as HTMLInputElement).value
  budgetDraft.value = valStr
  const parsed = parseInt(valStr, 10)
  if (!Number.isNaN(parsed) && parsed >= MIN_BUDGET) {
    emit('update:budget', Math.min(MAX_BUDGET, parsed))
  }
}

function commitBudget(): number {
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

function onRunClick() {
  const applied = commitBudget()
  emit('run', applied)
}

function onModeChange(event: Event) {
  emit('update:optMode', (event.target as HTMLSelectElement).value as OptMode)
}

function buildScheduleText(): string {
  const res = props.result
  const lines = [
    `[더 타워 모듈 최적 경로] 목표 ${res.targetCount}개 / 전체 ${res.epicCount}개 / ${res.bestGems}보석(${res.bestPulls}뽑)`,
    ...phases.value.map((p, idx) => {
      const range = p.start === p.end ? `${p.start}뽑` : `${p.start}~${p.end}뽑`
      const mode = p.banOn ? '방어구 3종 금지 ON' : '금지 OFF'
      const epics = p.items
        .filter((i) => i.result.rarity === 'epic' && i.result.module)
        .map((i) => `${i.result.module!.name}(@${i.step})`)
        .join(', ')
      return `${idx + 1}. ${range} [${mode}]${epics ? ' -> 에픽: ' + epics : ''}`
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
        </h2>
        <p class="section-sub">
          예산 내에서 매 회차 <strong class="text-light">금지 해제 / 방어구 3종 금지(체력 재생·방어 %·절대 방어)</strong>
          전환을 조합해 최적의 뽑기 순서를 탐색합니다.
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
            @keyup.enter="onRunClick"
          />
        </div>
        <div class="field">
          <label class="field-label" for="input-opt-mode">최적화 우선순위</label>
          <select id="input-opt-mode" :value="optMode" class="field-input" @change="onModeChange">
            <option value="target_first">목표 에픽 최다 → 최소 보석</option>
            <option value="epic_first">전체 에픽 최다 → 최소 보석</option>
          </select>
        </div>
        <button type="button" class="run-btn" @click="onRunClick">
          <svg class="icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          최적 경로 계산
        </button>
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
              <span class="chain-step">@{{ item.step }}뽑</span>
            </span>
          </template>
        </div>
      </div>

      <div class="phase-list">
        <div
          v-for="(phase, idx) in phases"
          :key="`${phase.start}-${phase.end}`"
          class="phase-card"
          :class="{ 'phase-card-ban': phase.banOn }"
        >
          <div class="phase-header">
            <div class="phase-title-group">
              <span class="phase-range">
                {{ idx + 1 }}.
                {{
                  phase.start === phase.end
                    ? `${phase.start}번째 뽑기`
                    : `${phase.start}~${phase.end}번째 뽑기`
                }}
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

@media (min-width: 768px) {
  .section-top {
    flex-direction: row;
    align-items: flex-end;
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
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #a5b4fc;
}

.section-sub {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.text-light {
  color: #e2e8f0;
  font-weight: 500;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.field-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.save-gem-btn {
  padding: 2px 6px;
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
  padding: 8px 12px;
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
  width: 128px;
  font-weight: 600;
}

.run-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 10px;
  border: none;
  background: #4f46e5;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease;
  box-shadow: 0 8px 18px -8px rgba(79, 70, 229, 0.8);
}

.run-btn:hover {
  background: #6366f1;
}

.icon {
  width: 15px;
  height: 15px;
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

.phase-card-ban {
  border-color: rgba(244, 63, 94, 0.3);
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
