<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { SLOT_MAP } from '@/data/modules'
import type { BaselineEpic } from '@/types/module'

const MIN_GEMS = 20
const MAX_GEMS = 200000

const props = defineProps<{
  epics: BaselineEpic[]
  previewGems: number
  banOn?: boolean
  bannerView?: 'standard' | 'pickup'
  hasPickupBanner?: boolean
  selectedModules: Set<string>
  bannerLabel?: string
  epicPoolCount?: number
}>()

const emit = defineEmits<{
  'update:previewGems': [gems: number]
  'update:banOn': [banOn: boolean]
  'update:bannerView': [view: 'standard' | 'pickup']
}>()

const isBanOn = computed(() => Boolean(props.banOn))
const hasPickup = computed(() => Boolean(props.hasPickupBanner))
const activeBannerView = computed<'standard' | 'pickup'>(() =>
  hasPickup.value && props.bannerView === 'pickup' ? 'pickup' : 'standard',
)

function selectStandardNormal() {
  emit('update:banOn', false)
  emit('update:bannerView', 'standard')
}

function selectPickupNormal() {
  emit('update:banOn', false)
  emit('update:bannerView', 'pickup')
}

function selectBanMode(view?: 'standard' | 'pickup') {
  emit('update:banOn', true)
  if (view) {
    emit('update:bannerView', view)
  }
}

const summaryLabelText = computed(() => {
  if (isBanOn.value) {
    if (hasPickup.value) {
      return activeBannerView.value === 'pickup'
        ? '방어구 3종 밴 · 픽업 배너 다음 에픽'
        : '방어구 3종 밴 · 표준 배너 다음 에픽'
    }
    return '방어구 3종 밴 (체력 재생·방어 %·절대 방어) 다음 에픽'
  }
  if (hasPickup.value) {
    return activeBannerView.value === 'pickup'
      ? '픽업 배너 (금지 없음) 다음 에픽'
      : '표준뽑기 배너 (금지 없음) 다음 에픽'
  }
  return '그냥 뽑기 (금지 없음) 다음 에픽'
})

const gemsDraft = ref(String(props.previewGems))
const previewCount = computed(() => Math.max(1, Math.floor(props.previewGems / 20)))

watch(
  () => props.previewGems,
  (val) => {
    if (String(val) !== gemsDraft.value) {
      gemsDraft.value = String(val)
    }
  },
)

function clampGems(raw: number): number {
  if (Number.isNaN(raw)) return 6000
  return Math.max(MIN_GEMS, Math.min(MAX_GEMS, Math.floor(raw)))
}

let inputTimer: number | null = null
function onGemsInput(event: Event) {
  const valStr = (event.target as HTMLInputElement).value
  gemsDraft.value = valStr
  const parsed = parseInt(valStr, 10)
  if (inputTimer !== null) window.clearTimeout(inputTimer)
  if (!Number.isNaN(parsed) && parsed >= MIN_GEMS) {
    const next = Math.min(MAX_GEMS, parsed)
    inputTimer = window.setTimeout(() => {
      emit('update:previewGems', next)
    }, 180)
  }
}

function commitGems() {
  if (inputTimer !== null) {
    window.clearTimeout(inputTimer)
    inputTimer = null
  }
  const parsed = parseInt(gemsDraft.value, 10)
  const clamped = clampGems(parsed)
  gemsDraft.value = String(clamped)
  emit('update:previewGems', clamped)
}

function isTarget(id: string) {
  return props.selectedModules.has(id)
}
</script>

