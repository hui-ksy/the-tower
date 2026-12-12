<script setup lang="ts">
import { SLOT_MAP } from '@/data/modules'
import type { BaselineEpic } from '@/types/module'

const props = defineProps<{
  epics: BaselineEpic[]
  previewCount: number
  selectedModules: Set<string>
}>()

const emit = defineEmits<{
  'update:previewCount': [count: number]
}>()

const COUNTS = [50, 100, 200] as const

function isTarget(id: string) {
  return props.selectedModules.has(id)
}
</script>

<template>
  <section class="card-surface panel">
    <div class="panel-header">
      <div class="tag-group">
        <span class="tag-primary">표준 배너</span>
        <span class="tag-muted">에픽 28종</span>
      </div>
      <div class="segmented">
        <button
          v-for="cnt in COUNTS"
          :key="cnt"
          type="button"
          class="seg-btn"
          :class="{ active: previewCount === cnt }"
          @click="emit('update:previewCount', cnt)"
        >
          {{ cnt }}뽑
        </button>
      </div>
    </div>

    <div class="summary-box">
      <div>
        <div class="summary-label">기본 경로 (금지 없음) 다음 에픽</div>
        <div class="summary-value-primary">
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

.tag-muted {
  font-size: 12px;
  font-weight: 500;
  padding: 4px 9px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  color: #cbd5e1;
}

.segmented {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.seg-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.seg-btn:hover {
  color: #ffffff;
}

.seg-btn.active {
  background: #4f46e5;
  color: #ffffff;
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
}

.summary-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.summary-value-primary {
  margin-top: 3px;
  font-size: 0.9rem;
  font-weight: 700;
  color: #a5b4fc;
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

.gem-cost {
  font-size: 11px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
</style>
