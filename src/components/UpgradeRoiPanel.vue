<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { RoiGoal, SaveProgressData } from '@/types/module'
import {
  computeLabRecommendations,
  computeUwRecommendations,
  computeWorkshopRecommendations,
  formatCompactNumber,
} from '@/utils/upgradeRoi'

const props = defineProps<{
  progress: SaveProgressData
}>()

const goal = ref<RoiGoal>('eecon')
const BOOST_OPTIONS = [1, 1.5, 2, 3, 4, 5, 6, 7, 8] as const

function detectInitialBoost(speeds: number[]): number {
  const active = speeds.filter((v) => v >= 1)
  if (!active.length) return 1
  const sorted = [...active].sort((a, b) => a - b)
  const med = sorted[Math.floor(sorted.length / 2)] ?? 1
  return BOOST_OPTIONS.reduce((best, cur) =>
    Math.abs(cur - med) < Math.abs(best - med) ? cur : best,
  )
}

const cellBoost = ref<number>(detectInitialBoost(props.progress.labSpeedUpSpeed))

watch(
  () => props.progress.labSpeedUpSpeed,
  (speeds) => {
    cellBoost.value = detectInitialBoost(speeds)
  },
)

const GOALS: Array<{ id: RoiGoal; label: string; desc: string }> = [
  { id: 'eecon', label: '코인/경제 (eEcon)', desc: '코인·셀 파밍 효율을 최우선으로 추천합니다.' },
  { id: 'ehp', label: '생존/체력 (eHP)', desc: '체력·방어·장벽·웨이브 연장 효율을 최우선으로 추천합니다.' },
  { id: 'edamage', label: '공격력 (eDamage)', desc: '공격 속도·치명타·궁극무기 대미지 효율을 최우선으로 추천합니다.' },
]

const currentGoalInfo = computed(() => GOALS.find((g) => g.id === goal.value)!)
const labSpeedLv = computed(() => props.progress.researchLevels[36] ?? 0)
const labSpeedMult = computed(() => 1 + labSpeedLv.value * 0.02)
const totalLabMult = computed(() => labSpeedMult.value * cellBoost.value)
const unlockedUwCount = computed(() => props.progress.uwUnlocked.filter(Boolean).length)

const uwRecs = computed(() => computeUwRecommendations(props.progress, goal.value))
const labRecs = computed(() => computeLabRecommendations(props.progress, goal.value, cellBoost.value))
const wsRecs = computed(() => computeWorkshopRecommendations(props.progress, goal.value))

function tierLabel(tier: 'S' | 'A' | 'B'): string {
  if (tier === 'S') return '최우선'
  if (tier === 'A') return '추천'
  return '보통'
}
</script>

