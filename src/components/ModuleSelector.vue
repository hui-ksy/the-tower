<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  getModuleUniqueDesc,
  getTierKeyFromRarity,
  MODULE_TIER_META,
  type ModuleTierKey,
} from '@/data/moduleDescriptions'
import { getEpicCopiesForRarity, getModuleRarityName } from '@/data/moduleOptions'
import { MODULES, SLOT_MAP, SLOTS } from '@/data/modules'
import type { ModuleItem, SavedModuleItem, SlotId } from '@/types/module'

interface OwnedModuleSummary {
  copies: number
  maxRarity: number
  breakdown: string
}

interface TooltipPosition {
  left: number
  top: number
  placement: 'top' | 'bottom'
}

const EMPTY_OWNED_SUMMARY: OwnedModuleSummary = {
  copies: 0,
  maxRarity: 0,
  breakdown: '',
}

const TOOLTIP_WIDTH = 320
const TOOLTIP_ESTIMATED_HEIGHT = 240
const VIEWPORT_MARGIN = 12
const TOOLTIP_GAP = 10

const props = defineProps<{
  selectedModules: Set<string>
  modules?: ModuleItem[]
  ownedModules?: SavedModuleItem[]
  plannedGains?: Record<number, number>
}>()

const emit = defineEmits<{
  toggle: [id: string]
  selectAll: []
  selectNone: []
}>()

const hoveredMod = ref<ModuleItem | null>(null)
const tooltipPos = ref<TooltipPosition | null>(null)

const modulesBySlot = computed<Record<SlotId, ModuleItem[]>>(() => {
  const list = props.modules ?? MODULES
  return {
    cannon: list.filter((m) => m.slot === 'cannon'),
    armor: list.filter((m) => m.slot === 'armor'),
    generator: list.filter((m) => m.slot === 'generator'),
    core: list.filter((m) => m.slot === 'core'),
  }
})

const ownedByInfoIndex = computed<Map<number, OwnedModuleSummary>>(() => {
  const grouped = new Map<number, { copies: number; maxRarity: number; rarityCounts: Map<number, number> }>()
  for (const item of props.ownedModules ?? []) {
    const copies = getEpicCopiesForRarity(item.rarity)
    if (copies <= 0) continue
    let entry = grouped.get(item.infoIndex)
    if (!entry) {
      entry = { copies: 0, maxRarity: 0, rarityCounts: new Map() }
      grouped.set(item.infoIndex, entry)
    }
    entry.copies += copies
    if (item.rarity > entry.maxRarity) entry.maxRarity = item.rarity
    entry.rarityCounts.set(item.rarity, (entry.rarityCounts.get(item.rarity) ?? 0) + 1)
  }

  const summary = new Map<number, OwnedModuleSummary>()
  for (const [infoIndex, entry] of grouped.entries()) {
    const breakdown = Array.from(entry.rarityCounts.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([rarity, count]) => `${getModuleRarityName(rarity)} ×${count}`)
      .join(', ')
    summary.set(infoIndex, {
      copies: entry.copies,
      maxRarity: entry.maxRarity,
      breakdown,
    })
  }
  return summary
})

function getOwnedSummary(infoIndex: number): OwnedModuleSummary {
  return ownedByInfoIndex.value.get(infoIndex) ?? EMPTY_OWNED_SUMMARY
}

function getPlannedGain(infoIndex: number): number {
  return props.plannedGains?.[infoIndex] ?? 0
}

function getOwnedBadgeClass(infoIndex: number): string {
  if (getPlannedGain(infoIndex) > 0) return 'owned-gained'
  const info = getOwnedSummary(infoIndex)
  if (info.copies <= 0) return 'owned-zero'
  if (info.maxRarity >= 10) return 'owned-ancestral'
  return 'owned-has'
}

const hoveredGain = computed(() =>
  hoveredMod.value ? getPlannedGain(hoveredMod.value.infoIndex) : 0,
)

const hoveredOwned = computed(() =>
  hoveredMod.value ? getOwnedSummary(hoveredMod.value.infoIndex) : EMPTY_OWNED_SUMMARY,
)

const hoveredDesc = computed(() =>
  hoveredMod.value ? getModuleUniqueDesc(hoveredMod.value.infoIndex) : null,
)

