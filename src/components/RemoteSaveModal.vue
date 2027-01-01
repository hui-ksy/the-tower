<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { DEFAULT_REMOTE_SAVE_URL, type RemoteSaveConfig } from '@/utils/remoteSave'

const props = defineProps<{
  open: boolean
  config: RemoteSaveConfig
  isFetching: boolean
  hasEncryptedToken?: boolean
  errorMessage?: string
}>()

const emit = defineEmits<{
  close: []
  save: [config: RemoteSaveConfig, fetchNow: boolean]
  'clear-token': []
}>()

const urlInput = ref('')
const tokenInput = ref('')
const autoLoadInput = ref(true)
const showToken = ref(false)
const localError = ref('')

watch(
  () => props.open,
  (opened) => {
    if (opened) {
      urlInput.value = props.config.url || DEFAULT_REMOTE_SAVE_URL
      tokenInput.value = props.config.token || ''
      autoLoadInput.value = props.config.autoLoad
      showToken.value = false
      localError.value = ''
      window.addEventListener('keydown', onKeyDown)
    } else {
      window.removeEventListener('keydown', onKeyDown)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
})

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !props.isFetching) {
    emit('close')
  }
}

function resetDefaultUrl() {
  urlInput.value = DEFAULT_REMOTE_SAVE_URL
}

function buildConfig(): RemoteSaveConfig | null {
  localError.value = ''
  const url = urlInput.value.trim()
  if (!url) {
    localError.value = '서버 URL을 입력해 주세요.'
    return null
  }
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      localError.value = '올바른 http(s) URL을 입력해 주세요.'
      return null
    }
  } catch {
    localError.value = '올바른 URL 형식이 아닙니다.'
    return null
  }
  return {
    url,
    token: tokenInput.value.trim(),
    autoLoad: autoLoadInput.value,
  }
}

function handleSave(fetchNow: boolean) {
  const next = buildConfig()
  if (!next) return
  if (fetchNow && !next.token) {
    localError.value = '불러오기를 실행하려면 Bearer 토큰을 입력해 주세요.'
    return
  }
  emit('save', next, fetchNow)
}

function handleClearToken() {
  tokenInput.value = ''
  localError.value = ''
  emit('clear-token')
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remote-save-modal-title"
      @click.self="!isFetching && emit('close')"
    >
      <div class="card-surface modal-panel">
        <div class="modal-header">
          <div>
            <h2 id="remote-save-modal-title" class="modal-title">자동 세이브 서버 설정</h2>
            <p class="modal-sub">
              클라우드폰 ADB 서버에서 <code>playerInfo.dat</code>를 자동으로 가져옵니다.
            </p>
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="닫기"
            :disabled="isFetching"
            @click="emit('close')"
          >
            ×
          </button>
        </div>

        <form class="modal-form" @submit.prevent="handleSave(true)">
          <div class="field-group">
            <div class="field-label-row">
              <label for="remote-url-input" class="field-label">서버 API URL</label>
              <button
                v-if="urlInput.trim() !== DEFAULT_REMOTE_SAVE_URL"
                type="button"
                class="text-btn"
                @click="resetDefaultUrl"
              >
                기본 URL로 복원
              </button>
            </div>
            <input
              id="remote-url-input"
              v-model="urlInput"
              type="url"
              class="text-input mono"
              placeholder="https://..."
              autocomplete="off"
              spellcheck="false"
            />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="remote-token-input" class="field-label">Bearer 인증 토큰</label>
              <div class="field-actions">
                <button
                  type="button"
                  class="text-btn"
                  @click="showToken = !showToken"
                >
                  {{ showToken ? '숨기기' : '보기' }}
                </button>
                <button
                  v-if="config.token || tokenInput"
                  type="button"
                  class="text-btn text-btn-danger"
                  :disabled="isFetching"
                  @click="handleClearToken"
                >
                  토큰 삭제
                </button>
              </div>
            </div>
            <input
              id="remote-token-input"
              v-model="tokenInput"
              :type="showToken ? 'text' : 'password'"
              class="text-input mono"
              placeholder="Authorization Bearer 토큰 입력"
              autocomplete="off"
              spellcheck="false"
            />
            <p class="field-hint">
              토큰은 이 브라우저의 <code>localStorage</code>에만 저장되며 코드나 저장소에 평문으로 포함되지 않습니다.
            </p>
            <p v-if="hasEncryptedToken && !config.token" class="field-hint field-hint-info">
              패스코드로 암호화된 토큰이 설정되어 있습니다. 로그아웃 후 다시 로그인하면 토큰이 자동으로 복호화됩니다.
            </p>
          </div>

          <label class="checkbox-row">
            <input v-model="autoLoadInput" type="checkbox" class="checkbox-input" />
            <span>페이지 접속 및 로그인 시 자동으로 최신 세이브 불러오기</span>
          </label>

          <p v-if="localError || errorMessage" class="error-box">
            {{ localError || errorMessage }}
          </p>

          <div class="modal-footer">
            <button
              type="button"
              class="btn btn-ghost"
              :disabled="isFetching"
              @click="handleSave(false)"
            >
              설정만 저장
            </button>
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="isFetching"
            >
              {{ isFetching ? '불러오는 중...' : '저장 후 바로 불러오기' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(2, 6, 23, 0.76);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.modal-panel {
  width: 100%;
  max-width: 500px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  border-color: rgba(129, 140, 248, 0.28);
}

.modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.modal-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: #ffffff;
}

.modal-sub {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.modal-sub code,
.field-hint code {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.85);
  color: #c7d2fe;
  font-size: 0.78rem;
}

.close-btn {
  border: none;
  background: rgba(30, 41, 59, 0.75);
  color: #cbd5e1;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}

.close-btn:hover:not(:disabled) {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.field-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: #e2e8f0;
}

.field-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.text-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 0.76rem;
  font-weight: 600;
  color: #93c5fd;
  cursor: pointer;
}

.text-btn:hover:not(:disabled) {
  color: #bfdbfe;
  text-decoration: underline;
}

.text-btn-danger {
  color: #fda4af;
}

.text-btn-danger:hover:not(:disabled) {
  color: #fecdd3;
}

.text-input {
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.9);
  color: #f8fafc;
  font-size: 0.84rem;
  outline: none;
  transition: border-color 0.15s ease;
}

.text-input:focus {
  border-color: #6366f1;
}

.field-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

.field-hint-info {
  color: #93c5fd;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.83rem;
  color: #e2e8f0;
  cursor: pointer;
  user-select: none;
}

.checkbox-input {
  accent-color: #6366f1;
  width: 15px;
  height: 15px;
  cursor: pointer;
}

.error-box {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(127, 29, 29, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.45);
  color: #fecaca;
  font-size: 0.8rem;
  line-height: 1.45;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.btn {
  padding: 9px 16px;
  border-radius: 10px;
  font-size: 0.83rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-ghost {
  background: rgba(30, 41, 59, 0.85);
  color: #cbd5e1;
  border: 1px solid rgba(100, 116, 139, 0.35);
}

.btn-ghost:hover:not(:disabled) {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.btn-primary {
  border: none;
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 8px 20px -8px rgba(79, 70, 229, 0.85);
}

.btn-primary:hover:not(:disabled) {
  background: #6366f1;
}
</style>