<template>
  <div class="roi-wrapper">
    <!-- Goal Selector & Account Resource Summary -->
    <section class="card-surface roi-header">
      <div class="roi-top">
        <div>
          <h2 class="roi-title">연구 · 워크샵 · 궁극무기 업그레이드 효율 추천</h2>
          <p class="roi-sub">{{ currentGoalInfo.desc }}</p>
        </div>

        <div class="goal-toggle" role="group" aria-label="효율 기준 선택">
          <button
            v-for="g in GOALS"
            :key="g.id"
            type="button"
            class="goal-btn"
            :class="{ active: goal === g.id }"
            @click="goal = g.id"
          >
            {{ g.label }}
          </button>
        </div>
      </div>

      <div class="resource-strip">
        <span class="res-chip">
          보유 코인 <strong class="mono text-amber">{{ formatCompactNumber(progress.coins) }}</strong>
        </span>
        <span class="res-chip">
          보유 스톤 <strong class="mono text-emerald">{{ formatCompactNumber(progress.stones) }}</strong>
        </span>
        <span class="res-chip">
          연구 속도 <strong class="mono text-indigo">Lv.{{ labSpeedLv }} (×{{ labSpeedMult.toFixed(2) }})</strong>
        </span>
        <span class="res-chip">
          총 연구 배속 <strong class="mono text-sky">×{{ totalLabMult.toFixed(2) }}</strong>
        </span>
        <span class="res-chip">
          해금 궁극무기 <strong class="mono text-sky">{{ unlockedUwCount }}종</strong>
        </span>
      </div>
    </section>

    <!-- UW & Lab 2-Column Grid -->
    <div class="roi-grid">
      <!-- UW Recommendations -->
      <section class="card-surface roi-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">궁극무기 스톤 효율</h3>
            <p class="card-sub">실제 다음 레벨 스톤 비용 대비 상승률 기준</p>
          </div>
          <span class="count-pill">{{ uwRecs.length }}개 항목</span>
        </div>

        <div v-if="uwRecs.length === 0" class="empty-msg">
          현재 목표에 해당하는 해금된 궁극무기 업그레이드가 없습니다.
        </div>
        <div v-else class="rec-list">
          <div v-for="(item, idx) in uwRecs" :key="item.id" class="rec-row">
            <div class="rec-main">
              <div class="rec-title-row">
                <span class="rank-num mono">{{ idx + 1 }}</span>
                <span class="tier-badge" :class="`tier-${item.tier}`">{{ tierLabel(item.tier) }}</span>
                <span class="rec-name">{{ item.name }}</span>
                <span class="rec-lv mono">Lv.{{ item.currentLevel }}/{{ item.maxLevel }}</span>
              </div>
              <div class="rec-detail">
                <span class="val-change mono">
                  {{ item.currentValueText }} → <strong>{{ item.nextValueText }}</strong>
                </span>
                <span class="gain-pill mono">+{{ item.gainPct.toFixed(1) }}%</span>
              </div>
              <div v-if="item.note" class="rec-note">⚠ {{ item.note }}</div>
            </div>
            <div class="rec-cost-col">
              <div class="rec-cost mono">{{ item.costText }}</div>
              <span v-if="item.affordable" class="affordable-pill">즉시 가능</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Lab Recommendations -->
      <section class="card-surface roi-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">연구 (Lab) 효율 추천</h3>
            <p class="card-sub">
              연구 속도 ×{{ labSpeedMult.toFixed(2) }} · 셀 {{ cellBoost }}배속 (총 ×{{ totalLabMult.toFixed(2) }}) 반영
            </p>
          </div>
          <div class="boost-group" role="group" aria-label="연구 셀 배속">
            <button
              v-for="b in BOOST_OPTIONS"
              :key="b"
              type="button"
              class="boost-btn mono"
              :class="{ active: cellBoost === b }"
              @click="cellBoost = b"
            >
              {{ b }}x
            </button>
          </div>
        </div>

        <div v-if="labRecs.length === 0" class="empty-msg">
          해당 목표의 주요 연구가 모두 만렙입니다.
        </div>
        <div v-else class="rec-list">
          <div v-for="(item, idx) in labRecs" :key="item.id" class="rec-row">
            <div class="rec-main">
              <div class="rec-title-row">
                <span class="rank-num mono">{{ idx + 1 }}</span>
                <span class="tier-badge" :class="`tier-${item.tier}`">{{ tierLabel(item.tier) }}</span>
                <span class="rec-name">{{ item.name }}</span>
                <span class="rec-lv mono">Lv.{{ item.currentLevel }}/{{ item.maxLevel }}</span>
              </div>
              <div class="rec-detail">
                <span class="group-tag">{{ item.subLabel }}</span>
                <span class="val-change mono">
                  {{ item.currentValueText }} → <strong>{{ item.nextValueText }}</strong>
                </span>
                <span class="gain-pill mono">+{{ item.gainPct.toFixed(1) }}%</span>
              </div>
            </div>
            <div class="rec-cost-col">
              <div class="rec-cost mono">{{ item.costText }}</div>
              <span v-if="item.affordable" class="affordable-pill">즉시 가능</span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Workshop & Enhancement Recommendations -->
    <section class="card-surface roi-card">
      <div class="card-head">
        <div>
          <h3 class="card-title">워크샵 &amp; 강화 (Enhancement) 추천</h3>
          <p class="card-sub">세이브의 현재 워크샵·강화 레벨 기준 코인 투자 우선순위</p>
        </div>
        <span class="count-pill">{{ wsRecs.length }}개 항목</span>
      </div>

      <div v-if="wsRecs.length === 0" class="empty-msg">
        표시할 워크샵/강화 항목이 없습니다.
      </div>
      <div v-else class="ws-grid">
        <div v-for="(item, idx) in wsRecs" :key="item.id" class="rec-row">
          <div class="rec-main">
            <div class="rec-title-row">
              <span class="rank-num mono">{{ idx + 1 }}</span>
              <span class="tier-badge" :class="`tier-${item.tier}`">{{ tierLabel(item.tier) }}</span>
              <span class="rec-name">{{ item.name }}</span>
            </div>
            <div class="rec-detail">
              <span class="group-tag">{{ item.subLabel }}</span>
              <span class="val-change mono">
                {{ item.currentValueText }} → <strong>{{ item.nextValueText }}</strong>
              </span>
            </div>
            <div v-if="item.note" class="rec-note-info">{{ item.note }}</div>
          </div>
          <div class="rec-cost mono">{{ item.costText }}</div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.roi-wrapper {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.roi-header {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.roi-top {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (min-width: 768px) {
  .roi-top {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.roi-title {
  margin: 0;
  font-size: 1.02rem;
  font-weight: 700;
  color: #ffffff;
}

.roi-sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.goal-toggle {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  width: fit-content;
}

.goal-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.goal-btn:hover {
  color: #ffffff;
}

.goal-btn.active {
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.85);
}

.resource-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.res-chip {
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid var(--border-subtle);
  color: #cbd5e1;
}

.text-amber { color: #fcd34d; }
.text-emerald { color: #6ee7b7; }
.text-indigo { color: #a5b4fc; }
.text-sky { color: #7dd3fc; }

.roi-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}

@media (min-width: 1024px) {
  .roi-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.roi-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.card-title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 700;
  color: #ffffff;
}

.card-sub {
  margin: 3px 0 0;
  font-size: 11px;
  color: var(--text-secondary);
}

.count-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.rec-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 460px;
  overflow-y: auto;
  padding-right: 4px;
}

.ws-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

@media (min-width: 768px) {
  .ws-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.rec-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.72);
  border: 1px solid var(--border-subtle);
}

.rec-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.rec-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rank-num {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
  width: 18px;
}

.tier-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid transparent;
}

.tier-S {
  background: rgba(16, 185, 129, 0.18);
  border-color: rgba(16, 185, 129, 0.4);
  color: #6ee7b7;
}

.tier-A {
  background: rgba(99, 102, 241, 0.18);
  border-color: rgba(99, 102, 241, 0.4);
  color: #a5b4fc;
}

.tier-B {
  background: rgba(51, 65, 85, 0.5);
  border-color: rgba(100, 116, 139, 0.4);
  color: #cbd5e1;
}

.rec-name {
  font-size: 12.5px;
  font-weight: 700;
  color: #f1f5f9;
}

.rec-lv {
  font-size: 11px;
  color: var(--text-muted);
}

.rec-detail {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11px;
  padding-left: 24px;
}

.group-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(30, 41, 59, 0.9);
  color: var(--text-secondary);
  font-size: 10px;
}

.val-change {
  color: #cbd5e1;
}

.val-change strong {
  color: #ffffff;
}

.gain-pill {
  font-size: 10px;
  font-weight: 700;
  color: #6ee7b7;
}

.rec-note {
  padding-left: 24px;
  font-size: 11px;
  color: #fcd34d;
}

.rec-note-info {
  padding-left: 24px;
  font-size: 11px;
  color: var(--text-secondary);
}

.rec-cost-col {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

.rec-cost {
  font-size: 11px;
  font-weight: 600;
  color: #a5b4fc;
  white-space: nowrap;
  flex-shrink: 0;
  padding-top: 2px;
}

.affordable-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #6ee7b7;
}

.boost-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.boost-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 10.5px;
  font-weight: 600;
  padding: 3px 7px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.12s ease;
}

.boost-btn:hover {
  color: #ffffff;
}

.boost-btn.active {
  background: #4f46e5;
  color: #ffffff;
}

.empty-msg {
  padding: 28px 0;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}
</style>
