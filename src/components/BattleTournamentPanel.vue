<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BattleHistoryEntry, ParsedSaveInfo, TournamentRecordEntry } from '@/types/module'
import {
  TOURNAMENT_LEAGUES,
  TOURNAMENT_REWARD_TABLES_CURRENT,
  addManualTournamentRecord,
  addPastedBattleEntry,
  deleteBattleEntry,
  deleteTournamentRecord,
  downloadBattleHistoryCsv,
  formatBytesCompact,
  formatCompactNumber,
  formatDateTime,
  formatDuration,
  getBattleStorageBytes,
  getDissonanceTypeLabel,
  getNextTournamentSchedule,
  getTournamentLeague,
  getTournamentOutcome,
  getTournamentReward,
  mergeBattleHistory,
  mergeTournamentRecords,
  parseBattleReportText,
  saveBattleNote,
  saveTournamentNote,
} from '@/utils/battleReport'

const props = defineProps<{
  saveInfo: ParsedSaveInfo
  historyRevision?: number
}>()

type SubTab = 'battle' | 'tournament'
type ChartMetric = 'coinsPerHour' | 'cellsPerHour' | 'rerollShardsPerHour' | 'wave'
type SortKey = 'dateMs' | 'coinsPerHour' | 'cellsPerHour' | 'rerollShardsPerHour' | 'wave'

const activeTab = ref<SubTab>('battle')

// --- Battle Report State ---
const battleHistory = ref<BattleHistoryEntry[]>([])
const includeTournament = ref(false)
const selectedTier = ref<number | null>(null)
const chartMetric = ref<ChartMetric>('coinsPerHour')
const sortKey = ref<SortKey>('dateMs')

const showPasteBox = ref(false)
const pasteText = ref('')
const pasteFeedback = ref<{ type: 'success' | 'error'; message: string } | null>(null)

const editingBattleId = ref<string | null>(null)
const editingBattleNote = ref('')

// --- Tournament State ---
const tournamentRecords = ref<TournamentRecordEntry[]>([])
const manualRound = ref<number>(1)
const manualLeagueId = ref<number>(4)
const manualWave = ref<number | null>(null)
const manualRank = ref<number | null>(null)
const manualNote = ref('')
const tournamentFeedback = ref<{ type: 'success' | 'error'; message: string } | null>(null)

const editingTourneyId = ref<string | null>(null)
const editingTourneyNote = ref('')

function syncFromSaveInfo() {
  const analytics = props.saveInfo.analytics
  battleHistory.value = mergeBattleHistory(analytics?.battleHistory ?? [])
  tournamentRecords.value = mergeTournamentRecords(analytics?.tournamentRecords ?? [])

  if (tournamentRecords.value.length > 0) {
    const latest = tournamentRecords.value[0]!
    manualRound.value = (latest.tournamentNumber || 0) + 1
    manualLeagueId.value = latest.leagueId
  } else {
    manualRound.value = 1
  }
}

watch(
  () => [props.saveInfo.analytics, props.historyRevision] as const,
  () => {
    syncFromSaveInfo()
  },
  { immediate: true },
)

// --- Battle Report Computed ---
const baseRuns = computed(() =>
  includeTournament.value
    ? battleHistory.value
    : battleHistory.value.filter((entry) => !entry.isTournament),
)

const filteredRuns = computed(() => {
  if (selectedTier.value === null) return baseRuns.value
  return baseRuns.value.filter((entry) => entry.tier === selectedTier.value)
})

const sortedRuns = computed(() => {
  const key = sortKey.value
  return [...filteredRuns.value].sort((a, b) => {
    const diff = (b[key] ?? 0) - (a[key] ?? 0)
    if (diff !== 0) return diff
    return b.dateMs - a.dateMs
  })
})

const battleKpi = computed(() => {
  const runs = filteredRuns.value
  const count = runs.length
  if (count === 0) {
    return {
      count: 0,
      avgCoinsPerHour: 0,
      avgCellsPerHour: 0,
      avgShardsPerHour: 0,
      totalTimeSec: 0,
      maxWave: 0,
    }
  }

  let sumCoinsH = 0
  let sumCellsH = 0
  let sumShardsH = 0
  let timedCount = 0
  let totalTimeSec = 0
  let maxWave = 0

  for (const r of runs) {
    totalTimeSec += r.realTimeSec || 0
    if (r.wave > maxWave) maxWave = r.wave
    if (r.realTimeSec > 0 || r.coinsPerHour > 0 || r.cellsPerHour > 0 || r.rerollShardsPerHour > 0) {
      sumCoinsH += r.coinsPerHour
      sumCellsH += r.cellsPerHour
      sumShardsH += r.rerollShardsPerHour
      timedCount++
    }
  }

  const denom = timedCount || count
  return {
    count,
    avgCoinsPerHour: sumCoinsH / denom,
    avgCellsPerHour: sumCellsH / denom,
    avgShardsPerHour: sumShardsH / denom,
    totalTimeSec,
    maxWave,
  }
})

interface TierBreakdownRow {
  tier: number
  count: number
  maxWave: number
  avgCoinsPerHour: number
  avgCellsPerHour: number
  avgShardsPerHour: number
}

const tierBreakdown = computed<TierBreakdownRow[]>(() => {
  const map = new Map<
    number,
    {
      count: number
      timedCount: number
      maxWave: number
      sumCoinsH: number
      sumCellsH: number
      sumShardsH: number
    }
  >()

  for (const r of baseRuns.value) {
    const cur = map.get(r.tier) ?? {
      count: 0,
      timedCount: 0,
      maxWave: 0,
      sumCoinsH: 0,
      sumCellsH: 0,
      sumShardsH: 0,
    }
    cur.count++
    if (r.wave > cur.maxWave) cur.maxWave = r.wave
    if (r.realTimeSec > 0 || r.coinsPerHour > 0 || r.cellsPerHour > 0 || r.rerollShardsPerHour > 0) {
      cur.timedCount++
      cur.sumCoinsH += r.coinsPerHour
      cur.sumCellsH += r.cellsPerHour
      cur.sumShardsH += r.rerollShardsPerHour
    }
    map.set(r.tier, cur)
  }

  return Array.from(map.entries())
    .map(([tier, stat]) => {
      const denom = stat.timedCount || stat.count
      return {
        tier,
        count: stat.count,
        maxWave: stat.maxWave,
        avgCoinsPerHour: stat.sumCoinsH / denom,
        avgCellsPerHour: stat.sumCellsH / denom,
        avgShardsPerHour: stat.sumShardsH / denom,
      }
    })
    .sort((a, b) => b.tier - a.tier)
})

const CHART_METRICS: ReadonlyArray<{ id: ChartMetric; label: string; colorClass: string }> = [
  { id: 'coinsPerHour', label: '코인/시간', colorClass: 'bar-amber' },
  { id: 'cellsPerHour', label: '셀/시간', colorClass: 'bar-sky' },
  { id: 'rerollShardsPerHour', label: '파편/시간', colorClass: 'bar-purple' },
  { id: 'wave', label: '웨이브', colorClass: 'bar-emerald' },
]

