import overviewTablesJson from '@/data/overviewTables.json'
import relicTablesJson from '@/data/relicTables.json'
import uwTablesJson from '@/data/uwTables.json'
import { MODULE_BY_INDEX, SLOTS } from '@/data/modules'
import {
  decodeModuleEffectByInfoIndex,
  getModuleDisplayName,
  getModuleRarityName,
  getModuleUnlockedSlotCount,
} from '@/data/moduleOptions'
import type { ParsedSaveInfo, SavedModuleItem, SlotId } from '@/types/module'
import {
  formatCompactNumber,
  formatDateTime,
  formatDuration,
  getDissonanceTypeColor,
  getDissonanceTypeLabel,
  getTournamentLeague,
  getTournamentOutcome,
  getTournamentReward,
  mergeBattleHistory,
  mergeTournamentRecords,
} from '@/utils/battleReport'
import { formatBattleReportMarkdownLines } from '@/utils/battleReportTemplate'
import {
  buildTimelineRows,
  computeBotRows,
  computeUwRows,
  createInitialBotAdjustments,
  createInitialSimParams,
  createInitialUwAdjustments,
  formatSec,
  getUwStatMaxLevel,
  getUwStatValue,
} from '@/utils/uwTimeline'

export type SummarySectionKey =
  | 'stats'
  | 'research'
  | 'workshop'
  | 'cards'
  | 'modules'
  | 'uw'
  | 'guardian'
  | 'bots'
  | 'timeline'
  | 'perk'
  | 'relic'
  | 'vault'
  | 'tournament'
  | 'battle'

export interface SummarySectionOption {
  key: SummarySectionKey
  label: string
}

export const SUMMARY_SECTION_OPTIONS: readonly SummarySectionOption[] = [
  { key: 'stats', label: '통계 & 재화' },
  { key: 'research', label: '연구 (전체)' },
  { key: 'workshop', label: '작업장 & 강화' },
  { key: 'cards', label: '카드 & 마스터리' },
  { key: 'modules', label: '모듈' },
  { key: 'uw', label: '궁극무기 (UW)' },
  { key: 'guardian', label: '가디언' },
  { key: 'bots', label: '봇 5종' },
  { key: 'timeline', label: '타임라인' },
  { key: 'perk', label: '특전 (Perk)' },
  { key: 'relic', label: '유물 (Relic)' },
  { key: 'vault', label: '금고' },
  { key: 'tournament', label: '토너먼트 (상세)' },
  { key: 'battle', label: '배틀 리포트 (상세)' },
] as const

interface OverviewTables {
  researchSections: Array<{
    title: string
    titleKo: string
    items: Array<{
      name: string
      ko: string
      absIdx: number
      max: number
      reqUw?: number
      reqTier?: number
      reqWave?: number
      reqMasteryCardId?: number
    }>
  }>
  workshop: {
    attack: Array<{ name: string; max: number }>
    defense: Array<{ name: string; max: number }>
    utility: Array<{ name: string; max: number }>
    enhAttack: Array<{ name: string; max: number }>
    enhDefense: Array<{ name: string; max: number }>
    enhUtility: Array<{ name: string; max: number }>
  }
  cards: Array<{
    id: number
    name: string
    rarity: 'common' | 'rare' | 'epic'
    masteryLabAbsIdx: number | null
  }>
  perks: Record<string, { type: string; text: string }>
  vaultHarmony: string[]
  vaultPower: string[]
}

const OVERVIEW_TABLES = overviewTablesJson as unknown as OverviewTables

interface RelicTables {
  statMeta: Record<string, { label: string; unit: string }>
  rows: Array<{
    rawId: number
    key: string
    op: number
    amount: number
    unit: string
    obtainType: string
  }>
}

const RELIC_TABLES = relicTablesJson as unknown as RelicTables

const RELIC_DISPLAY_ORDER = [
  'coins',
  'labSpeed',
  'damage',
  'critFactor',
  'critChance',
  'attackSpeed',
  'damagePerMeter',
  'superCritChance',
  'superCritMult',
  'rendArmorMult',
  'ultimateDamage',
  'health',
  'healthRegen',
  'defensePercent',
  'defenseAbsolute',
  'thorns',
  'knockbackForce',
  'orbSpeed',
  'wallRebuildTime',
  'cash',
  'freeAttackUpgrade',
  'freeDefenseUpgrade',
  'freeUtilityUpgrade',
  'recoveryAmount',
  'enemyAttackLevelSkip',
  'enemyHealthLevelSkip',
  'botRange',
] as const

const RELIC_LABEL_KO: Record<string, string> = {
  coins: '코인',
  labSpeed: '연구 속도',
  damage: '대미지',
  critFactor: '치명타 계수',
  critChance: '치명타 확률',
  attackSpeed: '공격 속도',
  damagePerMeter: '대미지/미터',
  superCritChance: '슈퍼 치명타 확률',
  superCritMult: '슈퍼 치명타 승수',
  rendArmorMult: '방어구 가르기 승수',
  ultimateDamage: '궁극기 대미지',
  health: '체력',
  healthRegen: '체력 재생',
  defensePercent: '방어 %',
  defenseAbsolute: '절대 방어',
  thorns: '가시 대미지',
  knockbackForce: '넉백 강도',
  orbSpeed: '오브 속도',
  wallRebuildTime: '장벽 재건',
  cash: '캐시',
  freeAttackUpgrade: '무료 공격 업글',
  freeDefenseUpgrade: '무료 방어 업글',
  freeUtilityUpgrade: '무료 유틸 업글',
  recoveryAmount: '회복량',
  enemyAttackLevelSkip: '적 공격 레벨 스킵',
  enemyHealthLevelSkip: '적 체력 레벨 스킵',
  botRange: '봇 범위',
}

interface UwTableDef {
  id: number
  name: string
  short: string
  stats: [string, string, string]
  tables: Array<Array<{ val: string; cost: number }>>
}

const UW_TABLES = uwTablesJson as UwTableDef[]

const GUARDIAN_CHIPS: ReadonlyArray<{ id: number; name: string; stats: [string, string, string] }> = [
  { id: 0, name: '현상금', stats: ['배수', '쿨다운', '대상'] },
  { id: 2, name: '공격', stats: ['비율', '쿨다운', '대상'] },
  { id: 5, name: '동맹', stats: ['회복량', '최대 회복', '쿨다운'] },
  { id: 6, name: '회수', stats: ['쿨다운', '발견확률', '2배 확률'] },
  { id: 7, name: '소환', stats: ['쿨다운', '지속시간', '캐시보너스'] },
  { id: 8, name: '스카우트', stats: ['쿨다운', '범위보너스', '지속시간'] },
]

const SLOT_COLORS: Record<SlotId, string> = {
  cannon: '#fb7185',
  armor: '#38bdf8',
  generator: '#fbbf24',
  core: '#c084fc',
}

const GRADE_COLORS = ['#94a3b8', '#38bdf8', '#c084fc', '#fbbf24', '#fb7185', '#34d399'] as const
const CARD_RARITY_COLORS: Record<string, string> = {
  common: '#cbd5e1',
  rare: '#7dd3fc',
  epic: '#e9d5ff',
}

const CANVAS_WIDTH = 1400
const PAD = 24
const INNER_W = CANVAS_WIDTH - PAD * 2
const FONT_SANS = '"Inter", "Noto Sans KR", "Malgun Gothic", sans-serif'
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxW) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : '…'
}

function drawSectionHeader(
  ctx: CanvasRenderingContext2D,
  y: number,
  title: string,
  rightText?: string,
  rightColor = '#94a3b8',
) {
  ctx.font = `700 15px ${FONT_SANS}`
  ctx.fillStyle = '#f8fafc'
  ctx.fillText(title, PAD + 16, y + 26)
  if (rightText) {
    ctx.font = `600 11.5px ${FONT_MONO}`
    ctx.fillStyle = rightColor
    ctx.textAlign = 'right'
    ctx.fillText(rightText, PAD + INNER_W - 16, y + 26)
    ctx.textAlign = 'left'
  }
}

interface SectionBlock {
  height: number
  draw: (ctx: CanvasRenderingContext2D, y: number) => void
}

// 1. Stats & Currencies + Per-Tier Best Table
function buildStatsBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const ov = saveInfo.analytics.overview
  const cur = ov.currencies
  const life = ov.lifetime

  const currencyItems = [
    { label: '코인', cur: formatCompactNumber(cur.coinsCur), tot: formatCompactNumber(cur.coinsTotal), color: '#fbbf24' },
    { label: '보석', cur: Math.floor(cur.gemsCur).toLocaleString(), tot: Math.floor(cur.gemsTotal).toLocaleString(), color: '#38bdf8' },
    { label: '스톤', cur: Math.floor(cur.stonesCur).toLocaleString(), tot: Math.floor(cur.stonesTotal).toLocaleString(), color: '#34d399' },
    { label: '셀', cur: formatCompactNumber(cur.cellsCur), tot: formatCompactNumber(cur.cellsTotal), color: '#7dd3fc' },
    { label: '리롤 파편', cur: Math.floor(cur.rerollCur).toLocaleString(), tot: formatCompactNumber(cur.rerollTotal), color: '#c084fc' },
    { label: '열쇠', cur: Math.floor(cur.keysCur).toLocaleString(), tot: Math.floor(cur.keysTotal).toLocaleString(), color: '#fb7185' },
    { label: '메달', cur: Math.floor(cur.medalsCur).toLocaleString(), tot: Math.floor(cur.medalsTotal).toLocaleString(), color: '#fcd34d' },
    { label: '토큰', cur: Math.floor(cur.tokensCur).toLocaleString(), tot: Math.floor(cur.tokensTotal).toLocaleString(), color: '#a5b4fc' },
    { label: '비트', cur: Math.floor(cur.bitsCur).toLocaleString(), tot: Math.floor(cur.bitsTotal).toLocaleString(), color: '#5eead4' },
  ]

  const lifeItems = [
    { label: '게임 시작일', val: ov.gameStartedDateIso ? ov.gameStartedDateIso.slice(0, 10) : '-' },
    { label: '총 완료 웨이브', val: life.totalWavesCompleted.toLocaleString() },
    { label: '총 처치 적', val: formatCompactNumber(life.totalEnemiesDestroyed) },
    { label: '총 스킵 웨이브', val: life.totalWavesSkipped.toLocaleString() },
    { label: '완료 연구 수', val: life.researchesComplete.toLocaleString() },
    { label: '무료 업글 합계', val: formatCompactNumber(life.totalFreeUpgrades) },
    { label: '작업장 투자 코인', val: formatCompactNumber(life.totalCoinsSpentWorkshop) },
    { label: '연구 투자 코인', val: formatCompactNumber(life.totalCoinsSpentResearch) },
  ]

  const tierRows = saveInfo.analytics.highestWaveByTier
    .map((wave, idx) => ({
      tier: idx + 1,
      wave,
      coins: ov.highestCoinsByTier[idx] ?? 0,
      cells: ov.highestCellsByTier[idx] ?? 0,
      rounds: ov.roundsByTier[idx] ?? 0,
    }))
    .filter((t) => t.wave > 0 || t.rounds > 0)

  const tierCols = 4
  const tierGridRows = Math.ceil(tierRows.length / tierCols)
  const tierH = tierRows.length > 0 ? 28 + tierGridRows * 24 + 8 : 0
  const globalPresets = ov.globalPresets ?? []
  const gpCols = Math.min(5, Math.max(1, globalPresets.length))
  const gpRows = globalPresets.length > 0 ? Math.ceil(globalPresets.length / gpCols) : 0
  const gpH = globalPresets.length > 0 ? 26 + gpRows * 46 + 6 : 0
  const h = 42 + 64 + 10 + 54 + 12 + tierH + gpH + 10

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        '통계 & 재화 (현재 / 누적)',
        `보유 유물 ${ov.relicsOwnedCount}/${ov.relicsTotalCount || '?'} · 에픽천장 ${saveInfo.pity ?? '-'}/150 · 레어천장 ${saveInfo.rarePity ?? '-'}/10`,
      )

      // 9 currencies
      const gap = 8
      const cw = (INNER_W - 32 - gap * (currencyItems.length - 1)) / currencyItems.length
      currencyItems.forEach((it, idx) => {
        const cx = PAD + 16 + idx * (cw + gap)
        const cy = y + 40
        drawRoundRect(ctx, cx, cy, cw, 62, 8, '#070b14', 'rgba(148,163,184,0.14)')
        ctx.font = `600 10.5px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(it.label, cx + 8, cy + 17)
        ctx.font = `700 13px ${FONT_MONO}`
        ctx.fillStyle = it.color
        ctx.fillText(fitText(ctx, it.cur, cw - 16), cx + 8, cy + 36)
        ctx.font = `500 10px ${FONT_MONO}`
        ctx.fillStyle = '#64748b'
        ctx.fillText(fitText(ctx, `누적 ${it.tot}`, cw - 16), cx + 8, cy + 53)
      })

      // 8 lifetime stats
      const lw = (INNER_W - 32 - gap * (lifeItems.length - 1)) / lifeItems.length
      lifeItems.forEach((it, idx) => {
        const lx = PAD + 16 + idx * (lw + gap)
        const ly = y + 112
        drawRoundRect(ctx, lx, ly, lw, 50, 8, '#070b14', 'rgba(148,163,184,0.12)')
        ctx.font = `500 10px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(fitText(ctx, it.label, lw - 14), lx + 8, ly + 18)
        ctx.font = `700 12.5px ${FONT_MONO}`
        ctx.fillStyle = '#e2e8f0'
        ctx.fillText(fitText(ctx, it.val, lw - 14), lx + 8, ly + 39)
      })

      // Per-tier records
      if (tierRows.length > 0) {
        const ty = y + 174
        ctx.font = `600 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText('티어별 최고 기록 (웨이브 · 최고 코인 · 최고 셀 · 라운드)', PAD + 16, ty + 14)

        const tw = (INNER_W - 32 - gap * (tierCols - 1)) / tierCols
        tierRows.forEach((t, idx) => {
          const r = Math.floor(idx / tierCols)
          const c = idx % tierCols
          const tx = PAD + 16 + c * (tw + gap)
          const rowY = ty + 24 + r * 24
          drawRoundRect(ctx, tx, rowY, tw, 20, 5, '#070b14', 'rgba(148,163,184,0.1)')
          ctx.font = `700 10.5px ${FONT_MONO}`
          ctx.fillStyle = '#c7d2fe'
          ctx.fillText(`T${t.tier}`, tx + 7, rowY + 14)

          ctx.fillStyle = '#34d399'
          ctx.fillText(`W${t.wave.toLocaleString()}`, tx + 38, rowY + 14)

          ctx.font = `500 10px ${FONT_MONO}`
          ctx.fillStyle = '#fbbf24'
          ctx.fillText(formatCompactNumber(t.coins), tx + 110, rowY + 14)

          ctx.fillStyle = '#38bdf8'
          ctx.fillText(formatCompactNumber(t.cells), tx + 185, rowY + 14)

          ctx.fillStyle = '#64748b'
          ctx.textAlign = 'right'
          ctx.fillText(`${t.rounds}판`, tx + tw - 7, rowY + 14)
          ctx.textAlign = 'left'
        })
      }

      // Global Presets (v29)
      if (globalPresets.length > 0) {
        const gy = y + 174 + tierH + 4
        ctx.font = `600 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('글로벌 통합 프리셋', PAD + 16, gy + 14)

        const gw = (INNER_W - 32 - gap * (gpCols - 1)) / gpCols
        globalPresets.forEach((gp, idx) => {
          const r = Math.floor(idx / gpCols)
          const c = idx % gpCols
          const gx = PAD + 16 + c * (gw + gap)
          const rowY = gy + 22 + r * 46
          drawRoundRect(
            ctx,
            gx,
            rowY,
            gw,
            40,
            7,
            '#070b14',
            gp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )
          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = gp.isCurrent ? '#6ee7b7' : '#e2e8f0'
          ctx.fillText(
            fitText(ctx, `${gp.index + 1}. ${gp.name}${gp.isCurrent ? ' (현재)' : ''}`, gw - 14),
            gx + 8,
            rowY + 15,
          )
          ctx.font = `500 9.5px ${FONT_MONO}`
          ctx.fillStyle = '#94a3b8'
          const parts = [
            `작${gp.workshopIdx + 1}`,
            `카${gp.cardsIdx + 1}`,
            `봇${gp.botsIdx + 1}`,
            `모${gp.modulesIdx + 1}`,
            `가${gp.guardiansIdx + 1}`,
          ]
          if (gp.perksIdx !== null && gp.perksIdx >= 0) parts.push(`특${gp.perksIdx + 1}`)
          ctx.fillText(fitText(ctx, parts.join(' · '), gw - 14), gx + 8, rowY + 32)
        })
      }
    },
  }
}

const LAB_BOOST_CELLS_PER_HOUR: Record<number, number> = {
  1: 0,
  1.5: 15,
  2: 100,
  3: 840,
  4: 3360,
  5: 11900,
  6: 60000,
  7: 250000,
  8: 1000000,
}

