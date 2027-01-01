<script setup lang="ts">
import type { ParsedSaveInfo } from '@/types/module'

defineProps<{
  saveInfo: ParsedSaveInfo | null
  isAuthenticated: boolean
  hasRemoteToken: boolean
  isFetchingRemote: boolean
  lastSyncedAt: string | null
}>()

const emit = defineEmits<{
  upload: [file: File]
  'bulk-import-history': [files: File[]]
  logout: []
  'fetch-remote': []
  'open-remote-settings': []
  'open-summary-export': []
}>()

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  if (files.length > 1) {
    emit('bulk-import-history', files)
    input.value = ''
  } else if (files.length === 1 && files[0]) {
    emit('upload', files[0])
    input.value = ''
  }
}
</script>

<template>
  <header class="card-surface header-card">
    <div class="header-top">
      <div class="header-title-block">
        <div class="title-row">
          <h1 class="app-title">
            TowerLab <span class="app-title-by">by Hui</span>
          </h1>
          <span v-if="lastSyncedAt" class="status-pill status-pill-sync">
            서버 동기화 {{ lastSyncedAt }}
          </span>
        </div>
      </div>

      <div class="header-actions">
        <button
          v-if="isAuthenticated && saveInfo"
          type="button"
          class="auth-btn auth-btn-export"
          title="모든 섹션을 한 장의 PNG 이미지로 내보내기"
          @click="emit('open-summary-export')"
        >
          한 장 모아보기
        </button>
        <button
          v-if="isAuthenticated"
          type="button"
          class="remote-btn"
          :disabled="isFetchingRemote"
          @click="emit('fetch-remote')"
        >
          <svg
            class="icon"
            :class="{ 'icon-spin': isFetchingRemote }"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          {{ isFetchingRemote ? '불러오는 중...' : '서버에서 불러오기' }}
        </button>
        <button
          v-if="isAuthenticated"
          type="button"
          class="auth-btn auth-btn-settings"
          :title="hasRemoteToken ? '서버 연동 설정 (토큰 저장됨)' : '서버 연동 설정'"
          @click="emit('open-remote-settings')"
        >
          <span class="token-dot" :class="hasRemoteToken ? 'token-dot-on' : 'token-dot-off'"></span>
          서버 설정
        </button>
        <label
          v-if="isAuthenticated && saveInfo"
          for="file-upload"
          class="upload-btn"
          title="1개 선택: 세이브 불러오기 · 여러 개 선택: 전투/토너먼트 기록만 로컬스토리지에 일괄 누적"
        >
          <svg class="icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12"
            />
          </svg>
          다른 .dat 불러오기
        </label>
        <button
          v-if="isAuthenticated"
          type="button"
          class="auth-btn auth-btn-logout"
          @click="emit('logout')"
        >
          로그아웃
        </button>
        <input
          id="file-upload"
          type="file"
          multiple
          accept=".dat,.bin,.json,.txt"
          class="hidden-input"
          :disabled="!isAuthenticated"
          @change="onFileChange"
        />
      </div>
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

.app-title-by {
  font-size: 0.78em;
  font-weight: 500;
  color: #94a3b8;
  letter-spacing: 0;
}

@media (min-width: 640px) {
  .app-title {
    font-size: 1.28rem;
  }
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

.status-pill-auth {
  background: rgba(99, 102, 241, 0.16);
  color: #c7d2fe;
  border-color: rgba(129, 140, 248, 0.38);
}

.status-pill-locked {
  background: rgba(245, 158, 11, 0.15);
  color: #fcd34d;
  border-color: rgba(245, 158, 11, 0.38);
}

.status-pill-sync {
  background: rgba(56, 189, 248, 0.14);
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.34);
}

.header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.auth-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 12px;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.auth-btn-logout {
  background: rgba(30, 41, 59, 0.85);
  color: #cbd5e1;
  border: 1px solid rgba(100, 116, 139, 0.35);
}

.auth-btn-logout:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.auth-btn-settings {
  background: rgba(30, 41, 59, 0.85);
  color: #e2e8f0;
  border: 1px solid rgba(100, 116, 139, 0.35);
}

.auth-btn-settings:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.auth-btn-export {
  background: rgba(168, 85, 247, 0.16);
  color: #e9d5ff;
  border: 1px solid rgba(192, 132, 252, 0.4);
}

.auth-btn-export:hover {
  background: rgba(168, 85, 247, 0.28);
  color: #f3e8ff;
}

.remote-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.remote-btn:hover:not(:disabled) {
  background: rgba(16, 185, 129, 0.25);
  color: #a7f3d0;
}

.remote-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.token-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.token-dot-on {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.7);
}

.token-dot-off {
  background: #64748b;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.icon-spin {
  animation: spin 0.9s linear infinite;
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
</style>
