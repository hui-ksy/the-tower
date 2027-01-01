<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import BaselinePanel from '@/components/BaselinePanel.vue'
import BattleTournamentPanel from '@/components/BattleTournamentPanel.vue'
import ModuleRerollPanel from '@/components/ModuleRerollPanel.vue'
import ModuleSelector from '@/components/ModuleSelector.vue'
import OptimizerPanel from '@/components/OptimizerPanel.vue'
import ReachabilityPanel from '@/components/ReachabilityPanel.vue'
import RemoteSaveModal from '@/components/RemoteSaveModal.vue'
import SaveHeader from '@/components/SaveHeader.vue'
import SummaryExportModal from '@/components/SummaryExportModal.vue'
import UpdateVerifierPanel from '@/components/UpdateVerifierPanel.vue'
import UpgradeRoiPanel from '@/components/UpgradeRoiPanel.vue'
import UwInfinityTimelinePanel from '@/components/UwInfinityTimelinePanel.vue'
import type { OptBannerMode, OptMode, ParsedSaveInfo, PullRuleOverrides, ToastMessage } from '@/types/module'
import {
  clearAuthSession,
  isPasscodeConfigured,
  isStoredSessionValid,
  verifyAndSavePasscode,
} from '@/utils/auth'
import { mergeBattleHistory, mergeTournamentRecords } from '@/utils/battleReport'
import {
  computeBaseline,
  getAllEpicModules,
  loadRuleOverrides,
  runPathOptimization,
  saveRuleOverrides,
} from '@/utils/optimizer'
import {
  RemoteSaveError,
  clearRemoteSaveToken,
  decryptRemoteTokenWithPasscode,
  fetchRemotePlayerInfo,
  hasEncryptedRemoteToken,
  loadRemoteSaveConfig,
  saveRemoteSaveConfig,
  type RemoteSaveConfig,
} from '@/utils/remoteSave'
import { parseSaveFile } from '@/utils/tds1'

const activeTab = ref<'module' | 'reroll' | 'timeline' | 'battle' | 'upgrade'>('module')
const isAuthenticated = ref(false)
const passcodeConfigured = isPasscodeConfigured()
const passcodeInput = ref('')
const loginError = ref('')
const isVerifyingPasscode = ref(false)
const seed = ref('')
const pity = ref(0)
const rarePity = ref(0)
const versionNumber = ref<number | null>(null)
const fiveStarIndexes = ref<number[]>([])
const baselineBanOn = ref(false)
const baselineBanner = ref<'standard' | 'pickup'>('standard')
const optBannerMode = ref<OptBannerMode>('mixed')
const LS_KEY_SELECTED_MODULES = 'the_tower_selected_modules_v1'

function loadSelectedModules(validIds: Set<string>): Set<string> {
  try {
    const raw = window.localStorage.getItem(LS_KEY_SELECTED_MODULES)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id)))
  } catch {
    return new Set()
  }
}

function saveSelectedModules(set: Set<string>): void {
  try {
    window.localStorage.setItem(LS_KEY_SELECTED_MODULES, JSON.stringify(Array.from(set)))
  } catch {
    // Ignore storage quota errors
  }
}

const budget = ref(6000)
const optMode = ref<OptMode>('target_first')
const ruleOverrides = ref<PullRuleOverrides>(loadRuleOverrides())
const selectedModules = ref<Set<string>>(
  loadSelectedModules(new Set(getAllEpicModules(ruleOverrides.value).map((m) => m.id))),
)
const saveInfo = ref<ParsedSaveInfo | null>(null)
const remoteConfig = ref<RemoteSaveConfig>(loadRemoteSaveConfig())

watch(selectedModules, (next) => {
  saveSelectedModules(next)
})
const isFetchingRemote = ref(false)
const showRemoteModal = ref(false)
const showSummaryExportModal = ref(false)
const remoteModalError = ref('')
const lastSyncedAt = ref<string | null>(null)
const historyRevision = ref(0)
const isDragging = ref(false)
const toasts = ref<ToastMessage[]>([])

const isLoaded = computed(() => saveInfo.value !== null && seed.value.length > 0)
const hasRemoteToken = computed(() => remoteConfig.value.token.trim().length > 0)
const encryptedRemoteTokenConfigured = hasEncryptedRemoteToken()

const allEpicModules = computed(() => getAllEpicModules(ruleOverrides.value))

const hasPickupBanner = computed(
  () => ruleOverrides.value.featuredIndexes.length > 0 && ruleOverrides.value.featuredPct > 0,
)