// 2. Full Research (all 11 sections, showing all unlocked labs including Lv.0, hiding locked)
function buildResearchBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const levels = saveInfo.progress.researchLevels
  const uwUnlocked = saveInfo.progress.uwUnlocked
  const highestWaves = saveInfo.analytics.highestWaveByTier
  const cardMasteryUnlocked = saveInfo.analytics.overview.cardMasteryUnlocked
  const activeLabs = saveInfo.analytics.overview.activeLabs ?? []

  const activeLabAbsIdxSet = new Set<number>()
  for (const lab of activeLabs) {
    if (lab.absIdx >= 0) activeLabAbsIdxSet.add(lab.absIdx)
  }

  const labByAbsIdx = new Map<number, { name: string; max: number }>()
  for (const sec of OVERVIEW_TABLES.researchSections) {
    for (const it of sec.items) {
      labByAbsIdx.set(it.absIdx, { name: it.ko || it.name, max: it.max })
    }
  }

  let totalUnlocked = 0
  let totalMaxed = 0
  let totalAll = 0

  const isItemUnlocked = (it: OverviewTables['researchSections'][number]['items'][number], lv: number): boolean => {
    if (lv > 0 || activeLabAbsIdxSet.has(it.absIdx)) return true
    if (it.reqUw !== undefined && !uwUnlocked[it.reqUw]) return false
    if (it.reqMasteryCardId !== undefined && !cardMasteryUnlocked[it.reqMasteryCardId]) return false
    if (it.reqTier !== undefined && it.reqWave !== undefined) {
      const wave = highestWaves[it.reqTier - 1] ?? 0
      if (wave < it.reqWave) return false
    }
    return true
  }

  const sections = OVERVIEW_TABLES.researchSections
    .map((sec) => {
      const items = sec.items
        .map((it) => {
          totalAll++
          const lv = Math.max(0, Math.min(it.max, Math.floor(Number(levels[it.absIdx] ?? 0))))
          const unlocked = isItemUnlocked(it, lv)
          if (unlocked) totalUnlocked++
          if (lv >= it.max && it.max > 0) totalMaxed++
          return {
            ...it,
            lv,
            unlocked,
            isMax: lv >= it.max && it.max > 0,
            isActive: activeLabAbsIdxSet.has(it.absIdx),
          }
        })
        .filter((it) => it.unlocked)
      return { titleKo: sec.titleKo, items }
    })
    .filter((s) => s.items.length > 0)

  const cols = 5
  const rowH = 22
  const secHeaderH = 22
  const secGap = 10

  const activeCols = 5
  const activeCardH = 62
  const activeRowGap = 8
  const activeRows = activeLabs.length > 0 ? Math.ceil(activeLabs.length / activeCols) : 0
  const activeBlockH =
    activeLabs.length > 0 ? secHeaderH + activeRows * activeCardH + Math.max(0, activeRows - 1) * activeRowGap + 12 : 0

  let contentH = activeBlockH
  for (const s of sections) {
    contentH += secHeaderH + Math.ceil(s.items.length / cols) * rowH + secGap
  }
  const h = 44 + Math.max(40, contentH) + 10

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      const runningCount = activeLabs.filter((l) => l.absIdx >= 0).length
      drawSectionHeader(
        ctx,
        y,
        `연구 전체 (해금 ${totalUnlocked}종 · 마스터 ${totalMaxed}종 / 전체 ${totalAll}종)`,
        runningCount > 0 ? `진행 중 ${runningCount}슬롯 · 미해금 숨김 · Lv.0 포함` : `미해금 숨김 · Lv.0 포함`,
        '#fde68a',
      )

      if (sections.length === 0 && activeLabs.length === 0) {
        ctx.font = `500 12px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('표시할 연구 데이터가 없습니다.', PAD + 16, y + 66)
        return
      }

      let curY = y + 42

      if (activeLabs.length > 0) {
        const nowMs = Date.now()
        let dailyCellCost = 0
        for (const lab of activeLabs) {
          dailyCellCost += (LAB_BOOST_CELLS_PER_HOUR[lab.speed] ?? 0) * 24
        }

        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#6ee7b7'
        const activeSubTitle =
          runningCount === activeLabs.length
            ? `현재 진행 중인 연구 (${activeLabs.length}슬롯)`
            : `현재 진행 중인 연구 (${runningCount}/${activeLabs.length}슬롯)`
        ctx.fillText(activeSubTitle, PAD + 16, curY + 14)

        if (dailyCellCost > 0) {
          ctx.font = `600 10.5px ${FONT_MONO}`
          ctx.fillStyle = '#fde68a'
          ctx.textAlign = 'right'
          ctx.fillText(`가속 소모 ${formatCompactNumber(dailyCellCost)} 셀/일`, PAD + INNER_W - 16, curY + 14)
          ctx.textAlign = 'left'
        }
        curY += secHeaderH

        const activeGap = 8
        const aw = (INNER_W - 32 - activeGap * (activeCols - 1)) / activeCols
        activeLabs.forEach((lab, idx) => {
          const r = Math.floor(idx / activeCols)
          const c = idx % activeCols
          const ax = PAD + 16 + c * (aw + activeGap)
          const ay = curY + r * (activeCardH + activeRowGap)
          const isRunning = lab.absIdx >= 0
          const meta = isRunning ? labByAbsIdx.get(lab.absIdx) : undefined
          const curLv = isRunning ? Math.max(0, Math.floor(Number(levels[lab.absIdx] ?? 0))) : 0
          const name = meta?.name ?? (isRunning ? `연구 #${lab.absIdx}` : '대기 중')
          const lvTxt = !isRunning
            ? '-'
            : meta?.max && curLv >= meta.max
              ? `MAX (${meta.max})`
              : `Lv.${curLv} → ${curLv + 1}${meta?.max ? `/${meta.max}` : ''}`
          const remLabSec = lab.completeDateMs > nowMs ? Math.round((lab.completeDateMs - nowMs) / 1000) : 0
          const pctRaw = lab.percentComplete > 0 ? (lab.percentComplete <= 1 ? lab.percentComplete * 100 : lab.percentComplete) : 0
          const pctClamped = Math.max(0, Math.min(100, pctRaw))
          const pctTxt = pctClamped > 0 ? `${pctClamped.toFixed(1)}%` : ''
          const remTxt = remLabSec > 0 ? `${formatDuration(remLabSec)}${pctTxt ? ` (${pctTxt})` : ''}` : pctTxt || '-'

          drawRoundRect(
            ctx,
            ax,
            ay,
            aw,
            activeCardH,
            7,
            '#070b14',
            isRunning ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.16)',
          )

          // Row 1: Slot label + speed / speedup remaining
          ctx.font = `700 10px ${FONT_SANS}`
          ctx.fillStyle = isRunning ? '#34d399' : '#64748b'
          ctx.fillText(`슬롯 ${lab.slot + 1}`, ax + 8, ay + 14)

          const speedTxt =
            lab.speed > 1 && lab.speedUpRemSec > 0
              ? `×${lab.speed} · ${formatDuration(lab.speedUpRemSec)}`
              : `×${lab.speed}`
          ctx.font = `700 10px ${FONT_MONO}`
          ctx.fillStyle = lab.speed > 1 ? '#fbbf24' : '#64748b'
          ctx.textAlign = 'right'
          ctx.fillText(fitText(ctx, speedTxt, aw - 64), ax + aw - 8, ay + 14)
          ctx.textAlign = 'left'

          // Row 2: Research name
          ctx.font = `700 11.5px ${FONT_SANS}`
          ctx.fillStyle = isRunning ? '#f8fafc' : '#64748b'
          ctx.fillText(fitText(ctx, name, aw - 16), ax + 8, ay + 31)

          // Row 3: Level progression + remaining time / progress
          ctx.font = `600 10px ${FONT_MONO}`
          ctx.fillStyle = isRunning ? '#7dd3fc' : '#475569'
          const lvFitted = fitText(ctx, lvTxt, (aw - 22) * 0.48)
          const lvW = ctx.measureText(lvFitted).width
          ctx.fillText(lvFitted, ax + 8, ay + 47)

          ctx.font = `500 9.5px ${FONT_MONO}`
          ctx.fillStyle = remLabSec > 0 || pctClamped > 0 ? '#cbd5e1' : '#475569'
          ctx.textAlign = 'right'
          ctx.fillText(fitText(ctx, remTxt, Math.max(40, aw - 22 - lvW)), ax + aw - 8, ay + 47)
          ctx.textAlign = 'left'

          // Progress bar
          const barX = ax + 8
          const barY = ay + 54
          const barW = aw - 16
          drawRoundRect(ctx, barX, barY, barW, 3, 1.5, 'rgba(148,163,184,0.14)')
          if (isRunning && pctClamped > 0) {
            drawRoundRect(ctx, barX, barY, Math.max(3, (barW * pctClamped) / 100), 3, 1.5, '#34d399')
          }
        })

        curY += activeRows * activeCardH + Math.max(0, activeRows - 1) * activeRowGap + 12
      }

      const gap = 6
      const cw = (INNER_W - 32 - gap * (cols - 1)) / cols

      for (const sec of sections) {
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#93c5fd'
        ctx.fillText(`${sec.titleKo} (${sec.items.length})`, PAD + 16, curY + 14)
        curY += secHeaderH

        sec.items.forEach((it, idx) => {
          const r = Math.floor(idx / cols)
          const c = idx % cols
          const cx = PAD + 16 + c * (cw + gap)
          const cy = curY + r * rowH
          drawRoundRect(
            ctx,
            cx,
            cy,
            cw,
            19,
            5,
            '#070b14',
            it.isActive
              ? 'rgba(52,211,153,0.48)'
              : it.isMax
                ? 'rgba(251,191,36,0.34)'
                : it.lv > 0
                  ? 'rgba(148,163,184,0.14)'
                  : 'rgba(148,163,184,0.07)',
          )
          ctx.font = `${it.isActive ? 700 : 500} 10.5px ${FONT_SANS}`
          ctx.fillStyle = it.isActive ? '#6ee7b7' : it.isMax ? '#fde68a' : it.lv > 0 ? '#cbd5e1' : '#64748b'
          ctx.fillText(fitText(ctx, it.isActive ? `▶ ${it.ko}` : it.ko, cw - 60), cx + 6, cy + 13)

          ctx.font = `700 10px ${FONT_MONO}`
          ctx.fillStyle = it.isActive ? '#34d399' : it.isMax ? '#fbbf24' : it.lv > 0 ? '#7dd3fc' : '#475569'
          ctx.textAlign = 'right'
          ctx.fillText(it.isMax ? `MAX` : `${it.lv}/${it.max}`, cx + cw - 6, cy + 13)
          ctx.textAlign = 'left'
        })

        curY += Math.ceil(sec.items.length / cols) * rowH + secGap
      }
    },
  }
}

// 3. Full Workshop & Enhancement (Attack / Defense / Utility)
function buildWorkshopBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const p = saveInfo.progress
  const groups = [
    {
      title: '공격 작업장 + 강화',
      color: '#fb7185',
      baseMeta: OVERVIEW_TABLES.workshop.attack,
      baseLv: p.workshopAttack,
      enhMeta: OVERVIEW_TABLES.workshop.enhAttack,
      enhLv: p.enhAttack,
    },
    {
      title: '방어 작업장 + 강화',
      color: '#38bdf8',
      baseMeta: OVERVIEW_TABLES.workshop.defense,
      baseLv: p.workshopDefense,
      enhMeta: OVERVIEW_TABLES.workshop.enhDefense,
      enhLv: p.enhDefense,
    },
    {
      title: '유틸리티 작업장 + 강화',
      color: '#fbbf24',
      baseMeta: OVERVIEW_TABLES.workshop.utility,
      baseLv: p.workshopUtility,
      enhMeta: OVERVIEW_TABLES.workshop.enhUtility,
      enhLv: p.enhUtility,
    },
  ]

  const maxRows = Math.max(...groups.map((g) => g.baseMeta.length + g.enhMeta.length + 1))
  const rowH = 19
  const colBoxH = 34 + maxRows * rowH + 10
  const wsPresets = saveInfo.analytics.overview.workshopPresets ?? []
  const wsPresetH = wsPresets.length > 0 ? 28 + 46 + 6 : 0
  const h = 44 + colBoxH + wsPresetH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(ctx, y, '작업장 & 강화 (전체 66종)')

      const gap = 12
      const colW = (INNER_W - 32 - gap * 2) / 3

      groups.forEach((g, idx) => {
        const cx = PAD + 16 + idx * (colW + gap)
        const cy = y + 42
        drawRoundRect(ctx, cx, cy, colW, colBoxH, 10, '#070b14', 'rgba(148,163,184,0.14)')

        ctx.font = `700 12.5px ${FONT_SANS}`
        ctx.fillStyle = g.color
        ctx.fillText(g.title, cx + 10, cy + 21)

        let ry = cy + 36
        g.baseMeta.forEach((m, i) => {
          const lv = Math.max(0, Math.floor(Number(g.baseLv[i] ?? 0)))
          const isMax = lv >= m.max && m.max > 0
          ctx.font = `500 10.5px ${FONT_SANS}`
          ctx.fillStyle = lv > 0 ? '#cbd5e1' : '#475569'
          ctx.fillText(fitText(ctx, m.name, colW - 92), cx + 10, ry + 11)

          ctx.font = `700 10.5px ${FONT_MONO}`
          ctx.fillStyle = isMax ? '#fde68a' : lv > 0 ? '#7dd3fc' : '#475569'
          ctx.textAlign = 'right'
          ctx.fillText(isMax ? `MAX (${m.max})` : `${lv} / ${m.max}`, cx + colW - 10, ry + 11)
          ctx.textAlign = 'left'
          ry += rowH
        })

        // Enhancement divider
        ctx.strokeStyle = 'rgba(148,163,184,0.16)'
        ctx.beginPath()
        ctx.moveTo(cx + 10, ry + 4)
        ctx.lineTo(cx + colW - 10, ry + 4)
        ctx.stroke()
        ry += 12

        g.enhMeta.forEach((m, i) => {
          const lv = Math.max(0, Math.floor(Number(g.enhLv[i] ?? 0)))
          const isMax = lv >= m.max && m.max > 0
          ctx.font = `600 10.5px ${FONT_SANS}`
          ctx.fillStyle = lv > 0 ? '#e9d5ff' : '#475569'
          ctx.fillText(fitText(ctx, m.name, colW - 92), cx + 10, ry + 11)

          ctx.font = `700 10.5px ${FONT_MONO}`
          ctx.fillStyle = isMax ? '#fde68a' : lv > 0 ? '#c084fc' : '#475569'
          ctx.textAlign = 'right'
          ctx.fillText(lv > 0 ? `Lv.${lv}/${m.max}` : '-', cx + colW - 10, ry + 11)
          ctx.textAlign = 'left'
          ry += rowH
        })
      })

      if (wsPresets.length > 0) {
        const wy = y + 42 + colBoxH + 10
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('작업장 프리셋', PAD + 16, wy + 12)

        const pGap = 8
        const pw = (INNER_W - 32 - pGap * (wsPresets.length - 1)) / wsPresets.length
        wsPresets.forEach((wp, idx) => {
          const px = PAD + 16 + idx * (pw + pGap)
          const py = wy + 20
          drawRoundRect(
            ctx,
            px,
            py,
            pw,
            42,
            8,
            '#070b14',
            wp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )
          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = wp.isCurrent ? '#6ee7b7' : '#e2e8f0'
          ctx.fillText(
            fitText(ctx, `${wp.index + 1}. ${wp.name}${wp.isCurrent ? ' (현재)' : ''}`, pw - 16),
            px + 8,
            py + 16,
          )
          ctx.font = `500 10px ${FONT_MONO}`
          ctx.fillStyle = '#94a3b8'
          ctx.fillText(
            fitText(
              ctx,
              `작업장 ${formatCompactNumber(wp.workshopCoinsSpent)} · 강화 ${formatCompactNumber(wp.enhCoinsSpent)}`,
              pw - 16,
            ),
            px + 8,
            py + 33,
          )
        })
      }
    },
  }
}

// 4. Cards & Card Mastery
function buildCardsBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const ov = saveInfo.analytics.overview
  const resLevels = saveInfo.progress.researchLevels

  const cards = OVERVIEW_TABLES.cards.map((c) => {
    const owned = Boolean(ov.cardUnlocked[c.id])
    const lv = owned ? Math.max(1, Math.min(7, Math.floor(Number(ov.cardLevel[c.id] ?? 1)))) : 0
    const masteryOn = Boolean(ov.cardMasteryUnlocked[c.id])
    const masteryLv =
      masteryOn && c.masteryLabAbsIdx !== null
        ? Math.max(0, Math.floor(Number(resLevels[c.masteryLabAbsIdx] ?? 0)))
        : 0
    return { ...c, owned, lv, masteryOn, masteryLv }
  })

  const ownedCount = cards.filter((c) => c.owned).length
  const maxCount = cards.filter((c) => c.lv >= 7).length
  const masteryCount = cards.filter((c) => c.masteryOn).length
  const cardById = new Map(cards.map((c) => [c.id, c]))

  const cols = 5
  const rowH = 24
  const rows = Math.ceil(cards.length / cols)
  const cardsGridH = rows * rowH

  const presets = ov.cardPresets ?? []
  const presetCols = 7
  const presetPillH = 21
  const presetRowGap = 4
  const presetLayouts = presets.map((p) => {
    const equipped = p.cardIds
      .map((id) => cardById.get(id))
      .filter((c): c is (typeof cards)[number] => Boolean(c))
    const pRows = Math.max(1, Math.ceil(equipped.length / presetCols))
    const boxH = 28 + pRows * (presetPillH + presetRowGap) + 6
    return { preset: p, equipped, pRows, boxH }
  })
  const presetGap = 8
  const presetsSectionH =
    presetLayouts.length > 0
      ? 26 +
        presetLayouts.reduce((s, pl) => s + pl.boxH, 0) +
        presetGap * (presetLayouts.length - 1)
      : 0

  const h = 46 + cardsGridH + presetsSectionH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `카드 & 마스터리 (보유 ${ownedCount}/${cards.length} · MAX ${maxCount} · 마스터리 ${masteryCount})`,
        `해금 슬롯 ${ov.cardSlotsUnlocked}칸${presets.length ? ` · 프리셋 ${presets.length}개` : ''}`,
        '#c7d2fe',
      )

      const gap = 6
      const cw = (INNER_W - 32 - gap * (cols - 1)) / cols
      cards.forEach((c, idx) => {
        const r = Math.floor(idx / cols)
        const col = idx % cols
        const cx = PAD + 16 + col * (cw + gap)
        const cy = y + 42 + r * rowH

        drawRoundRect(
          ctx,
          cx,
          cy,
          cw,
          21,
          5,
          '#070b14',
          c.masteryOn
            ? 'rgba(192,132,252,0.42)'
            : c.lv >= 7
              ? 'rgba(251,191,36,0.28)'
              : 'rgba(148,163,184,0.1)',
        )

        ctx.font = `600 10.5px ${FONT_SANS}`
        ctx.fillStyle = c.owned ? (CARD_RARITY_COLORS[c.rarity] ?? '#e2e8f0') : '#475569'
        ctx.fillText(fitText(ctx, c.name, cw - 72), cx + 7, cy + 14)

        ctx.font = `700 10px ${FONT_MONO}`
        ctx.textAlign = 'right'
        if (!c.owned) {
          ctx.fillStyle = '#475569'
          ctx.fillText('미보유', cx + cw - 7, cy + 14)
        } else {
          const mTxt = c.masteryOn ? ` M${c.masteryLv}` : ''
          ctx.fillStyle = c.masteryOn ? '#e9d5ff' : c.lv >= 7 ? '#fde68a' : '#7dd3fc'
          ctx.fillText(`★${c.lv}${mTxt}`, cx + cw - 7, cy + 14)
        }
        ctx.textAlign = 'left'
      })

      if (presetLayouts.length > 0) {
        let py = y + 42 + cardsGridH + 8
        ctx.strokeStyle = 'rgba(148,163,184,0.14)'
        ctx.beginPath()
        ctx.moveTo(PAD + 16, py)
        ctx.lineTo(PAD + INNER_W - 16, py)
        ctx.stroke()

        py += 16
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('카드 프리셋 장착 현황', PAD + 16, py)
        py += 8

        const boxW = INNER_W - 32
        const pillGap = 5
        const pillW = (boxW - 20 - pillGap * (presetCols - 1)) / presetCols

        presetLayouts.forEach(({ preset, equipped, boxH }) => {
          drawRoundRect(
            ctx,
            PAD + 16,
            py,
            boxW,
            boxH,
            9,
            '#070b14',
            preset.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.15)',
          )

          ctx.font = `700 11.5px ${FONT_SANS}`
          ctx.fillStyle = preset.isCurrent ? '#6ee7b7' : '#e2e8f0'
          const title = `${preset.index + 1}. ${preset.name}${preset.isCurrent ? ' (현재 적용)' : ''}`
          ctx.fillText(fitText(ctx, title, boxW - 140), PAD + 26, py + 18)

          ctx.font = `600 10.5px ${FONT_MONO}`
          ctx.fillStyle = '#94a3b8'
          ctx.textAlign = 'right'
          ctx.fillText(
            `장착 ${equipped.length} / ${ov.cardSlotsUnlocked}칸`,
            PAD + 16 + boxW - 10,
            py + 18,
          )
          ctx.textAlign = 'left'

          if (equipped.length === 0) {
            ctx.font = `500 10.5px ${FONT_SANS}`
            ctx.fillStyle = '#64748b'
            ctx.fillText('장착된 카드 없음', PAD + 26, py + 38)
          } else {
            equipped.forEach((c, idx) => {
              const r = Math.floor(idx / presetCols)
              const col = idx % presetCols
              const px = PAD + 26 + col * (pillW + pillGap)
              const cy = py + 26 + r * (presetPillH + presetRowGap)

              drawRoundRect(
                ctx,
                px,
                cy,
                pillW,
                presetPillH,
                5,
                c.masteryOn ? 'rgba(88,28,135,0.22)' : 'rgba(15,23,42,0.9)',
                c.masteryOn ? 'rgba(192,132,252,0.42)' : 'rgba(148,163,184,0.16)',
              )

              ctx.font = `600 10px ${FONT_SANS}`
              ctx.fillStyle = CARD_RARITY_COLORS[c.rarity] ?? '#e2e8f0'
              ctx.fillText(fitText(ctx, c.name, pillW - 38), px + 6, cy + 14)

              ctx.font = `700 9.5px ${FONT_MONO}`
              ctx.textAlign = 'right'
              ctx.fillStyle = c.masteryOn ? '#e9d5ff' : c.lv >= 7 ? '#fde68a' : '#7dd3fc'
              ctx.fillText(c.masteryOn ? `M${c.masteryLv}` : `★${c.lv}`, px + pillW - 6, cy + 14)
              ctx.textAlign = 'left'
            })
          }

          py += boxH + presetGap
        })
      }
    },
  }
}

