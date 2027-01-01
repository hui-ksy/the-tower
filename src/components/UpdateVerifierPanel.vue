<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { COMMON_INDEXES, RARE_INDEXES, SLOT_MAP, SLOTS } from '@/data/modules'
import type {
  CustomEpicModule,
  ParsedSaveInfo,
  PityRollMode,
  PullRuleOverrides,
  SlotId,
  VerifyPullResult,
} from '@/types/module'
import {
  createDefaultRuleOverrides,
  DEFAULT_SUBSTAT_DRAWS,
  detectUnknownModuleIndexes,
  type EngineContext,
  getAllEpicModules,
  isDefaultRuleOverrides,
  verifyPullAgainstAfterSave,
} from '@/utils/optimizer'
import {
  RemoteSaveError,
  fetchRemotePlayerInfo,
  type RemoteSaveConfig,
} from '@/utils/remoteSave'
import { parseSaveFile } from '@/utils/tds1'

const props = defineProps<{
  saveInfo: ParsedSaveInfo
  engineCtx: EngineContext
  rules: PullRuleOverrides
  remoteConfig: RemoteSaveConfig
  hasRemoteToken: boolean
}>()

const emit = defineEmits<{
  'update:rules': [rules: PullRuleOverrides]
  'apply-after-save': [save: ParsedSaveInfo]
  'open-remote-settings': []
  notify: [message: string, type: 'info' | 'success' | 'warn']
}>()

const isOpen = ref(false)
const activeSubTab = ref<'rules' | 'verify'>('rules')
const showAdvanced = ref(false)

// Banner mode: 'standard' | 'pickup'
const bannerMode = ref<'standard' | 'pickup'>(
  props.rules.featuredPct > 0 || props.rules.featuredIndexes.length > 0 ? 'pickup' : 'standard',
)
const pickupTotalPct = ref<number>(
  props.rules.featuredIndexes.length > 0 && props.rules.featuredPct > 0
    ? Math.round(props.rules.featuredIndexes.length * props.rules.featuredPct * 100) / 100
    : 50,
)

watch(
  () => [props.rules.featuredPct, props.rules.featuredIndexes.length] as const,
  ([pct, len]) => {
    if (pct === 0 && len === 0) {
      bannerMode.value = 'standard'
    } else if (pct > 0 || len > 0) {
      bannerMode.value = 'pickup'
      if (pct > 0 && len > 0) {
        pickupTotalPct.value = Math.round(len * pct * 100) / 100
      }
    }
  },
)

// Verifier state
const afterSave = ref<ParsedSaveInfo | null>(null)
const isParsingAfter = ref(false)
const isFetchingAfterRemote = ref(false)
const pullCountMode = ref<'auto' | '1' | '10' | 'custom'>('auto')
const customPullCount = ref(10)
const verifyBanOn = ref(false)

// Custom epic form state
const newEpicIndex = ref('')
const newEpicSlot = ref<SlotId>('cannon')
const newEpicName = ref('')

const isCustomRules = computed(() => !isDefaultRuleOverrides(props.rules))
const allEpics = computed(() => getAllEpicModules(props.rules))

const hasAdvancedOverrides = computed(() => {
  const r = props.rules
  return (
    r.extraEpics.length > 0 ||
    r.pityConsumesRarityRoll !== 'auto' ||
    r.substatDraws.common !== DEFAULT_SUBSTAT_DRAWS.common ||
    r.substatDraws.rare !== DEFAULT_SUBSTAT_DRAWS.rare ||
    r.substatDraws.epic !== DEFAULT_SUBSTAT_DRAWS.epic ||
    r.streamOffset > 0
  )
})

const selectedFeaturedModules = computed(() =>
  allEpics.value.filter((m) => props.rules.featuredIndexes.includes(m.infoIndex)),
)

const totalFeaturedPct = computed(() => {
  const raw = props.rules.featuredIndexes.length * props.rules.featuredPct
  return Math.min(100, Math.round(raw * 100) / 100)
})

const perModuleFeaturedPct = computed(() => {
  if (props.rules.featuredIndexes.length === 0 || props.rules.featuredPct <= 0) return 0
  return Math.round(props.rules.featuredPct * 100) / 100
})

function isSlotFullySelected(slotId: SlotId): boolean {
  const slotIndexes = allEpics.value.filter((m) => m.slot === slotId).map((m) => m.infoIndex)
  return (
    slotIndexes.length > 0 &&
    props.rules.featuredIndexes.length === slotIndexes.length &&
    slotIndexes.every((idx) => props.rules.featuredIndexes.includes(idx))
  )
}

watch(
  () => props.saveInfo,
  () => {
    afterSave.value = null
  },
)

const detectedUnknownInCurrent = computed(() =>
  detectUnknownModuleIndexes([props.saveInfo, afterSave.value], props.rules),
)

const effectivePullCount = computed<number | null>(() => {
  if (pullCountMode.value === 'auto') return null
  if (pullCountMode.value === '1') return 1
  if (pullCountMode.value === '10') return 10
  return Math.max(1, Math.min(200, Math.floor(Number(customPullCount.value) || 1)))
})

