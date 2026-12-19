<script setup lang="ts">
import { computed } from 'vue'
import { MODULES, SLOTS } from '@/data/modules'
import type { ModuleItem, SlotId } from '@/types/module'

const props = defineProps<{
  selectedModules: Set<string>
  modules?: ModuleItem[]
}>()

const emit = defineEmits<{
  toggle: [id: string]
  selectAll: []
  selectNone: []
}>()

const modulesBySlot = computed<Record<SlotId, ModuleItem[]>>(() => {
  const list = props.modules ?? MODULES
  return {
    cannon: list.filter((m) => m.slot === 'cannon'),
    armor: list.filter((m) => m.slot === 'armor'),
    generator: list.filter((m) => m.slot === 'generator'),
    core: list.filter((m) => m.slot === 'core'),
  }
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
        </button>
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
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