const hoveredTierKey = computed<ModuleTierKey | null>(() =>
  getTierKeyFromRarity(hoveredOwned.value.maxRarity),
)

const hoveredDescParts = computed<{ text: string; isValue: boolean }[]>(() => {
  const desc = hoveredDesc.value
  if (!desc) return []
  const tierKey = hoveredTierKey.value
  const valueText = tierKey ? desc.values[tierKey] : `${desc.values.epic}~${desc.values.ancestral}`
  const segments = desc.desc.split('{v}')
  const out: { text: string; isValue: boolean }[] = []
  segments.forEach((seg, idx) => {
    if (seg) out.push({ text: seg, isValue: false })
    if (idx < segments.length - 1) out.push({ text: valueText, isValue: true })
  })
  return out
})

const tooltipInlineStyle = computed(() => {
  const pos = tooltipPos.value
  if (!pos) return {}
  return {
    left: `${pos.left}px`,
    top: `${pos.top}px`,
    transform: pos.placement === 'top' ? 'translateY(-100%)' : 'translateY(0)',
  }
})

function showTooltip(mod: ModuleItem, event: Event) {
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const vw = window.innerWidth
  const width = Math.min(TOOLTIP_WIDTH, vw - VIEWPORT_MARGIN * 2)
  const centerX = rect.left + rect.width / 2
  const clampedLeft = Math.max(
    VIEWPORT_MARGIN,
    Math.min(centerX - width / 2, vw - VIEWPORT_MARGIN - width),
  )
  const showBelow = rect.top < TOOLTIP_ESTIMATED_HEIGHT + TOOLTIP_GAP + VIEWPORT_MARGIN
  hoveredMod.value = mod
  tooltipPos.value = {
    left: clampedLeft,
    top: showBelow ? rect.bottom + TOOLTIP_GAP : rect.top - TOOLTIP_GAP,
    placement: showBelow ? 'bottom' : 'top',
  }
}

function hideTooltip() {
  hoveredMod.value = null
  tooltipPos.value = null
}