// 5. Modules (Equipped + Assist + Owned Epic Summary)
function buildModulesBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const mods = saveInfo.reroll.modules
  const bySlot = SLOTS.map((slot) => {
    const equipped = mods.find((m) => m.slot === slot.id && m.role === 'equipped')
    const assist = mods.find((m) => m.slot === slot.id && m.role === 'assist')
    const assistEff = saveInfo.analytics.assistSubstatEffPct[slot.id] ?? 0
    return { slot, equipped, assist, assistEff }
  })

  const getSubLines = (mod: SavedModuleItem | undefined): Array<{ gradeIdx: number; text: string }> => {
    if (!mod) return []
    const open = getModuleUnlockedSlotCount(mod.level)
    const out: Array<{ gradeIdx: number; text: string }> = []
    for (let i = 0; i < Math.min(mod.effects.length, open); i++) {
      const raw = Number(mod.effects[i] || 0)
      if (!(raw > 0)) continue
      const d = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
      if (!d) continue
      out.push({
        gradeIdx: d.gradeIndex,
        text: `${d.gradeName} ${d.optionName}${d.valueText ? ` ${d.valueText}` : ''}`,
      })
    }
    return out
  }

  const epicOwned = mods.filter((m) => m.rarity >= 4)
  const ancCount = epicOwned.filter((m) => m.rarity >= 10).length
  const mythCount = epicOwned.filter((m) => m.rarity >= 8 && m.rarity < 10).length
  const legCount = epicOwned.filter((m) => m.rarity >= 6 && m.rarity < 8).length

  const maxLines = Math.max(
    4,
    ...bySlot.map((s) => Math.max(getSubLines(s.equipped).length, getSubLines(s.assist).length)),
  )
  const hasAnyAssist = bySlot.some((s) => s.assist)
  const rowH = hasAnyAssist ? 52 + maxLines * 17 + 16 + 38 + maxLines * 17 : 52 + maxLines * 17 + 16

  const modByGuid = new Map(mods.map((m) => [m.guid, m]))
  const modPresets = saveInfo.analytics.overview.modulePresets ?? []
  const mpRowH = 42
  const mpGap = 6
  const modPresetsH =
    modPresets.length > 0 ? 28 + modPresets.length * mpRowH + (modPresets.length - 1) * mpGap : 0
  const h = 48 + rowH + modPresetsH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        '모듈 (장착 & 어시스트 상세)',
        `보유 에픽+ ${epicOwned.length}개 · 선조 ${ancCount} (5성 ${saveInfo.fiveStarIndexes.length}) · 신화 ${mythCount} · 전설 ${legCount}`,
      )

      const gap = 12
      const colW = (INNER_W - 32 - gap * 3) / 4

      bySlot.forEach((entry, idx) => {
        const cx = PAD + 16 + idx * (colW + gap)
        const cy = y + 42
        drawRoundRect(ctx, cx, cy, colW, rowH, 10, '#070b14', 'rgba(148,163,184,0.15)')

        ctx.fillStyle = SLOT_COLORS[entry.slot.id]
        ctx.beginPath()
        ctx.arc(cx + 14, cy + 18, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.font = `700 13px ${FONT_SANS}`
        ctx.fillStyle = '#f8fafc'
        ctx.fillText(entry.slot.name, cx + 25, cy + 22)

        let curY = cy + 40
        if (entry.equipped) {
          const m = entry.equipped
          ctx.font = `700 12.5px ${FONT_SANS}`
          ctx.fillStyle = '#e2e8f0'
          ctx.fillText(fitText(ctx, getModuleDisplayName(m.infoIndex), colW - 22), cx + 11, curY)
          curY += 16
          ctx.font = `600 11px ${FONT_MONO}`
          ctx.fillStyle = '#a5b4fc'
          ctx.fillText(`${getModuleRarityName(m.rarity)} · Lv.${m.level}`, cx + 11, curY)
          curY += 16

          for (const s of getSubLines(m)) {
            ctx.font = `500 11px ${FONT_SANS}`
            ctx.fillStyle = GRADE_COLORS[s.gradeIdx] ?? '#cbd5e1'
            ctx.fillText(fitText(ctx, `• ${s.text}`, colW - 22), cx + 11, curY)
            curY += 17
          }
        } else {
          ctx.font = `500 11.5px ${FONT_SANS}`
          ctx.fillStyle = '#64748b'
          ctx.fillText('미장착', cx + 11, curY)
        }

        if (hasAnyAssist) {
          const assistStartY = cy + 52 + maxLines * 17 + 8
          ctx.strokeStyle = 'rgba(148,163,184,0.14)'
          ctx.beginPath()
          ctx.moveTo(cx + 10, assistStartY - 8)
          ctx.lineTo(cx + colW - 10, assistStartY - 8)
          ctx.stroke()

          ctx.font = `600 10.5px ${FONT_SANS}`
          ctx.fillStyle = '#94a3b8'
          ctx.fillText(`어시스트 (부옵 ${entry.assistEff}%)`, cx + 11, assistStartY + 4)

          if (entry.assist) {
            const am = entry.assist
            let ay = assistStartY + 20
            ctx.font = `700 12px ${FONT_SANS}`
            ctx.fillStyle = '#cbd5e1'
            ctx.fillText(
              fitText(
                ctx,
                `${getModuleDisplayName(am.infoIndex)} (${getModuleRarityName(am.rarity)} Lv.${am.level})`,
                colW - 22,
              ),
              cx + 11,
              ay,
            )
            ay += 16
            for (const s of getSubLines(am)) {
              ctx.font = `500 10.5px ${FONT_SANS}`
              ctx.fillStyle = GRADE_COLORS[s.gradeIdx] ?? '#94a3b8'
              ctx.fillText(fitText(ctx, `• ${s.text}`, colW - 22), cx + 11, ay)
              ay += 17
            }
          } else {
            ctx.font = `500 11px ${FONT_SANS}`
            ctx.fillStyle = '#475569'
            ctx.fillText('미장착', cx + 11, assistStartY + 22)
          }
        }
      })

      if (modPresets.length > 0) {
        let my = y + 42 + rowH + 10
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('모듈 프리셋 장착 현황', PAD + 16, my + 12)
        my += 20

        const boxW = INNER_W - 32
        const labelW = 148
        const slotGap = 8
        const slotW = (boxW - labelW - 20 - slotGap * 3) / 4

        modPresets.forEach((mp) => {
          drawRoundRect(
            ctx,
            PAD + 16,
            my,
            boxW,
            mpRowH,
            8,
            '#070b14',
            mp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )

          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = mp.isCurrent ? '#6ee7b7' : '#e2e8f0'
          ctx.fillText(
            fitText(ctx, `${mp.index + 1}. ${mp.name}${mp.isCurrent ? ' (현재)' : ''}`, labelW - 10),
            PAD + 26,
            my + 25,
          )

          SLOTS.forEach((slot, sIdx) => {
            const sx = PAD + 26 + labelW + sIdx * (slotW + slotGap)
            const pGuid = mp.primaryGuids[sIdx] ?? ''
            const aGuid = mp.assistGuids[sIdx] ?? ''
            const pMod = pGuid ? modByGuid.get(pGuid) : undefined
            const aMod = aGuid ? modByGuid.get(aGuid) : undefined

            ctx.fillStyle = SLOT_COLORS[slot.id]
            ctx.beginPath()
            ctx.arc(sx + 4, my + 14, 3, 0, Math.PI * 2)
            ctx.fill()

            ctx.font = `600 10.5px ${FONT_SANS}`
            ctx.fillStyle = pMod ? '#f8fafc' : '#475569'
            ctx.fillText(
              fitText(ctx, pMod ? pMod.name : `${slot.name} 미장착`, slotW - 14),
              sx + 12,
              my + 18,
            )

            ctx.font = `500 9.5px ${FONT_SANS}`
            ctx.fillStyle = aMod ? '#c4b5fd' : '#475569'
            ctx.fillText(
              fitText(ctx, aMod ? `어시: ${aMod.name}` : '어시: -', slotW - 14),
              sx + 12,
              my + 34,
            )
          })

          my += mpRowH + mpGap
        })
      }
    },
  }
}

// 6. Ultimate Weapons
function buildUwBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const unlocked = saveInfo.progress.uwUnlocked
  const levels = saveInfo.progress.uwLevels
  const activeUws = UW_TABLES.filter((u) => unlocked[u.id])
  const list = activeUws.length > 0 ? activeUws : UW_TABLES.slice(0, 3)

  const cols = 3
  const rows = Math.ceil(list.length / cols)
  const cardH = 82
  const gap = 10
  const h = 48 + rows * cardH + (rows - 1) * gap + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(ctx, y, `궁극무기 (UW) · 해금 ${activeUws.length} / ${UW_TABLES.length}종`)

      const colW = (INNER_W - 32 - gap * (cols - 1)) / cols
      list.forEach((uw, idx) => {
        const r = Math.floor(idx / cols)
        const c = idx % cols
        const cx = PAD + 16 + c * (colW + gap)
        const cy = y + 42 + r * (cardH + gap)
        const isUnlocked = Boolean(unlocked[uw.id])

        drawRoundRect(
          ctx,
          cx,
          cy,
          colW,
          cardH,
          10,
          '#070b14',
          isUnlocked ? 'rgba(99,102,241,0.32)' : 'rgba(148,163,184,0.12)',
        )

        ctx.font = `700 13px ${FONT_SANS}`
        ctx.fillStyle = isUnlocked ? '#f8fafc' : '#64748b'
        ctx.fillText(`${uw.name} (${uw.short})`, cx + 12, cy + 20)

        const statW = (colW - 24) / 3
        for (let s = 0; s < 3; s++) {
          const lv = Math.max(0, Math.floor(Number(levels[uw.id * 3 + s] ?? 0)))
          const maxLv = getUwStatMaxLevel(uw.id, s)
          const rawVal = uw.tables[s]?.[Math.min(lv, maxLv)]?.val ?? String(getUwStatValue(uw.id, s, lv))
          const sx = cx + 12 + s * statW

          ctx.font = `500 10.5px ${FONT_SANS}`
          ctx.fillStyle = '#94a3b8'
          ctx.fillText(uw.stats[s] ?? '', sx, cy + 41)

          ctx.font = `700 12.5px ${FONT_MONO}`
          ctx.fillStyle = lv >= maxLv ? '#fde68a' : '#e2e8f0'
          ctx.fillText(fitText(ctx, rawVal, statW - 4), sx, cy + 59)

          ctx.font = `500 10px ${FONT_MONO}`
          ctx.fillStyle = lv >= maxLv ? '#fbbf24' : '#64748b'
          ctx.fillText(lv >= maxLv ? 'MAX' : `Lv.${lv}/${maxLv}`, sx, cy + 73)
        }
      })
    },
  }
}

// 7. Guardian Chips
function buildGuardianBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const ov = saveInfo.analytics.overview
  const equippedSet = new Set(ov.guardianChipSlot)
  const chips = GUARDIAN_CHIPS.map((c) => ({
    ...c,
    unlocked: Boolean(ov.guardianChipUnlocked[c.id]),
    equipped: equippedSet.has(c.id),
    lvs: [
      Math.max(0, Math.floor(Number(ov.guardianChipLevel[c.id * 3] ?? 0))),
      Math.max(0, Math.floor(Number(ov.guardianChipLevel[c.id * 3 + 1] ?? 0))),
      Math.max(0, Math.floor(Number(ov.guardianChipLevel[c.id * 3 + 2] ?? 0))),
    ],
  }))
  const unlockedCount = chips.filter((c) => c.unlocked).length
  const gPresets = ov.guardianPresets ?? []
  const gPresetH = gPresets.length > 0 ? 26 + 44 + 6 : 0
  const h = 114 + gPresetH

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `가디언 칩 (해금 ${unlockedCount}/${chips.length})`,
        `장착 슬롯 ${1 + ov.guardianSlotsUnlocked}칸`,
      )

      const gap = 8
      const colW = (INNER_W - 32 - gap * (chips.length - 1)) / chips.length
      chips.forEach((c, idx) => {
        const cx = PAD + 16 + idx * (colW + gap)
        const cy = y + 40
        drawRoundRect(
          ctx,
          cx,
          cy,
          colW,
          60,
          9,
          '#070b14',
          c.equipped
            ? 'rgba(52,211,153,0.45)'
            : c.unlocked
              ? 'rgba(148,163,184,0.2)'
              : 'rgba(148,163,184,0.08)',
        )
        ctx.font = `700 12px ${FONT_SANS}`
        ctx.fillStyle = c.unlocked ? '#f8fafc' : '#475569'
        ctx.fillText(c.name, cx + 10, cy + 19)

        if (c.equipped) {
          ctx.font = `700 10px ${FONT_SANS}`
          ctx.fillStyle = '#34d399'
          ctx.textAlign = 'right'
          ctx.fillText('장착', cx + colW - 10, cy + 19)
          ctx.textAlign = 'left'
        }

        if (!c.unlocked) {
          ctx.font = `500 10.5px ${FONT_SANS}`
          ctx.fillStyle = '#475569'
          ctx.fillText('미해금', cx + 10, cy + 43)
        } else {
          ctx.font = `500 10px ${FONT_MONO}`
          ctx.fillStyle = '#cbd5e1'
          ctx.fillText(
            fitText(ctx, `${c.stats[0]} ${c.lvs[0]} · ${c.stats[1]} ${c.lvs[1]} · ${c.stats[2]} ${c.lvs[2]}`, colW - 18),
            cx + 10,
            cy + 44,
          )
        }
      })

      if (gPresets.length > 0) {
        const gy = y + 108
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('가디언 프리셋', PAD + 16, gy + 12)

        const pGap = 8
        const pw = (INNER_W - 32 - pGap * (gPresets.length - 1)) / gPresets.length
        const chipNameById = new Map<number, string>(GUARDIAN_CHIPS.map((c) => [c.id, c.name]))
        gPresets.forEach((gp, idx) => {
          const px = PAD + 16 + idx * (pw + pGap)
          const py = gy + 20
          drawRoundRect(
            ctx,
            px,
            py,
            pw,
            40,
            8,
            '#070b14',
            gp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )
          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = gp.isCurrent ? '#6ee7b7' : '#e2e8f0'
          ctx.fillText(
            fitText(ctx, `${gp.index + 1}. ${gp.name}${gp.isCurrent ? ' (현재)' : ''}`, pw - 16),
            px + 8,
            py + 15,
          )
          ctx.font = `500 10px ${FONT_SANS}`
          const chipTxt =
            gp.chips.length > 0
              ? gp.chips.map((id) => chipNameById.get(id) ?? `#${id}`).join(' · ')
              : '장착 칩 없음'
          ctx.fillStyle = gp.chips.length > 0 ? '#cbd5e1' : '#64748b'
          ctx.fillText(fitText(ctx, chipTxt, pw - 16), px + 8, py + 32)
        })
      }
    },
  }
}