const SORT_OPTIONS: ReadonlyArray<{ id: SortKey; label: string }> = [
  { id: 'dateMs', label: '최신순' },
  { id: 'coinsPerHour', label: '코인/h' },
  { id: 'cellsPerHour', label: '셀/h' },
  { id: 'rerollShardsPerHour', label: '파편/h' },
  { id: 'wave', label: '웨이브' },
]

const recentTrendRuns = computed(() => {
  const recent = [...filteredRuns.value]
    .sort((a, b) => b.dateMs - a.dateMs)
    .slice(0, 15)
    .reverse()

  const metric = chartMetric.value
  const maxVal = recent.reduce((acc, r) => Math.max(acc, r[metric] || 0), 0)

  return recent.map((run) => {
    const value = run[metric] || 0
    const heightPct = maxVal > 0 ? Math.max(6, Math.round((value / maxVal) * 100)) : 6
    const formattedVal =
      metric === 'wave' ? value.toLocaleString() : formatCompactNumber(value)
    return {
      run,
      value,
      heightPct,
      formattedVal,
    }
  })
})

const activeChartMetricMeta = computed(
  () => CHART_METRICS.find((m) => m.id === chartMetric.value) ?? CHART_METRICS[0]!,
)

const storageSizeLabel = computed(() => {
  // Touch reactive arrays so size updates whenever records change
  void battleHistory.value.length
  void tournamentRecords.value.length
  return formatBytesCompact(getBattleStorageBytes())
})

// --- Battle Report Actions ---
function toggleTierFilter(tier: number) {
  selectedTier.value = selectedTier.value === tier ? null : tier
}

function handleImportPaste() {
  pasteFeedback.value = null
  const parsed = parseBattleReportText(pasteText.value)
  if (!parsed) {
    pasteFeedback.value = {
      type: 'error',
      message: '티어(Tier)와 웨이브(Wave)를 인식하지 못했습니다. 게임 내 배틀 리포트 텍스트를 그대로 붙여넣어 주세요.',
    }
    return
  }

  battleHistory.value = addPastedBattleEntry(parsed)
  pasteText.value = ''
  pasteFeedback.value = {
    type: 'success',
    message: `T${parsed.tier} · W${parsed.wave.toLocaleString()} 런이 추가되었습니다.`,
  }
}

function handleExportCsv() {
  downloadBattleHistoryCsv(sortedRuns.value)
}

function startBattleNoteEdit(entry: BattleHistoryEntry) {
  editingBattleId.value = entry.id
  editingBattleNote.value = entry.note ?? ''
}

function commitBattleNote(id: string) {
  if (editingBattleId.value !== id) return
  battleHistory.value = saveBattleNote(id, editingBattleNote.value)
  editingBattleId.value = null
  editingBattleNote.value = ''
}

function cancelBattleNote() {
  editingBattleId.value = null
  editingBattleNote.value = ''
}

function handleDeleteBattle(id: string) {
  battleHistory.value = deleteBattleEntry(id)
}

// --- Tournament Computed & Actions ---
const selectedRewardLeagueId = ref<number>(0)
const showRewardTable = ref<boolean>(true)
const nextTourneySchedule = computed(() => getNextTournamentSchedule())

watch(
  () => tournamentRecords.value[0]?.leagueId,
  (latestLeague) => {
    if (latestLeague !== undefined && latestLeague >= 0) {
      selectedRewardLeagueId.value = latestLeague
    }
  },
  { immediate: true },
)

const enrichedTournamentRecords = computed(() => {
  const recs = tournamentRecords.value
  return recs.map((rec, idx) => {
    const reward = getTournamentReward(rec.leagueId, rec.rank, rec.dateIso)
    const outcome = getTournamentOutcome(rec.leagueId, rec.rank)
    let prevSameLeagueWave: number | null = null
    for (let j = idx + 1; j < recs.length; j++) {
      if (recs[j]!.leagueId === rec.leagueId && recs[j]!.wave > 0) {
        prevSameLeagueWave = recs[j]!.wave
        break
      }
    }
    const waveDelta =
      prevSameLeagueWave !== null && rec.wave > 0 ? rec.wave - prevSameLeagueWave : null
    return {
      rec,
      league: getTournamentLeague(rec.leagueId),
      reward,
      outcome,
      waveDelta,
    }
  })
})

const tournamentKpi = computed(() => {
  const enriched = enrichedTournamentRecords.value
  if (enriched.length === 0) {
    return {
      highestLeague: null as ReturnType<typeof getTournamentLeague> | null,
      latestLeague: null as ReturnType<typeof getTournamentLeague> | null,
      latestRank: null as number | null,
      latestWave: 0,
      latestWaveDelta: null as number | null,
      latestOutcome: 'none' as ReturnType<typeof getTournamentOutcome>,
      totalCount: 0,
      maxWave: 0,
      bestRank: null as number | null,
      avgStonesPerRun: 0,
      weeklyStones: 0,
      avgGemsPerRun: 0,
      weeklyGems: 0,
      avgKeysPerRun: 0,
      weeklyKeys: 0,
      rankedSampleCount: 0,
    }
  }

  let maxLeagueId = -1
  let maxWave = 0
  let bestRank: number | null = null

  for (const item of enriched) {
    if (item.rec.leagueId > maxLeagueId) maxLeagueId = item.rec.leagueId
    if (item.rec.wave > maxWave) maxWave = item.rec.wave
    if (item.rec.rank !== null && item.rec.rank > 0) {
      bestRank = bestRank === null ? item.rec.rank : Math.min(bestRank, item.rec.rank)
    }
  }

  const rankedRecent = enriched.filter((e) => e.reward !== null).slice(0, 5)
  const sampleN = rankedRecent.length
  const sumStones = rankedRecent.reduce((acc, e) => acc + (e.reward?.stones ?? 0), 0)
  const sumGems = rankedRecent.reduce((acc, e) => acc + (e.reward?.gems ?? 0), 0)
  const sumKeys = rankedRecent.reduce((acc, e) => acc + (e.reward?.keys ?? 0), 0)

  const avgStonesPerRun = sampleN > 0 ? sumStones / sampleN : 0
  const avgGemsPerRun = sampleN > 0 ? sumGems / sampleN : 0
  const avgKeysPerRun = sampleN > 0 ? sumKeys / sampleN : 0

  const latest = enriched[0]!
  return {
    highestLeague: maxLeagueId >= 0 ? getTournamentLeague(maxLeagueId) : null,
    latestLeague: latest.league,
    latestRank: latest.rec.rank,
    latestWave: latest.rec.wave,
    latestWaveDelta: latest.waveDelta,
    latestOutcome: latest.outcome,
    totalCount: enriched.length,
    maxWave,
    bestRank,
    avgStonesPerRun,
    weeklyStones: avgStonesPerRun * 2,
    avgGemsPerRun,
    weeklyGems: avgGemsPerRun * 2,
    avgKeysPerRun,
    weeklyKeys: avgKeysPerRun * 2,
    rankedSampleCount: sampleN,
  }
})

