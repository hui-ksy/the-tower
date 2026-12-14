<script setup lang="ts">
import type { ParsedSaveInfo } from '@/types/module'

defineProps<{
  saveInfo: ParsedSaveInfo | null
  isAuthenticated: boolean
}>()

const emit = defineEmits<{
  upload: [file: File]
  openLogin: []
  logout: []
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
          <h1 class="app-title">Sy's The Tower Page</h1>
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
          <span
            class="status-pill"
            :class="isAuthenticated ? 'status-pill-auth' : 'status-pill-locked'"
          >
            {{ isAuthenticated ? '인증됨' : '잠금됨' }}
          </span>
        </div>
      </div>

      <div class="header-actions">
        <label v-if="isAuthenticated && saveInfo" for="file-upload" class="upload-btn">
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
          v-if="!isAuthenticated"
          type="button"
          class="auth-btn auth-btn-login"
          @click="emit('openLogin')"
        >
          <svg class="icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
          로그인
        </button>
        <button
          v-else
          type="button"
          class="auth-btn auth-btn-logout"
          @click="emit('logout')"
        >
          로그아웃
        </button>
        <input
          id="file-upload"
          type="file"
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

.auth-btn-login {
  background: rgba(79, 70, 229, 0.2);
  color: #e0e7ff;
  border: 1px solid rgba(129, 140, 248, 0.45);
}

.auth-btn-login:hover {
  background: #4f46e5;
  color: #ffffff;
  border-color: #6366f1;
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