// 8. Bots (5 Bots)
function buildBotsBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const bots = computeBotRows(saveInfo, createInitialBotAdjustments(saveInfo))
  const botPresets = saveInfo.analytics.overview.botPresets ?? []
  const bpH = botPresets.length > 1 ? 26 + 46 + 6 : 0
  const h = 122 + bpH

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(ctx, y, `봇 5종 현황 (프리셋 #${saveInfo.analytics.currentBotPreset + 1} · 연구 반영)`)

      const gap = 10
      const colW = (INNER_W - 32 - gap * (bots.length - 1)) / bots.length
      bots.forEach((b, idx) => {
        const cx = PAD + 16 + idx * (colW + gap)
        const cy = y + 40
        drawRoundRect(
          ctx,
          cx,
          cy,
          colW,
          68,
          10,
          '#070b14',
          b.unlocked ? 'rgba(148,163,184,0.24)' : 'rgba(148,163,184,0.1)',
        )

        ctx.fillStyle = b.unlocked ? b.meta.color : '#475569'
        ctx.beginPath()
        ctx.arc(cx + 14, cy + 18, 4.5, 0, Math.PI * 2)
        ctx.fill()

        ctx.font = `700 12.5px ${FONT_SANS}`
        ctx.fillStyle = b.unlocked ? '#f8fafc' : '#64748b'
        ctx.fillText(b.meta.name, cx + 25, cy + 22)

        if (!b.unlocked) {
          ctx.font = `500 11px ${FONT_SANS}`
          ctx.fillStyle = '#64748b'
          ctx.fillText('미해금', cx + 12, cy + 46)
        } else {
          ctx.font = `700 12.5px ${FONT_MONO}`
          ctx.fillStyle = '#e2e8f0'
          ctx.fillText(
            `지속 ${formatSec(b.effectiveDuration)} · 쿨 ${formatSec(b.effectiveCooldown)}`,
            cx + 12,
            cy + 42,
          )
          ctx.font = `500 10.5px ${FONT_MONO}`
          ctx.fillStyle = '#7dd3fc'
          const labTxt =
            b.labDurLv > 0 || b.labCdLv > 0
              ? `연구 지속+${(b.labDurLv * 0.5).toFixed(1)}s · 쿨-${b.labCdLv}s`
              : `가동률 ${b.uptimePct.toFixed(1)}%`
          ctx.fillText(fitText(ctx, labTxt, colW - 22), cx + 12, cy + 59)
        }
      })

      if (botPresets.length > 1) {
        const by = y + 116
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#a5b4fc'
        ctx.fillText('봇 프리셋', PAD + 16, by + 12)

        const pGap = 8
        const pw = (INNER_W - 32 - pGap * (botPresets.length - 1)) / botPresets.length
        botPresets.forEach((bp, idx) => {
          const px = PAD + 16 + idx * (pw + pGap)
          const py = by + 20
          drawRoundRect(
            ctx,
            px,
            py,
            pw,
            42,
            8,
            '#070b14',
            bp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )
          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = bp.isCurrent ? '#6ee7b7' : bp.unlocked ? '#e2e8f0' : '#64748b'
          ctx.fillText(
            fitText(ctx, `${bp.index + 1}. ${bp.name}${bp.isCurrent ? ' (현재)' : ''}`, pw - 16),
            px + 8,
            py + 16,
          )
          const activeNames = bp.bots
            .filter((b) => b.unlocked)
            .map((b) => {
              const short = b.name.replace(' 봇', '')
              const lvSum = b.levels.reduce((s, v) => s + Math.max(0, v), 0)
              return lvSum > 0 ? `${short}(${b.levels.slice(0, 4).join('/')})` : short
            })
          ctx.font = `500 9.5px ${FONT_MONO}`
          ctx.fillStyle = bp.unlocked ? '#cbd5e1' : '#475569'
          ctx.fillText(
            fitText(ctx, activeNames.length > 0 ? activeNames.join(' · ') : '잠금 / 미설정', pw - 16),
            px + 8,
            py + 33,
          )
        })
      }
    },
  }
}

// 9. Combined Timeline (20s ticks)
function buildTimelineBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const simParams = createInitialSimParams(saveInfo)
  const uwRows = computeUwRows(saveInfo, simParams, createInitialUwAdjustments(saveInfo))
  const botRows = computeBotRows(saveInfo, createInitialBotAdjustments(saveInfo))
  const tl = buildTimelineRows(uwRows, botRows, false)
  const rowH = 26
  const h = 64 + Math.max(1, tl.rows.length) * rowH + 18

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      const flags = [
        simParams.perkEnabled ? '특전 ON' : '특전 OFF',
        simParams.mvnEnabled ? '멀넥 ON' : '멀넥 OFF',
        simParams.gcompEnabled ? `은압 ON (패키지 ${simParams.pkgChancePct}%)` : '은압 OFF',
      ].join(' · ')
      drawSectionHeader(ctx, y, `UW · 모듈 · 봇 통합 타임라인 (0 ~ ${tl.horizonSec}s)`, flags)

      if (tl.rows.length === 0) {
        ctx.font = `500 12px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('표시할 활성 궁극무기 또는 봇이 없습니다.', PAD + 16, y + 66)
        return
      }

      const labelW = 215
      const trackX = PAD + 16 + labelW
      const trackW = INNER_W - 32 - labelW

      ctx.font = `500 10px ${FONT_MONO}`
      ctx.fillStyle = '#64748b'
      for (const tickSec of tl.ticks) {
        const pct = tl.horizonSec > 0 ? (tickSec / tl.horizonSec) * 100 : 0
        const tx = trackX + (pct / 100) * trackW
        ctx.fillText(`${tickSec}s`, tx - 8, y + 50)
      }

      tl.rows.forEach((row, idx) => {
        const ry = y + 60 + idx * rowH
        ctx.font = `600 11.5px ${FONT_SANS}`
        ctx.fillStyle = row.color
        ctx.fillText(fitText(ctx, row.name, 105), PAD + 16, ry + 15)

        ctx.font = `500 10.5px ${FONT_MONO}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(`${formatSec(row.duration)}/${formatSec(row.cooldown)}`, PAD + 125, ry + 15)

        drawRoundRect(ctx, trackX, ry + 3, trackW, 16, 4, '#070b14', 'rgba(148,163,184,0.12)')
        for (const seg of row.segments) {
          const sx = trackX + (seg.leftPct / 100) * trackW
          const sw = Math.max(2, (seg.widthPct / 100) * trackW)
          drawRoundRect(ctx, sx, ry + 4, sw, 14, 3, row.color)
        }
      })
    },
  }
}

// 10. Perks (Full list without truncation, respecting Auto Pick Ranking lab)
function buildPerkRelicBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const ov = saveInfo.analytics.overview
  const autoPickLabLv = Math.max(0, Math.floor(Number(saveInfo.progress.researchLevels[153] ?? 0)))

  const perkInfo = (id: number) => {
    const p = OVERVIEW_TABLES.perks[String(id)]
    const type = p?.type ?? 'normal'
    const color = type === 'trade' ? '#e9d5ff' : type === 'uw' ? '#6ee7b7' : '#bae6fd'
    return { text: p?.text ?? `#${id}`, color }
  }

  const firstList = ov.perkFirstIndices.map(perkInfo)
  const bannedList = ov.perkBannedIndices.map(perkInfo)
  const autoSlice =
    autoPickLabLv > 0 ? ov.perkAutoPickOrder.slice(0, autoPickLabLv) : ov.perkAutoPickOrder
  const autoList = autoSlice.map((id, i) => {
    const info = perkInfo(id)
    return { text: `${i + 1}. ${info.text}`, color: info.color }
  })

  const autoCols = 2
  const autoRows = Math.max(1, Math.ceil(autoList.length / autoCols))
  const leftRows = Math.max(1, firstList.length, bannedList.length)
  const contentRows = Math.max(leftRows, autoRows)
  const lineH = 18
  const boxH = 34 + contentRows * lineH + 10
  const perkPresets = ov.perkPresets ?? []
  const ppRowH = 44
  const ppGap = 6
  const perkPresetsH =
    perkPresets.length > 0 ? 28 + perkPresets.length * ppRowH + (perkPresets.length - 1) * ppGap : 0
  const h = 44 + boxH + perkPresetsH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        '특전 (Perk) 설정',
        `자동 선택 랭킹 연구 Lv.${autoPickLabLv}`,
        '#fde68a',
      )

      const gap = 10
      const w1 = Math.round((INNER_W - 32 - gap * 2) * 0.22)
      const w2 = Math.round((INNER_W - 32 - gap * 2) * 0.26)
      const w3 = INNER_W - 32 - gap * 2 - w1 - w2

      const x1 = PAD + 16
      const x2 = x1 + w1 + gap
      const x3 = x2 + w2 + gap

      // Box 1: First Perk
      drawRoundRect(ctx, x1, y + 40, w1, boxH, 9, '#070b14', 'rgba(148,163,184,0.14)')
      ctx.font = `700 11.5px ${FONT_SANS}`
      ctx.fillStyle = '#34d399'
      ctx.fillText(`첫 특전 선택 (${firstList.length})`, x1 + 10, y + 58)
      if (firstList.length === 0) {
        ctx.font = `500 11px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('미설정', x1 + 10, y + 78)
      } else {
        ctx.font = `500 11px ${FONT_SANS}`
        firstList.forEach((it, idx) => {
          ctx.fillStyle = it.color
          ctx.fillText(fitText(ctx, `• ${it.text}`, w1 - 20), x1 + 10, y + 78 + idx * lineH)
        })
      }

      // Box 2: Banned Perks
      drawRoundRect(ctx, x2, y + 40, w2, boxH, 9, '#070b14', 'rgba(148,163,184,0.14)')
      ctx.font = `700 11.5px ${FONT_SANS}`
      ctx.fillStyle = '#fb7185'
      ctx.fillText(`금지 특전 (${bannedList.length})`, x2 + 10, y + 58)
      if (bannedList.length === 0) {
        ctx.font = `500 11px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('없음', x2 + 10, y + 78)
      } else {
        ctx.font = `500 11px ${FONT_SANS}`
        bannedList.forEach((it, idx) => {
          ctx.fillStyle = it.color
          ctx.fillText(fitText(ctx, `• ${it.text}`, w2 - 20), x2 + 10, y + 78 + idx * lineH)
        })
      }

      // Box 3: Auto Pick Order (2 columns, no truncation)
      drawRoundRect(ctx, x3, y + 40, w3, boxH, 9, '#070b14', 'rgba(148,163,184,0.14)')
      ctx.font = `700 11.5px ${FONT_SANS}`
      ctx.fillStyle = '#7dd3fc'
      ctx.fillText(`자동 선택 순서 (${autoList.length})`, x3 + 10, y + 58)
      if (autoList.length === 0) {
        ctx.font = `500 11px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('미설정', x3 + 10, y + 78)
      } else {
        const subColW = (w3 - 26) / autoCols
        ctx.font = `500 11px ${FONT_SANS}`
        autoList.forEach((it, idx) => {
          const col = Math.floor(idx / autoRows)
          const row = idx % autoRows
          const ax = x3 + 10 + col * (subColW + 6)
          const ay = y + 78 + row * lineH
          ctx.fillStyle = it.color
          ctx.fillText(fitText(ctx, it.text, subColW - 4), ax, ay)
        })
      }

      if (perkPresets.length > 0) {
        let py = y + 40 + boxH + 10
        ctx.font = `700 11.5px ${FONT_SANS}`
        ctx.fillStyle = '#fde68a'
        ctx.fillText('특전 프리셋', PAD + 16, py + 12)
        py += 20

        const boxW = INNER_W - 32
        perkPresets.forEach((pp) => {
          drawRoundRect(
            ctx,
            PAD + 16,
            py,
            boxW,
            ppRowH,
            8,
            '#070b14',
            pp.isCurrent ? 'rgba(52,211,153,0.48)' : 'rgba(148,163,184,0.14)',
          )
          ctx.font = `700 11px ${FONT_SANS}`
          ctx.fillStyle = pp.isCurrent ? '#6ee7b7' : '#e2e8f0'
          const title = `${pp.index + 1}. ${pp.name}${pp.isCurrent ? ' (현재)' : ''}`
          ctx.fillText(fitText(ctx, title, 180), PAD + 26, py + 17)

          const firstTxt =
            pp.firstSlots.length > 0
              ? pp.firstSlots.map((id) => perkInfo(id).text).join(', ')
              : '미설정'
          const banTxt =
            pp.banIds.length > 0
              ? pp.banIds.map((id) => perkInfo(id).text).join(', ')
              : '없음'
          const autoTxt =
            pp.autoIds.length > 0
              ? pp.autoIds
                  .slice(0, autoPickLabLv > 0 ? autoPickLabLv : pp.autoIds.length)
                  .map((id, i) => `${i + 1}.${perkInfo(id).text}`)
                  .join(' · ')
              : '미설정'

          ctx.font = `500 10px ${FONT_SANS}`
          ctx.fillStyle = '#34d399'
          ctx.fillText(fitText(ctx, `첫특전: ${firstTxt}`, 460), PAD + 210, py + 17)

          ctx.fillStyle = '#fb7185'
          ctx.fillText(fitText(ctx, `금지(${pp.banIds.length}): ${banTxt}`, boxW - 690), PAD + 680, py + 17)

          ctx.fillStyle = '#7dd3fc'
          ctx.fillText(fitText(ctx, `자동순서: ${autoTxt}`, boxW - 22), PAD + 26, py + 35)

          py += ppRowH + ppGap
        })
      }
    },
  }
}

// 10-B. Relics (Stat-by-stat bonus totals matching reference.html)
function buildRelicBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const unlocked = saveInfo.analytics.overview.relicsUnlocked
  const totalMap = new Map<string, { count: number; ownedCount: number; ownedSum: number; totalSum: number; unit: string }>()
  let ownedTotal = 0

  for (const r of RELIC_TABLES.rows) {
    const cur = totalMap.get(r.key) ?? {
      count: 0,
      ownedCount: 0,
      ownedSum: 0,
      totalSum: 0,
      unit: r.unit || RELIC_TABLES.statMeta[r.key]?.unit || '%',
    }
    const delta = r.op * r.amount
    cur.count++
    cur.totalSum += delta
    if ((unlocked[r.rawId] ?? 0) > 0) {
      cur.ownedCount++
      cur.ownedSum += delta
      ownedTotal++
    }
    totalMap.set(r.key, cur)
  }

  const fmtVal = (v: number, unit: string) => {
    const rounded = Math.round(v * 100) / 100
    const sign = rounded > 0 ? '+' : ''
    return `${sign}${rounded}${unit}`
  }

  const entries = Array.from(totalMap.entries())
    .sort((a, b) => {
      const ia = RELIC_DISPLAY_ORDER.indexOf(a[0] as (typeof RELIC_DISPLAY_ORDER)[number])
      const ib = RELIC_DISPLAY_ORDER.indexOf(b[0] as (typeof RELIC_DISPLAY_ORDER)[number])
      if (ia >= 0 && ib >= 0) return ia - ib
      if (ia >= 0) return -1
      if (ib >= 0) return 1
      return a[0].localeCompare(b[0])
    })
    .map(([key, st]) => ({
      key,
      label: RELIC_LABEL_KO[key] ?? RELIC_TABLES.statMeta[key]?.label ?? key,
      count: st.count,
      ownedCount: st.ownedCount,
      isFull: st.count > 0 && st.ownedCount >= st.count,
      valText: `${fmtVal(st.ownedSum, st.unit)} / ${fmtVal(st.totalSum, st.unit)}`,
    }))

  const cols = 3
  const rowsPerCol = Math.max(1, Math.ceil(entries.length / cols))
  const rowH = 24
  const h = 46 + rowsPerCol * rowH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `유물 (Relic) · 보유 ${ownedTotal} / 전체 ${RELIC_TABLES.rows.length}종`,
        `100% 수집 = 골드 강조`,
        '#6ee7b7',
      )

      const gap = 10
      const colW = (INNER_W - 32 - gap * (cols - 1)) / cols
      entries.forEach((it, idx) => {
        const col = Math.floor(idx / rowsPerCol)
        const r = idx % rowsPerCol
        const cx = PAD + 16 + col * (colW + gap)
        const cy = y + 42 + r * rowH
        const isHighlight = it.key === 'coins' || it.key === 'labSpeed'

        drawRoundRect(
          ctx,
          cx,
          cy,
          colW,
          21,
          5,
          isHighlight ? 'rgba(56,189,248,0.12)' : '#070b14',
          it.isFull
            ? 'rgba(251,191,36,0.36)'
            : isHighlight
              ? 'rgba(56,189,248,0.32)'
              : 'rgba(148,163,184,0.1)',
        )

        ctx.font = `600 11px ${FONT_SANS}`
        ctx.fillStyle = it.isFull ? '#fde68a' : isHighlight ? '#bae6fd' : '#cbd5e1'
        ctx.fillText(
          fitText(ctx, `${it.label} (${it.ownedCount}/${it.count})`, colW * 0.56),
          cx + 8,
          cy + 14,
        )

        ctx.font = `700 10.5px ${FONT_MONO}`
        ctx.fillStyle = it.isFull ? '#fbbf24' : '#e2e8f0'
        ctx.textAlign = 'right'
        ctx.fillText(fitText(ctx, it.valText, colW * 0.42), cx + colW - 8, cy + 14)
        ctx.textAlign = 'left'
      })
    },
  }
}

// 11. Vault
function buildVaultBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const ov = saveInfo.analytics.overview
  const harmUnlocked = ov.vaultHarmonyUnlocked.filter(Boolean).length
  const powUnlocked = ov.vaultPowerUnlocked.filter(Boolean).length
  const h = 84

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `금고 (Vault · ${ov.vaultIsV29 ? 'v29+' : '레거시 트리'})`,
        `보유 열쇠 🔑 ${Math.floor(ov.currencies.keysCur)} · 누적 ${Math.floor(ov.currencies.keysTotal)} · 사용 ${Math.floor(ov.currencies.keysSpent)}`,
        '#fbbf24',
      )

      const summary = ov.vaultIsV29
        ? `해금 그룹 ${ov.vaultV29GroupsCount}개 · 강화된 금고 업그레이드 ${ov.vaultV29Upgrades.length}종 (총 레벨 합 ${ov.vaultV29Upgrades.reduce((s, u) => s + u.level, 0)})`
        : `하모니 노드 ${harmUnlocked} / ${OVERVIEW_TABLES.vaultHarmony.length} 해금 · 파워 노드 ${powUnlocked} / ${OVERVIEW_TABLES.vaultPower.length} 해금 · 리롤 할인 -${(saveInfo.reroll.rerollDiscount * 100).toFixed(1)}%`

      drawRoundRect(ctx, PAD + 16, y + 40, INNER_W - 32, 30, 8, '#070b14', 'rgba(148,163,184,0.14)')
      ctx.font = `600 11.5px ${FONT_SANS}`
      ctx.fillStyle = '#e2e8f0'
      ctx.fillText(summary, PAD + 26, y + 59)
    },
  }
}

// 12-A. Detailed Tournament Block (KPIs + Wave Bar Chart + Recent 12 Detailed Rows)
function buildTournamentBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const allTourneys = mergeTournamentRecords(saveInfo.analytics.tournamentRecords)
  const recent12 = allTourneys.slice(0, 12)

  let maxLeagueId = -1
  let maxWave = 0
  let bestRank: number | null = null
  let promoteCnt = 0
  let demoteCnt = 0
  for (const r of allTourneys) {
    if (r.leagueId > maxLeagueId) maxLeagueId = r.leagueId
    if (r.wave > maxWave) maxWave = r.wave
    if (r.rank !== null && r.rank > 0) {
      bestRank = bestRank === null ? r.rank : Math.min(bestRank, r.rank)
    }
    const o = getTournamentOutcome(r.leagueId, r.rank)
    if (o === 'promote') promoteCnt++
    else if (o === 'demote') demoteCnt++
  }

  const ranked5 = allTourneys
    .map((r) => ({ r, reward: getTournamentReward(r.leagueId, r.rank, r.dateIso) }))
    .filter((x) => x.reward !== null)
    .slice(0, 5)
  const avgStones =
    ranked5.length > 0
      ? ranked5.reduce((s, x) => s + (x.reward?.stones ?? 0), 0) / ranked5.length
      : 0
  const avgGems =
    ranked5.length > 0
      ? ranked5.reduce((s, x) => s + (x.reward?.gems ?? 0), 0) / ranked5.length
      : 0
  const avgKeys =
    ranked5.length > 0
      ? ranked5.reduce((s, x) => s + (x.reward?.keys ?? 0), 0) / ranked5.length
      : 0

  const chartItems = recent12.slice().reverse()
  const chartMaxWave = chartItems.reduce((m, r) => Math.max(m, r.wave), 0)

  const kpiH = 54
  const chartH = chartItems.length > 0 ? 116 : 0
  const rowH = 22
  const tableH = 30 + Math.max(1, recent12.length) * rowH + 10
  const h = 44 + kpiH + 10 + (chartH ? chartH + 10 : 0) + tableH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `토너먼트 상세 분석 (누적 ${allTourneys.length}회)`,
        ranked5.length > 0
          ? `최근 ${ranked5.length}회 평균 ◬${Math.round(avgStones)} · 💎${Math.round(avgGems)}${avgKeys > 0 ? ` · 🔑${avgKeys.toFixed(1)}` : ''}`
          : '',
        '#6ee7b7',
      )

      // KPI Strip (5 cards)
      const latest = allTourneys[0]
      const kpis = [
        {
          label: '주간 예상 스톤 (주 2회)',
          val: ranked5.length > 0 ? `◬ ${Math.round(avgStones * 2).toLocaleString()}/주` : '-',
          color: '#34d399',
        },
        {
          label: '주간 예상 보석 / 열쇠',
          val:
            ranked5.length > 0
              ? `💎 ${Math.round(avgGems * 2).toLocaleString()}${avgKeys > 0 ? ` · 🔑 ${(avgKeys * 2).toFixed(1)}` : ''}`
              : '-',
          color: '#38bdf8',
        },
        {
          label: '최근 성적',
          val: latest
            ? `${getTournamentLeague(latest.leagueId).name} W${latest.wave.toLocaleString()}${latest.rank ? ` (${latest.rank}위)` : ''}`
            : '-',
          color: latest ? getTournamentLeague(latest.leagueId).barColor : '#94a3b8',
        },
        {
          label: '최고 리그 / 최고 기록',
          val:
            maxLeagueId >= 0
              ? `${getTournamentLeague(maxLeagueId).name} · W${maxWave.toLocaleString()}${bestRank ? ` / ${bestRank}위` : ''}`
              : '-',
          color: '#fde68a',
        },
        {
          label: '누적 승급 / 강등',
          val: `승급 ${promoteCnt}회 · 강등 ${demoteCnt}회`,
          color: '#c7d2fe',
        },
      ]

      const gap = 8
      const kw = (INNER_W - 32 - gap * (kpis.length - 1)) / kpis.length
      kpis.forEach((k, i) => {
        const kx = PAD + 16 + i * (kw + gap)
        const ky = y + 40
        drawRoundRect(ctx, kx, ky, kw, kpiH, 8, '#070b14', 'rgba(148,163,184,0.14)')
        ctx.font = `500 10.5px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(k.label, kx + 10, ky + 18)
        ctx.font = `700 13.5px ${FONT_MONO}`
        ctx.fillStyle = k.color
        ctx.fillText(fitText(ctx, k.val, kw - 20), kx + 10, ky + 41)
      })

      let curY = y + 40 + kpiH + 10

      // Wave Trend Bar Chart (recent 12)
      if (chartItems.length > 0) {
        drawRoundRect(ctx, PAD + 16, curY, INNER_W - 32, chartH, 10, '#070b14', 'rgba(148,163,184,0.14)')
        ctx.font = `600 11px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText('최근 12회 토너먼트 웨이브 추이 (막대 색 = 리그)', PAD + 26, curY + 18)

        const plotX = PAD + 28
        const plotW = INNER_W - 56
        const slotW = plotW / chartItems.length
        const barMaxH = 56
        const barBottomY = curY + 88

        chartItems.forEach((rec, i) => {
          const lg = getTournamentLeague(rec.leagueId)
          const bw = Math.min(48, slotW * 0.56)
          const bx = plotX + i * slotW + (slotW - bw) / 2
          const bh = chartMaxWave > 0 ? Math.max(6, (rec.wave / chartMaxWave) * barMaxH) : 6
          const by = barBottomY - bh

          drawRoundRect(ctx, bx, by, bw, bh, 4, lg.barColor)
          ctx.font = `600 10px ${FONT_MONO}`
          ctx.fillStyle = '#e2e8f0'
          ctx.textAlign = 'center'
          ctx.fillText(rec.wave.toLocaleString(), bx + bw / 2, by - 4)

          ctx.fillStyle = '#94a3b8'
          ctx.fillText(`#${rec.tournamentNumber}`, bx + bw / 2, barBottomY + 13)
          ctx.fillStyle = lg.barColor
          ctx.font = `600 9.5px ${FONT_SANS}`
          ctx.fillText(
            `${lg.shortName}${rec.rank ? ` ${rec.rank}위` : ''}`,
            bx + bw / 2,
            barBottomY + 24,
          )
          ctx.textAlign = 'left'
        })

        curY += chartH + 10
      }

      // Detailed Table (recent 12)
      drawRoundRect(ctx, PAD + 16, curY, INNER_W - 32, tableH, 10, '#070b14', 'rgba(148,163,184,0.14)')
      if (recent12.length === 0) {
        ctx.font = `500 12px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('저장된 토너먼트 기록이 없습니다.', PAD + 28, curY + 32)
        return
      }

      const cols = [
        PAD + 28,
        PAD + 105,
        PAD + 210,
        PAD + 345,
        PAD + 490,
        PAD + 615,
        PAD + 845,
      ]
      const headers = ['회차', '리그', '날짜', '웨이브 (이전 대비)', '순위 / 판정', '획득 보상', '메모']
      ctx.font = `600 11px ${FONT_SANS}`
      ctx.fillStyle = '#94a3b8'
      headers.forEach((hd, i) => ctx.fillText(hd, cols[i]!, curY + 20))

      recent12.forEach((rec, idx) => {
        const ry = curY + 40 + idx * rowH
        const lg = getTournamentLeague(rec.leagueId)
        const reward = getTournamentReward(rec.leagueId, rec.rank, rec.dateIso)
        const out = getTournamentOutcome(rec.leagueId, rec.rank)
        const outKo = out === 'promote' ? '승급' : out === 'demote' ? '강등' : out === 'stay' ? '잔류' : ''

        // Same-league previous wave delta
        let prevWave: number | null = null
        for (let j = idx + 1; j < allTourneys.length; j++) {
          if (allTourneys[j]!.leagueId === rec.leagueId && allTourneys[j]!.wave > 0) {
            prevWave = allTourneys[j]!.wave
            break
          }
        }
        const delta = prevWave !== null && rec.wave > 0 ? rec.wave - prevWave : null

        ctx.font = `600 11px ${FONT_MONO}`
        ctx.fillStyle = '#e2e8f0'
        ctx.fillText(`#${rec.tournamentNumber}`, cols[0]!, ry)

        ctx.font = `700 11px ${FONT_SANS}`
        ctx.fillStyle = lg.barColor
        ctx.fillText(lg.name, cols[1]!, ry)

        ctx.font = `500 10.5px ${FONT_MONO}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(formatDateTime(rec.dateMs), cols[2]!, ry)

        ctx.fillStyle = '#34d399'
        const waveTxt =
          delta !== null
            ? `${rec.wave.toLocaleString()} (${delta >= 0 ? '+' : ''}${delta.toLocaleString()})`
            : rec.wave.toLocaleString()
        ctx.fillText(waveTxt, cols[3]!, ry)

        ctx.fillStyle = out === 'promote' ? '#6ee7b7' : out === 'demote' ? '#fda4af' : '#cbd5e1'
        ctx.fillText(rec.rank ? `${rec.rank}위 · ${outKo}` : '-', cols[4]!, ry)

        ctx.fillStyle = '#fde68a'
        ctx.fillText(
          reward
            ? `◬ ${reward.stones} · 💎 ${reward.gems}${reward.keys > 0 ? ` · 🔑 ${reward.keys}` : ''}`
            : '-',
          cols[5]!,
          ry,
        )

        ctx.font = `500 10.5px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(fitText(ctx, rec.note ?? '-', INNER_W - (cols[6]! - PAD) - 24), cols[6]!, ry)
      })
    },
  }
}