const activeBannerLabel = computed(() => {
  const r = ruleOverrides.value
  if (hasPickupBanner.value) {
    const total = Math.min(100, Math.round(r.featuredIndexes.length * r.featuredPct * 10) / 10)
    return `픽업 배너 (${r.featuredIndexes.length}종 · 합계 ${total}%)`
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

const standardEngineCtx = computed(() => ({
  ...engineCtx.value,
  rules: {
    ...ruleOverrides.value,
    featuredIndexes: [],
    featuredPct: 0,
  },
}))

function handleRuleOverridesUpdate(next: PullRuleOverrides) {
  const prevHadPickup = hasPickupBanner.value
  ruleOverrides.value = next
  saveRuleOverrides(next)
  const nextHasPickup = next.featuredIndexes.length > 0 && next.featuredPct > 0
  if (!nextHasPickup) {
    baselineBanner.value = 'standard'
    optBannerMode.value = 'standard'
  } else if (!prevHadPickup && nextHasPickup) {
    baselineBanner.value = 'pickup'
    optBannerMode.value = 'mixed'
  }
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
  if (parsed.gems !== null && parsed.gems >= 20) {
    budget.value = Math.max(20, Math.min(200000, Math.floor(parsed.gems / 20) * 20))
  }

  // Always accumulate battle history & tournament records into localStorage on every save load
  if (parsed.analytics?.battleHistory?.length) {
    mergeBattleHistory(parsed.analytics.battleHistory)
  }
  if (parsed.analytics?.tournamentRecords?.length) {
    mergeTournamentRecords(parsed.analytics.tournamentRecords)
  }
  historyRevision.value++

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
  const count = Math.max(1, Math.floor(budget.value / 20))
  const ctx =
    hasPickupBanner.value && baselineBanner.value === 'pickup'
      ? engineCtx.value
      : standardEngineCtx.value
  return computeBaseline(ctx, count, baselineBanOn.value)
})

const optResult = computed(() => {
  if (!isLoaded.value) return null
  return runPathOptimization(
    engineCtx.value,
    budget.value,
    optMode.value,
    selectedModules.value,
    { bannerMode: hasPickupBanner.value ? optBannerMode.value : 'standard' },
  )
})

const optPlannedGains = computed<Record<number, number>>(() => {
  const counts: Record<number, number> = {}
  const res = optResult.value
  if (!res) return counts
  for (const s of res.steps) {
    if (s.result.rarity === 'epic' && s.result.module) {
      const idx = s.result.module.infoIndex
      counts[idx] = (counts[idx] ?? 0) + 1
    }
  }
  return counts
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
  const rawPasscode = passcodeInput.value
  try {
    const ok = await verifyAndSavePasscode(rawPasscode)
    if (ok) {
      isAuthenticated.value = true
      passcodeInput.value = ''
      loginError.value = ''

      if (encryptedRemoteTokenConfigured) {
        const dec = await decryptRemoteTokenWithPasscode(rawPasscode)
        if (dec.ok) {
          remoteConfig.value = saveRemoteSaveConfig({
            ...remoteConfig.value,
            token: dec.token,
          })
        } else if (dec.reason === 'no_subtle') {
          showToast('보안 컨텍스트(HTTPS 또는 localhost)가 아니어서 암호화된 토큰을 복호화할 수 없습니다.', 'warn')
        } else if (dec.reason === 'decrypt_failed') {
          showToast('암호화된 서버 토큰 복호화에 실패했습니다. 암호화 시 입력한 패스코드가 로그인 패스코드와 같은지 확인해 주세요.', 'warn')
        }
      }

      if (remoteConfig.value.autoLoad && hasRemoteToken.value) {
        showToast('로그인되었습니다. 서버에서 최신 세이브를 불러오는 중...', 'info')
        void fetchFromRemoteServer({ auto: true })
      } else {
        showToast('로그인되었습니다. 이제 playerInfo.dat 파일을 선택하거나 서버를 연동할 수 있습니다.', 'success')
      }
    } else {
      loginError.value = '패스코드가 올바르지 않습니다.'
    }
  } finally {
    isVerifyingPasscode.value = false
  }
}

function handleLogout() {
  clearAuthSession()
  if (encryptedRemoteTokenConfigured) {
    remoteConfig.value = clearRemoteSaveToken()
  }
  isAuthenticated.value = false
  saveInfo.value = null
  seed.value = ''
  pity.value = 0
  rarePity.value = 0
  versionNumber.value = null
  fiveStarIndexes.value = []
  passcodeInput.value = ''
  loginError.value = ''
  lastSyncedAt.value = null
  showRemoteModal.value = false
  showSummaryExportModal.value = false
  remoteModalError.value = ''
  showToast('로그아웃되었습니다.', 'info')
}

function formatSyncTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

async function fetchFromRemoteServer(options?: {
  openModalOnMissingToken?: boolean
  closeModalOnSuccess?: boolean
  auto?: boolean
}) {
  if (!isAuthenticated.value) {
    showToast('로그인한 사용자만 서버에서 세이브를 불러올 수 있습니다.', 'warn')
    return
  }
  if (!hasRemoteToken.value) {
    if (options?.openModalOnMissingToken) {
      remoteModalError.value = ''
      showRemoteModal.value = true
    }
    return
  }
  if (isFetchingRemote.value) return

  isFetchingRemote.value = true
  remoteModalError.value = ''
  try {
    const file = await fetchRemotePlayerInfo(remoteConfig.value)
    const parsed = await parseSaveFile(file)
    lastSyncedAt.value = formatSyncTime(new Date())
    applyParsedSave(
      parsed,
      options?.auto
        ? '서버에서 최신 playerInfo.dat를 자동으로 불러왔습니다.'
        : '서버에서 최신 playerInfo.dat를 불러왔습니다.',
    )
    if (options?.closeModalOnSuccess) {
      showRemoteModal.value = false
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : '서버에서 playerInfo.dat를 불러오지 못했습니다.'
    remoteModalError.value = message
    showToast(message, 'warn')
    if (err instanceof RemoteSaveError && err.code === 'unauthorized') {
      showRemoteModal.value = true
    }
  } finally {
    isFetchingRemote.value = false
  }
}

function openRemoteSettings() {
  remoteModalError.value = ''
  showRemoteModal.value = true
}

function handleSaveRemoteConfig(next: RemoteSaveConfig, fetchNow: boolean) {
  remoteConfig.value = saveRemoteSaveConfig(next)
  remoteModalError.value = ''
  if (fetchNow) {
    void fetchFromRemoteServer({ closeModalOnSuccess: true })
  } else {
    showRemoteModal.value = false
    showToast('서버 연동 설정이 저장되었습니다.', 'success')
  }
}

function handleClearRemoteToken() {
  remoteConfig.value = clearRemoteSaveToken()
  remoteModalError.value = ''
  showToast('저장된 인증 토큰을 삭제했습니다.', 'info')
}

async function handleBulkImportHistory(files: File[]) {
  if (!isAuthenticated.value) {
    showToast('로그인한 사용자만 파일을 불러올 수 있습니다.', 'warn')
    return
  }
  if (files.length === 0) return

  const beforeBattleCount = mergeBattleHistory([]).length
  const beforeTourneyCount = mergeTournamentRecords([]).length

  let okFiles = 0
  let failFiles = 0
  const allBattles: ParsedSaveInfo['analytics']['battleHistory'] = []
  const allTourneys: ParsedSaveInfo['analytics']['tournamentRecords'] = []

  for (const file of files) {
    try {
      const parsed = await parseSaveFile(file)
      okFiles++
      if (parsed.analytics?.battleHistory?.length) {
        allBattles.push(...parsed.analytics.battleHistory)
      }
      if (parsed.analytics?.tournamentRecords?.length) {
        allTourneys.push(...parsed.analytics.tournamentRecords)
      }
    } catch {
      failFiles++
    }
  }

  const afterBattles = mergeBattleHistory(allBattles)
  const afterTourneys = mergeTournamentRecords(allTourneys)
  const addedBattles = Math.max(0, afterBattles.length - beforeBattleCount)
  const addedTourneys = Math.max(0, afterTourneys.length - beforeTourneyCount)
  historyRevision.value++

  if (okFiles === 0) {
    showToast('선택한 파일들에서 유효한 세이브 데이터를 읽지 못했습니다.', 'warn')
    return
  }
  const failNote = failFiles > 0 ? ` (실패 ${failFiles}개)` : ''
  showToast(
    `${okFiles}개 파일에서 전투 +${addedBattles}건 · 토너먼트 +${addedTourneys}건을 로컬스토리지에 누적했습니다.${failNote}`,
    'success',
  )
}

async function handleFileUpload(file: File) {
  if (!isAuthenticated.value) {
    showToast('로그인한 사용자만 파일을 선택할 수 있습니다.', 'warn')
    return
  }
  try {
    const parsed = await parseSaveFile(file)
    lastSyncedAt.value = null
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
    return
  }
  const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : []
  if (files.length > 1) {
    void handleBulkImportHistory(files)
  } else if (files.length === 1 && files[0]) {
    void handleFileUpload(files[0])
  }
}

onMounted(() => {
  void isStoredSessionValid().then((valid) => {
    isAuthenticated.value = valid
    if (valid && remoteConfig.value.autoLoad && hasRemoteToken.value) {
      void fetchFromRemoteServer({ auto: true })
    }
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

  <main class="app-container">
    <SaveHeader
      :save-info="saveInfo"
      :is-authenticated="isAuthenticated"
      :has-remote-token="hasRemoteToken"
      :is-fetching-remote="isFetchingRemote"
      :last-synced-at="lastSyncedAt"
      @upload="handleFileUpload"
      @bulk-import-history="handleBulkImportHistory"
      @logout="handleLogout"
      @fetch-remote="fetchFromRemoteServer({ openModalOnMissingToken: true })"
      @open-remote-settings="openRemoteSettings"
      @open-summary-export="showSummaryExportModal = true"
    />

    <SummaryExportModal
      :open="showSummaryExportModal"
      :save-info="saveInfo"
      @close="showSummaryExportModal = false"
      @notify="(msg, type) => showToast(msg, type)"
    />

    <RemoteSaveModal
      :open="showRemoteModal"
      :config="remoteConfig"
      :is-fetching="isFetchingRemote"
      :has-encrypted-token="encryptedRemoteTokenConfigured"
      :error-message="remoteModalError"
      @close="showRemoteModal = false"
      @save="handleSaveRemoteConfig"
      @clear-token="handleClearRemoteToken"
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
        <p class="empty-desc">
          {{
            isFetchingRemote
              ? '서버에서 최신 playerInfo.dat를 자동으로 불러오는 중입니다...'
              : '서버에서 바로 불러오거나 파일을 선택/드래그해서 놓으세요.'
          }}
        </p>
        <div class="empty-actions">
          <button
            type="button"
            class="empty-remote-btn"
            :disabled="isFetchingRemote"
            @click="fetchFromRemoteServer({ openModalOnMissingToken: true })"
          >
            {{
              isFetchingRemote
                ? '서버에서 불러오는 중...'
                : hasRemoteToken
                  ? '서버에서 바로 불러오기'
                  : '서버 자동 연동 설정'
            }}
          </button>
          <label for="file-upload" class="empty-upload-btn">파일 선택하기</label>
        </div>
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
          :class="{ active: activeTab === 'timeline' }"
          @click="activeTab = 'timeline'"
        >
          무한 계산기 &amp; 타임라인
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'battle' }"
          @click="activeTab = 'battle'"
        >
          배틀 리포트 &amp; 토너먼트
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
          :remote-config="remoteConfig"
          :has-remote-token="hasRemoteToken"
          @update:rules="handleRuleOverridesUpdate"
          @apply-after-save="(s) => applyParsedSave(s, '뽑기 후 세이브를 현재 세이브로 교체했습니다.')"
          @open-remote-settings="openRemoteSettings"
          @notify="(msg, type) => showToast(msg, type)"
        />

        <div class="top-grid">
          <BaselinePanel
            v-model:preview-gems="budget"
            v-model:ban-on="baselineBanOn"
            v-model:banner-view="baselineBanner"
            :epics="baselineEpics"
            :selected-modules="selectedModules"
            :has-pickup-banner="hasPickupBanner"
            :banner-label="activeBannerLabel"
            :epic-pool-count="allEpicModules.length"
          />
          <ModuleSelector
            :selected-modules="selectedModules"
            :modules="allEpicModules"
            :owned-modules="saveInfo?.reroll?.modules ?? []"
            :planned-gains="optPlannedGains"
            @toggle="toggleModule"
            @select-all="selectAllModules"
            @select-none="selectNoModules"
          />
        </div>

        <OptimizerPanel
          v-model:budget="budget"
          v-model:opt-mode="optMode"
          v-model:banner-mode="optBannerMode"
          :result="optResult"
          :selected-modules="selectedModules"
          :owned-modules="saveInfo?.reroll?.modules ?? []"
          :save-gems="saveInfo?.gems ?? null"
          :has-pickup-banner="hasPickupBanner"
          :banner-label="activeBannerLabel"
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

      <UwInfinityTimelinePanel
        v-else-if="activeTab === 'timeline' && saveInfo"
        :save-info="saveInfo"
      />

      <BattleTournamentPanel
        v-else-if="activeTab === 'battle' && saveInfo"
        :save-info="saveInfo"
        :history-revision="historyRevision"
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

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}

.empty-remote-btn {
  padding: 10px 20px;
  border-radius: 12px;
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.18);
  color: #6ee7b7;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.empty-remote-btn:hover:not(:disabled) {
  background: rgba(16, 185, 129, 0.28);
  color: #a7f3d0;
}

.empty-remote-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.empty-upload-btn {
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