const verifyResult = computed<VerifyPullResult | null>(() => {
  if (!afterSave.value) return null
  return verifyPullAgainstAfterSave(props.engineCtx, afterSave.value, {
    pullCount: effectivePullCount.value,
    banOn: verifyBanOn.value,
    beforeSave: props.saveInfo,
  })
})

const activeSummaryText = computed(() => {
  const parts: string[] = []
  if (props.rules.featuredIndexes.length > 0 && props.rules.featuredPct > 0) {
    const total = Math.min(
      100,
      Math.round(props.rules.featuredIndexes.length * props.rules.featuredPct * 10) / 10,
    )
    parts.push(`픽업 ${props.rules.featuredIndexes.length}종 (합계 ${total}%)`)
  }
  if (props.rules.extraEpics.length > 0) {
    parts.push(`신규 에픽 +${props.rules.extraEpics.length}`)
  }
  if (props.rules.pityConsumesRarityRoll !== 'auto') {
    parts.push(
      props.rules.pityConsumesRarityRoll === 'yes' ? '천장 난수 소모' : '천장 난수 건너뜀',
    )
  }
  if (
    props.rules.substatDraws.common !== DEFAULT_SUBSTAT_DRAWS.common ||
    props.rules.substatDraws.rare !== DEFAULT_SUBSTAT_DRAWS.rare ||
    props.rules.substatDraws.epic !== DEFAULT_SUBSTAT_DRAWS.epic
  ) {
    parts.push(
      `부옵 난수 ${props.rules.substatDraws.common}/${props.rules.substatDraws.rare}/${props.rules.substatDraws.epic}`,
    )
  }
  if (props.rules.streamOffset > 0) {
    parts.push(`오프셋 +${props.rules.streamOffset}`)
  }
  return parts.length ? parts.join(' · ') : '기본 규칙 (v30.0.0)'
})

function updateRules(patch: Partial<PullRuleOverrides>) {
  emit('update:rules', {
    ...props.rules,
    ...patch,
    substatDraws: {
      ...props.rules.substatDraws,
      ...(patch.substatDraws ?? {}),
    },
  })
}

function resetRules() {
  emit('update:rules', createDefaultRuleOverrides())
  emit('notify', '예측 규칙을 v30.0.0 기본값으로 초기화했습니다.', 'info')
}

async function onAfterSaveSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  isParsingAfter.value = true
  try {
    const parsed = await parseSaveFile(file)
    afterSave.value = parsed
    emit('notify', `뽑기 후 세이브(${parsed.fileName}) 비교가 완료되었습니다.`, 'success')
  } catch (err) {
    emit(
      'notify',
      err instanceof Error ? err.message : '뽑기 후 세이브 파싱에 실패했습니다.',
      'warn',
    )
  } finally {
    isParsingAfter.value = false
  }
}

async function onAfterSaveFromServer() {
  if (!props.hasRemoteToken) {
    emit('open-remote-settings')
    emit('notify', '먼저 서버 설정에서 Bearer 토큰을 입력해 주세요.', 'info')
    return
  }
  if (isFetchingAfterRemote.value || isParsingAfter.value) return
  isFetchingAfterRemote.value = true
  try {
    const file = await fetchRemotePlayerInfo(props.remoteConfig)
    const parsed = await parseSaveFile(file)
    afterSave.value = parsed
    emit('notify', '서버에서 뽑기 후 playerInfo.dat를 불러와 비교를 완료했습니다.', 'success')
  } catch (err) {
    const message =
      err instanceof Error ? err.message : '서버에서 뽑기 후 세이브를 불러오지 못했습니다.'
    emit('notify', message, 'warn')
    if (err instanceof RemoteSaveError && err.code === 'unauthorized') {
      emit('open-remote-settings')
    }
  } finally {
    isFetchingAfterRemote.value = false
  }
}

function clearAfterSave() {
  afterSave.value = null
}

function applyAfterSaveAsCurrent() {
  if (!afterSave.value) return
  const target = afterSave.value
  afterSave.value = null
  emit('apply-after-save', target)
}

function addCustomEpic(prefillIndex?: number) {
  const idx = prefillIndex ?? parseInt(newEpicIndex.value, 10)
  if (!Number.isInteger(idx) || idx <= 0) {
    emit('notify', '올바른 infoIndex 숫자(예: 54)를 입력해 주세요.', 'warn')
    return
  }
  if (COMMON_INDEXES.includes(idx) || RARE_INDEXES.includes(idx)) {
    emit('notify', `infoIndex ${idx}는 일반/희귀 모듈 번호입니다. 에픽 모듈 번호를 입력해 주세요.`, 'warn')
    return
  }
  if (allEpics.value.some((m) => m.infoIndex === idx)) {
    emit('notify', `infoIndex ${idx}는 이미 에픽 풀에 포함되어 있습니다.`, 'warn')
    return
  }
  const name =
    prefillIndex !== undefined ? `신규 모듈 #${idx}` : newEpicName.value.trim() || `신규 모듈 #${idx}`
  const item: CustomEpicModule = {
    infoIndex: idx,
    slot: newEpicSlot.value,
    name,
  }
  updateRules({
    extraEpics: [...props.rules.extraEpics, item],
  })
  if (prefillIndex === undefined) {
    newEpicIndex.value = ''
    newEpicName.value = ''
  }
  emit('notify', `${item.name} (#${idx})를 에픽 풀에 추가했습니다.`, 'success')
}