// 12-B. Detailed Battle Report Block (KPIs + Per-Run Detailed Cards)
function buildBattleBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const allRuns = mergeBattleHistory(saveInfo.analytics.battleHistory).filter((r) => !r.isTournament)
  const recentRuns = allRuns.slice(0, 8)

  const avgCph =
    allRuns.length > 0 ? allRuns.reduce((s, r) => s + r.coinsPerHour, 0) / allRuns.length : 0
  const avgCellPh =
    allRuns.length > 0 ? allRuns.reduce((s, r) => s + r.cellsPerHour, 0) / allRuns.length : 0
  const avgShardPh =
    allRuns.length > 0 ? allRuns.reduce((s, r) => s + r.rerollShardsPerHour, 0) / allRuns.length : 0
  const totalTimeSec = allRuns.reduce((s, r) => s + r.realTimeSec, 0)

  const kpiH = 54
  const runCardH = 74
  const runGap = 8
  const runsAreaH =
    recentRuns.length > 0
      ? recentRuns.length * runCardH + (recentRuns.length - 1) * runGap
      : 48
  const h = 44 + kpiH + 12 + runsAreaH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `배틀 리포트 상세 (최근 ${recentRuns.length}런 / 누적 ${allRuns.length}런)`,
        `누적 파밍 시간 ${formatDuration(totalTimeSec)}`,
        '#7dd3fc',
      )

      const kpis = [
        { label: '누적 파밍 런', val: `${allRuns.length.toLocaleString()}회`, color: '#f8fafc' },
        { label: '평균 코인 / 시간', val: `${formatCompactNumber(avgCph)}/h`, color: '#fbbf24' },
        { label: '평균 셀 / 시간', val: `${formatCompactNumber(avgCellPh)}/h`, color: '#38bdf8' },
        { label: '평균 리롤 파편 / 시간', val: `${formatCompactNumber(avgShardPh)}/h`, color: '#c084fc' },
      ]
      const gap = 8
      const kw = (INNER_W - 32 - gap * (kpis.length - 1)) / kpis.length
      kpis.forEach((k, i) => {
        const kx = PAD + 16 + i * (kw + gap)
        const ky = y + 40
        drawRoundRect(ctx, kx, ky, kw, kpiH, 8, '#070b14', 'rgba(148,163,184,0.14)')
        ctx.font = `500 10.5px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(k.label, kx + 10, ky + 18)
        ctx.font = `700 15px ${FONT_MONO}`
        ctx.fillStyle = k.color
        ctx.fillText(k.val, kx + 10, ky + 42)
      })

      let curY = y + 40 + kpiH + 12

      if (recentRuns.length === 0) {
        drawRoundRect(ctx, PAD + 16, curY, INNER_W - 32, 44, 10, '#070b14', 'rgba(148,163,184,0.14)')
        ctx.font = `500 12px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('저장된 파밍 런 기록이 없습니다.', PAD + 28, curY + 26)
        return
      }

      recentRuns.forEach((r) => {
        const rx = PAD + 16
        const rw = INNER_W - 32
        const isDis = Boolean(r.dissonanceType && r.dissonanceType >= 1 && r.dissonanceType <= 4)
        drawRoundRect(
          ctx,
          rx,
          curY,
          rw,
          runCardH,
          10,
          '#070b14',
          isDis ? `${getDissonanceTypeColor(r.dissonanceType)}77` : 'rgba(148,163,184,0.15)',
        )

        const d = r.details

        // Line 1: Tier, Wave, Mode (Normal / Dissonance), Time (Real / Game), Date, KilledBy, Note
        ctx.font = `700 12px ${FONT_MONO}`
        ctx.fillStyle = '#c7d2fe'
        ctx.fillText(`T${r.tier}`, rx + 12, curY + 20)

        ctx.fillStyle = '#34d399'
        ctx.fillText(`W${r.wave.toLocaleString()}`, rx + 54, curY + 20)

        ctx.font = `700 10.5px ${FONT_SANS}`
        ctx.fillStyle = isDis ? getDissonanceTypeColor(r.dissonanceType) : '#94a3b8'
        ctx.fillText(`[${getDissonanceTypeLabel(r.dissonanceType)}]`, rx + 132, curY + 20)

        ctx.font = `500 11px ${FONT_MONO}`
        ctx.fillStyle = '#cbd5e1'
        const timeStr =
          r.gameTimeSec > 0
            ? `실제 ${formatDuration(r.realTimeSec)} · 게임 ${formatDuration(r.gameTimeSec)}`
            : `실제 ${formatDuration(r.realTimeSec)}`
        ctx.fillText(timeStr, rx + 216, curY + 20)

        ctx.font = `500 11px ${FONT_SANS}`
        ctx.fillStyle = '#94a3b8'
        const metaRight = [
          r.killedBy ? `처치: ${r.killedBy}` : '',
          r.note ? `메모: ${r.note}` : '',
          formatDateTime(r.dateMs),
        ]
          .filter(Boolean)
          .join('  ·  ')
        ctx.textAlign = 'right'
        ctx.fillText(fitText(ctx, metaRight, rw * 0.45), rx + rw - 12, curY + 20)
        ctx.textAlign = 'left'

        // Line 2: Core Economy (Coins/h, Cells/h, Shards/h, Highest CPM, Gems)
        ctx.font = `700 11.5px ${FONT_MONO}`
        ctx.fillStyle = '#fbbf24'
        ctx.fillText(
          `코인 ${formatCompactNumber(r.coins)} (${formatCompactNumber(r.coinsPerHour)}/h)`,
          rx + 12,
          curY + 41,
        )

        ctx.fillStyle = '#38bdf8'
        ctx.fillText(
          `셀 ${formatCompactNumber(r.cells)} (${formatCompactNumber(r.cellsPerHour)}/h)`,
          rx + 280,
          curY + 41,
        )

        ctx.fillStyle = '#c084fc'
        ctx.fillText(
          `파편 ${formatCompactNumber(r.rerollShards)} (${formatCompactNumber(r.rerollShardsPerHour)}/h)`,
          rx + 530,
          curY + 41,
        )

        if (d?.highestCpm && d.highestCpm > 0) {
          ctx.fillStyle = '#fde68a'
          ctx.font = `600 11px ${FONT_MONO}`
          ctx.fillText(`최고 CPM ${formatCompactNumber(d.highestCpm)}/m`, rx + 790, curY + 41)
        }
        if (d?.gemsThisRound && d.gemsThisRound > 0) {
          ctx.fillStyle = '#7dd3fc'
          ctx.font = `600 11px ${FONT_MONO}`
          ctx.fillText(`💎 +${d.gemsThisRound.toLocaleString()}`, rx + 990, curY + 41)
        }
        if (d?.damageDealt && d.damageDealt > 0) {
          ctx.fillStyle = '#fda4af'
          ctx.font = `600 11px ${FONT_MONO}`
          ctx.textAlign = 'right'
          ctx.fillText(`총 딜 ${formatCompactNumber(d.damageDealt)}`, rx + rw - 12, curY + 41)
          ctx.textAlign = 'left'
        }

        // Line 3: Coin Breakdown & Combat/Utility Details
        const coinParts: string[] = []
        if (d?.coinsGoldenTower) coinParts.push(`황타 ${formatCompactNumber(d.coinsGoldenTower)}`)
        if (d?.coinsBlackHole) coinParts.push(`블홀 ${formatCompactNumber(d.coinsBlackHole)}`)
        if (d?.coinsDeathWave) coinParts.push(`죽파 ${formatCompactNumber(d.coinsDeathWave)}`)
        if (d?.coinsSpotlight) coinParts.push(`스포 ${formatCompactNumber(d.coinsSpotlight)}`)
        if (d?.coinsGoldenBot) coinParts.push(`황금봇 ${formatCompactNumber(d.coinsGoldenBot)}`)
        if (d?.coinsCriticalCoin) coinParts.push(`치명타 ${formatCompactNumber(d.coinsCriticalCoin)}`)
        if (d?.coinsWaveSkip) coinParts.push(`스킵 ${formatCompactNumber(d.coinsWaveSkip)}`)

        const combatParts: string[] = []
        if (d?.totalEnemies) combatParts.push(`적 ${formatCompactNumber(d.totalEnemies)}`)
        if (d?.totalElites) combatParts.push(`엘리트 ${d.totalElites.toLocaleString()}`)
        if (d?.totalBoss) combatParts.push(`보스 ${d.totalBoss.toLocaleString()}`)
        if (d?.wavesSkipped) combatParts.push(`웨이브스킵 ${d.wavesSkipped.toLocaleString()}`)
        if (d?.attackLevelSkips || d?.healthLevelSkips) {
          combatParts.push(
            `EALS ${d.attackLevelSkips ?? 0} / EHLS ${d.healthLevelSkips ?? 0}`,
          )
        }
        if (d?.deathDefy) combatParts.push(`죽저 ${d.deathDefy}`)

        ctx.font = `500 10px ${FONT_MONO}`
        ctx.fillStyle = '#94a3b8'
        const detailLine = [
          coinParts.length ? `코인출처: ${coinParts.join(' · ')}` : '',
          combatParts.length ? `전투: ${combatParts.join(' · ')}` : '',
        ]
          .filter(Boolean)
          .join('   |   ')
        ctx.fillText(
          fitText(ctx, detailLine || '상세 전투 데이터 없음 (붙여넣기 또는 이전 기록)', rw - 24),
          rx + 12,
          curY + 61,
        )

        curY += runCardH + runGap
      })
    },
  }
}

