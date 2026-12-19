<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import BaselinePanel from '@/components/BaselinePanel.vue'
import ModuleRerollPanel from '@/components/ModuleRerollPanel.vue'
import ModuleSelector from '@/components/ModuleSelector.vue'
import OptimizerPanel from '@/components/OptimizerPanel.vue'
import ReachabilityPanel from '@/components/ReachabilityPanel.vue'
import SaveHeader from '@/components/SaveHeader.vue'
import UpdateVerifierPanel from '@/components/UpdateVerifierPanel.vue'
import UpgradeRoiPanel from '@/components/UpgradeRoiPanel.vue'
import type { OptMode, ParsedSaveInfo, PullRuleOverrides, ToastMessage } from '@/types/module'
import {
  clearAuthSession,
  isPasscodeConfigured,
  isStoredSessionValid,
  verifyAndSavePasscode,
} from '@/utils/auth'
import {
  computeBaseline,
  getAllEpicModules,
  loadRuleOverrides,
  runPathOptimization,
  saveRuleOverrides,
} from '@/utils/optimizer'
import { parseSaveFile } from '@/utils/tds1'

const activeTab = ref<'module' | 'reroll' | 'upgrade'>('module')
const isAuthenticated = ref(false)
const passcodeConfigured = isPasscodeConfigured()
const showLoginModal = ref(false)
const passcodeInput = ref('')
const loginError = ref('')
const isVerifyingPasscode = ref(false)
const seed = ref('')
const pity = ref(0)
const rarePity = ref(0)
const versionNumber = ref<number | null>(null)
const fiveStarIndexes = ref<number[]>([])
const previewGems = ref(6000)
const budget = ref(2000)
const optMode = ref<OptMode>('target_first')
const selectedModules = ref<Set<string>>(new Set())
const saveInfo = ref<ParsedSaveInfo | null>(null)
const ruleOverrides = ref<PullRuleOverrides>(loadRuleOverrides())
const isDragging = ref(false)
const toasts = ref<ToastMessage[]>([])

const isLoaded = computed(() => saveInfo.value !== null && seed.value.length > 0)

const allEpicModules = computed(() => getAllEpicModules(ruleOverrides.value))

const activeBannerLabel = computed(() => {
  const r = ruleOverrides.value
  if (r.featuredIndexes.length > 0 && r.featuredPct > 0) {
    return `픽업 배너 (${r.featuredPct}%)`
  }
  return '표준 배너'
})

const engineCtx = computed(() => ({
  seed: seed.value,
  epicPity: pity.value,
  rarePity: rarePity.value,
  versionNumber: versionNumber.value,
  fiveStarIndexes: fiveStarIndexes.value,
  rules: ruleOverrides.value,
}))

function handleRuleOverridesUpdate(next: PullRuleOverrides) {
  ruleOverrides.value = next
  saveRuleOverrides(next)
  const validIds = new Set(getAllEpicModules(next).map((m) => m.id))
  const pruned = new Set(Array.from(selectedModules.value).filter((id) => validIds.has(id)))
  if (pruned.size !== selectedModules.value.size) {
    selectedModules.value = pruned
  }
}

function applyParsedSave(parsed: ParsedSaveInfo, toastMsg?: string) {
  saveInfo.value = parsed
  seed.value = parsed.seed
  pity.value = parsed.pity ?? 0
  rarePity.value = parsed.rarePity ?? 0
  versionNumber.value = parsed.versionNumber
  fiveStarIndexes.value = parsed.fiveStarIndexes
  if (toastMsg) showToast(toastMsg, 'success')
}

let toastSeq = 0
function showToast(message: string, type: ToastMessage['type'] = 'info') {
  const id = ++toastSeq
  toasts.value.push({ id, message, type })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, 3200)
}

const baselineEpics = computed(() => {
  if (!isLoaded.value) return []
  const count = Math.max(1, Math.floor(previewGems.value / 20))
  return computeBaseline(engineCtx.value, count)
})

const optResult = computed(() => {
  if (!isLoaded.value) return null
  return runPathOptimization(
    engineCtx.value,
    budget.value,
    optMode.value,
    selectedModules.value,
  )
})