<template>
  <section class="card-surface panel">
    <div class="panel-header">
      <div class="tag-group">
        <span class="tag-primary">표준 배너</span>
        <span v-if="hasPickup" class="tag-pickup">{{ bannerLabel }}</span>
        <span class="tag-muted">에픽 {{ epicPoolCount ?? 28 }}종</span>
      </div>
      <div class="gems-control">
        <input
          type="number"
          step="20"
          :min="MIN_GEMS"
          :max="MAX_GEMS"
          :value="gemsDraft"
          aria-label="조회 보석 수"
          class="gems-input mono"
          @input="onGemsInput"
          @blur="commitGems"
          @keyup.enter="commitGems"
        />
        <span class="gems-unit">보석 ({{ previewCount.toLocaleString() }}뽑)</span>
      </div>
    </div>

    <div class="mode-toggle" role="group" aria-label="기본 뽑기 방식 선택">
      <button
        type="button"
        class="mode-toggle-btn"
        :class="{ active: !isBanOn && activeBannerView === 'standard' }"
        :aria-pressed="!isBanOn && activeBannerView === 'standard'"
        @click="selectStandardNormal"
      >
        {{ hasPickup ? '표준뽑기 배너' : '그냥 뽑기' }}
      </button>
      <button
        v-if="hasPickup"
        type="button"
        class="mode-toggle-btn"
        :class="{ 'active-pickup': !isBanOn && activeBannerView === 'pickup' }"
        :aria-pressed="!isBanOn && activeBannerView === 'pickup'"
        @click="selectPickupNormal"
      >
        픽업 배너
      </button>
      <button
        type="button"
        class="mode-toggle-btn"
        :class="{ 'active-ban': isBanOn }"
        :aria-pressed="isBanOn"
        @click="selectBanMode()"
      >
        {{ hasPickup ? '방어구 3종 밴' : '방어구 3종 밴 뽑기' }}
      </button>
    </div>

    <div
      v-if="hasPickup && isBanOn"
      class="ban-banner-subtoggle"
      role="group"
      aria-label="방어구 3종 밴 배너 구분"
    >
      <button
        type="button"
        class="subtoggle-btn"
        :class="{ active: activeBannerView === 'standard' }"
        @click="selectBanMode('standard')"
      >
        방어구 3종 · 표준 배너
      </button>
      <button
        type="button"
        class="subtoggle-btn"
        :class="{ 'active-pickup': activeBannerView === 'pickup' }"
        @click="selectBanMode('pickup')"
      >
        방어구 3종 · 픽업 배너
      </button>
    </div>

    <div
      class="summary-box"
      :class="{
        'summary-box-ban': isBanOn,
        'summary-box-pickup': !isBanOn && activeBannerView === 'pickup',
      }"
    >
      <div>
        <div
          class="summary-label"
          :class="{
            'summary-label-ban': isBanOn,
            'summary-label-pickup': !isBanOn && activeBannerView === 'pickup',
          }"
        >
          {{ summaryLabelText }}
        </div>
        <div
          class="summary-value-primary"
          :class="{
            'summary-value-ban': isBanOn,
            'summary-value-pickup': !isBanOn && activeBannerView === 'pickup',
          }"
        >
          <template v-if="epics.length > 0">
            {{ epics[0]!.pull }}번째 · {{ epics[0]!.module.name }}
            ({{ epics[0]!.gems.toLocaleString() }}보석)
          </template>
          <template v-else>{{ previewCount }}뽑 내 에픽 없음</template>
        </div>
      </div>
      <div class="summary-right">
        <div class="summary-label">구간 내 총 에픽</div>
        <div class="summary-value">{{ epics.length }}개 ({{ previewCount }}뽑)</div>
      </div>
    </div>

    <div class="epic-list">
      <div v-if="epics.length === 0" class="empty-state">
        선택된 구간 내에 예정된 에픽이 없습니다.
      </div>
      <div
        v-for="item in epics"
        :key="item.pull"
        class="epic-row"
        :class="{ 'epic-row-target': isTarget(item.module.id) }"
      >
        <div class="epic-left">
          <span class="pull-num mono">{{ item.pull }}뽑</span>
          <span class="slot-badge" :class="SLOT_MAP[item.module.slot].badgeClass">
            {{ SLOT_MAP[item.module.slot].name }}
          </span>
          <span class="epic-name" :class="{ 'epic-name-target': isTarget(item.module.id) }">
            {{ item.module.name }}
          </span>
          <span v-if="item.forcedEpic" class="pity-pill">천장</span>
          <span v-if="isTarget(item.module.id)" class="target-pill">목표</span>
        </div>
        <span class="gem-cost mono">{{ item.gems.toLocaleString() }}💎</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.tag-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.tag-primary {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(129, 140, 248, 0.35);
  color: #a5b4fc;
}