function removeCustomEpic(idx: number) {
  updateRules({
    extraEpics: props.rules.extraEpics.filter((e) => e.infoIndex !== idx),
    featuredIndexes: props.rules.featuredIndexes.filter((i) => i !== idx),
  })
}

function applyPickupSelection(indexes: number[], totalPct = pickupTotalPct.value) {
  const clampedTotal = Math.max(0, Math.min(100, Number(totalPct) || 0))
  pickupTotalPct.value = clampedTotal
  const perPct = indexes.length > 0 ? clampedTotal / indexes.length : 0
  updateRules({
    featuredIndexes: indexes,
    featuredPct: perPct,
  })
}

function selectBannerMode(mode: 'standard' | 'pickup') {
  bannerMode.value = mode
  if (mode === 'standard') {
    updateRules({ featuredPct: 0, featuredIndexes: [] })
  } else {
    const total = pickupTotalPct.value > 0 ? pickupTotalPct.value : 50
    pickupTotalPct.value = total
    if (props.rules.featuredIndexes.length > 0) {
      applyPickupSelection(props.rules.featuredIndexes, total)
    }
  }
}

function selectSlotPickup(slotId: SlotId) {
  const slotIndexes = allEpics.value.filter((m) => m.slot === slotId).map((m) => m.infoIndex)
  bannerMode.value = 'pickup'
  applyPickupSelection(slotIndexes)
}

function clearPickupSelection() {
  applyPickupSelection([])
}

function toggleFeatured(idx: number) {
  const current = props.rules.featuredIndexes
  const next = current.includes(idx) ? current.filter((i) => i !== idx) : [...current, idx]
  bannerMode.value = 'pickup'
  applyPickupSelection(next)
}

function onPickupTotalPctInput(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value)
  if (Number.isNaN(val)) return
  applyPickupSelection(props.rules.featuredIndexes, val)
}

function setPickupTotalPct(pct: number) {
  applyPickupSelection(props.rules.featuredIndexes, pct)
}

function onPityModeChange(mode: PityRollMode) {
  updateRules({ pityConsumesRarityRoll: mode })
}

function onSubstatDrawChange(rarity: 'common' | 'rare' | 'epic', event: Event) {
  const val = parseInt((event.target as HTMLInputElement).value, 10)
  if (Number.isNaN(val)) return
  const clamped = Math.max(0, Math.min(30, val))
  updateRules({
    substatDraws: {
      ...props.rules.substatDraws,
      [rarity]: clamped,
    },
  })
}

function onStreamOffsetChange(event: Event) {
  const val = parseInt((event.target as HTMLInputElement).value, 10)
  if (Number.isNaN(val)) return
  updateRules({ streamOffset: Math.max(0, Math.min(32, val)) })
}

function formatRarityKo(rarity: 'common' | 'rare' | 'epic'): string {
  if (rarity === 'epic') return '에픽'
  if (rarity === 'rare') return '희귀'
  return '일반'
}
</script>