const activeRewardTable = computed(
  () =>
    TOURNAMENT_REWARD_TABLES_CURRENT[selectedRewardLeagueId.value] ??
    TOURNAMENT_REWARD_TABLES_CURRENT[0]!,
)

function outcomeLabel(outcome: ReturnType<typeof getTournamentOutcome>): string {
  if (outcome === 'promote') return '승급'
  if (outcome === 'demote') return '강등'
  if (outcome === 'stay') return '잔류'
  return '-'
}

function isLatestRankInRow(leagueId: number, minRank: number, maxRank: number): boolean {
  const latest = tournamentRecords.value[0]
  if (!latest || latest.leagueId !== leagueId || !latest.rank) return false
  return latest.rank >= minRank && latest.rank <= maxRank
}

const recentTournamentBars = computed(() => {
  const recent = [...tournamentRecords.value].slice(0, 15).reverse()
  const maxWave = recent.reduce((acc, r) => Math.max(acc, r.wave || 0), 0)
  return recent.map((rec) => {
    const league = getTournamentLeague(rec.leagueId)
    const heightPct = maxWave > 0 ? Math.max(8, Math.round((rec.wave / maxWave) * 100)) : 8
    return {
      rec,
      league,
      heightPct,
    }
  })
})

function handleAddManualTournament() {
  tournamentFeedback.value = null
  const roundNum = Number(manualRound.value)
  const waveNum = Number(manualWave.value)
  if (!Number.isFinite(roundNum) || roundNum <= 0) {
    tournamentFeedback.value = { type: 'error', message: '유효한 회차 번호를 입력해 주세요.' }
    return
  }
  if (!Number.isFinite(waveNum) || waveNum <= 0) {
    tournamentFeedback.value = { type: 'error', message: '유효한 웨이브 수를 입력해 주세요.' }
    return
  }

  const rankNum =
    manualRank.value !== null && String(manualRank.value).trim() !== ''
      ? Number(manualRank.value)
      : null

  tournamentRecords.value = addManualTournamentRecord({
    tournamentNumber: roundNum,
    leagueId: manualLeagueId.value,
    wave: waveNum,
    rank: rankNum !== null && Number.isFinite(rankNum) && rankNum > 0 ? rankNum : null,
    note: manualNote.value,
  })

  manualRound.value = roundNum + 1
  manualWave.value = null
  manualRank.value = null
  manualNote.value = ''
  tournamentFeedback.value = {
    type: 'success',
    message: `#${roundNum} 토너먼트 기록이 저장되었습니다.`,
  }
}

function startTourneyNoteEdit(rec: TournamentRecordEntry) {
  editingTourneyId.value = rec.id
  editingTourneyNote.value = rec.note ?? ''
}

function commitTourneyNote(id: string) {
  if (editingTourneyId.value !== id) return
  tournamentRecords.value = saveTournamentNote(id, editingTourneyNote.value)
  editingTourneyId.value = null
  editingTourneyNote.value = ''
}

function cancelTourneyNote() {
  editingTourneyId.value = null
  editingTourneyNote.value = ''
}

function handleDeleteTournament(id: string) {
  tournamentRecords.value = deleteTournamentRecord(id)
}
</script>