.tag-pickup {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(192, 132, 252, 0.18);
  border: 1px solid rgba(192, 132, 252, 0.42);
  color: #e9d5ff;
}

.tag-muted {
  font-size: 12px;
  font-weight: 500;
  padding: 4px 9px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  color: #cbd5e1;
}

.gems-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.gems-input {
  width: 96px;
  height: 30px;
  padding: 0 9px;
  border-radius: 9px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  outline: none;
}

.gems-input:focus {
  border-color: var(--accent);
}

.gems-unit {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.mode-toggle {
  display: flex;
  align-items: stretch;
  width: 100%;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  margin-bottom: 12px;
}

.mode-toggle-btn {
  flex: 1 1 0;
  min-width: 0;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  min-height: 30px;
  padding: 5px 10px;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
  line-height: 1.25;
  text-align: center;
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
  background: rgba(168, 85, 247, 0.28);
  border-color: rgba(192, 132, 252, 0.55);
  color: #f3e8ff;
  box-shadow: 0 4px 12px -4px rgba(168, 85, 247, 0.55);
}

.mode-toggle-btn.active-ban {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(245, 158, 11, 0.45);
  color: #fde68a;
  box-shadow: 0 4px 12px -4px rgba(245, 158, 11, 0.45);
}

.ban-banner-subtoggle {
  display: flex;
  align-items: stretch;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: rgba(120, 53, 15, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.28);
  margin-top: -6px;
  margin-bottom: 12px;
}

.subtoggle-btn {
  flex: 1 1 0;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.subtoggle-btn:hover {
  color: #ffffff;
}

.subtoggle-btn.active {
  background: rgba(245, 158, 11, 0.22);
  border-color: rgba(245, 158, 11, 0.45);
  color: #fde68a;
}

.subtoggle-btn.active-pickup {
  background: rgba(168, 85, 247, 0.26);
  border-color: rgba(192, 132, 252, 0.52);
  color: #f3e8ff;
}

.summary-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.summary-box-ban {
  background: rgba(120, 53, 15, 0.18);
  border-color: rgba(245, 158, 11, 0.38);
}

.summary-box-pickup {
  background: rgba(88, 28, 135, 0.18);
  border-color: rgba(192, 132, 252, 0.4);
}

.summary-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.summary-label-ban {
  color: #fcd34d;
}

.summary-label-pickup {
  color: #d8b4fe;
}

.summary-value-primary {
  margin-top: 3px;
  font-size: 0.9rem;
  font-weight: 700;
  color: #a5b4fc;
}

.summary-value-ban {
  color: #fde68a;
}

.summary-value-pickup {
  color: #f3e8ff;
}

.summary-right {
  text-align: right;
  flex-shrink: 0;
}

.summary-value {
  margin-top: 3px;
  font-size: 0.86rem;
  font-weight: 700;
  color: #ffffff;
}

.epic-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 340px;
  padding-right: 4px;
  flex: 1;
}

.empty-state {
  text-align: center;
  padding: 32px 0;
  font-size: 12px;
  color: var(--text-muted);
}

.epic-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.1);
  font-size: 12px;
}

.epic-row-target {
  background: rgba(6, 78, 59, 0.32);
  border-color: rgba(16, 185, 129, 0.4);
}

.epic-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.pull-num {
  font-weight: 700;
  color: #a5b4fc;
  width: 42px;
  flex-shrink: 0;
}

.epic-name {
  font-weight: 600;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.epic-name-target {
  color: #6ee7b7;
}

.target-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.2);
  color: #6ee7b7;
  flex-shrink: 0;
}

.pity-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(245, 158, 11, 0.18);
  color: #fcd34d;
  flex-shrink: 0;
}

.gem-cost {
  font-size: 11px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
</style>
