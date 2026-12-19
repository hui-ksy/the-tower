<script setup lang="ts">
import { computed, ref } from 'vue'
import { MODULES, SLOT_MAP } from '@/data/modules'
import type { EarliestEpicHit, ModuleItem } from '@/types/module'

const props = defineProps<{
  earliestEpic: Record<string, EarliestEpicHit>
  selectedModules: Set<string>
  modules?: ModuleItem[]
}>()

type ReachFilter = 'all' | 'reachable' | 'selected'
const filter = ref<ReachFilter>('all')

const activeModules = computed(() => props.modules ?? MODULES)

const allItems = computed(() =>
  activeModules.value.map((mod) => ({
    module: mod,
    hit: props.earliestEpic[mod.id] ?? null,
  })),
)

const reachableCount = computed(() => allItems.value.filter((i) => i.hit !== null).length)
const unreachableCount = computed(() => activeModules.value.length - reachableCount.value)

const filteredItems = computed(() => {
  let list = allItems.value
  if (filter.value === 'reachable') {
    list = list.filter((i) => i.hit !== null)
  } else if (filter.value === 'selected') {
    list = list.filter((i) => props.selectedModules.has(i.module.id))
  }
  return [...list].sort((a, b) => {
    if (a.hit && b.hit) return a.hit.pull - b.hit.pull
    if (a.hit) return -1
    if (b.hit) return 1
    return a.module.name.localeCompare(b.module.name, 'ko')
  })
})
</script>

<template>
  <section class="card-surface reach-section">
    <div class="reach-header">
      <div>
        <h2 class="reach-title">전체 {{ activeModules.length }}종 에픽 최단 도달 탐색</h2>
        <p class="reach-sub">
          현재 예산 내에서 방어구 3종 금지 전환을 활용했을 때 각 에픽 모듈을 가장 빠르게 획득할 수 있는 회차와 보석 비용입니다.
        </p>
      </div>
      <div class="filter-group">
        <button
          type="button"
          class="filter-btn"
          :class="{ active: filter === 'all' }"
          @click="filter = 'all'"
        >
          전체
        </button>
        <button
          type="button"
          class="filter-btn"
          :class="{ active: filter === 'reachable' }"
          @click="filter = 'reachable'"
        >
          예산 내 가능만
        </button>
        <button
          type="button"
          class="filter-btn"
          :class="{ active: filter === 'selected' }"
          @click="filter = 'selected'"
        >
          선택 모듈만
        </button>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-label">전체 에픽</div>
        <div class="stat-val">28종</div>
      </div>
      <div class="stat-box stat-box-ok">
        <div class="stat-label stat-label-ok">예산 내 도달 가능</div>
        <div class="stat-val stat-val-ok">{{ reachableCount }}종</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">예산 내 불가</div>
        <div class="stat-val stat-val-muted">{{ unreachableCount }}종</div>
      </div>
    </div>

    <div class="reach-grid">
      <div v-if="filteredItems.length === 0" class="empty-msg">
        조건에 해당하는 모듈이 없습니다.
      </div>
      <div
        v-for="item in filteredItems"
        :key="item.module.id"
        class="reach-row"
        :class="{
          'reach-row-target': item.hit && selectedModules.has(item.module.id),
          'reach-row-disabled': !item.hit,
        }"
      >
        <div class="reach-left">
          <span class="slot-dot" :class="SLOT_MAP[item.module.slot].dotClass"></span>
          <span
            class="reach-name"
            :class="{ 'reach-name-target': item.hit && selectedModules.has(item.module.id) }"
          >
            {{ item.module.name }}
          </span>
          <span v-if="item.hit" class="ok-pill">가능</span>
        </div>

        <div v-if="item.hit" class="reach-right mono">
          <span class="reach-pull">{{ item.hit.pull }}회</span>
          <span class="reach-sep">·</span>
          <span class="reach-gems">{{ item.hit.gems.toLocaleString() }}💎</span>
        </div>
        <span v-else class="reach-none">예산 내 불가</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.reach-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.reach-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (min-width: 640px) {
  .reach-header {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.reach-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #ffffff;
}

.reach-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.filter-btn {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: rgba(30, 41, 59, 0.85);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.filter-btn:hover {
  color: #ffffff;
}

.filter-btn.active {
  background: #4f46e5;
  color: #ffffff;
  font-weight: 600;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  text-align: center;
}

.stat-box {
  padding: 10px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.stat-box-ok {
  background: rgba(6, 78, 59, 0.28);
  border-color: rgba(16, 185, 129, 0.3);
}

.stat-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.stat-label-ok {
  color: rgba(110, 231, 183, 0.85);
}

.stat-val {
  margin-top: 3px;
  font-size: 0.95rem;
  font-weight: 700;
  color: #ffffff;
}

.stat-val-ok {
  color: #6ee7b7;
}

.stat-val-muted {
  color: var(--text-secondary);
}

.reach-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

@media (min-width: 768px) {
  .reach-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.empty-msg {
  grid-column: 1 / -1;
  text-align: center;
  padding: 24px 0;
  font-size: 12px;
  color: var(--text-muted);
}

.reach-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.7);
  border: 1px solid var(--border-subtle);
}

.reach-row-target {
  background: rgba(6, 78, 59, 0.26);
  border-color: rgba(16, 185, 129, 0.35);
}

.reach-row-disabled {
  background: rgba(7, 11, 20, 0.42);
  opacity: 0.6;
}

.reach-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.reach-name {
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.reach-name-target {
  color: #a7f3d0;
}

.ok-pill {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  flex-shrink: 0;
}

.reach-right {
  font-size: 11px;
  flex-shrink: 0;
}

.reach-pull {
  color: #a5b4fc;
  font-weight: 700;
}

.reach-sep {
  color: #475569;
  margin: 0 5px;
}

.reach-gems {
  color: #cbd5e1;
}

.reach-none {
  font-size: 11px;
  color: var(--text-muted);
  flex-shrink: 0;
}
</style>