onMounted(() => {
  window.addEventListener('scroll', hideTooltip, { capture: true, passive: true })
  window.addEventListener('resize', hideTooltip, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('scroll', hideTooltip, { capture: true })
  window.removeEventListener('resize', hideTooltip)
})
</script>

<template>
  <section class="card-surface panel">
    <div class="panel-header">
      <div>
        <h2 class="panel-title">목표 에픽 모듈 선택</h2>
        <p class="panel-sub">원하는 모듈을 체크하면 해당 모듈을 최다·최소 비용으로 뽑는 경로를 탐색합니다.</p>
      </div>
      <div class="action-group">
        <button type="button" class="action-btn" @click="emit('selectAll')">모두 선택</button>
        <button type="button" class="action-btn" @click="emit('selectNone')">선택 해제</button>
        <span class="count-badge">{{ selectedModules.size }}종 선택</span>
      </div>
    </div>

    <div class="module-grid">
      <div v-for="slot in SLOTS" :key="slot.id" class="slot-col">
        <div class="slot-header">
          <span class="slot-name">
            <span class="slot-dot" :class="slot.dotClass"></span>
            {{ slot.name }}
          </span>
          <span class="slot-count">{{ modulesBySlot[slot.id].length }}종</span>
        </div>

        <button
          v-for="mod in modulesBySlot[slot.id]"
          :key="mod.id"
          type="button"
          class="mod-btn"
          :class="{ checked: selectedModules.has(mod.id) }"
          @click="emit('toggle', mod.id)"
          @mouseenter="showTooltip(mod, $event)"
          @mouseleave="hideTooltip"
          @focus="showTooltip(mod, $event)"
          @blur="hideTooltip"
        >
          <span class="checkbox" :class="{ checked: selectedModules.has(mod.id) }">
            <svg
              v-if="selectedModules.has(mod.id)"
              class="check-icon"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <span class="mod-name">{{ mod.name }}</span>
          <span
            class="owned-count mono"
            :class="getOwnedBadgeClass(mod.infoIndex)"
            :title="
              getPlannedGain(mod.infoIndex) > 0
                ? `현재 ${getOwnedSummary(mod.infoIndex).copies}개 + 이번 전략 ${getPlannedGain(mod.infoIndex)}개 = 총 ${getOwnedSummary(mod.infoIndex).copies + getPlannedGain(mod.infoIndex)}개`
                : undefined
            "
          >
            <template v-if="getPlannedGain(mod.infoIndex) > 0">
              {{ getOwnedSummary(mod.infoIndex).copies }}→{{
                getOwnedSummary(mod.infoIndex).copies + getPlannedGain(mod.infoIndex)
              }}개
            </template>
            <template v-else>{{ getOwnedSummary(mod.infoIndex).copies }}개</template>
          </span>
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="hoveredMod && tooltipPos"
        class="mod-tooltip"
        :style="tooltipInlineStyle"
        role="tooltip"
      >
        <div class="tooltip-head">
          <div class="tooltip-title-wrap">
            <span class="slot-dot" :class="SLOT_MAP[hoveredMod.slot].dotClass"></span>
            <div class="tooltip-names">
              <span class="tooltip-ko">{{ hoveredMod.name }}</span>
              <span v-if="hoveredDesc" class="tooltip-en">{{ hoveredDesc.enName }}</span>
            </div>
          </div>
          <span class="tooltip-owned-badge mono" :class="getOwnedBadgeClass(hoveredMod.infoIndex)">
            <template v-if="hoveredGain > 0">
              보유 {{ hoveredOwned.copies }}개 (+{{ hoveredGain }} → {{ hoveredOwned.copies + hoveredGain }}개)
            </template>
            <template v-else>
              {{ hoveredOwned.copies > 0 ? `보유 ${hoveredOwned.copies}개` : '미보유' }}
            </template>
          </span>
        </div>

        <p v-if="hoveredOwned.breakdown" class="tooltip-breakdown">
          {{ hoveredOwned.breakdown }}
        </p>

        <p v-if="hoveredDesc" class="tooltip-desc">
          <template v-for="(part, i) in hoveredDescParts" :key="i">
            <strong
              v-if="part.isValue"
              class="tooltip-value"
              :class="hoveredTierKey ? `tier-text-${hoveredTierKey}` : 'tier-text-range'"
            >
              {{ part.text }}
            </strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
        <p v-else class="tooltip-empty">등록된 고유 효과 설명이 없습니다.</p>

        <div v-if="hoveredDesc" class="tooltip-tiers">
          <div
            v-for="tier in MODULE_TIER_META"
            :key="tier.key"
            class="tier-cell"
            :class="[`tier-${tier.key}`, { active: hoveredTierKey === tier.key }]"
          >
            <span class="tier-label">{{ tier.label }}</span>
            <span class="tier-val mono">{{ hoveredDesc.values[tier.key] }}</span>
          </div>
        </div>
      </div>
    </Teleport>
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
  gap: 10px;
  margin-bottom: 14px;
}

.panel-title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 700;
  color: #ffffff;
}

.panel-sub {
  margin: 3px 0 0;
  font-size: 11px;
  color: var(--text-secondary);
}

.action-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.action-btn {
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.82);
  border: 1px solid var(--border-subtle);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.action-btn:hover {
  background: rgba(51, 65, 85, 0.85);
  color: #ffffff;
}

.count-badge {
  font-size: 11px;
  font-weight: 700;
  color: #a5b4fc;
  margin-left: 4px;
}

.module-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  flex: 1;
}

@media (min-width: 640px) {
  .module-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.slot-col {
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.72);
  border: 1px solid var(--border-subtle);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.slot-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 6px;
  margin-bottom: 2px;
  border-bottom: 1px solid var(--border-subtle);
}

.slot-name {
  font-size: 12px;
  font-weight: 700;
  color: #e2e8f0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.slot-count {
  font-size: 10px;
  color: var(--text-muted);
}

.mod-btn {
  width: 100%;
  text-align: left;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  border: 1px solid transparent;
  background: rgba(15, 23, 42, 0.55);
  color: var(--text-secondary);
  transition: all 0.12s ease;
}

.mod-btn:hover {
  background: rgba(30, 41, 59, 0.85);
  color: #e2e8f0;
}

