<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import type { ParsedSaveInfo } from '@/types/module'
import {
  SUMMARY_SECTION_OPTIONS,
  buildAllInOneSummaryCanvas,
  buildAllInOneSummaryMarkdown,
  copySummaryMarkdownToClipboard,
  copySummaryPngToClipboard,
  downloadSummaryMarkdown,
  downloadSummaryPng,
  type SummarySectionKey,
} from '@/utils/summaryExporter'

const props = defineProps<{
  open: boolean
  saveInfo: ParsedSaveInfo | null
}>()

const emit = defineEmits<{
  close: []
  notify: [message: string, type: 'info' | 'success' | 'warn']
}>()

type PreviewZoom = 'fit' | 100 | 125 | 150
type ExportFormat = 'image' | 'markdown'

const selectedSections = ref<Set<SummarySectionKey>>(
  new Set(SUMMARY_SECTION_OPTIONS.map((o) => o.key)),
)
const exportFormat = ref<ExportFormat>('image')
const previewZoom = ref<PreviewZoom>(100)
const previewWrap = ref<HTMLDivElement | null>(null)
const currentCanvas = ref<HTMLCanvasElement | null>(null)
const isCopying = ref(false)

const markdownText = computed(() => {
  if (!props.open || !props.saveInfo || selectedSections.value.size === 0) return ''
  return buildAllInOneSummaryMarkdown(props.saveInfo, selectedSections.value)
})

const markdownStats = computed(() => {
  if (!markdownText.value) return ''
  const lineCount = markdownText.value.split('\n').length
  return `${lineCount.toLocaleString()}줄 · ${markdownText.value.length.toLocaleString()}자 (Markdown)`
})

function setExportFormat(fmt: ExportFormat) {
  exportFormat.value = fmt
  if (fmt === 'image') {
    void nextTick(renderPreview)
  }
}

function applyCanvasDisplaySize(canvas: HTMLCanvasElement) {
  if (previewZoom.value === 'fit') {
    canvas.style.width = '100%'
    canvas.style.maxWidth = '100%'
  } else {
    const px = Math.round((1400 * previewZoom.value) / 100)
    canvas.style.width = `${px}px`
    canvas.style.maxWidth = 'none'
  }
  canvas.style.height = 'auto'
}

function setZoom(z: PreviewZoom) {
  previewZoom.value = z
  if (currentCanvas.value) {
    applyCanvasDisplaySize(currentCanvas.value)
  }
}

function renderPreview() {
  if (!props.open || !props.saveInfo || exportFormat.value !== 'image' || !previewWrap.value) return
  previewWrap.value.innerHTML = ''
  if (selectedSections.value.size === 0) {
    currentCanvas.value = null
    return
  }
  const canvas = buildAllInOneSummaryCanvas(props.saveInfo, selectedSections.value, 2)
  applyCanvasDisplaySize(canvas)
  canvas.style.display = 'block'
  canvas.style.margin = '0 auto'
  canvas.style.borderRadius = '10px'
  currentCanvas.value = canvas
  previewWrap.value.appendChild(canvas)
}