export function buildAllInOneSummaryCanvas(
  saveInfo: ParsedSaveInfo,
  selectedSections: ReadonlySet<SummarySectionKey>,
  requestedScale = 2,
): HTMLCanvasElement {
  const blocks: SectionBlock[] = []
  if (selectedSections.has('stats')) blocks.push(buildStatsBlock(saveInfo))
  if (selectedSections.has('research')) blocks.push(buildResearchBlock(saveInfo))
  if (selectedSections.has('workshop')) blocks.push(buildWorkshopBlock(saveInfo))
  if (selectedSections.has('cards')) blocks.push(buildCardsBlock(saveInfo))
  if (selectedSections.has('modules')) blocks.push(buildModulesBlock(saveInfo))
  if (selectedSections.has('uw')) blocks.push(buildUwBlock(saveInfo))
  if (selectedSections.has('guardian')) blocks.push(buildGuardianBlock(saveInfo))
  if (selectedSections.has('bots')) blocks.push(buildBotsBlock(saveInfo))
  if (selectedSections.has('timeline')) blocks.push(buildTimelineBlock(saveInfo))
  if (selectedSections.has('perk')) blocks.push(buildPerkRelicBlock(saveInfo))
  if (selectedSections.has('relic')) blocks.push(buildRelicBlock(saveInfo))
  if (selectedSections.has('vault')) blocks.push(buildVaultBlock(saveInfo))
  if (selectedSections.has('tournament')) blocks.push(buildTournamentBlock(saveInfo))
  if (selectedSections.has('battle')) blocks.push(buildBattleBlock(saveInfo))

  const headerH = 64
  const footerH = 32
  const sectionGap = 14
  const bodyH =
    blocks.reduce((sum, b) => sum + b.height, 0) + Math.max(0, blocks.length - 1) * sectionGap
  const totalHeight = headerH + bodyH + footerH + PAD

  // Keep canvas under browser max height limit (16384~32767px)
  const scale = totalHeight * requestedScale > 15000 ? Math.max(1, 15000 / totalHeight) : requestedScale

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(CANVAS_WIDTH * scale)
  canvas.height = Math.round(totalHeight * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)

  ctx.fillStyle = '#070b14'
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight)

  const now = new Date()
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  ctx.font = `800 20px ${FONT_SANS}`
  ctx.fillStyle = '#f8fafc'
  ctx.fillText('TheTowerLab by Hui · 전체 모아보기', PAD, 36)

  ctx.font = `500 12px ${FONT_MONO}`
  ctx.fillStyle = '#94a3b8'
  ctx.textAlign = 'right'
  ctx.fillText(
    `${saveInfo.fileName} · v${saveInfo.versionNumber ?? '?'} · ${stamp}`,
    CANVAS_WIDTH - PAD,
    36,
  )
  ctx.textAlign = 'left'

  ctx.strokeStyle = 'rgba(129,140,248,0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, 48)
  ctx.lineTo(CANVAS_WIDTH - PAD, 48)
  ctx.stroke()

  let curY = headerH
  for (const b of blocks) {
    b.draw(ctx, curY)
    curY += b.height + sectionGap
  }

  ctx.font = `500 11px ${FONT_MONO}`
  ctx.fillStyle = '#475569'
  ctx.fillText('Generated by TowerLab by Hui', PAD, totalHeight - 12)

  return canvas
}

export function downloadSummaryPng(canvas: HTMLCanvasElement): void {
  const now = new Date()
  const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = `the_tower_summary_${ts}.png`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

export async function copySummaryPngToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return false
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  return true
}