.mod-btn.checked {
  background: rgba(79, 70, 229, 0.22);
  border-color: rgba(99, 102, 241, 0.5);
  color: #c7d2fe;
}

.checkbox {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid #475569;
  background: #070b14;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.checkbox.checked {
  background: #6366f1;
  border-color: #818cf8;
  color: #ffffff;
}

.check-icon {
  width: 10px;
  height: 10px;
}

.mod-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.owned-count {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 5px;
  border: 1px solid transparent;
}

.owned-zero {
  color: var(--text-muted);
  background: rgba(15, 23, 42, 0.5);
  border-color: rgba(148, 163, 184, 0.1);
}

.owned-has {
  color: #e2e8f0;
  background: rgba(51, 65, 85, 0.72);
  border-color: rgba(148, 163, 184, 0.24);
}

.owned-ancestral {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.16);
  border-color: rgba(52, 211, 153, 0.36);
}

.owned-gained {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.22);
  border-color: rgba(251, 191, 36, 0.5);
  font-weight: 700;
}

.mod-btn.checked .owned-zero {
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.45);
  border-color: rgba(129, 140, 248, 0.22);
}

.mod-btn.checked .owned-has {
  color: #f8fafc;
  background: rgba(99, 102, 241, 0.32);
  border-color: rgba(129, 140, 248, 0.42);
}

.mod-tooltip {
  position: fixed;
  z-index: 100;
  pointer-events: none;
  width: min(320px, calc(100vw - 24px));
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(10, 15, 28, 0.96);
  border: 1px solid rgba(148, 163, 184, 0.24);
  backdrop-filter: blur(14px);
  box-shadow: 0 18px 40px -12px rgba(2, 6, 23, 0.92), 0 0 0 1px rgba(99, 102, 241, 0.14);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tooltip-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.tooltip-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tooltip-names {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.tooltip-ko {
  font-size: 13px;
  font-weight: 700;
  color: #f8fafc;
  line-height: 1.25;
}

.tooltip-en {
  font-size: 10px;
  font-weight: 500;
  color: var(--text-muted);
  line-height: 1.25;
  margin-top: 1px;
}

.tooltip-owned-badge {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid transparent;
}

.tooltip-breakdown {
  margin: -2px 0 0;
  font-size: 11px;
  color: #cbd5e1;
  padding: 4px 8px;
  border-radius: 7px;
  background: rgba(30, 41, 59, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.tooltip-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: #cbd5e1;
  word-break: keep-all;
}

.tooltip-empty {
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
}

.tooltip-value {
  font-weight: 700;
}

.tier-text-epic { color: #d8b4fe; }
.tier-text-legendary { color: #fcd34d; }
.tier-text-mythic { color: #fda4af; }
.tier-text-ancestral { color: #6ee7b7; }
.tier-text-range { color: #a5b4fc; }

.tooltip-tiers {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
  padding-top: 2px;
}

.tier-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 4px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.14);
  text-align: center;
}

.tier-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
}

.tier-val {
  font-size: 11px;
  font-weight: 700;
  color: #cbd5e1;
  font-variant-numeric: tabular-nums;
}

.tier-epic.active {
  background: rgba(168, 85, 247, 0.18);
  border-color: rgba(192, 132, 252, 0.65);
}
.tier-epic.active .tier-label,
.tier-epic.active .tier-val {
  color: #e9d5ff;
}

.tier-legendary.active {
  background: rgba(245, 158, 11, 0.18);
  border-color: rgba(251, 191, 36, 0.65);
}
.tier-legendary.active .tier-label,
.tier-legendary.active .tier-val {
  color: #fef3c7;
}

.tier-mythic.active {
  background: rgba(244, 63, 94, 0.18);
  border-color: rgba(251, 113, 133, 0.65);
}
.tier-mythic.active .tier-label,
.tier-mythic.active .tier-val {
  color: #ffe4e6;
}

.tier-ancestral.active {
  background: rgba(16, 185, 129, 0.2);
  border-color: rgba(52, 211, 153, 0.7);
}
.tier-ancestral.active .tier-label,
.tier-ancestral.active .tier-val {
  color: #d1fae5;
}
</style>