<template>
  <div class="bt-wrapper">
    <!-- Top Header & Sub-tab Switcher -->
    <section class="card-surface bt-header">
      <div class="bt-header-top">
        <div>
          <h2 class="bt-title">배틀 리포트 분석 &amp; 토너먼트 추적기</h2>
          <p class="bt-sub">
            <code>.dat</code>를 불러올 때마다 전투·토너먼트 기록이 브라우저 로컬 스토리지에 자동 누적됩니다
            <span class="storage-pill mono">로컬 저장 {{ storageSizeLabel }}</span>
          </p>
        </div>

        <div class="subtab-toggle" role="tablist" aria-label="분석 탭 선택">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'battle'"
            class="subtab-btn"
            :class="{ active: activeTab === 'battle' }"
            @click="activeTab = 'battle'"
          >
            배틀 리포트 (파밍 분석)
            <span class="tab-count mono">{{ battleHistory.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'tournament'"
            class="subtab-btn"
            :class="{ active: activeTab === 'tournament' }"
            @click="activeTab = 'tournament'"
          >
            토너먼트 추적기
            <span class="tab-count mono">{{ tournamentRecords.length }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- ===================== TAB 1: BATTLE REPORT ===================== -->
    <template v-if="activeTab === 'battle'">
      <!-- Toolbar -->
      <section class="card-surface bt-toolbar">
        <div class="toolbar-left">
          <label class="toggle-check">
            <input v-model="includeTournament" type="checkbox" />
            <span>토너먼트 런 포함</span>
          </label>

          <div v-if="selectedTier !== null" class="active-filter-pill">
            <span>티어 필터: <strong class="mono">T{{ selectedTier }}</strong></span>
            <button
              type="button"
              class="filter-clear-btn"
              title="티어 필터 해제"
              @click="selectedTier = null"
            >
              ✕
            </button>
          </div>
          <span v-else class="filter-hint">티어별 요약 행을 클릭하면 해당 티어만 필터링됩니다.</span>
        </div>

        <div class="toolbar-actions">
          <button
            type="button"
            class="action-btn"
            :class="{ active: showPasteBox }"
            @click="showPasteBox = !showPasteBox"
          >
            {{ showPasteBox ? '붙여넣기 닫기' : '+ 배틀 리포트 붙여넣기' }}
          </button>
          <button
            type="button"
            class="action-btn action-btn-secondary"
            :disabled="sortedRuns.length === 0"
            @click="handleExportCsv"
          >
            CSV 내보내기
          </button>
        </div>
      </section>

      <!-- Collapsible Paste Box -->
      <section v-if="showPasteBox" class="card-surface paste-card">
        <div class="paste-head">
          <div>
            <h3 class="card-title">배틀 리포트 텍스트 붙여넣기</h3>
            <p class="card-sub">
              인게임 배틀 리포트(영문/한글) 복사 텍스트를 붙여넣으면 시간당 코인·셀·리롤 파편을 자동 계산해 추가합니다.
            </p>
          </div>
        </div>
        <textarea
          v-model="pasteText"
          class="paste-textarea mono"
          rows="6"
          placeholder="예시:
Tier 11
Wave 6543
Real Time 7h 12m 30s
Coins Earned 1.25T
Cells Earned 45.2K
Reroll Shards Earned 8.5K
Killed By Ray"
        ></textarea>
        <div class="paste-footer">
          <span
            v-if="pasteFeedback"
            class="feedback-msg"
            :class="pasteFeedback.type === 'success' ? 'feedback-ok' : 'feedback-err'"
          >
            {{ pasteFeedback.message }}
          </span>
          <span v-else class="paste-tip">동일한 티어·웨이브·시간의 런은 중복 없이 병합됩니다.</span>
          <div class="paste-btn-group">
            <button
              type="button"
              class="action-btn action-btn-secondary"
              @click="pasteText = ''; pasteFeedback = null"
            >
              지우기
            </button>
            <button
              type="button"
              class="action-btn action-btn-primary"
              :disabled="!pasteText.trim()"
              @click="handleImportPaste"
            >
              분석 후 추가
            </button>
          </div>
        </div>
      </section>

      <!-- Top KPI Cards -->
      <div class="kpi-grid">
        <div class="card-surface kpi-card">
          <span class="kpi-label">
            총 누적 런
            <span v-if="selectedTier !== null" class="kpi-scope mono">T{{ selectedTier }}</span>
          </span>
          <div class="kpi-value mono">{{ battleKpi.count.toLocaleString() }}<span class="kpi-unit">회</span></div>
          <span class="kpi-meta mono">
            최고 W{{ battleKpi.maxWave.toLocaleString() }} · 누적 {{ formatDuration(battleKpi.totalTimeSec) }}
          </span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">평균 시간당 코인</span>
          <div class="kpi-value mono text-amber">
            {{ formatCompactNumber(battleKpi.avgCoinsPerHour) }}<span class="kpi-unit">/h</span>
          </div>
          <span class="kpi-meta">실제 시간 기준 평균</span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">평균 시간당 셀</span>
          <div class="kpi-value mono text-sky">
            {{ formatCompactNumber(battleKpi.avgCellsPerHour) }}<span class="kpi-unit">/h</span>
          </div>
          <span class="kpi-meta">연구 배속용 셀 효율</span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">평균 시간당 리롤 파편</span>
          <div class="kpi-value mono text-purple">
            {{ formatCompactNumber(battleKpi.avgShardsPerHour) }}<span class="kpi-unit">/h</span>
          </div>
          <span class="kpi-meta">모듈 리롤 파편 효율</span>
        </div>
      </div>

      <!-- Tier Breakdown & Trend Chart Grid -->
      <div class="analytics-grid">
        <!-- Tier Breakdown Summary -->
        <section class="card-surface panel-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">티어별 파밍 요약</h3>
              <p class="card-sub">행을 클릭하면 아래 차트와 런 기록이 해당 티어로 필터링됩니다.</p>
            </div>
            <button
              v-if="selectedTier !== null"
              type="button"
              class="mini-btn"
              @click="selectedTier = null"
            >
              전체 보기
            </button>
          </div>

          <div v-if="tierBreakdown.length === 0" class="empty-msg">
            표시할 배틀 기록이 없습니다. 세이브를 불러오거나 배틀 리포트를 붙여넣어 보세요.
          </div>
          <div v-else class="table-scroll">
            <table class="data-table tier-table">
              <thead>
                <tr>
                  <th>티어</th>
                  <th class="num">런 수</th>
                  <th class="num">최고 웨이브</th>
                  <th class="num">평균 코인/h</th>
                  <th class="num">평균 셀/h</th>
                  <th class="num">평균 파편/h</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in tierBreakdown"
                  :key="row.tier"
                  class="clickable-row"
                  :class="{ 'row-selected': selectedTier === row.tier }"
                  @click="toggleTierFilter(row.tier)"
                >
                  <td>
                    <span class="tier-pill mono">T{{ row.tier }}</span>
                  </td>
                  <td class="num mono">{{ row.count }}</td>
                  <td class="num mono text-emerald">{{ row.maxWave.toLocaleString() }}</td>
                  <td class="num mono text-amber">{{ formatCompactNumber(row.avgCoinsPerHour) }}</td>
                  <td class="num mono text-sky">{{ formatCompactNumber(row.avgCellsPerHour) }}</td>
                  <td class="num mono text-purple">{{ formatCompactNumber(row.avgShardsPerHour) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Visual Trend Bar Chart -->
        <section class="card-surface panel-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">최근 런 추이 (최대 15회)</h3>
              <p class="card-sub">오래된 순 → 최신 순</p>
            </div>
            <div class="pill-group" role="group" aria-label="차트 지표 선택">
              <button
                v-for="m in CHART_METRICS"
                :key="m.id"
                type="button"
                class="pill-btn"
                :class="{ active: chartMetric === m.id }"
                @click="chartMetric = m.id"
              >
                {{ m.label }}
              </button>
            </div>
          </div>

          <div v-if="recentTrendRuns.length === 0" class="empty-msg">
            차트를 표시할 런 기록이 없습니다.
          </div>
          <div v-else class="bar-chart">
            <div
              v-for="item in recentTrendRuns"
              :key="item.run.id"
              class="bar-col"
              :title="`T${item.run.tier} · W${item.run.wave.toLocaleString()} (${formatDateTime(item.run.dateMs)})\n코인/h: ${formatCompactNumber(item.run.coinsPerHour)}\n셀/h: ${formatCompactNumber(item.run.cellsPerHour)}\n파편/h: ${formatCompactNumber(item.run.rerollShardsPerHour)}`"
            >
              <span class="bar-val mono">{{ item.formattedVal }}</span>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :class="activeChartMetricMeta.colorClass"
                  :style="{ height: `${item.heightPct}%` }"
                ></div>
              </div>
              <span class="bar-label mono">T{{ item.run.tier }}</span>
              <span class="bar-sublabel mono">{{ formatDateTime(item.run.dateMs).slice(0, 5) }}</span>
            </div>
          </div>
        </section>
      </div>

      <!-- Run History Table -->
      <section class="card-surface panel-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">
              런 히스토리
              <span class="count-pill mono">{{ sortedRuns.length }}건</span>
            </h3>
            <p class="card-sub">메모를 클릭해 빌드·카드·퍼크 변경 사항을 바로 기록할 수 있습니다.</p>
          </div>

          <div class="pill-group" role="group" aria-label="정렬 기준">
            <button
              v-for="opt in SORT_OPTIONS"
              :key="opt.id"
              type="button"
              class="pill-btn"
              :class="{ active: sortKey === opt.id }"
              @click="sortKey = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div v-if="sortedRuns.length === 0" class="empty-msg">
          조건에 맞는 런 기록이 없습니다.
        </div>
        <div v-else class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th>티어</th>
                <th class="num">웨이브</th>
                <th class="num">실제 시간</th>
                <th class="num">코인 (시간당)</th>
                <th class="num">셀 (시간당)</th>
                <th class="num">파편 (시간당)</th>
                <th>처치한 적</th>
                <th>메모</th>
                <th class="center">관리</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="run in sortedRuns" :key="run.id">
                <td class="mono muted-cell">{{ formatDateTime(run.dateMs) }}</td>
                <td>
                  <div class="tier-cell">
                    <span class="tier-pill mono">T{{ run.tier }}</span>
                    <span
                      v-if="run.dissonanceType && run.dissonanceType >= 1 && run.dissonanceType <= 4"
                      class="tag-badge"
                      :class="`tag-dis-${run.dissonanceType}`"
                    >
                      {{ getDissonanceTypeLabel(run.dissonanceType) }}
                    </span>
                    <span v-else-if="!run.isTournament" class="tag-badge tag-normal">일반</span>
                    <span v-if="run.isTournament" class="tag-badge tag-tourney">토너먼트</span>
                    <span v-if="run.source === 'paste'" class="tag-badge tag-paste">붙여넣기</span>
                  </div>
                </td>
                <td class="num mono text-emerald">{{ run.wave.toLocaleString() }}</td>
                <td class="num mono">{{ formatDuration(run.realTimeSec) }}</td>
                <td class="num mono">
                  <div class="cell-primary text-amber">{{ formatCompactNumber(run.coinsPerHour) }}/h</div>
                  <div class="cell-sub">{{ formatCompactNumber(run.coins) }}</div>
                </td>
                <td class="num mono">
                  <div class="cell-primary text-sky">{{ formatCompactNumber(run.cellsPerHour) }}/h</div>
                  <div class="cell-sub">{{ formatCompactNumber(run.cells) }}</div>
                </td>
                <td class="num mono">
                  <div class="cell-primary text-purple">
                    {{ formatCompactNumber(run.rerollShardsPerHour) }}/h
                  </div>
                  <div class="cell-sub">{{ formatCompactNumber(run.rerollShards) }}</div>
                </td>
                <td class="killed-cell">{{ run.killedBy || '-' }}</td>
                <td class="memo-cell">
                  <div v-if="editingBattleId === run.id" class="memo-edit-row">
                    <input
                      v-model="editingBattleNote"
                      type="text"
                      class="memo-input"
                      placeholder="메모 입력..."
                      @keyup.enter="commitBattleNote(run.id)"
                      @keyup.esc="cancelBattleNote"
                      @blur="commitBattleNote(run.id)"
                    />
                  </div>
                  <button
                    v-else
                    type="button"
                    class="memo-display"
                    :class="{ 'memo-empty': !run.note }"
                    @click="startBattleNoteEdit(run)"
                  >
                    {{ run.note || '+ 메모 추가' }}
                  </button>
                </td>
                <td class="center">
                  <button
                    v-if="run.source === 'paste'"
                    type="button"
                    class="delete-btn"
                    title="붙여넣은 런 삭제"
                    @click="handleDeleteBattle(run.id)"
                  >
                    삭제
                  </button>
                  <span v-else class="save-badge">세이브</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ===================== TAB 2: TOURNAMENT TRACKER ===================== -->
    <template v-else>
      <!-- Schedule Countdown Banner -->
      <section class="card-surface tourney-schedule-bar" :class="{ 'tourney-live': nextTourneySchedule.isLive }">
        <div class="schedule-left">
          <span class="schedule-dot" :class="{ 'schedule-dot-live': nextTourneySchedule.isLive }"></span>
          <strong class="schedule-title">{{ nextTourneySchedule.label }}</strong>
          <span class="schedule-rem mono">{{ nextTourneySchedule.remainingText }}</span>
        </div>
        <button
          type="button"
          class="action-btn action-btn-secondary"
          @click="showRewardTable = !showRewardTable"
        >
          {{ showRewardTable ? '리그 보상표 접기' : '리그 보상표 보기' }}
        </button>
      </section>

      <!-- Tournament KPI Cards -->
      <div class="kpi-grid">
        <div class="card-surface kpi-card">
          <span class="kpi-label">주간 예상 스톤 수입 (주 2회)</span>
          <div class="kpi-value mono text-emerald">
            {{ tournamentKpi.rankedSampleCount > 0 ? Math.round(tournamentKpi.weeklyStones).toLocaleString() : '-' }}
            <span class="kpi-unit">스톤/주</span>
          </div>
          <span class="kpi-meta">
            {{
              tournamentKpi.rankedSampleCount > 0
                ? `최근 ${tournamentKpi.rankedSampleCount}회 평균 ${Math.round(tournamentKpi.avgStonesPerRun).toLocaleString()} 스톤/회`
                : '순위 기록이 있으면 자동 계산'
            }}
          </span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">주간 예상 보석 / 열쇠</span>
          <div class="kpi-value mono text-sky">
            {{ tournamentKpi.rankedSampleCount > 0 ? Math.round(tournamentKpi.weeklyGems).toLocaleString() : '-' }}💎
            <template v-if="tournamentKpi.weeklyKeys > 0">
              <span class="kpi-slash">·</span>
              <span class="text-amber">{{ tournamentKpi.weeklyKeys.toFixed(1).replace(/\.0$/, '') }}🔑</span>
            </template>
          </div>
          <span class="kpi-meta">
            {{
              tournamentKpi.rankedSampleCount > 0
                ? `회당 평균 ${Math.round(tournamentKpi.avgGemsPerRun).toLocaleString()}보석${tournamentKpi.avgKeysPerRun > 0 ? ` · ${tournamentKpi.avgKeysPerRun.toFixed(1)}키` : ''}`
                : '순위 기반 자동 추정'
            }}
          </span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">최근 성적 &amp; 성장 추이</span>
          <div class="kpi-value kpi-value-row">
            <span
              v-if="tournamentKpi.latestLeague"
              class="league-badge"
              :class="tournamentKpi.latestLeague.badgeClass"
            >
              {{ tournamentKpi.latestLeague.name }}
            </span>
            <span class="mono">{{ tournamentKpi.latestWave > 0 ? `W${tournamentKpi.latestWave.toLocaleString()}` : '-' }}</span>
            <span
              v-if="tournamentKpi.latestWaveDelta !== null"
              class="delta-pill mono"
              :class="tournamentKpi.latestWaveDelta >= 0 ? 'delta-up' : 'delta-down'"
            >
              {{ tournamentKpi.latestWaveDelta >= 0 ? '+' : '' }}{{ tournamentKpi.latestWaveDelta.toLocaleString() }}
            </span>
          </div>
          <span class="kpi-meta">
            <template v-if="tournamentKpi.latestRank !== null">
              최근 {{ tournamentKpi.latestRank }}위 ({{ outcomeLabel(tournamentKpi.latestOutcome) }})
            </template>
            <template v-else>동일 리그 직전 회차 대비 변화</template>
          </span>
        </div>

        <div class="card-surface kpi-card">
          <span class="kpi-label">누적 참가 / 최고 기록</span>
          <div class="kpi-value mono">
            {{ tournamentKpi.totalCount.toLocaleString() }}<span class="kpi-unit">회</span>
            <span class="kpi-slash">/</span>
            <span class="text-amber">
              {{ tournamentKpi.bestRank !== null ? `${tournamentKpi.bestRank}위` : '-' }}
            </span>
          </div>
          <span class="kpi-meta">
            최고 리그 {{ tournamentKpi.highestLeague?.name ?? '-' }} · 최고 W{{ tournamentKpi.maxWave.toLocaleString() }}
          </span>
        </div>
      </div>

      <!-- League Reward Reference Table -->
      <section v-if="showRewardTable" class="card-surface panel-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">리그별 순위 보상표 (v29/v30 기준)</h3>
            <p class="card-sub">순위 구간별 보석·스톤·열쇠 보상과 승급/강등 경계를 확인하세요.</p>
          </div>
          <div class="metric-pills">
            <button
              v-for="lg in TOURNAMENT_LEAGUES"
              :key="lg.id"
              type="button"
              class="pill-btn"
              :class="{ active: selectedRewardLeagueId === lg.id }"
              @click="selectedRewardLeagueId = lg.id"
            >
              {{ lg.name }}
            </button>
          </div>
        </div>

        <div class="reward-grid">
          <div
            v-for="row in activeRewardTable.ranks"
            :key="row.label"
            class="reward-cell"
            :class="{
              'reward-cell-promote': activeRewardTable.leagueId < 6 && row.maxRank <= 4,
              'reward-cell-demote': activeRewardTable.demoteFromRank !== null && row.minRank >= activeRewardTable.demoteFromRank,
              'reward-cell-current': isLatestRankInRow(activeRewardTable.leagueId, row.minRank, row.maxRank),
            }"
          >
            <div class="reward-cell-top">
              <span class="reward-rank mono">{{ row.label }}위</span>
              <span
                v-if="activeRewardTable.leagueId < 6 && row.maxRank <= 4"
                class="outcome-badge outcome-promote"
              >
                승급
              </span>
              <span
                v-else-if="activeRewardTable.demoteFromRank !== null && row.minRank >= activeRewardTable.demoteFromRank"
                class="outcome-badge outcome-demote"
              >
                강등
              </span>
              <span v-else class="outcome-badge outcome-stay">잔류</span>
            </div>
            <div class="reward-vals mono">
              <span class="text-emerald">◬ {{ row.stones }}</span>
              <span class="text-sky">💎 {{ row.gems }}</span>
              <span v-if="activeRewardTable.hasKeys" class="text-amber">🔑 {{ row.keys }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Wave Trend Bar Chart + Quick Add Form -->
      <div class="analytics-grid">
        <!-- Wave Trend Chart -->
        <section class="card-surface panel-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">토너먼트 웨이브 추이 (최근 15회)</h3>
              <p class="card-sub">막대 색상은 참가 리그를 나타냅니다.</p>
            </div>
            <div class="league-legend">
              <span
                v-for="lg in TOURNAMENT_LEAGUES"
                :key="lg.id"
                class="legend-item"
              >
                <span class="legend-dot" :style="{ background: lg.barColor }"></span>
                {{ lg.shortName }}
              </span>
            </div>
          </div>

          <div v-if="recentTournamentBars.length === 0" class="empty-msg">
            표시할 토너먼트 기록이 없습니다. 우측 폼에서 브래킷 결과를 추가해 보세요.
          </div>
          <div v-else class="bar-chart">
            <div
              v-for="item in recentTournamentBars"
              :key="item.rec.id"
              class="bar-col"
              :title="`#${item.rec.tournamentNumber} ${item.league.name}\n웨이브: ${item.rec.wave.toLocaleString()}${item.rec.rank ? `\n순위: ${item.rec.rank}위` : ''}\n날짜: ${formatDateTime(item.rec.dateMs)}`"
            >
              <span class="bar-val mono">{{ item.rec.wave.toLocaleString() }}</span>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :style="{ height: `${item.heightPct}%`, background: item.league.barColor }"
                ></div>
              </div>
              <span class="bar-label mono">#{{ item.rec.tournamentNumber }}</span>
              <span class="bar-sublabel">{{ item.league.shortName }}</span>
            </div>
          </div>
        </section>

        <!-- Manual Quick-Add Form -->
        <section class="card-surface panel-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">브래킷 결과 빠른 기록</h3>
              <p class="card-sub">토너먼트 종료 직후 순위와 웨이브를 바로 저장합니다. 같은 회차는 덮어씁니다.</p>
            </div>
          </div>

          <form class="tourney-form" @submit.prevent="handleAddManualTournament">
            <div class="form-grid">
              <label class="form-field">
                <span>회차 (#)</span>
                <input
                  v-model.number="manualRound"
                  type="number"
                  min="1"
                  required
                  class="form-input mono"
                  placeholder="예: 120"
                />
              </label>

              <label class="form-field">
                <span>리그</span>
                <select v-model.number="manualLeagueId" class="form-input">
                  <option v-for="lg in TOURNAMENT_LEAGUES" :key="lg.id" :value="lg.id">
                    {{ lg.name }}
                  </option>
                </select>
              </label>

              <label class="form-field">
                <span>웨이브</span>
                <input
                  v-model.number="manualWave"
                  type="number"
                  min="1"
                  required
                  class="form-input mono"
                  placeholder="예: 1450"
                />
              </label>

              <label class="form-field">
                <span>순위 (선택)</span>
                <input
                  v-model.number="manualRank"
                  type="number"
                  min="1"
                  max="30"
                  class="form-input mono"
                  placeholder="예: 4"
                />
              </label>
            </div>

            <label class="form-field">
              <span>메모 (선택)</span>
              <input
                v-model="manualNote"
                type="text"
                class="form-input"
                placeholder="전투 조건(BC), 카드 세팅, 잔류/승격 결과 등"
              />
            </label>

            <div class="form-footer">
              <span
                v-if="tournamentFeedback"
                class="feedback-msg"
                :class="tournamentFeedback.type === 'success' ? 'feedback-ok' : 'feedback-err'"
              >
                {{ tournamentFeedback.message }}
              </span>
              <span v-else class="paste-tip">브라우저 로컬 스토리지에 자동 저장됩니다.</span>
              <button type="submit" class="action-btn action-btn-primary">기록 추가</button>
            </div>
          </form>
        </section>
      </div>

      <!-- Tournament History Table -->
      <section class="card-surface panel-card">
        <div class="card-head">
          <div>
            <h3 class="card-title">
              토너먼트 히스토리
              <span class="count-pill mono">{{ tournamentRecords.length }}건</span>
            </h3>
            <p class="card-sub">회차별 리그, 웨이브, 순위 및 전투 조건 메모를 관리합니다.</p>
          </div>
        </div>

        <div v-if="tournamentRecords.length === 0" class="empty-msg">
          저장된 토너먼트 기록이 없습니다.
        </div>
        <div v-else class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>회차</th>
                <th>리그</th>
                <th>날짜</th>
                <th class="num">웨이브</th>
                <th class="num">순위 / 판정</th>
                <th class="num">획득 보상</th>
                <th>메모</th>
                <th class="center">관리</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in enrichedTournamentRecords" :key="item.rec.id">
                <td class="mono round-cell">#{{ item.rec.tournamentNumber }}</td>
                <td>
                  <span class="league-badge" :class="item.league.badgeClass">
                    {{ item.league.name }}
                  </span>
                </td>
                <td class="mono muted-cell">{{ formatDateTime(item.rec.dateMs) }}</td>
                <td class="num mono">
                  <span class="text-emerald">{{ item.rec.wave.toLocaleString() }}</span>
                  <span
                    v-if="item.waveDelta !== null"
                    class="delta-inline"
                    :class="item.waveDelta >= 0 ? 'delta-up-text' : 'delta-down-text'"
                  >
                    ({{ item.waveDelta >= 0 ? '+' : '' }}{{ item.waveDelta.toLocaleString() }})
                  </span>
                </td>
                <td class="num mono">
                  <div v-if="item.rec.rank !== null" class="rank-outcome-cell">
                    <span class="rank-pill" :class="{ 'rank-top': item.rec.rank <= 4 }">
                      {{ item.rec.rank }}위
                    </span>
                    <span
                      v-if="item.outcome !== 'none'"
                      class="outcome-badge"
                      :class="`outcome-${item.outcome}`"
                    >
                      {{ outcomeLabel(item.outcome) }}
                    </span>
                  </div>
                  <span v-else class="muted-cell">-</span>
                </td>
                <td class="num mono">
                  <div v-if="item.reward" class="reward-inline">
                    <span class="text-emerald">◬{{ item.reward.stones }}</span>
                    <span class="text-sky">💎{{ item.reward.gems }}</span>
                    <span v-if="item.reward.keys > 0" class="text-amber">🔑{{ item.reward.keys }}</span>
                  </div>
                  <span v-else class="muted-cell">-</span>
                </td>
                <td class="memo-cell">
                  <div v-if="editingTourneyId === item.rec.id" class="memo-edit-row">
                    <input
                      v-model="editingTourneyNote"
                      type="text"
                      class="memo-input"
                      placeholder="메모 입력..."
                      @keyup.enter="commitTourneyNote(item.rec.id)"
                      @keyup.esc="cancelTourneyNote"
                      @blur="commitTourneyNote(item.rec.id)"
                    />
                  </div>
                  <button
                    v-else
                    type="button"
                    class="memo-display"
                    :class="{ 'memo-empty': !item.rec.note }"
                    @click="startTourneyNoteEdit(item.rec)"
                  >
                    {{ item.rec.note || '+ 메모 추가' }}
                  </button>
                </td>
                <td class="center">
                  <button
                    v-if="item.rec.id.startsWith('manual_')"
                    type="button"
                    class="delete-btn"
                    title="수동 기록 삭제"
                    @click="handleDeleteTournament(item.rec.id)"
                  >
                    삭제
                  </button>
                  <span v-else class="save-badge">세이브</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.bt-wrapper {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.bt-header-top {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

@media (min-width: 768px) {
  .bt-header-top {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.bt-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--text-primary);
}

.bt-sub {
  margin: 4px 0 0;
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.subtab-toggle {
  display: inline-flex;
  padding: 4px;
  gap: 4px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  align-self: flex-start;
}

.subtab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;
}

.subtab-btn:hover {
  color: var(--text-primary);
}

.subtab-btn.active {
  background: var(--accent-soft);
  color: #e0e7ff;
  box-shadow: inset 0 0 0 1px rgba(99, 102, 241, 0.35);
}

.tab-count {
  font-size: 0.72rem;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.15);
  color: var(--text-secondary);
}

.subtab-btn.active .tab-count {
  background: rgba(99, 102, 241, 0.32);
  color: #e0e7ff;
}

/* Toolbar */
.bt-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}

.toolbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.toggle-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  user-select: none;
}

.toggle-check input {
  accent-color: var(--accent);
  width: 15px;
  height: 15px;
  cursor: pointer;
}

.filter-hint {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.active-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #e0e7ff;
  font-size: 0.78rem;
}

.filter-clear-btn {
  border: none;
  background: transparent;
  color: #c7d2fe;
  cursor: pointer;
  font-size: 0.75rem;
  padding: 0 2px;
}

.filter-clear-btn:hover {
  color: #fff;
}

.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-btn {
  padding: 7px 13px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn:hover:not(:disabled) {
  border-color: var(--accent);
  color: #fff;
}

.action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.action-btn.active,
.action-btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

.action-btn-primary:hover:not(:disabled) {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

.action-btn-secondary {
  background: var(--bg-inner);
  color: var(--text-secondary);
}

/* Paste Box */
.paste-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.paste-textarea {
  width: 100%;
  min-height: 120px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: var(--bg-inner);
  color: var(--text-primary);
  font-size: 0.82rem;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.paste-textarea:focus {
  border-color: var(--accent);
}

.paste-footer,
.form-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.paste-btn-group {
  display: flex;
  gap: 8px;
}

.paste-tip {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.feedback-msg {
  font-size: 0.8rem;
  font-weight: 500;
}

.feedback-ok {
  color: var(--emerald);
}

.feedback-err {
  color: var(--rose);
}

/* KPI Grid */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (min-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
}

.kpi-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.kpi-scope {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--accent-soft);
  color: #c7d2fe;
  font-size: 0.72rem;
}

.kpi-value {
  font-size: 1.45rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.kpi-unit {
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--text-secondary);
  margin-left: 3px;
}

.kpi-slash {
  color: var(--text-muted);
  margin: 0 4px;
  font-weight: 400;
}

.kpi-meta {
  font-size: 0.75rem;
  color: var(--text-muted);
}

/* 2-Column Analytics Grid */
.analytics-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}

@media (min-width: 1024px) {
  .analytics-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}

.panel-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.card-title {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--text-primary);
}

.card-sub {
  margin: 3px 0 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.count-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.mini-btn {
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg-inner);
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.mini-btn:hover {
  color: var(--text-primary);
  border-color: var(--accent);
}

.pill-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
}

.pill-btn {
  padding: 5px 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.pill-btn:hover {
  color: var(--text-primary);
}

.pill-btn.active {
  background: var(--accent-soft);
  color: #e0e7ff;
}

/* Bar Chart */
.bar-chart {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 196px;
  padding: 12px 6px 4px;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  overflow-x: auto;
}

.bar-col {
  flex: 1 1 0;
  min-width: 34px;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}

.bar-val {
  font-size: 0.66rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.bar-track {
  width: 100%;
  max-width: 28px;
  flex: 1 1 auto;
  display: flex;
  align-items: flex-end;
  background: rgba(148, 163, 184, 0.08);
  border-radius: 6px 6px 3px 3px;
  overflow: hidden;
}

.bar-fill {
  width: 100%;
  border-radius: 6px 6px 0 0;
  transition: height 0.25s ease;
}

.bar-amber {
  background: linear-gradient(180deg, #fbbf24 0%, rgba(251, 191, 36, 0.55) 100%);
}
.bar-sky {
  background: linear-gradient(180deg, #38bdf8 0%, rgba(56, 189, 248, 0.55) 100%);
}
.bar-purple {
  background: linear-gradient(180deg, #c084fc 0%, rgba(192, 132, 252, 0.55) 100%);
}
.bar-emerald {
  background: linear-gradient(180deg, #34d399 0%, rgba(52, 211, 153, 0.55) 100%);
}

.bar-label {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}

.bar-sublabel {
  font-size: 0.64rem;
  color: var(--text-muted);
  white-space: nowrap;
}

/* Tables */
.table-scroll {
  width: 100%;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.data-table th {
  text-align: left;
  padding: 9px 10px;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border-strong);
  white-space: nowrap;
}

.data-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--border-subtle);
  color: var(--text-primary);
  vertical-align: middle;
}

.data-table tbody tr:last-child td {
  border-bottom: none;
}

.data-table th.num,
.data-table td.num {
  text-align: right;
  white-space: nowrap;
}

.data-table th.center,
.data-table td.center {
  text-align: center;
  white-space: nowrap;
}

.clickable-row {
  cursor: pointer;
  transition: background 0.14s ease;
}

.clickable-row:hover {
  background: rgba(99, 102, 241, 0.08);
}

.row-selected {
  background: rgba(99, 102, 241, 0.16);
}

.tier-cell {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.tier-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--text-primary);
}

.tag-badge {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 600;
}

.tag-tourney {
  background: rgba(251, 191, 36, 0.16);
  color: #fcd34d;
  border: 1px solid rgba(251, 191, 36, 0.3);
}

.tag-normal {
  background: rgba(51, 65, 85, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #94a3b8;
}

.tag-dis-1 {
  background: rgba(100, 181, 246, 0.16);
  border: 1px solid rgba(100, 181, 246, 0.45);
  color: #90caf9;
}

.tag-dis-2 {
  background: rgba(239, 83, 80, 0.16);
  border: 1px solid rgba(239, 83, 80, 0.45);
  color: #ef9a9a;
}

.tag-dis-3 {
  background: rgba(255, 213, 79, 0.16);
  border: 1px solid rgba(255, 213, 79, 0.45);
  color: #ffe082;
}

.tag-dis-4 {
  background: rgba(102, 187, 106, 0.16);
  border: 1px solid rgba(102, 187, 106, 0.45);
  color: #a5d6a7;
}

.tag-paste {
  background: rgba(56, 189, 248, 0.15);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.28);
}

.cell-primary {
  font-weight: 600;
}

.cell-sub {
  font-size: 0.71rem;
  color: var(--text-muted);
}

.muted-cell {
  color: var(--text-secondary);
  white-space: nowrap;
}

.killed-cell {
  color: var(--text-secondary);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.memo-cell {
  min-width: 140px;
  max-width: 240px;
}

.memo-display {
  width: 100%;
  text-align: left;
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-primary);
  font-size: 0.78rem;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.memo-display:hover {
  background: var(--bg-inner);
  border-color: var(--border-subtle);
}

.memo-empty {
  color: var(--text-muted);
}

.memo-input {
  width: 100%;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--accent);
  background: var(--bg-inner);
  color: var(--text-primary);
  font-size: 0.78rem;
  outline: none;
}

.delete-btn {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid rgba(244, 63, 94, 0.3);
  background: rgba(244, 63, 94, 0.12);
  color: #fda4af;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
}

.delete-btn:hover {
  background: rgba(244, 63, 94, 0.24);
  color: #fff;
}

.save-badge {
  font-size: 0.7rem;
  color: var(--text-muted);
}

/* Tournament Specific */
.league-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.72rem;
  color: var(--text-secondary);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
}

.league-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 7px;
  font-size: 0.74rem;
  font-weight: 700;
  border: 1px solid transparent;
  white-space: nowrap;
}

.league-badge-lg {
  font-size: 0.95rem;
  padding: 4px 12px;
}

.league-bronze {
  background: rgba(205, 127, 50, 0.18);
  color: #f3b375;
  border-color: rgba(205, 127, 50, 0.38);
}
.league-silver {
  background: rgba(148, 163, 184, 0.18);
  color: #cbd5e1;
  border-color: rgba(148, 163, 184, 0.38);
}
.league-gold {
  background: rgba(251, 191, 36, 0.16);
  color: #fcd34d;
  border-color: rgba(251, 191, 36, 0.36);
}
.league-platinum {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.36);
}
.league-champion {
  background: rgba(168, 85, 247, 0.18);
  color: #d8b4fe;
  border-color: rgba(168, 85, 247, 0.38);
}
.league-legend {
  background: rgba(251, 113, 133, 0.18);
  color: #fda4af;
  border-color: rgba(251, 113, 133, 0.38);
}
.league-mythic {
  background: rgba(52, 211, 153, 0.18);
  color: #6ee7b7;
  border-color: rgba(52, 211, 153, 0.38);
}

.tourney-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.form-input {
  width: 100%;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-inner);
  color: var(--text-primary);
  font-size: 0.84rem;
  outline: none;
}

.form-input:focus {
  border-color: var(--accent);
}

.round-cell {
  font-weight: 700;
  color: var(--text-primary);
}

.rank-pill {
  display: inline-flex;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-weight: 600;
}

.rank-top {
  background: rgba(251, 191, 36, 0.16);
  color: #fcd34d;
  border: 1px solid rgba(251, 191, 36, 0.3);
}

.empty-msg {
  padding: 28px 16px;
  text-align: center;
  border-radius: 12px;
  background: var(--bg-inner);
  border: 1px dashed var(--border-strong);
  color: var(--text-muted);
  font-size: 0.84rem;
}

/* Accent text colors */
.text-amber {
  color: var(--amber);
}
.text-sky {
  color: var(--sky);
}
.text-purple {
  color: var(--purple);
}
.text-emerald {
  color: var(--emerald);
}

.tourney-schedule-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
}

.tourney-live {
  border-color: rgba(52, 211, 153, 0.45);
  background: rgba(6, 78, 59, 0.22);
}

.schedule-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.schedule-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #38bdf8;
}

.schedule-dot-live {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.85);
}

.schedule-title {
  font-size: 0.88rem;
  color: #f8fafc;
}

.schedule-rem {
  font-size: 0.8rem;
  color: #93c5fd;
}

.kpi-value-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 1.05rem;
}

.delta-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 6px;
}