function toggleSection(key: SummarySectionKey) {
  const next = new Set(selectedSections.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedSections.value = next
  void nextTick(renderPreview)
}

function selectAll() {
  selectedSections.value = new Set(SUMMARY_SECTION_OPTIONS.map((o) => o.key))
  void nextTick(renderPreview)
}

function clearAll() {
  selectedSections.value = new Set()
  void nextTick(renderPreview)
}

function handleDownload() {
  if (exportFormat.value === 'markdown') {
    if (!markdownText.value) return
    downloadSummaryMarkdown(markdownText.value)
    emit('notify', '마크다운(.md) 파일이 다운로드되었습니다.', 'success')
    return
  }
  if (!currentCanvas.value) return
  downloadSummaryPng(currentCanvas.value)
  emit('notify', '한 장 모아보기 PNG 파일이 다운로드되었습니다.', 'success')
}

async function handleCopyImage() {
  if (exportFormat.value === 'markdown') {
    if (!markdownText.value || isCopying.value) return
    isCopying.value = true
    try {
      const ok = await copySummaryMarkdownToClipboard(markdownText.value)
      if (ok) {
        emit('notify', '마크다운 텍스트가 클립보드에 복사되었습니다.', 'success')
      } else {
        emit('notify', '클립보드 복사가 지원되지 않습니다. .md 다운로드를 이용해 주세요.', 'warn')
      }
    } catch {
      emit('notify', '마크다운 복사에 실패했습니다. .md 다운로드를 이용해 주세요.', 'warn')
    } finally {
      isCopying.value = false
    }
    return
  }
  if (!currentCanvas.value || isCopying.value) return
  isCopying.value = true
  try {
    const ok = await copySummaryPngToClipboard(currentCanvas.value)
    if (ok) {
      emit('notify', '모아보기 이미지가 클립보드에 복사되었습니다. (Ctrl+V로 붙여넣기)', 'success')
    } else {
      emit('notify', '이 브라우저에서는 이미지 클립보드 복사가 지원되지 않습니다. PNG 다운로드를 이용해 주세요.', 'warn')
    }
  } catch {
    emit('notify', '이미지 클립보드 복사에 실패했습니다. PNG 다운로드를 이용해 주세요.', 'warn')
  } finally {
    isCopying.value = false
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => [props.open, props.saveInfo] as const,
  ([opened]) => {
    if (opened) {
      window.addEventListener('keydown', onKeyDown)
      void nextTick(renderPreview)
    } else {
      window.removeEventListener('keydown', onKeyDown)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && saveInfo"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-export-title"
      @click.self="emit('close')"
    >
      <div class="card-surface modal-panel">
        <div class="modal-header">
          <div>
            <h2 id="summary-export-title" class="modal-title">한 장 모아보기 내보내기</h2>
            <p class="modal-sub">
              원하는 섹션만 체크해서 고해상도 PNG 이미지 또는 마크다운(.md) 텍스트로 저장하거나 복사할 수 있습니다.
            </p>
          </div>
          <div class="header-right-tools">
            <div class="format-toggle" role="group" aria-label="내보내기 형식">
              <button
                type="button"
                class="format-btn"
                :class="{ active: exportFormat === 'image' }"
                @click="setExportFormat('image')"
              >
                이미지 (PNG)
              </button>
              <button
                type="button"
                class="format-btn"
                :class="{ active: exportFormat === 'markdown' }"
                @click="setExportFormat('markdown')"
              >
                마크다운 (MD)
              </button>
            </div>
            <button type="button" class="close-btn" aria-label="닫기" @click="emit('close')">
              ×
            </button>
          </div>
        </div>

        <div class="toolbar-row">
          <div class="section-chips">
            <button
              v-for="opt in SUMMARY_SECTION_OPTIONS"
              :key="opt.key"
              type="button"
              class="sec-chip"
              :class="{ active: selectedSections.has(opt.key) }"
              @click="toggleSection(opt.key)"
            >
              {{ opt.label }}
            </button>
            <button type="button" class="sec-chip sec-chip-all" @click="selectAll">전체 선택</button>
            <button type="button" class="sec-chip sec-chip-all" @click="clearAll">전체 해제</button>
          </div>
          <div v-if="exportFormat === 'image'" class="zoom-controls" role="group" aria-label="미리보기 확대 배율">
            <button
              type="button"
              class="zoom-btn"
              :class="{ active: previewZoom === 'fit' }"
              @click="setZoom('fit')"
            >
              맞춤
            </button>
            <button
              type="button"
              class="zoom-btn"
              :class="{ active: previewZoom === 100 }"
              @click="setZoom(100)"
            >
              100%
            </button>
            <button
              type="button"
              class="zoom-btn"
              :class="{ active: previewZoom === 125 }"
              @click="setZoom(125)"
            >
              125%
            </button>
            <button
              type="button"
              class="zoom-btn"
              :class="{ active: previewZoom === 150 }"
              @click="setZoom(150)"
            >
              150%
            </button>
          </div>
        </div>

        <div class="preview-scroll">
          <div v-if="selectedSections.size === 0" class="empty-preview">
            포함할 섹션을 하나 이상 선택해 주세요.
          </div>
          <div v-else-if="exportFormat === 'image'" ref="previewWrap" class="preview-host" />
          <pre v-else class="markdown-preview">{{ markdownText }}</pre>
        </div>

        <div class="modal-footer">
          <span v-if="exportFormat === 'image' && currentCanvas" class="dim-note mono">
            해상도 {{ currentCanvas.width }} × {{ currentCanvas.height }} px (2x PNG)
          </span>
          <span v-else-if="exportFormat === 'markdown' && markdownText" class="dim-note mono">
            {{ markdownStats }}
          </span>
          <span v-else class="dim-note mono"></span>
          <div class="footer-actions">
            <button
              type="button"
              class="btn btn-ghost"
              :disabled="
                isCopying ||
                (exportFormat === 'image' ? !currentCanvas : !markdownText)
              "
              @click="handleCopyImage"
            >
              {{
                isCopying
                  ? '복사 중...'
                  : exportFormat === 'markdown'
                    ? '마크다운 복사'
                    : '이미지 복사'
              }}
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="exportFormat === 'image' ? !currentCanvas : !markdownText"
              @click="handleDownload"
            >
              {{
                exportFormat === 'markdown'
                  ? '마크다운 (.md) 다운로드'
                  : '한 장 PNG 다운로드'
              }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: rgba(2, 6, 23, 0.8);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.modal-panel {
  width: 100%;
  max-width: min(1480px, 96vw);
  max-height: 94vh;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-color: rgba(129, 140, 248, 0.32);
}

.modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.header-right-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.format-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
}

.format-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.format-btn:hover {
  color: #ffffff;
}

.format-btn.active {
  background: #4f46e5;
  color: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.8);
}

.markdown-preview {
  margin: 0;
  padding: 14px 16px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.6;
  color: #e2e8f0;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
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
}

.close-btn:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}

.toolbar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.section-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.zoom-controls {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-inner);
  border: 1px solid var(--border-strong);
  flex-shrink: 0;
}

.zoom-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  padding: 4px 8px;
  border-radius: 6px;
  cursor: pointer;
}

.zoom-btn:hover {
  color: #ffffff;
}

.zoom-btn.active {
  background: #4f46e5;
  color: #ffffff;
}

.sec-chip {
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.sec-chip.active {
  background: rgba(99, 102, 241, 0.22);
  border-color: rgba(129, 140, 248, 0.55);
  color: #e0e7ff;
}

.sec-chip-all {
  border-style: dashed;
  color: #93c5fd;
}

.preview-scroll {
  flex: 1 1 auto;
  overflow: auto;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: #050810;
  padding: 12px;
  min-height: 220px;
}

.empty-preview {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.86rem;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.dim-note {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn {
  padding: 9px 16px;
  border-radius: 10px;
  font-size: 0.83rem;
  font-weight: 600;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-ghost {
  background: rgba(30, 41, 59, 0.85);
  color: #e2e8f0;
  border: 1px solid rgba(100, 116, 139, 0.35);
}

.btn-ghost:hover:not(:disabled) {
  background: rgba(51, 65, 85, 0.9);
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