function toggleModule(id: string) {
  const next = new Set(selectedModules.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedModules.value = next
}

function selectAllModules() {
  selectedModules.value = new Set(allEpicModules.value.map((m) => m.id))
}

function selectNoModules() {
  selectedModules.value = new Set()
}

async function handleLoginSubmit() {
  loginError.value = ''
  if (!passcodeConfigured) {
    loginError.value = '.env.local 파일에 VITE_APP_PASSCODE를 설정해 주세요.'
    return
  }
  if (!passcodeInput.value.trim()) {
    loginError.value = '패스코드를 입력해 주세요.'
    return
  }
  isVerifyingPasscode.value = true
  try {
    const ok = await verifyAndSavePasscode(passcodeInput.value)
    if (ok) {
      isAuthenticated.value = true
      showLoginModal.value = false
      passcodeInput.value = ''
      loginError.value = ''
      showToast('로그인되었습니다. 이제 playerInfo.dat 파일을 선택할 수 있습니다.', 'success')
    } else {
      loginError.value = '패스코드가 올바르지 않습니다.'
    }
  } finally {
    isVerifyingPasscode.value = false
  }
}

function handleLogout() {
  clearAuthSession()
  isAuthenticated.value = false
  saveInfo.value = null
  seed.value = ''
  pity.value = 0
  rarePity.value = 0
  versionNumber.value = null
  fiveStarIndexes.value = []
  passcodeInput.value = ''
  loginError.value = ''
  showToast('로그아웃되었습니다.', 'info')
}

function openLoginModal() {
  loginError.value = ''
  passcodeInput.value = ''
  showLoginModal.value = true
}

async function handleFileUpload(file: File) {
  if (!isAuthenticated.value) {
    showToast('로그인한 사용자만 파일을 선택할 수 있습니다.', 'warn')
    openLoginModal()
    return
  }
  try {
    const parsed = await parseSaveFile(file)
    applyParsedSave(
      parsed,
      parsed.hasRealRngState
        ? 'playerInfo.dat 복호화 및 연동이 완료되었습니다.'
        : '파일을 성공적으로 읽었습니다.',
    )
  } catch (err) {
    showToast(err instanceof Error ? err.message : '파일 복호화/파싱에 실패했습니다.', 'warn')
  }
}

async function copyTextToClipboard(text: string, successMessage: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    showToast(successMessage, 'success')
  } catch {
    showToast('클립보드 복사에 실패했습니다.', 'warn')
  }
}

async function handleCopySchedule(text: string) {
  await copyTextToClipboard(text, '최적 뽑기 스케줄이 클립보드에 복사되었습니다.')
}

async function handleCopyGuide(text: string) {
  await copyTextToClipboard(text, '모듈 리롤 실행 가이드가 클립보드에 복사되었습니다.')
}

let dragDepth = 0
function onDragEnter(e: DragEvent) {
  e.preventDefault()
  if (!isAuthenticated.value) return
  dragDepth++
  isDragging.value = true
}
function onDragOver(e: DragEvent) {
  e.preventDefault()
}
function onDragLeave() {
  if (!isAuthenticated.value) {
    dragDepth = 0
    isDragging.value = false
    return
  }
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDragging.value = false
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  dragDepth = 0
  isDragging.value = false
  if (!isAuthenticated.value) {
    showToast('로그인 후 파일을 불러올 수 있습니다.', 'warn')
    openLoginModal()
    return
  }
  const file = e.dataTransfer?.files?.[0]
  if (file) void handleFileUpload(file)
}

onMounted(() => {
  void isStoredSessionValid().then((valid) => {
    isAuthenticated.value = valid
  })
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
})

onUnmounted(() => {
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop)
})
</script>

