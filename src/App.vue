<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import BaselinePanel from '@/components/BaselinePanel.vue'
import ModuleSelector from '@/components/ModuleSelector.vue'
import OptimizerPanel from '@/components/OptimizerPanel.vue'
import ReachabilityPanel from '@/components/ReachabilityPanel.vue'
import SaveHeader from '@/components/SaveHeader.vue'
import UpgradeRoiPanel from '@/components/UpgradeRoiPanel.vue'
import { MODULES } from '@/data/modules'
import type { OptMode, ParsedSaveInfo, ToastMessage } from '@/types/module'
import { computeBaseline, runPathOptimization } from '@/utils/optimizer'
import { parseSaveFile } from '@/utils/tds1'

const activeTab = ref<'module' | 'upgrade'>('module')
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
const isDragging = ref(false)
const toasts = ref<ToastMessage[]>([])

const isLoaded = computed(() => saveInfo.value !== null && seed.value.length > 0)

const engineCtx = computed(() => ({
  seed: seed.value,
  epicPity: pity.value,
  rarePity: rarePity.value,
  versionNumber: versionNumber.value,
  fiveStarIndexes: fiveStarIndexes.value,
}))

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
  selectedModules.value = new Set(MODULES.map((m) => m.id))
}

function selectNoModules() {
  selectedModules.value = new Set()
}

async function handleFileUpload(file: File) {
  try {
    const parsed = await parseSaveFile(file)
    saveInfo.value = parsed
    seed.value = parsed.seed
    pity.value = parsed.pity ?? 0
    rarePity.value = parsed.rarePity ?? 0
    versionNumber.value = parsed.versionNumber
    fiveStarIndexes.value = parsed.fiveStarIndexes
    showToast(
      parsed.hasRealRngState
        ? 'playerInfo.dat 복호화 및 연동이 완료되었습니다.'
        : '파일을 성공적으로 읽었습니다.',
      'success',
    )
  } catch (err) {
    showToast(err instanceof Error ? err.message : '파일 복호화/파싱에 실패했습니다.', 'warn')
  }
}

async function handleCopySchedule(text: string) {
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
    showToast('최적 뽑기 스케줄이 클립보드에 복사되었습니다.', 'success')
  } catch {
    showToast('클립보드 복사에 실패했습니다.', 'warn')
  }
}

let dragDepth = 0
function onDragEnter(e: DragEvent) {
  e.preventDefault()
  dragDepth++
  isDragging.value = true
}
function onDragOver(e: DragEvent) {
  e.preventDefault()
}
function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDragging.value = false
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  dragDepth = 0
  isDragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) void handleFileUpload(file)
}

onMounted(() => {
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
    <SaveHeader :save-info="saveInfo" @upload="handleFileUpload" />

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
      <label for="file-upload" class="empty-upload-btn">파일 선택하기</label>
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
          :class="{ active: activeTab === 'upgrade' }"
          @click="activeTab = 'upgrade'"
        >
          업그레이드 효율 추천
        </button>
      </nav>

      <template v-if="activeTab === 'module'">
        <div class="top-grid">
          <BaselinePanel
            v-model:preview-gems="previewGems"
            :epics="baselineEpics"
            :selected-modules="selectedModules"
          />
          <ModuleSelector
            :selected-modules="selectedModules"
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
        />
      </template>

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

.tab-bar {
  display: inline-flex;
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