export function buildAllInOneSummaryMarkdown(
  saveInfo: ParsedSaveInfo,
  selectedSections: Set<SummarySectionKey>,
): string {
  const ov = saveInfo.analytics.overview
  const prog = saveInfo.progress
  const now = new Date()
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  const lines: string[] = [
    `# TowerLab by Hui · 전체 모아보기`,
    `> 파일: \`${saveInfo.fileName}\` · 버전: \`v${saveInfo.versionNumber ?? '?'}\` · 생성: \`${stamp}\``,
    '',
  ]

  // 1. Stats & Currencies
  if (selectedSections.has('stats')) {
    const c = ov.currencies
    const l = ov.lifetime
    lines.push(`## 1. 통계 & 재화`)
    lines.push(
      `- 보유 유물: **${ov.relicsOwnedCount}/${ov.relicsTotalCount || '?'}** · 에픽천장: **${saveInfo.pity ?? '-'}/150** · 레어천장: **${saveInfo.rarePity ?? '-'}/10** · 리롤 할인: **${saveInfo.reroll.rerollDiscount}%** · 포맷: **${saveInfo.reroll.isV30 ? 'v30+' : 'v29 이하'}**`,
    )
    if (saveInfo.fiveStarIndexes.length > 0) {
      lines.push(
        `- **선조 5성 완료 모듈 (${saveInfo.fiveStarIndexes.length}종)**: ${saveInfo.fiveStarIndexes.map((idx) => getModuleDisplayName(idx)).join(', ')}`,
      )
    }
    const labSpeeds = prog.labSpeedUpSpeed.filter((v) => v > 0)
    if (labSpeeds.length > 0) {
      lines.push(`- **연구소 가속 배율**: ${labSpeeds.map((v, i) => `슬롯${i + 1} ×${v}`).join(' · ')}`)
    }
    lines.push('')
    lines.push(`| 재화 | 현재 | 누적 |`)
    lines.push(`| --- | ---: | ---: |`)
    const curRows: Array<[string, string, string]> = [
      ['코인', formatCompactNumber(c.coinsCur), formatCompactNumber(c.coinsTotal)],
      ['보석', c.gemsCur.toLocaleString(), formatCompactNumber(c.gemsTotal)],
      ['스톤', c.stonesCur.toLocaleString(), formatCompactNumber(c.stonesTotal)],
      ['셀', formatCompactNumber(c.cellsCur), formatCompactNumber(c.cellsTotal)],
      ['리롤 파편', formatCompactNumber(c.rerollCur), formatCompactNumber(c.rerollTotal)],
      ['열쇠', c.keysCur.toLocaleString(), c.keysTotal.toLocaleString()],
      ['메달', c.medalsCur.toLocaleString(), c.medalsTotal.toLocaleString()],
      ['토큰', c.tokensCur.toLocaleString(), c.tokensTotal.toLocaleString()],
      ['비트', c.bitsCur.toLocaleString(), c.bitsTotal.toLocaleString()],
    ]
    for (const [k, cur, tot] of curRows) lines.push(`| ${k} | ${cur} | ${tot} |`)
    lines.push('')
    lines.push(
      `- **누적 기록**: 시작일 \`${ov.gameStartedDateIso ? ov.gameStartedDateIso.slice(0, 10) : '-'}\` · 누적 웨이브 \`${formatCompactNumber(l.totalWavesCompleted)}\` · 처치 \`${formatCompactNumber(l.totalEnemiesDestroyed)}\` · 스킵 \`${formatCompactNumber(l.totalWavesSkipped)}\` · 연구 완료 \`${l.researchesComplete.toLocaleString()}\` · 무료 업글 \`${formatCompactNumber(l.totalFreeUpgrades)}\` · 작업장 투자 \`${formatCompactNumber(l.totalCoinsSpentWorkshop)}\` · 연구 투자 \`${formatCompactNumber(l.totalCoinsSpentResearch)}\``,
    )

    const tierRows = saveInfo.analytics.highestWaveByTier
      .map((wave, idx) => ({
        tier: idx + 1,
        wave,
        coins: ov.highestCoinsByTier[idx] ?? 0,
        cells: ov.highestCellsByTier[idx] ?? 0,
        rounds: ov.roundsByTier[idx] ?? 0,
      }))
      .filter((t) => t.wave > 0 || t.rounds > 0)
    if (tierRows.length > 0) {
      const dw = ov.dissonanceWaves
      const fWave = (w: number) => (w > 0 ? Math.pow(Math.min(5000, w) / 5000, 1.75) : 0)
      const echoLvs = {
        damage: Math.max(0, Math.floor(Number(prog.researchLevels[239] ?? 0))),
        health: Math.max(0, Math.floor(Number(prog.researchLevels[240] ?? 0))),
        coin: Math.max(0, Math.floor(Number(prog.researchLevels[238] ?? 0))),
        ult: Math.max(0, Math.floor(Number(prog.researchLevels[241] ?? 0))),
      }
      const totalF = {
        damage: dw.damage.slice(0, 25).reduce((s, w) => s + fWave(w), 0),
        health: dw.health.slice(0, 25).reduce((s, w) => s + fWave(w), 0),
        coin: dw.coin.slice(0, 25).reduce((s, w) => s + fWave(w), 0),
        ult: dw.ult.slice(0, 25).reduce((s, w) => s + fWave(w), 0),
      }
      const hasAnyDissonance =
        totalF.damage > 0 || totalF.health > 0 || totalF.coin > 0 || totalF.ult > 0
      const disCell = (key: 'damage' | 'health' | 'coin' | 'ult', tier: number): string => {
        const w = Math.max(0, Math.floor(dw[key][tier] ?? 0))
        const curF = fWave(w)
        const othersF = Math.max(0, totalF[key] - curF)
        const bonus = key === 'coin' ? 2 : 4
        const echoRate = ((echoLvs[key] + 1) * 0.5) / 100
        const mult = 1 + bonus * (othersF * echoRate + curF)
        if (w <= 0) return mult > 1.0005 ? `0W (×${mult.toFixed(3)})` : '-'
        return `${w.toLocaleString()}W (×${mult.toFixed(3)})`
      }

      lines.push('')
      lines.push(`### 티어별 최고 기록${hasAnyDissonance ? ' & 불협화(Dissonance)' : ''}`)
      if (hasAnyDissonance) {
        lines.push(
          `- **불협화 에코 연구**: 공격 Lv.${echoLvs.damage} · 방어 Lv.${echoLvs.health} · 유틸 Lv.${echoLvs.coin} · 궁무 Lv.${echoLvs.ult}`,
        )
        lines.push(
          `| 티어 | 최고 웨이브 | 최고 코인 | 최고 셀 | 라운드 | 불협화 공격 | 불협화 방어 | 불협화 유틸 | 불협화 궁무 |`,
        )
        lines.push(`| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`)
        for (const t of tierRows) {
          lines.push(
            `| T${t.tier} | W${t.wave.toLocaleString()} | ${formatCompactNumber(t.coins)} | ${formatCompactNumber(t.cells)} | ${t.rounds}판 | ${disCell('damage', t.tier)} | ${disCell('health', t.tier)} | ${disCell('coin', t.tier)} | ${disCell('ult', t.tier)} |`,
          )
        }
      } else {
        lines.push(`| 티어 | 최고 웨이브 | 최고 코인 | 최고 셀 | 라운드 |`)
        lines.push(`| --- | ---: | ---: | ---: | ---: |`)
        for (const t of tierRows) {
          lines.push(
            `| T${t.tier} | W${t.wave.toLocaleString()} | ${formatCompactNumber(t.coins)} | ${formatCompactNumber(t.cells)} | ${t.rounds}판 |`,
          )
        }
      }
    }

    if ((ov.globalPresets ?? []).length > 0) {
      lines.push('')
      lines.push(`### 글로벌 통합 프리셋`)
      for (const gp of ov.globalPresets) {
        const parts = [
          `작업장 #${gp.workshopIdx + 1}`,
          `카드 #${gp.cardsIdx + 1}`,
          `봇 #${gp.botsIdx + 1}`,
          `모듈 #${gp.modulesIdx + 1}`,
          `가디언 #${gp.guardiansIdx + 1}`,
        ]
        if (gp.perksIdx !== null && gp.perksIdx >= 0) parts.push(`특전 #${gp.perksIdx + 1}`)
        lines.push(`- **${gp.index + 1}. ${gp.name}**${gp.isCurrent ? ' *(현재)*' : ''}: ${parts.join(' · ')}`)
      }
    }
    lines.push('')
  }

  // 2. Research (all unlocked including Lv.0)
  if (selectedSections.has('research')) {
    const levels = prog.researchLevels
    const uwUnlocked = prog.uwUnlocked
    const highestWaves = saveInfo.analytics.highestWaveByTier
    const cardMasteryUnlocked = ov.cardMasteryUnlocked
    const activeLabs = ov.activeLabs ?? []
    const activeLabAbsIdxSet = new Set<number>()
    for (const lab of activeLabs) {
      if (lab.absIdx >= 0) activeLabAbsIdxSet.add(lab.absIdx)
    }
    const isItemUnlocked = (
      it: OverviewTables['researchSections'][number]['items'][number],
      lv: number,
    ): boolean => {
      if (lv > 0 || activeLabAbsIdxSet.has(it.absIdx)) return true
      if (it.reqUw !== undefined && !uwUnlocked[it.reqUw]) return false
      if (it.reqMasteryCardId !== undefined && !cardMasteryUnlocked[it.reqMasteryCardId]) return false
      if (it.reqTier !== undefined) {
        const maxW = highestWaves[it.reqTier - 1] ?? 0
        if (maxW < (it.reqWave ?? 1)) return false
      }
      return true
    }

    lines.push(`## 2. 연구 (해금 전체)`)

    // Active 5 Lab Slots + Daily Cell Balance
    const labByAbsIdx = new Map<number, { name: string; max: number }>()
    for (const sec of OVERVIEW_TABLES.researchSections) {
      for (const it of sec.items) {
        labByAbsIdx.set(it.absIdx, { name: it.ko || it.name, max: it.max })
      }
    }
    if (activeLabs.length > 0) {
      lines.push(`### 현재 진행 중인 연구 (${activeLabs.length}슬롯)`)
      lines.push(`| 슬롯 | 연구명 | 진행 레벨 | 배속 | 가속 남은시간 | 연구 남은시간 / 진행률 |`)
      lines.push(`| --- | --- | --- | ---: | ---: | ---: |`)
      let dailyCellCost = 0
      const nowMs = Date.now()
      for (const lab of activeLabs) {
        const meta = labByAbsIdx.get(lab.absIdx)
        const curLv = lab.absIdx >= 0 ? Math.max(0, Math.floor(Number(levels[lab.absIdx] ?? 0))) : 0
        const name = meta?.name ?? (lab.absIdx >= 0 ? `연구 #${lab.absIdx}` : '대기 중')
        const lvTxt =
          lab.absIdx < 0
            ? '-'
            : meta?.max && curLv >= meta.max
              ? `MAX (${meta.max})`
              : `Lv.${curLv} → ${curLv + 1}${meta?.max ? `/${meta.max}` : ''}`
        const cph = LAB_BOOST_CELLS_PER_HOUR[lab.speed] ?? 0
        dailyCellCost += cph * 24
        const remLabSec = lab.completeDateMs > nowMs ? Math.round((lab.completeDateMs - nowMs) / 1000) : 0
        const pctRaw = lab.percentComplete > 0 ? (lab.percentComplete <= 1 ? lab.percentComplete * 100 : lab.percentComplete) : 0
        const pctClamped = Math.max(0, Math.min(100, pctRaw))
        const pctTxt = pctClamped > 0 ? `${pctClamped.toFixed(1)}%` : ''
        const remTxt = remLabSec > 0 ? `${formatDuration(remLabSec)}${pctTxt ? ` (${pctTxt})` : ''}` : pctTxt || '-'
        lines.push(
          `| 슬롯 ${lab.slot + 1} | **${name}** | ${lvTxt} | ×${lab.speed} | ${lab.speedUpRemSec > 0 ? formatDuration(lab.speedUpRemSec) : '-'} | ${remTxt} |`,
        )
      }
      const recentRunsForCells = mergeBattleHistory(saveInfo.analytics.battleHistory)
        .filter((r) => !r.isTournament && r.realTimeSec > 600 && r.cells > 0)
        .slice(0, 10)
      if (dailyCellCost > 0 || recentRunsForCells.length > 0) {
        const avgCellsPerDay =
          recentRunsForCells.length > 0
            ? (recentRunsForCells.reduce((s, r) => s + r.cells / (r.realTimeSec / 3600), 0) /
                recentRunsForCells.length) *
              24
            : 0
        const net = avgCellsPerDay - dailyCellCost
        const netTxt =
          avgCellsPerDay > 0
            ? ` · 일일 순수지 **${net >= 0 ? '+' : ''}${formatCompactNumber(net)}/일**`
            : ''
        lines.push(
          `- **일일 셀 수지**: 가속 소모 \`${formatCompactNumber(dailyCellCost)}/일\`${avgCellsPerDay > 0 ? ` vs 최근 파밍 획득 \`${formatCompactNumber(avgCellsPerDay)}/일\`` : ''}${netTxt}`,
        )
      }
      lines.push('')
    }

    for (const sec of OVERVIEW_TABLES.researchSections) {
      const items = sec.items
        .map((it) => {
          const lv = Math.max(0, Math.floor(Number(levels[it.absIdx] ?? 0)))
          const isMax = it.max > 0 && lv >= it.max
          return { ...it, lv, isMax, unlocked: isItemUnlocked(it, lv) }
        })
        .filter((it) => it.unlocked)
      if (items.length === 0) continue
      const maxed = items.filter((it) => it.isMax).length
      lines.push(`### ${sec.titleKo || sec.title} (${items.length}/${sec.items.length} 해금 · MAX ${maxed})`)
      lines.push(
        items
          .map((it) =>
            it.isMax ? `${it.ko || it.name} **MAX(${it.max})**` : `${it.ko || it.name} ${it.lv}/${it.max}`,
          )
          .join(' · '),
      )
      lines.push('')
    }
  }

  // 3. Workshop & Enhancement
  if (selectedSections.has('workshop')) {
    lines.push(`## 3. 작업장 & 강화`)
    const groups = [
      {
        title: '공격',
        baseMeta: OVERVIEW_TABLES.workshop.attack,
        baseLv: prog.workshopAttack,
        enhMeta: OVERVIEW_TABLES.workshop.enhAttack,
        enhLv: prog.enhAttack,
      },
      {
        title: '방어',
        baseMeta: OVERVIEW_TABLES.workshop.defense,
        baseLv: prog.workshopDefense,
        enhMeta: OVERVIEW_TABLES.workshop.enhDefense,
        enhLv: prog.enhDefense,
      },
      {
        title: '유틸리티',
        baseMeta: OVERVIEW_TABLES.workshop.utility,
        baseLv: prog.workshopUtility,
        enhMeta: OVERVIEW_TABLES.workshop.enhUtility,
        enhLv: prog.enhUtility,
      },
    ]
    for (const g of groups) {
      const baseTxt = g.baseMeta
        .map((m, i) => {
          const lv = Math.max(0, Math.floor(Number(g.baseLv[i] ?? 0)))
          return lv >= m.max && m.max > 0 ? `${m.name} MAX` : `${m.name} ${lv}/${m.max}`
        })
        .join(' · ')
      const enhTxt = g.enhMeta
        .map((m, i) => {
          const lv = Math.max(0, Math.floor(Number(g.enhLv[i] ?? 0)))
          return `${m.name} Lv.${lv}/${m.max}`
        })
        .join(' · ')
      lines.push(`- **${g.title} 작업장**: ${baseTxt}`)
      lines.push(`- **${g.title} 강화**: ${enhTxt}`)
    }
    // Battle Sliders & Target Priority
    const bs = ov.battleSliders
    if (bs) {
      const rangeOwned = Math.max(0, Math.floor(Number(prog.researchLevels[3] ?? 0)))
      const swOwned = Math.max(0, Math.floor(Number(prog.researchLevels[17] ?? 0)))
      const tpLabLv = Math.max(0, Math.floor(Number(prog.researchLevels[39] ?? 0)))
      const TP_NAMES: Record<number, string> = {
        0: '가장 가까움',
        1: '기본',
        2: '신속',
        3: '탱킹',
        4: '원거리',
        5: '보스',
        6: '스포트라이트',
        7: '수호자',
        8: '엘리트',
        9: '함대',
      }
      const sliderParts: string[] = []
      if (bs.rangeLevelSelected !== null) {
        sliderParts.push(`타워 사거리 슬라이더 Lv.${bs.rangeLevelSelected} (보유 Lv.${rangeOwned})`)
      }
      if (bs.shockwaveSizeLevelSelected !== null) {
        sliderParts.push(`충격파 크기 슬라이더 Lv.${bs.shockwaveSizeLevelSelected} (보유 Lv.${swOwned})`)
      }
      if (bs.swampRangeLevelSelected !== null) {
        sliderParts.push(`유독성 늪 범위 Lv.${bs.swampRangeLevelSelected}`)
      }
      if (bs.workshopOrbDistanceM > 0) sliderParts.push(`추가 오브 거리 ${bs.workshopOrbDistanceM.toFixed(1)}m`)
      if (bs.innerOrbDistanceM > 0) sliderParts.push(`내부 오브 거리 ${bs.innerOrbDistanceM.toFixed(1)}m`)
      if (bs.damageAdjustmentLog !== null) {
        const dmgTxt =
          bs.damageAdjustmentLog >= 37
            ? '제한 없음'
            : `${(Math.pow(10, bs.damageAdjustmentLog - 37) * 100).toPrecision(3)}% (${bs.damageAdjustmentLog}/37)`
        sliderParts.push(`대미지 상한 ${dmgTxt}`)
      }
      const tpListTxt =
        tpLabLv >= 2 && bs.targetPriorityList.length > 0
          ? bs.targetPriorityList.map((id) => TP_NAMES[id] ?? `#${id}`).join(' > ')
          : tpLabLv >= 1
            ? (TP_NAMES[bs.targetPriority] ?? `#${bs.targetPriority}`)
            : '미해금'
      lines.push('')
      lines.push(`### 전투 슬라이더 & 대상 우선순위`)
      if (sliderParts.length > 0) lines.push(`- **슬라이더**: ${sliderParts.join(' · ')}`)
      lines.push(`- **대상 우선순위 (연구 Lv.${tpLabLv})**: ${tpListTxt}`)
    }

    if ((ov.workshopPresets ?? []).length > 0) {
      lines.push('')
      lines.push(`### 작업장 프리셋 (현재 프리셋 대비 차이 포함)`)
      const curPreset = ov.workshopPresets.find((p) => p.isCurrent) ?? ov.workshopPresets[0]
      const diffGroups = [
        { meta: OVERVIEW_TABLES.workshop.attack, key: 'attack' as const },
        { meta: OVERVIEW_TABLES.workshop.defense, key: 'defense' as const },
        { meta: OVERVIEW_TABLES.workshop.utility, key: 'utility' as const },
        { meta: OVERVIEW_TABLES.workshop.enhAttack, key: 'enhAttack' as const },
        { meta: OVERVIEW_TABLES.workshop.enhDefense, key: 'enhDefense' as const },
        { meta: OVERVIEW_TABLES.workshop.enhUtility, key: 'enhUtility' as const },
      ]
      for (const wp of ov.workshopPresets) {
        lines.push(
          `- **${wp.index + 1}. ${wp.name}**${wp.isCurrent ? ' *(현재)*' : ''}: 작업장 ${formatCompactNumber(wp.workshopCoinsSpent)} · 강화 ${formatCompactNumber(wp.enhCoinsSpent)}`,
        )
        if (!wp.isCurrent && curPreset && (wp.workshopCoinsSpent > 0 || wp.enhCoinsSpent > 0)) {
          const diffs: string[] = []
          for (const dg of diffGroups) {
            const baseArr = curPreset[dg.key]
            const targetArr = wp[dg.key]
            dg.meta.forEach((m, i) => {
              const bLv = Math.max(0, Math.floor(Number(baseArr[i] ?? 0)))
              const tLv = Math.max(0, Math.floor(Number(targetArr[i] ?? 0)))
              if (bLv !== tLv) {
                diffs.push(`${m.name} ${bLv}→${tLv}`)
              }
            })
          }
          if (diffs.length > 0) {
            lines.push(`  - 현재 프리셋 대비 차이 (${diffs.length}항목): ${diffs.join(' · ')}`)
          }
          const fmtCat = (
            meta: Array<{ name: string; max: number }>,
            arr: number[],
            isEnh: boolean,
          ) =>
            meta
              .map((m, i) => {
                const lv = Math.max(0, Math.floor(Number(arr[i] ?? 0)))
                if (isEnh) return lv > 0 ? `${m.name} Lv.${lv}/${m.max}` : null
                return lv >= m.max && m.max > 0 ? `${m.name} MAX` : lv > 0 ? `${m.name} ${lv}/${m.max}` : null
              })
              .filter((x): x is string => Boolean(x))
              .join(' · ')
          const pGroups = [
            { title: '공격 작업장', txt: fmtCat(OVERVIEW_TABLES.workshop.attack, wp.attack, false) },
            { title: '공격 강화', txt: fmtCat(OVERVIEW_TABLES.workshop.enhAttack, wp.enhAttack, true) },
            { title: '방어 작업장', txt: fmtCat(OVERVIEW_TABLES.workshop.defense, wp.defense, false) },
            { title: '방어 강화', txt: fmtCat(OVERVIEW_TABLES.workshop.enhDefense, wp.enhDefense, true) },
            { title: '유틸 작업장', txt: fmtCat(OVERVIEW_TABLES.workshop.utility, wp.utility, false) },
            { title: '유틸 강화', txt: fmtCat(OVERVIEW_TABLES.workshop.enhUtility, wp.enhUtility, true) },
          ]
          for (const pg of pGroups) {
            if (pg.txt) lines.push(`  - **${pg.title}**: ${pg.txt}`)
          }
        }
      }
    }
    lines.push('')
  }

  // 4. Cards & Presets
  if (selectedSections.has('cards')) {
    const cards = OVERVIEW_TABLES.cards.map((c) => {
      const owned = Boolean(ov.cardUnlocked[c.id])
      const lv = owned ? Math.max(1, Math.min(7, Math.floor(Number(ov.cardLevel[c.id] ?? 1)))) : 0
      const masteryOn = Boolean(ov.cardMasteryUnlocked[c.id])
      const masteryLv =
        masteryOn && c.masteryLabAbsIdx !== null
          ? Math.max(0, Math.floor(Number(prog.researchLevels[c.masteryLabAbsIdx] ?? 0)))
          : 0
      return { ...c, owned, lv, masteryOn, masteryLv }
    })
    const cardById = new Map(cards.map((c) => [c.id, c]))
    const ownedCount = cards.filter((c) => c.owned).length
    const maxCount = cards.filter((c) => c.lv >= 7).length
    const masteryCount = cards.filter((c) => c.masteryOn).length
    lines.push(
      `## 4. 카드 & 마스터리 (보유 ${ownedCount}/${cards.length} · MAX ${maxCount} · 마스터리 ${masteryCount} · 슬롯 ${ov.cardSlotsUnlocked}칸)`,
    )
    lines.push(
      cards
        .map((c) => {
          if (!c.owned) return `${c.name}(미보유)`
          return c.masteryOn ? `**${c.name}(★${c.lv}/M${c.masteryLv})**` : `${c.name}(★${c.lv})`
        })
        .join(' · '),
    )
    if ((ov.cardPresets ?? []).length > 0) {
      lines.push('')
      lines.push(`### 카드 프리셋`)
      for (const p of ov.cardPresets) {
        const equipped = p.cardIds
          .map((id) => cardById.get(id))
          .filter((c): c is (typeof cards)[number] => Boolean(c))
        const listTxt =
          equipped.length > 0
            ? equipped
                .map((c) => (c.masteryOn ? `${c.name}(M${c.masteryLv})` : `${c.name}(★${c.lv})`))
                .join(', ')
            : '장착 없음'
        lines.push(
          `- **${p.index + 1}. ${p.name}**${p.isCurrent ? ' *(현재)*' : ''} (${equipped.length}/${ov.cardSlotsUnlocked}칸): ${listTxt}`,
        )
      }
    }
    lines.push('')
  }

  // 5. Modules & Presets
  if (selectedSections.has('modules')) {
    const mods = saveInfo.reroll.modules
    const modByGuid = new Map(mods.map((m) => [m.guid, m]))
    const getSubTexts = (mod: SavedModuleItem | undefined): string[] => {
      if (!mod) return []
      const open = getModuleUnlockedSlotCount(mod.level)
      const out: string[] = []
      for (let i = 0; i < Math.min(mod.effects.length, open); i++) {
        const raw = Number(mod.effects[i] || 0)
        if (raw <= 0) continue
        const dec = decodeModuleEffectByInfoIndex(mod.infoIndex, raw)
        const lock = mod.effectLocked[i] ? '🔒' : ''
        out.push(dec ? `${lock}[${dec.gradeName}] ${dec.optionName}` : `${lock}#${raw}`)
      }
      return out
    }
    lines.push(`## 5. 모듈 (장착 & 어시스트)`)
    for (const slot of SLOTS) {
      const eq = mods.find((m) => m.slot === slot.id && m.role === 'equipped')
      const as = mods.find((m) => m.slot === slot.id && m.role === 'assist')
      const asEff = saveInfo.analytics.assistSubstatEffPct[slot.id] ?? 0
      lines.push(`### ${slot.name}`)
      if (eq) {
        lines.push(
          `- **주 모듈**: ${getModuleDisplayName(eq.infoIndex)} (${getModuleRarityName(eq.rarity)} · Lv.${eq.level}) — ${getSubTexts(eq).join(', ') || '옵션 없음'}`,
        )
      } else {
        lines.push(`- **주 모듈**: 미장착`)
      }
      if (as) {
        lines.push(
          `- **어시스트 (효율 ${asEff}%)**: ${getModuleDisplayName(as.infoIndex)} (${getModuleRarityName(as.rarity)} · Lv.${as.level}) — ${getSubTexts(as).join(', ') || '옵션 없음'}`,
        )
      }
      const banLv = saveInfo.reroll.banResearchLevels[slot.id] ?? 0
      const banIds = saveInfo.reroll.substatBans[slot.id] ?? []
      if (banLv > 0 || banIds.length > 0) {
        lines.push(
          `- **효과 금지 (연구 Lv.${banLv})**: ${banIds.length > 0 ? banIds.map((id) => `#${id}`).join(', ') : '미지정'}`,
        )
      }
    }
    const epicOwned = mods
      .filter((m) => m.rarity >= 4)
      .sort((a, b) => b.rarity - a.rarity || b.level - a.level || a.slot.localeCompare(b.slot))
    const isNotableMod = (m: SavedModuleItem) =>
      m.role === 'equipped' ||
      m.role === 'assist' ||
      Boolean(MODULE_BY_INDEX[m.infoIndex]) ||
      m.level >= 100
    const notableMods = epicOwned.filter(isNotableMod)
    const fodderMods = epicOwned.filter((m) => !isNotableMod(m))
    const slotKo: Record<SlotId, string> = {
      cannon: '대포',
      armor: '방어구',
      generator: '발전기',
      core: '코어',
    }
    if (notableMods.length > 0) {
      lines.push('')
      lines.push(`### 보유 고유(유니크) · 장착 · Lv.100+ 모듈 (${notableMods.length}개)`)
      lines.push(`| 슬롯 | 상태 | 모듈명 | 등급 | 레벨 | 개방 서브옵션 |`)
      lines.push(`| --- | --- | --- | --- | ---: | --- |`)
      const roleKo = { equipped: '장착', assist: '어시스트', inventory: '보관' } as const
      for (const m of notableMods) {
        lines.push(
          `| ${slotKo[m.slot]} | ${roleKo[m.role]} | ${getModuleDisplayName(m.infoIndex)} | ${getModuleRarityName(m.rarity)} | Lv.${m.level} | ${getSubTexts(m).join(', ') || '-'} |`,
        )
      }
    }
    if (fodderMods.length > 0) {
      const bySlot = new Map<SlotId, Map<string, number>>()
      for (const m of fodderMods) {
        const rm = bySlot.get(m.slot) ?? new Map<string, number>()
        const rn = getModuleRarityName(m.rarity)
        rm.set(rn, (rm.get(rn) ?? 0) + 1)
        bySlot.set(m.slot, rm)
      }
      const summaryParts = SLOTS.map((s) => {
        const rm = bySlot.get(s.id)
        if (!rm || rm.size === 0) return null
        const detail = Array.from(rm.entries())
          .map(([rn, cnt]) => `${rn} ${cnt}`)
          .join(' / ')
        return `${s.name}(${detail})`
      }).filter((x): x is string => Boolean(x))
      lines.push(`- **재료용(일반/희귀 기반) 에픽+ 모듈 요약 (${fodderMods.length}개)**: ${summaryParts.join(' · ')}`)
    }
    if ((ov.modulePresets ?? []).length > 0) {
      lines.push('')
      lines.push(`### 모듈 프리셋`)
      for (const mp of ov.modulePresets) {
        const slotTxt = SLOTS.map((slot, sIdx) => {
          const pMod = mp.primaryGuids[sIdx] ? modByGuid.get(mp.primaryGuids[sIdx]!) : undefined
          const aMod = mp.assistGuids[sIdx] ? modByGuid.get(mp.assistGuids[sIdx]!) : undefined
          const pName = pMod ? pMod.name : '-'
          const aName = aMod ? ` / 어시:${aMod.name}` : ''
          return `${slot.name}: ${pName}${aName}`
        }).join(' · ')
        lines.push(`- **${mp.index + 1}. ${mp.name}**${mp.isCurrent ? ' *(현재)*' : ''}: ${slotTxt}`)
      }
    }
    lines.push('')
  }

  // 6. Ultimate Weapons
  if (selectedSections.has('uw')) {
    const activeUws = UW_TABLES.filter((u) => prog.uwUnlocked[u.id])
    const lockedUws = UW_TABLES.filter((u) => !prog.uwUnlocked[u.id])
    lines.push(`## 6. 궁극무기 (UW · 해금 ${activeUws.length}/${UW_TABLES.length})`)
    lines.push(`| 궁극무기 | 상태 | 스탯 1 | 스탯 2 | 스탯 3 |`)
    lines.push(`| --- | --- | --- | --- | --- |`)
    for (const uw of activeUws) {
      const isOn = saveInfo.analytics.uwOn[uw.id] !== false
      const cells = [0, 1, 2].map((s) => {
        const lv = Math.max(0, Math.floor(Number(prog.uwLevels[uw.id * 3 + s] ?? 0)))
        const maxLv = getUwStatMaxLevel(uw.id, s)
        const val = uw.tables[s]?.[Math.min(lv, maxLv)]?.val ?? String(getUwStatValue(uw.id, s, lv))
        return `${uw.stats[s]} ${val} (${lv >= maxLv ? 'MAX' : `Lv.${lv}/${maxLv}`})`
      })
      lines.push(
        `| **${uw.name} (${uw.short})** | ${isOn ? 'ON' : 'OFF'} | ${cells[0]} | ${cells[1]} | ${cells[2]} |`,
      )
    }
    if (lockedUws.length > 0) {
      lines.push(`- **미해금 궁극무기**: ${lockedUws.map((u) => `${u.name}(${u.short})`).join(', ')}`)
    }
    lines.push('')
  }

  // 7. Guardian & Presets
  if (selectedSections.has('guardian')) {
    const eqSet = new Set(ov.guardianChipSlot)
    lines.push(`## 7. 가디언 칩 (슬롯 ${1 + ov.guardianSlotsUnlocked}칸)`)
    for (const c of GUARDIAN_CHIPS) {
      const unlocked = Boolean(ov.guardianChipUnlocked[c.id])
      const eq = eqSet.has(c.id) ? ' **[장착]**' : ''
      if (!unlocked) {
        lines.push(`- ${c.name}: 미해금`)
      } else {
        const lvs = [0, 1, 2].map((i) => Math.max(0, Math.floor(Number(ov.guardianChipLevel[c.id * 3 + i] ?? 0))))
        lines.push(`- **${c.name}**${eq}: ${c.stats[0]} ${lvs[0]} · ${c.stats[1]} ${lvs[1]} · ${c.stats[2]} ${lvs[2]}`)
      }
    }
    if ((ov.guardianPresets ?? []).length > 0) {
      const chipNameById = new Map<number, string>(GUARDIAN_CHIPS.map((c) => [c.id, c.name]))
      lines.push('')
      lines.push(`### 가디언 프리셋`)
      for (const gp of ov.guardianPresets) {
        const chipsTxt =
          gp.chips.length > 0
            ? gp.chips.map((id) => chipNameById.get(id) ?? `#${id}`).join(', ')
            : '장착 없음'
        lines.push(`- **${gp.index + 1}. ${gp.name}**${gp.isCurrent ? ' *(현재)*' : ''}: ${chipsTxt}`)
      }
    }
    lines.push('')
  }

  // 8. Bots & Presets
  if (selectedSections.has('bots')) {
    const bots = computeBotRows(saveInfo, createInitialBotAdjustments(saveInfo))
    const savedById = new Map(saveInfo.analytics.bots.map((b) => [b.id, b]))
    lines.push(`## 8. 봇 5종 (프리셋 #${saveInfo.analytics.currentBotPreset + 1})`)
    for (const b of bots) {
      if (!b.unlocked) {
        lines.push(`- ${b.meta.name}: 미해금`)
      } else {
        const raw = savedById.get(b.meta.id)
        const lvTxt = raw?.levels?.length ? ` · 메달레벨 [${raw.levels.slice(0, 4).join('/')}]` : ''
        lines.push(
          `- **${b.meta.name}**: 지속 ${formatSec(b.effectiveDuration)} · 쿨 ${formatSec(b.effectiveCooldown)} · 가동률 ${b.uptimePct.toFixed(1)}% (연구 지속 Lv.${b.labDurLv} / 쿨 Lv.${b.labCdLv}${lvTxt})`,
        )
      }
    }
    if ((ov.botPresets ?? []).length > 1) {
      lines.push('')
      lines.push(`### 봇 프리셋`)
      for (const bp of ov.botPresets) {
        const txt = bp.bots
          .filter((b) => b.unlocked)
          .map((b) => `${b.name.replace(' 봇', '')}(${b.levels.slice(0, 4).join('/')})`)
          .join(' · ')
        lines.push(`- **${bp.index + 1}. ${bp.name}**${bp.isCurrent ? ' *(현재)*' : ''}: ${txt || '잠금/미설정'}`)
      }
    }
    lines.push('')
  }

  // 9. Timeline summary
  if (selectedSections.has('timeline')) {
    const simParams = createInitialSimParams(saveInfo)
    const uwRows = computeUwRows(saveInfo, simParams, createInitialUwAdjustments(saveInfo))
    const botRows = computeBotRows(saveInfo, createInitialBotAdjustments(saveInfo))
    const eff = saveInfo.analytics.assistSubstatEffPct
    lines.push(`## 9. UW · 모듈 · 봇 가동률 요약`)
    lines.push(
      `- 설정: 특전 ${simParams.perkEnabled ? 'ON' : 'OFF'} · 멀넥 ${simParams.mvnEnabled ? 'ON' : 'OFF'} · 은압 ${simParams.gcompEnabled ? `ON (패키지 ${simParams.pkgChancePct}%)` : 'OFF'} · 회복패키지 카드 ★${saveInfo.analytics.recoveryPackageCardLevel} · 웨이브가속 카드 ★${saveInfo.analytics.waveAcceleratorCardLevel}`,
    )
    lines.push(
      `- 어시스트 서브옵션 효율: 대포 ${eff.cannon}% · 방어구 ${eff.armor}% · 발전기 ${eff.generator}% · 코어 ${eff.core}%`,
    )
    for (const r of uwRows.filter((u) => u.unlocked)) {
      lines.push(
        `- **${r.meta.name}**: 지속 ${formatSec(r.effectiveDuration)} · 쿨 ${formatSec(r.effectiveCooldown)} · 가동률 ${r.uptimePct.toFixed(1)}%${r.uptimePct >= 99.9 ? ' (**무한**)' : ''}`,
      )
    }
    for (const b of botRows.filter((x) => x.unlocked)) {
      lines.push(
        `- **${b.meta.name}**: 지속 ${formatSec(b.effectiveDuration)} · 쿨 ${formatSec(b.effectiveCooldown)} · 가동률 ${b.uptimePct.toFixed(1)}%`,
      )
    }
    lines.push('')
  }

  // 10. Perks & Presets
  if (selectedSections.has('perk')) {
    const autoPickLabLv = Math.max(0, Math.floor(Number(prog.researchLevels[153] ?? 0)))
    const perkName = (id: number) => OVERVIEW_TABLES.perks[String(id)]?.text ?? `#${id}`
    const autoSlice =
      autoPickLabLv > 0 ? ov.perkAutoPickOrder.slice(0, autoPickLabLv) : ov.perkAutoPickOrder
    lines.push(`## 10. 특전 (Perk) 설정 (자동 선택 랭킹 연구 Lv.${autoPickLabLv})`)
    lines.push(`- **첫 특전**: ${ov.perkFirstIndices.map(perkName).join(', ') || '미설정'}`)
    lines.push(`- **금지 특전 (${ov.perkBannedIndices.length})**: ${ov.perkBannedIndices.map(perkName).join(', ') || '없음'}`)
    lines.push(
      `- **자동 선택 순서 (${autoSlice.length})**: ${autoSlice.map((id, i) => `${i + 1}. ${perkName(id)}`).join(' · ') || '미설정'}`,
    )
    if ((ov.perkPresets ?? []).length > 0) {
      lines.push('')
      lines.push(`### 특전 프리셋`)
      for (const pp of ov.perkPresets) {
        const autoTxt = pp.autoIds
          .slice(0, autoPickLabLv > 0 ? autoPickLabLv : pp.autoIds.length)
          .map((id, i) => `${i + 1}.${perkName(id)}`)
          .join(' · ')
        lines.push(
          `- **${pp.index + 1}. ${pp.name}**${pp.isCurrent ? ' *(현재)*' : ''}: 첫특전 [${pp.firstSlots.map(perkName).join(', ') || '미설정'}] · 금지(${pp.banIds.length}) [${pp.banIds.map(perkName).join(', ') || '없음'}] · 자동순서 [${autoTxt || '미설정'}]`,
        )
      }
    }
    lines.push('')
  }

  // 11. Relics
  if (selectedSections.has('relic')) {
    const unlocked = ov.relicsUnlocked
    const totalMap = new Map<string, { count: number; ownedCount: number; ownedSum: number; totalSum: number; unit: string }>()
    let ownedTotal = 0
    for (const r of RELIC_TABLES.rows) {
      const cur = totalMap.get(r.key) ?? {
        count: 0,
        ownedCount: 0,
        ownedSum: 0,
        totalSum: 0,
        unit: r.unit || RELIC_TABLES.statMeta[r.key]?.unit || '%',
      }
      const delta = r.op * r.amount
      cur.count++
      cur.totalSum += delta
      if ((unlocked[r.rawId] ?? 0) > 0) {
        cur.ownedCount++
        cur.ownedSum += delta
        ownedTotal++
      }
      totalMap.set(r.key, cur)
    }
    const fmtVal = (v: number, unit: string) => {
      const rounded = Math.round(v * 100) / 100
      return `${rounded > 0 ? '+' : ''}${rounded}${unit}`
    }
    lines.push(`## 11. 유물 (Relic · 보유 ${ownedTotal}/${RELIC_TABLES.rows.length}종)`)
    lines.push(`| 스탯 | 보유 보너스 | 전체 합계 | 수집률 |`)
    lines.push(`| --- | ---: | ---: | ---: |`)
    const entries = Array.from(totalMap.entries()).sort((a, b) => {
      const ia = RELIC_DISPLAY_ORDER.indexOf(a[0] as (typeof RELIC_DISPLAY_ORDER)[number])
      const ib = RELIC_DISPLAY_ORDER.indexOf(b[0] as (typeof RELIC_DISPLAY_ORDER)[number])
      if (ia >= 0 && ib >= 0) return ia - ib
      if (ia >= 0) return -1
      if (ib >= 0) return 1
      return a[0].localeCompare(b[0])
    })
    for (const [key, st] of entries) {
      const label = RELIC_LABEL_KO[key] ?? RELIC_TABLES.statMeta[key]?.label ?? key
      lines.push(
        `| ${label} | ${fmtVal(st.ownedSum, st.unit)} | ${fmtVal(st.totalSum, st.unit)} | ${st.ownedCount}/${st.count} |`,
      )
    }
    const byObtain = new Map<string, { owned: number; total: number }>()
    for (const r of RELIC_TABLES.rows) {
      const k = r.obtainType || '기타'
      const cur = byObtain.get(k) ?? { owned: 0, total: 0 }
      cur.total++
      if ((unlocked[r.rawId] ?? 0) > 0) cur.owned++
      byObtain.set(k, cur)
    }
    lines.push('')
    lines.push(
      `- **획득처별 수집 현황**: ${Array.from(byObtain.entries())
        .map(([k, v]) => `${k} ${v.owned}/${v.total}`)
        .join(' · ')}`,
    )
    lines.push('')
  }

  // 12. Vault
  if (selectedSections.has('vault')) {
    lines.push(
      `## 12. 금고 (Vault · 보유 열쇠 ${ov.currencies.keysCur.toLocaleString()} / 누적 ${ov.currencies.keysTotal.toLocaleString()})`,
    )
    if (ov.vaultIsV29) {
      lines.push(`- v29 금고 · 해금 그룹 ${ov.vaultV29GroupsCount}개 · 업그레이드 ${ov.vaultV29Upgrades.length}종`)
      if (ov.vaultV29Upgrades.length > 0) {
        lines.push(ov.vaultV29Upgrades.map((u) => `#${u.id} Lv.${u.level}`).join(' · '))
      }
    } else {
      const harm = OVERVIEW_TABLES.vaultHarmony
        .map((name, idx) => ({ name, unlocked: Boolean(ov.vaultHarmonyUnlocked[idx]) }))
        .filter((n) => n.unlocked)
      const pow = OVERVIEW_TABLES.vaultPower
        .map((name, idx) => ({
          name,
          lv: Math.floor(Number(ov.vaultPowerLevels[idx] ?? 0)),
          unlocked: Boolean(ov.vaultPowerUnlocked[idx]),
        }))
        .filter((n) => n.unlocked || n.lv > 0)
      lines.push(
        `- **하모니 (${harm.length}/${OVERVIEW_TABLES.vaultHarmony.length})**: ${harm.map((n) => n.name).join(', ') || '없음'}`,
      )
      lines.push(
        `- **파워 (${pow.length}/${OVERVIEW_TABLES.vaultPower.length})**: ${pow.map((n) => `${n.name} Lv.${Math.max(1, n.lv)}`).join(', ') || '없음'}`,
      )
    }
    lines.push('')
  }

  // 13. Tournament (league bests across all records + recent 15 table)
  if (selectedSections.has('tournament')) {
    const allRecords = mergeTournamentRecords(saveInfo.analytics.tournamentRecords)
    const records = allRecords.slice(0, 15)
    lines.push(`## 13. 토너먼트 기록 (최근 ${records.length}회 / 누적 ${allRecords.length}회)`)
    if (allRecords.length === 0) {
      lines.push(`- 기록 없음`)
    } else {
      const recent2 = allRecords.slice(0, 2)
      const wkStones = recent2.reduce((s, r) => s + (getTournamentReward(r.leagueId, r.rank, 'v29')?.stones ?? 0), 0)
      const wkGems = recent2.reduce((s, r) => s + (getTournamentReward(r.leagueId, r.rank, 'v29')?.gems ?? 0), 0)
      const wkKeys = recent2.reduce((s, r) => s + (getTournamentReward(r.leagueId, r.rank, 'v29')?.keys ?? 0), 0)
      if (recent2.length > 0) {
        lines.push(
          `- **최근 2회(주간) 보상 합계 (v29 기준)**: 스톤 \`${wkStones}\` · 보석 \`${wkGems}\` · 열쇠 \`${wkKeys}\``,
        )
      }
      const byLeague = new Map<number, { bestWave: number; bestRank: number | null; count: number }>()
      for (const r of allRecords) {
        const cur = byLeague.get(r.leagueId) ?? { bestWave: 0, bestRank: null, count: 0 }
        cur.count++
        if (r.wave > cur.bestWave) cur.bestWave = r.wave
        if (r.rank !== null && (cur.bestRank === null || r.rank < cur.bestRank)) cur.bestRank = r.rank
        byLeague.set(r.leagueId, cur)
      }
      lines.push(
        `- **리그별 최고 기록**: ${Array.from(byLeague.entries())
          .sort((a, b) => b[0] - a[0])
          .map(
            ([lid, st]) =>
              `${getTournamentLeague(lid).name} ${st.count}회 (최고 W${st.bestWave.toLocaleString()}${st.bestRank !== null ? ` / ${st.bestRank}위` : ''})`,
          )
          .join(' · ')}`,
      )
      lines.push('')
      lines.push(`| 회차 | 날짜 | 리그 | 웨이브 | 순위 | 결과 | 보상 (스톤/보석/열쇠) | 메모 |`)
      lines.push(`| --- | --- | --- | ---: | ---: | --- | --- | --- |`)
      for (const r of records) {
        const lg = getTournamentLeague(r.leagueId)
        const out = getTournamentOutcome(r.leagueId, r.rank)
        const outKo =
          out === 'promote' ? '승급' : out === 'demote' ? '강등' : out === 'stay' ? '잔류' : '-'
        const rw = getTournamentReward(r.leagueId, r.rank, 'v29')
        lines.push(
          `| #${r.tournamentNumber || '-'} | ${r.dateMs ? formatDateTime(r.dateMs).slice(0, 10) : '-'} | ${lg.name} | W${r.wave.toLocaleString()} | ${r.rank !== null ? `${r.rank}위` : '-'} | ${outKo} | ${rw ? `${rw.stones} / ${rw.gems} / ${rw.keys}` : '-'} | ${r.note || '-'} |`,
        )
      }
    }
    lines.push('')
  }

  // 14. Battle Report (per-tier averages across all runs + recent 15 table + 10 detailed)
  if (selectedSections.has('battle')) {
    const allRuns = mergeBattleHistory(saveInfo.analytics.battleHistory).filter((r) => !r.isTournament)
    const runs = allRuns.slice(0, 15)
    lines.push(`## 14. 배틀 리포트 · 파밍 런 기록 (최근 ${runs.length}건 / 누적 ${allRuns.length}건)`)
    if (runs.length === 0) {
      lines.push(`- 기록 없음`)
    } else {
      const byTier = new Map<number, { cnt: number; waveSum: number; cphSum: number; cellPhSum: number }>()
      for (const r of allRuns) {
        const hrs = Math.max(1 / 60, r.realTimeSec / 3600)
        const cur = byTier.get(r.tier) ?? { cnt: 0, waveSum: 0, cphSum: 0, cellPhSum: 0 }
        cur.cnt++
        cur.waveSum += r.wave
        cur.cphSum += r.coins / hrs
        cur.cellPhSum += r.cells / hrs
        byTier.set(r.tier, cur)
      }
      lines.push(`### 티어별 파밍 평균`)
      lines.push(`| 티어 | 판수 | 평균 웨이브 | 평균 코인/h | 평균 셀/h |`)
      lines.push(`| --- | ---: | ---: | ---: | ---: |`)
      for (const [tier, st] of Array.from(byTier.entries()).sort((a, b) => b[0] - a[0])) {
        lines.push(
          `| T${tier} | ${st.cnt}판 | W${Math.round(st.waveSum / st.cnt).toLocaleString()} | ${formatCompactNumber(st.cphSum / st.cnt)}/h | ${formatCompactNumber(st.cellPhSum / st.cnt)}/h |`,
        )
      }
      lines.push('')
      lines.push(`### 파밍 런 목록`)
      lines.push(`| 날짜 | 티어 | 구분 | 웨이브 | 시간 | 코인 (시간당) | 셀 (시간당) | 리롤 파편 | 종료 원인 |`)
      lines.push(`| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |`)
      for (const r of runs) {
        const hrs = Math.max(1 / 60, r.realTimeSec / 3600)
        const modeTxt = getDissonanceTypeLabel(r.dissonanceType)
        lines.push(
          `| ${r.dateMs ? formatDateTime(r.dateMs) : '-'} | T${r.tier} | ${modeTxt} | W${r.wave.toLocaleString()} | ${formatDuration(r.realTimeSec)} | ${formatCompactNumber(r.coins)} (${formatCompactNumber(r.coins / hrs)}/h) | ${formatCompactNumber(r.cells)} (${formatCompactNumber(r.cells / hrs)}/h) | ${formatCompactNumber(r.rerollShards)} | ${r.killedBy || '-'} |`,
        )
      }

      const detailedRuns = runs.filter((r) => r.rawStats || r.details).slice(0, 10)
      if (detailedRuns.length > 0) {
        lines.push('')
        lines.push(`### 최근 파밍 런 상세 배틀 리포트 (${detailedRuns.length}건)`)
        for (const r of detailedRuns) {
          lines.push(...formatBattleReportMarkdownLines(r))
          lines.push('')
        }
      }
    }
    lines.push('')
  }

  return lines.join('\n').trim() + '\n'
}

export function downloadSummaryMarkdown(markdown: string): void {
  const now = new Date()
  const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `towerlab_summary_${ts}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function copySummaryMarkdownToClipboard(markdown: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false
  await navigator.clipboard.writeText(markdown)
  return true
}