<template>
  <div v-if="isDragging" class="drag-overlay">playerInfo.dat 파일을 놓아서 불러오기</div>

  <div class="toast-container">
    <div v-for="toast in toasts" :key="toast.id" class="toast" :class="`toast-${toast.type}`">
      {{ toast.message }}
    </div>
  </div>

  <div v-if="showLoginModal && !isAuthenticated" class="modal-backdrop" @click.self="showLoginModal = false">
    <div class="card-surface login-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title">
      <div class="login-modal-header">
        <h2 id="login-modal-title" class="login-modal-title">접근 잠금 해제</h2>
        <button type="button" class="modal-close-btn" aria-label="닫기" @click="showLoginModal = false">
          ✕
        </button>
      </div>
      <p class="login-modal-desc">
        파일 업로드 기능을 사용하려면 패스코드를 입력해 주세요.
      </p>
      <form class="login-form" @submit.prevent="handleLoginSubmit">
        <input
          v-model="passcodeInput"
          type="password"
          autocomplete="current-password"
          placeholder="패스코드 입력"
          class="passcode-input"
          autofocus
        />
        <button type="submit" class="empty-upload-btn login-submit-btn" :disabled="isVerifyingPasscode">
          {{ isVerifyingPasscode ? '확인 중...' : '로그인' }}
        </button>
      </form>
      <p v-if="loginError" class="login-error">{{ loginError }}</p>
      <p v-if="!passcodeConfigured" class="login-hint">
        프로젝트 루트에 <code>.env.local</code> 파일을 만들고 <code>VITE_APP_PASSCODE=비밀번호</code>를 설정한 뒤 서버를 재시작하세요.
      </p>
    </div>
  </div>

  <main class="app-container">
    <SaveHeader
      :save-info="saveInfo"
      :is-authenticated="isAuthenticated"
      @upload="handleFileUpload"
      @open-login="openLoginModal"
      @logout="handleLogout"
    />

    <section v-if="!isLoaded || !optResult" class="card-surface empty-landing">
      <div class="empty-icon">
        <svg fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12"
          />
        </svg>
      </div>
      <h2 class="empty-title">playerInfo.dat 파일을 올려주세요</h2>
      <template v-if="isAuthenticated">
        <p class="empty-desc">파일을 선택하거나 화면 어디든 드래그해서 놓으세요.</p>
        <label for="file-upload" class="empty-upload-btn">파일 선택하기</label>
      </template>
      <template v-else>
        <p class="empty-desc">
          파일 선택과 드래그앤드롭은 로그인 후 활성화됩니다.
        </p>
        <button type="button" class="empty-upload-btn empty-upload-btn-disabled" disabled>
          파일 선택하기 (로그인 필요)
        </button>
        <form class="inline-login-form" @submit.prevent="handleLoginSubmit">
          <input
            v-model="passcodeInput"
            type="password"
            autocomplete="current-password"
            placeholder="패스코드 입력"
            class="passcode-input"
          />
          <button type="submit" class="inline-login-btn" :disabled="isVerifyingPasscode">
            {{ isVerifyingPasscode ? '확인 중...' : '로그인' }}
          </button>
        </form>
        <p v-if="loginError" class="login-error">{{ loginError }}</p>
        <p v-if="!passcodeConfigured" class="login-hint">
          <code>.env.local</code>에 <code>VITE_APP_PASSCODE</code>를 설정하면 잠금을 해제할 수 있습니다.
        </p>
      </template>
    </section>

    <template v-else>
      <nav class="tab-bar" aria-label="페이지 탭">
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'module' }"
          @click="activeTab = 'module'"
        >
          모듈 미래시 &amp; 최적화
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'reroll' }"
          @click="activeTab = 'reroll'"
        >
          모듈 옵션 최적 뽑기
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'upgrade' }"
          @click="activeTab = 'upgrade'"
        >
          업그레이드 효율 추천
        </button>
      </nav>

      <template v-if="activeTab === 'module'">
        <UpdateVerifierPanel
          v-if="saveInfo"
          :save-info="saveInfo"
          :engine-ctx="engineCtx"
          :rules="ruleOverrides"
          @update:rules="handleRuleOverridesUpdate"
          @apply-after-save="(s) => applyParsedSave(s, '뽑기 후 세이브를 현재 세이브로 교체했습니다.')"
          @notify="(msg, type) => showToast(msg, type)"
        />

        <div class="top-grid">
          <BaselinePanel
            v-model:preview-gems="previewGems"
            :epics="baselineEpics"
            :selected-modules="selectedModules"
            :banner-label="activeBannerLabel"
            :epic-pool-count="allEpicModules.length"
          />
          <ModuleSelector
            :selected-modules="selectedModules"
            :modules="allEpicModules"
            @toggle="toggleModule"
            @select-all="selectAllModules"
            @select-none="selectNoModules"
          />
        </div>

        <OptimizerPanel
          v-model:budget="budget"
          v-model:opt-mode="optMode"
          :result="optResult"
          :selected-modules="selectedModules"
          :save-gems="saveInfo?.gems ?? null"
          @copy-schedule="handleCopySchedule"
        />

        <ReachabilityPanel
          :earliest-epic="optResult.earliestEpic"
          :selected-modules="selectedModules"
          :modules="allEpicModules"
        />
      </template>

      <ModuleRerollPanel
        v-else-if="activeTab === 'reroll' && saveInfo"
        :reroll="saveInfo.reroll"
        @copy-guide="handleCopyGuide"
      />

      <UpgradeRoiPanel v-else-if="saveInfo" :progress="saveInfo.progress" />
    </template>
  </main>