.delta-up {
  background: rgba(16, 185, 129, 0.18);
  color: #6ee7b7;
}

.delta-down {
  background: rgba(244, 63, 94, 0.18);
  color: #fda4af;
}

.delta-inline {
  margin-left: 5px;
  font-size: 11px;
}

.delta-up-text {
  color: #6ee7b7;
}

.delta-down-text {
  color: #fda4af;
}

.reward-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.reward-cell {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--bg-inner);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.reward-cell-promote {
  border-color: rgba(52, 211, 153, 0.35);
  background: rgba(6, 78, 59, 0.16);
}

.reward-cell-demote {
  border-color: rgba(244, 63, 94, 0.3);
  background: rgba(127, 29, 29, 0.14);
}

.reward-cell-current {
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.75);
}

.reward-cell-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.reward-rank {
  font-size: 12px;
  font-weight: 700;
  color: #f8fafc;
}

.reward-vals {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
}

.outcome-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid transparent;
}

.outcome-promote {
  background: rgba(16, 185, 129, 0.2);
  color: #6ee7b7;
  border-color: rgba(52, 211, 153, 0.4);
}

.outcome-stay {
  background: rgba(51, 65, 85, 0.55);
  color: #cbd5e1;
  border-color: rgba(100, 116, 139, 0.4);
}

.outcome-demote {
  background: rgba(244, 63, 94, 0.2);
  color: #fda4af;
  border-color: rgba(251, 113, 133, 0.4);
}

.rank-outcome-cell {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
}

.reward-inline {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  font-size: 12px;
  font-weight: 600;
}

.storage-pill {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #7dd3fc;
  font-size: 11px;
  font-weight: 600;
}
</style>