<template>
  <section class="card-surface verifier-shell">
    <div class="verifier-bar">
      <div class="verifier-bar-left">
        <span class="rule-badge" :class="isCustomRules ? 'rule-badge-custom' : 'rule-badge-default'">
          {{ activeSummaryText }}
        </span>
        <span v-if="saveInfo.versionNumber !== null" class="version-pill mono">
          세이브 v{{ saveInfo.versionNumber }}
        </span>
        <span v-if="detectedUnknownInCurrent.length > 0" class="unknown-pill">
          미등록 모듈 {{ detectedUnknownInCurrent.length }}종 감지 (#{{ detectedUnknownInCurrent.join(', #') }})
        </span>
      </div>
      <div class="verifier-bar-right">
        <button
          v-if="isCustomRules"
          type="button"
          class="btn-ghost-sm"
          @click="resetRules"
        >
          규칙 초기화
        </button>
        <button
          type="button"
          class="btn-toggle"
          :aria-expanded="isOpen"
          @click="isOpen = !isOpen"
        >
          <span>배너 · 예측 설정</span>
          <span class="chevron" :class="{ open: isOpen }">▾</span>
        </button>
      </div>
    </div>

    <div v-if="isOpen" class="verifier-body">
      <div class="subtab-row">
        <button
          type="button"
          class="subtab-btn"
          :class="{ active: activeSubTab === 'rules' }"
          @click="activeSubTab = 'rules'"
        >
          배너 &amp; 규칙 설정
          <span v-if="isCustomRules" class="dot-active" />
        </button>
        <button
          type="button"
          class="subtab-btn"
          :class="{ active: activeSubTab === 'verify' }"
          @click="activeSubTab = 'verify'"
        >
          업데이트 검증 (뽑기 전/후 비교)
        </button>
      </div>

      <!-- TAB 1: Update Verifier -->
      <div v-if="activeSubTab === 'verify'" class="panel-content">
        <p class="helper-text">
          게임 업데이트 직후 <strong>현재 세이브(뽑기 전)</strong> 상태에서 1~10뽑을 진행한 뒤,
          <strong>뽑기 후 세이브</strong>를 올리면 시드(<code>s0~s3</code>)가 정확히 일치하는지 즉시 진단합니다.
        </p>

        <div class="verify-controls">
          <div class="save-box">
            <div class="save-box-label">뽑기 전 세이브 (현재 로드됨)</div>
            <div class="save-box-main">{{ saveInfo.fileName }}</div>
            <div class="save-box-meta mono">
              v{{ saveInfo.versionNumber ?? '?' }} · 에픽천장 {{ engineCtx.epicPity }}/150 · 레어천장
              {{ engineCtx.rarePity }}/10
            </div>
          </div>

          <div class="save-box save-box-after">
            <div class="save-box-label">뽑기 후 세이브</div>
            <template v-if="afterSave">
              <div class="save-box-main">{{ afterSave.fileName }}</div>
              <div class="save-box-meta mono">
                v{{ afterSave.versionNumber ?? '?' }} · 에픽천장 {{ afterSave.pity ?? '?' }}/150 · 레어천장
                {{ afterSave.rarePity ?? '?' }}/10
              </div>
              <div class="after-actions">
                <button
                  type="button"
                  class="btn-remote-sm"
                  :disabled="isFetchingAfterRemote || isParsingAfter"
                  @click="onAfterSaveFromServer"
                >
                  {{ isFetchingAfterRemote ? '불러오는 중...' : '서버에서 다시 불러오기' }}
                </button>
                <label class="btn-outline-sm">
                  다른 파일 선택
                  <input
                    type="file"
                    accept=".dat,.txt,.json,*/*"
                    class="sr-only"
                    :disabled="isFetchingAfterRemote || isParsingAfter"
                    @change="onAfterSaveSelected"
                  />
                </label>
                <button type="button" class="btn-primary-sm" @click="applyAfterSaveAsCurrent">
                  현재 세이브로 교체
                </button>
                <button type="button" class="btn-ghost-sm" @click="clearAfterSave">지우기</button>
              </div>
            </template>
            <template v-else>
              <div class="after-empty-actions">
                <button
                  type="button"
                  class="upload-after-remote-btn"
                  :disabled="isFetchingAfterRemote || isParsingAfter"
                  @click="onAfterSaveFromServer"
                >
                  {{ isFetchingAfterRemote ? '서버에서 불러오는 중...' : '서버에서 불러오기' }}
                </button>
                <label class="upload-after-btn">
                  {{ isParsingAfter ? '분석 중...' : '파일 선택' }}
                  <input
                    type="file"
                    accept=".dat,.txt,.json,*/*"
                    class="sr-only"
                    :disabled="isParsingAfter || isFetchingAfterRemote"
                    @change="onAfterSaveSelected"
                  />
                </label>
              </div>
            </template>
          </div>
        </div>

        <div class="verify-options">
          <div class="opt-group">
            <span class="opt-label">테스트 뽑기 횟수</span>
            <div class="chip-group">
              <button
                type="button"
                class="chip-btn"
                :class="{ active: pullCountMode === 'auto' }"
                @click="pullCountMode = 'auto'"
              >
                자동 감지 (1~50뽑)
              </button>
              <button
                type="button"
                class="chip-btn"
                :class="{ active: pullCountMode === '1' }"
                @click="pullCountMode = '1'"
              >
                1뽑
              </button>
              <button
                type="button"
                class="chip-btn"
                :class="{ active: pullCountMode === '10' }"
                @click="pullCountMode = '10'"
              >
                10뽑
              </button>
              <button
                type="button"
                class="chip-btn"
                :class="{ active: pullCountMode === 'custom' }"
                @click="pullCountMode = 'custom'"
              >
                직접 입력
              </button>
              <input
                v-if="pullCountMode === 'custom'"
                v-model.number="customPullCount"
                type="number"
                min="1"
                max="200"
                class="num-input-sm"
                aria-label="직접 입력 뽑기 횟수"
              />
            </div>
          </div>

          <label class="checkbox-label">
            <input v-model="verifyBanOn" type="checkbox" />
            <span>방어구 일반 3밴 켜진 상태로 뽑았음</span>
          </label>
        </div>

        <div v-if="verifyResult" class="result-card" :class="`result-${verifyResult.status}`">
          <div class="result-header">
            <template v-if="verifyResult.status === 'exact_match'">
              <span class="result-title">
                ✅ 시드 완전 일치 ({{ verifyResult.pullCount }}뽑{{ verifyResult.autoDetected ? ' 자동 감지' : '' }})
              </span>
              <span class="result-desc">
                현재 규칙으로 계산한 난수 상태가 실제 뽑기 후 세이브와 100% 일치합니다. 그대로 예측을 사용해도 됩니다.
              </span>
            </template>
            <template v-else-if="verifyResult.status === 'same_seed'">
              <span class="result-title">ℹ️ 뽑기 전/후 세이브 시드가 동일함 (0뽑)</span>
              <span class="result-desc">
                두 세이브의 <code>moduleRandomState</code>가 같습니다. 게임에서 1뽑 이상 진행한 뒤 새로 저장된 세이브를 올려 주세요.
              </span>
            </template>
            <template v-else-if="verifyResult.status === 'seed_shifted'">
              <span class="result-title">
                ⚠️ 난수 오차 감지 (예측 대비 {{ (verifyResult.offsetDelta ?? 0) > 0 ? '+' : '' }}{{ verifyResult.offsetDelta }} 스텝)
              </span>
              <span class="result-desc">
                Xorshift128 스트림은 유지되고 있으나, 난수 소비 횟수가 예측({{ verifyResult.expectedOffset }}회)과
                실제({{ verifyResult.matchedOffset }}회) 간에 다릅니다. 뽑기 횟수/밴 상태를 확인하거나
                <strong>예측 규칙 즉시 조정</strong> 탭에서 천장/부옵션 난수 소비를 조정해 보세요.
              </span>
            </template>
            <template v-else-if="verifyResult.status === 'seed_mismatch'">
              <span class="result-title">❌ 시드 불일치 (알고리즘 변경 또는 상태 불일치)</span>
              <span class="result-desc">
                뽑기 전 시드 스트림에서 뽑기 후 세이브의 시드를 찾지 못했습니다. 다른 계정의 세이브이거나,
                50뽑을 초과했거나, 게임 업데이트로 난수 생성 방식 자체가 변경되었을 수 있습니다.
              </span>
            </template>
            <template v-else>
              <span class="result-title">⚠️ 시드 형식 확인 불가</span>
              <span class="result-desc">
                세이브 파일에서 4개 정수 형태의 실제 moduleRandomState(s0~s3)를 읽지 못했습니다.
              </span>
            </template>
          </div>

          <div class="result-metrics mono">
            <div>
              <span class="metric-k">예측 시드</span>
              <span class="metric-v">{{ verifyResult.expectedSeed || '-' }}</span>
            </div>
            <div>
              <span class="metric-k">실제 시드</span>
              <span class="metric-v">{{ verifyResult.actualSeed || '-' }}</span>
            </div>
            <div>
              <span class="metric-k">천장 비교</span>
              <span class="metric-v">
                에픽 {{ verifyResult.expectedPity }} vs {{ verifyResult.actualPity ?? '?' }}
                ({{ verifyResult.pityMatch === null ? '-' : verifyResult.pityMatch ? '일치' : '불일치' }}) ·
                레어 {{ verifyResult.expectedRarePity }} vs {{ verifyResult.actualRarePity ?? '?' }}
                ({{ verifyResult.rarePityMatch === null ? '-' : verifyResult.rarePityMatch ? '일치' : '불일치' }})
              </span>
            </div>
            <div v-if="verifyResult.versionChanged">
              <span class="metric-k">버전 변경</span>
              <span class="metric-v">
                v{{ verifyResult.beforeVersion }} → v{{ verifyResult.afterVersion }}
              </span>
            </div>
          </div>

          <div v-if="verifyResult.predictedPulls.length > 0" class="predicted-strip">
            <span class="strip-title">예측된 {{ verifyResult.pullCount }}뽑 결과 (실제 나온 모듈과 대조):</span>
            <div class="strip-chips">
              <span
                v-for="(p, idx) in verifyResult.predictedPulls.slice(0, 20)"
                :key="idx"
                class="pull-chip"
                :class="`pull-chip-${p.rarity}`"
              >
                #{{ idx + 1 }} {{ formatRarityKo(p.rarity) }}
                <template v-if="p.module"> · {{ p.module.name }}</template>
                <template v-else> (#{{ p.infoIndex }})</template>
              </span>
              <span v-if="verifyResult.predictedPulls.length > 20" class="pull-chip pull-chip-more">
                +{{ verifyResult.predictedPulls.length - 20 }}뽑 더 있음
              </span>
            </div>
          </div>

          <div v-if="verifyResult.status === 'seed_shifted'" class="result-footer">
            <button
              type="button"
              class="btn-outline-sm"
              @click="activeSubTab = 'rules'; showAdvanced = true"
            >
              고급 난수 규칙 조정으로 이동 →
            </button>
          </div>
        </div>

        <div v-if="detectedUnknownInCurrent.length > 0" class="unknown-alert">
          <div>
            <strong>신규 미등록 모듈 감지:</strong>
            세이브에서 기존 v30.0.0 목록에 없는 <code>infoIndex</code>가 발견되었습니다.
          </div>
          <div class="unknown-actions">
            <button
              v-for="idx in detectedUnknownInCurrent"
              :key="idx"
              type="button"
              class="btn-primary-sm"
              @click="addCustomEpic(idx)"
            >
              + #{{ idx }} 에픽 풀에 추가
            </button>
          </div>
        </div>
      </div>

      <!-- TAB 2: Rule Overrides (Simplified) -->
      <div v-else class="panel-content rules-grid">
        <!-- Simple Banner Selector -->
        <div class="rule-section">
          <div class="rule-section-head">
            <div>
              <h4>배너 선택</h4>
              <p class="section-sub-note">선택하면 아래 미래시와 최적 경로에 즉시 반영됩니다.</p>
            </div>
            <div class="chip-group">
              <button
                type="button"
                class="chip-btn"
                :class="{ active: bannerMode === 'standard' }"
                @click="selectBannerMode('standard')"
              >
                표준 배너
              </button>
              <button
                type="button"
                class="chip-btn"
                :class="{ active: bannerMode === 'pickup' }"
                @click="selectBannerMode('pickup')"
              >
                픽업 배너
              </button>
            </div>
          </div>

          <p v-if="bannerMode === 'standard'" class="banner-status-line">
            모든 에픽 모듈이 동일한 기본 확률로 등장하는 표준 배너 기준으로 예측합니다.
          </p>

          <template v-else>
            <!-- Quick slot selection & total pickup % -->
            <div class="pickup-toolbar">
              <div class="chip-group">
                <span class="opt-label">종류별 빠른 선택</span>
                <button
                  v-for="s in SLOTS"
                  :key="s.id"
                  type="button"
                  class="chip-btn slot-quick-btn"
                  :class="{ active: isSlotFullySelected(s.id) }"
                  @click="selectSlotPickup(s.id)"
                >
                  <span class="slot-dot" :class="s.dotClass"></span>
                  {{ s.name }} 전체 ({{ allEpics.filter((m) => m.slot === s.id).length }})
                </button>
                <button
                  v-if="rules.featuredIndexes.length > 0"
                  type="button"
                  class="btn-ghost-sm"
                  @click="clearPickupSelection"
                >
                  선택 해제
                </button>
              </div>

              <div class="pickup-pct-row">
                <label class="field-label">
                  픽업 합계 확률 (%)
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    :value="pickupTotalPct"
                    class="num-input-sm"
                    @input="onPickupTotalPctInput"
                  />
                </label>
                <button
                  v-if="pickupTotalPct !== 50"
                  type="button"
                  class="btn-ghost-sm"
                  @click="setPickupTotalPct(50)"
                >
                  50%
                </button>
              </div>
            </div>

            <div class="banner-status-line" :class="{ 'banner-status-active': selectedFeaturedModules.length > 0 }">
              <template v-if="selectedFeaturedModules.length > 0">
                <strong>{{ selectedFeaturedModules.length }}종 선택됨</strong> · 에픽 당첨 시 합계
                <strong>{{ totalFeaturedPct }}%</strong> (종당 {{ perModuleFeaturedPct }}%) · 나머지
                {{ Math.max(0, Math.round((100 - totalFeaturedPct) * 100) / 100) }}% 일반 풀 추첨
              </template>
              <template v-else>
                위에서 종류(코어/대포/발전기/방어구)를 고르거나, 아래에서 픽업할 모듈을 자유롭게 클릭해 주세요.
              </template>
            </div>

            <div class="featured-grid">
              <button
                v-for="m in allEpics"
                :key="m.infoIndex"
                type="button"
                class="feat-chip"
                :class="{ active: rules.featuredIndexes.includes(m.infoIndex) }"
                @click="toggleFeatured(m.infoIndex)"
              >
                <span class="slot-dot" :class="SLOT_MAP[m.slot].dotClass"></span>
                {{ m.name }}
              </button>
            </div>
          </template>
        </div>

        <!-- Collapsible Advanced Settings -->
        <div class="advanced-wrap">
          <button
            type="button"
            class="advanced-toggle-btn"
            :aria-expanded="showAdvanced"
            @click="showAdvanced = !showAdvanced"
          >
            <span class="advanced-toggle-left">
              <span class="chevron" :class="{ open: showAdvanced }">▾</span>
              <span>고급 설정 (게임 업데이트 대응 · 신규 모듈/난수 보정)</span>
              <span v-if="hasAdvancedOverrides" class="dot-active" />
            </span>
            <span class="advanced-hint">평소에는 건드리지 않아도 됩니다</span>
          </button>

          <div v-if="showAdvanced" class="advanced-body">
            <!-- Extra Epic Modules -->
            <div class="rule-section">
              <div class="rule-section-head">
                <h4>신규 에픽 모듈 추가 (현재 총 {{ allEpics.length }}종)</h4>
              </div>
              <p class="section-sub-note">
                업데이트로 새 에픽 모듈이 추가되었을 때 게임 내부 번호(infoIndex)를 임시 등록합니다.
              </p>
              <div class="add-epic-form">
                <input
                  v-model="newEpicIndex"
                  type="number"
                  min="1"
                  placeholder="infoIndex (예: 54)"
                  class="text-input-sm"
                />
                <select v-model="newEpicSlot" class="select-sm">
                  <option v-for="s in SLOTS" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
                <input
                  v-model="newEpicName"
                  type="text"
                  placeholder="모듈 이름 (선택)"
                  class="text-input-md"
                  @keyup.enter="addCustomEpic()"
                />
                <button type="button" class="btn-primary-sm" @click="addCustomEpic()">추가</button>
              </div>

              <div v-if="rules.extraEpics.length > 0" class="custom-epic-list">
                <span v-for="e in rules.extraEpics" :key="e.infoIndex" class="custom-epic-tag">
                  {{ e.name }} (#{{ e.infoIndex }})
                  <button
                    type="button"
                    class="tag-remove"
                    aria-label="삭제"
                    @click="removeCustomEpic(e.infoIndex)"
                  >
                    ×
                  </button>
                </span>
              </div>
            </div>

            <!-- RNG Consumption Rules -->
            <div class="rule-section">
              <div class="rule-section-head">
                <h4>난수 소비 규칙 보정</h4>
                <button type="button" class="btn-ghost-sm" @click="resetRules">전체 기본값 복원</button>
              </div>
              <p class="section-sub-note">
                게임 패치로 뽑기 예측이 어긋날 때(업데이트 검증에서 오차 발생 시)만 조정합니다.
              </p>

              <div class="rng-controls">
                <div class="rng-row">
                  <span class="opt-label">천장 확정 시 등급 난수 소모</span>
                  <div class="chip-group">
                    <button
                      type="button"
                      class="chip-btn"
                      :class="{ active: rules.pityConsumesRarityRoll === 'auto' }"
                      @click="onPityModeChange('auto')"
                    >
                      자동
                    </button>
                    <button
                      type="button"
                      class="chip-btn"
                      :class="{ active: rules.pityConsumesRarityRoll === 'yes' }"
                      @click="onPityModeChange('yes')"
                    >
                      소모함 (v29.2+)
                    </button>
                    <button
                      type="button"
                      class="chip-btn"
                      :class="{ active: rules.pityConsumesRarityRoll === 'no' }"
                      @click="onPityModeChange('no')"
                    >
                      건너뜀 (~v29.1)
                    </button>
                  </div>
                </div>

                <div class="rng-row">
                  <span class="opt-label">등급별 부옵션 난수 수 (기본 2 / 8 / 12)</span>
                  <div class="draw-inputs">
                    <label class="field-label">
                      일반
                      <input
                        type="number"
                        min="0"
                        max="30"
                        :value="rules.substatDraws.common"
                        class="num-input-xs"
                        @input="onSubstatDrawChange('common', $event)"
                      />
                    </label>
                    <label class="field-label">
                      희귀
                      <input
                        type="number"
                        min="0"
                        max="30"
                        :value="rules.substatDraws.rare"
                        class="num-input-xs"
                        @input="onSubstatDrawChange('rare', $event)"
                      />
                    </label>
                    <label class="field-label">
                      에픽
                      <input
                        type="number"
                        min="0"
                        max="30"
                        :value="rules.substatDraws.epic"
                        class="num-input-xs"
                        @input="onSubstatDrawChange('epic', $event)"
                      />
                    </label>
                    <label class="field-label">
                      시작 오프셋
                      <input
                        type="number"
                        min="0"
                        max="32"
                        :value="rules.streamOffset"
                        class="num-input-xs"
                        @input="onStreamOffsetChange"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.verifier-shell {
  padding: 12px 16px;
}

.verifier-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.verifier-bar-left,
.verifier-bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.rule-badge {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid transparent;
}

.rule-badge-default {
  background: rgba(56, 189, 248, 0.12);
  border-color: rgba(56, 189, 248, 0.28);
  color: #7dd3fc;
}

.rule-badge-custom {
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.35);
  color: #fde68a;
}

.version-pill {
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  padding: 3px 8px;
  border-radius: 999px;
}

.unknown-pill {
  font-size: 11px;
  font-weight: 600;
  color: #fde68a;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 3px 9px;
  border-radius: 999px;
}

.btn-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.btn-toggle:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.chevron {
  display: inline-block;
  transition: transform 0.18s ease;
}

.chevron.open {
  transform: rotate(180deg);
}

.verifier-body {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.subtab-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.subtab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.subtab-btn.active {
  background: var(--accent-soft);
  border-color: rgba(99, 102, 241, 0.45);
  color: #e0e7ff;
}

.dot-active {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--amber);
}

.panel-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.helper-text {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.helper-text code {
  background: var(--bg-inner);
  padding: 1px 5px;
  border-radius: 4px;
  color: #cbd5e1;
}

.verify-controls {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 720px) {
  .verify-controls {
    grid-template-columns: 1fr 1fr;
  }
}

.save-box {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.save-box-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.save-box-main {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  word-break: break-all;
}

.save-box-meta {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.after-empty-actions {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.upload-after-remote-btn {
  flex: 1 1 140px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, opacity 0.15s;
}

.upload-after-remote-btn:hover:not(:disabled) {
  background: rgba(16, 185, 129, 0.26);
  color: #a7f3d0;
}

.upload-after-remote-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.upload-after-btn {
  flex: 0 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px dashed rgba(99, 102, 241, 0.5);
  background: var(--accent-soft);
  color: #c7d2fe;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.btn-remote-sm {
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  border: 1px solid rgba(16, 185, 129, 0.42);
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}

.btn-remote-sm:hover:not(:disabled) {
  background: rgba(16, 185, 129, 0.26);
  color: #a7f3d0;
}

.btn-remote-sm:disabled {
  opacity: 0.65;
  cursor: wait;
}

.upload-after-btn:hover {
  border-color: var(--accent-hover);
  color: #eef2ff;
}

.after-actions {
  margin-top: 6px;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.verify-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.opt-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.opt-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.chip-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.chip-btn {
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.chip-btn.active {
  background: var(--accent-soft);
  border-color: rgba(99, 102, 241, 0.5);
  color: #e0e7ff;
}

.checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
}

.result-card {
  border-radius: 12px;
  padding: 13px;
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.result-exact_match {
  background: rgba(16, 185, 129, 0.1);
  border-color: rgba(52, 211, 153, 0.35);
}

.result-same_seed {
  background: rgba(56, 189, 248, 0.1);
  border-color: rgba(56, 189, 248, 0.35);
}

.result-seed_shifted {
  background: rgba(245, 158, 11, 0.1);
  border-color: rgba(251, 191, 36, 0.38);
}

.result-seed_mismatch,
.result-invalid_input {
  background: rgba(244, 63, 94, 0.1);
  border-color: rgba(251, 113, 133, 0.35);
}

.result-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.result-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.result-desc {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.result-metrics {
  display: grid;
  grid-template-columns: 1fr;
  gap: 4px;
  font-size: 11.5px;
  background: rgba(7, 11, 20, 0.55);
  padding: 9px 10px;
  border-radius: 8px;
}

.result-metrics > div {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.metric-k {
  color: var(--text-muted);
  min-width: 64px;
}

.metric-v {
  color: var(--text-primary);
  word-break: break-all;
}

.predicted-strip {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.strip-title {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.strip-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.pull-chip {
  font-size: 11px;
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-inner);
  color: var(--text-secondary);
}

.pull-chip-rare {
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.3);
}

.pull-chip-epic {
  color: #e9d5ff;
  background: rgba(192, 132, 252, 0.16);
  border-color: rgba(192, 132, 252, 0.45);
  font-weight: 600;
}

.result-footer {
  display: flex;
  justify-content: flex-end;
}

.unknown-alert {
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(251, 191, 36, 0.35);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 12px;
  color: #fde68a;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.unknown-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.rules-grid {
  gap: 12px;
}

.rule-section {
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rule-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.rule-section-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.inline-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.field-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.muted-note {
  font-size: 11.5px;
  color: var(--text-muted);
}

.featured-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-height: 150px;
  overflow-y: auto;
  padding-right: 4px;
}

.feat-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-size: 11.5px;
  cursor: pointer;
}

.feat-chip.active {
  background: rgba(192, 132, 252, 0.2);
  border-color: rgba(192, 132, 252, 0.55);
  color: #f3e8ff;
  font-weight: 600;
}

.section-sub-note {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

.pickup-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.slot-quick-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.pickup-pct-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.banner-status-line {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid var(--border-subtle);
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.45;
}

.banner-status-active {
  background: rgba(192, 132, 252, 0.1);
  border-color: rgba(192, 132, 252, 0.3);
  color: #e9d5ff;
}

.advanced-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.advanced-toggle-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px dashed var(--border-strong);
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.advanced-toggle-btn:hover {
  border-color: var(--accent);
  color: var(--text-primary);
}

.advanced-toggle-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.advanced-hint {
  font-size: 11px;
  font-weight: 400;
  color: var(--text-muted);
}

.advanced-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.add-epic-form {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.text-input-sm,
.text-input-md,
.select-sm,
.num-input-sm,
.num-input-xs {
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 12px;
  padding: 5px 8px;
}

.text-input-sm {
  width: 135px;
}

.text-input-md {
  flex: 1;
  min-width: 140px;
}

.num-input-sm {
  width: 72px;
}

.num-input-xs {
  width: 56px;
}

.custom-epic-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.custom-epic-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #e0e7ff;
  font-size: 12px;
}

.tag-remove {
  background: none;
  border: none;
  color: #cbd5e1;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0;
}

.rng-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rng-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.draw-inputs {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.btn-primary-sm,
.btn-outline-sm,
.btn-ghost-sm {
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
}

.btn-primary-sm {
  background: var(--accent);
  border: 1px solid var(--accent);
  color: #fff;
}

.btn-primary-sm:hover {
  background: var(--accent-hover);
}

.btn-outline-sm {
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
}

.btn-ghost-sm {
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-secondary);
}

.btn-ghost-sm:hover {
  color: var(--text-primary);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.mono {
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
</style>