</template>

<style scoped>
.toast-container {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 50;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
  width: calc(100% - 32px);
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  padding: 12px 14px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid transparent;
  box-shadow: 0 12px 28px -10px rgba(2, 6, 23, 0.85);
}

.toast-info {
  background: rgba(19, 28, 51, 0.95);
  border-color: rgba(99, 102, 241, 0.5);
  color: #e0e7ff;
}

.toast-success {
  background: rgba(6, 78, 59, 0.95);
  border-color: rgba(16, 185, 129, 0.5);
  color: #d1fae5;
}

.toast-warn {
  background: rgba(120, 53, 15, 0.95);
  border-color: rgba(245, 158, 11, 0.5);
  color: #fef3c7;
}

.empty-landing {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 56px 20px;
  gap: 12px;
  border-style: dashed;
  border-color: rgba(129, 140, 248, 0.28);
}

.empty-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: rgba(99, 102, 241, 0.14);
  border: 1px solid rgba(129, 140, 248, 0.3);
  color: #a5b4fc;
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-icon svg {
  width: 24px;
  height: 24px;
}

.empty-title {
  margin: 4px 0 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: #ffffff;
}

.empty-upload-btn {
  margin-top: 6px;
  padding: 10px 20px;
  border-radius: 12px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
  box-shadow: 0 8px 20px -8px rgba(79, 70, 229, 0.85);
}

.empty-upload-btn:hover {
  background: #6366f1;
}

.empty-upload-btn-disabled {
  background: rgba(51, 65, 85, 0.75);
  color: #94a3b8;
  border: 1px solid rgba(100, 116, 139, 0.35);
  box-shadow: none;
  cursor: not-allowed;
}

.empty-upload-btn-disabled:hover {
  background: rgba(51, 65, 85, 0.75);
}

.empty-desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.inline-login-form {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  width: 100%;
  max-width: 340px;
}

.passcode-input {
  flex: 1 1 180px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(129, 140, 248, 0.3);
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 0.86rem;
  outline: none;
  transition: border-color 0.15s ease;
}

.passcode-input:focus {
  border-color: #6366f1;
}

.inline-login-btn {
  padding: 10px 18px;
  border-radius: 12px;
  border: none;
  background: #4f46e5;
  color: #ffffff;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
}

.inline-login-btn:hover:not(:disabled) {
  background: #6366f1;
}

.inline-login-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.login-error {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: #fda4af;
}

.login-hint {
  margin: 4px 0 0;
  font-size: 0.78rem;
  color: #fcd34d;
  line-height: 1.5;
}

.login-hint code {
  padding: 1px 5px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.85);
  color: #fde68a;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.login-modal {
  width: 100%;
  max-width: 380px;
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.login-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.login-modal-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #ffffff;
}

.modal-close-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 1rem;
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 8px;
}

.modal-close-btn:hover {
  color: #ffffff;
  background: rgba(148, 163, 184, 0.14);
}

.login-modal-desc {
  margin: 0;
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.login-submit-btn {
  margin-top: 0;
  border: none;
  text-align: center;
}

.tab-bar {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 5px;
  border-radius: 14px;
  background: rgba(12, 18, 34, 0.85);
  border: 1px solid var(--border-subtle);
  width: fit-content;
}

.tab-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.tab-btn:hover {
  color: #ffffff;
}

.tab-btn.active {
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 6px 16px -6px rgba(79, 70, 229, 0.85);
}
</style>
