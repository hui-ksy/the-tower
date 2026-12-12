<script setup lang="ts">
import type { ParsedSaveInfo } from '@/types/module'

defineProps<{
  saveInfo: ParsedSaveInfo | null
  pity: number
  rarePity: number
}>()

const emit = defineEmits<{
  upload: [file: File]
}>()

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    emit('upload', file)
    input.value = ''
  }
}
</script>

<template>
  <header class="card-surface header-card">
    <div class="header-top">
      <div class="header-title-block">
        <div class="title-row">
          <h1 class="app-title">모듈 미래시 &amp; 방어구 금지 경로 최적화</h1>
          <span
            class="status-pill"
            :class="saveInfo?.hasRealRngState ? 'status-pill-ok' : 'status-pill-idle'"
          >
            {{
              saveInfo
                ? saveInfo.hasRealRngState
                  ? 'playerInfo.dat 연동됨'
                  : `세이브 로드됨 (${saveInfo.method})`
                : '세이브 미연동'
            }}
          </span>
        </div>
        <p class="app-subtitle">
          방어구 일반 옵션 3종(체력 재생·방어 %·절대 방어) 금지 ON/OFF 분기를 탐색해 최소 보석 경로를 계산합니다.
        </p>
      </div>

      <div class="header-actions">
        <label v-if="saveInfo" for="file-upload" class="upload-btn">
          <svg class="icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12"
            />
          </svg>
          다른 .dat 불러오기
        </label>
        <input
          id="file-upload"
          type="file"
          accept=".dat,.bin,.json,.txt"
          class="hidden-input"
          @change="onFileChange"
        />
      </div>
    </div>

    <div v-if="saveInfo" class="save-bar">
      <div class="save-bar-row">
        <div class="chip-list">
          <span class="chip chip-emerald">{{ saveInfo.method }}</span>
          <span v-if="saveInfo.gems !== null" class="chip">
            보석 <strong class="mono text-sky">{{ saveInfo.gems.toLocaleString() }}</strong>
          </span>
          <span class="chip">
            에픽 천장 <strong class="mono text-indigo">{{ pity }}/150</strong>
          </span>
          <span class="chip">
            희귀 천장 <strong class="mono text-sky">{{ rarePity }}/10</strong>
          </span>
          <span v-if="saveInfo.versionNumber !== null" class="chip chip-muted mono">
            v{{ saveInfo.versionNumber }}
          </span>
        </div>
        <span class="file-meta mono">
          {{ saveInfo.fileName }} ({{ (saveInfo.fileSize / 1024).toFixed(1) }} KB)
        </span>
      </div>

      <details class="details-box">
        <summary class="details-summary">파싱 상세 데이터 보기</summary>
        <pre class="details-pre mono">{{ saveInfo.summaryText }}</pre>
      </details>
    </div>
  </header>
</template>

<style scoped>
.header-top {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

@media (min-width: 640px) {
  .header-top {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.header-title-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.app-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: -0.02em;
}

@media (min-width: 640px) {
  .app-title {
    font-size: 1.28rem;
  }
}

.app-subtitle {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

.status-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 9999px;
  border: 1px solid transparent;
}

.status-pill-idle {
  background: rgba(30, 41, 59, 0.9);
  color: #cbd5e1;
  border-color: rgba(100, 116, 139, 0.35);
}

.status-pill-ok {
  background: rgba(16, 185, 129, 0.15);
  color: #6ee7b7;
  border-color: rgba(16, 185, 129, 0.35);
}

.header-actions {
  flex-shrink: 0;
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 12px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.1s ease;
  box-shadow: 0 8px 20px -8px rgba(79, 70, 229, 0.8);
  width: 100%;
}

@media (min-width: 640px) {
  .upload-btn {
    width: auto;
  }
}

.upload-btn:hover {
  background: #6366f1;
}

.upload-btn:active {
  transform: scale(0.98);
}

.icon {
  width: 16px;
  height: 16px;
}

.hidden-input {
  display: none;
}

.save-bar {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.save-bar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.chip-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.chip {
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid var(--border-subtle);
  color: #e2e8f0;
}

.chip-emerald {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16, 185, 129, 0.3);
  color: #6ee7b7;
  font-weight: 600;
}

.chip-muted {
  color: var(--text-secondary);
}

.text-sky {
  color: #7dd3fc;
}

.text-indigo {
  color: #a5b4fc;
}

.file-meta {
  font-size: 11px;
  color: var(--text-muted);
}

.details-summary {
  cursor: pointer;
  user-select: none;
  font-size: 11px;
  color: var(--text-secondary);
}

.details-summary:hover {
  color: #e2e8f0;
}

.details-pre {
  margin: 8px 0 0;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  font-size: 11px;
  color: #cbd5e1;
  white-space: pre-wrap;
  max-height: 170px;
  overflow-y: auto;
}
</style>
