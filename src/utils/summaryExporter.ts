import overviewTablesJson from '@/data/overviewTables.json'
import relicTablesJson from '@/data/relicTables.json'
import uwTablesJson from '@/data/uwTables.json'
import { SLOTS } from '@/data/modules'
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
  getTournamentLeague,
  getTournamentOutcome,
  getTournamentReward,
  mergeBattleHistory,
  mergeTournamentRecords,
} from '@/utils/battleReport'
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
  const h = 42 + 64 + 10 + 54 + 12 + tierH + 10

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
    },
  }
}

// 2. Full Research (all 11 sections, showing all unlocked labs including Lv.0, hiding locked)
function buildResearchBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const levels = saveInfo.progress.researchLevels
  const uwUnlocked = saveInfo.progress.uwUnlocked
  const highestWaves = saveInfo.analytics.highestWaveByTier
  const cardMasteryUnlocked = saveInfo.analytics.overview.cardMasteryUnlocked

  let totalUnlocked = 0
  let totalMaxed = 0
  let totalAll = 0

  const isItemUnlocked = (it: OverviewTables['researchSections'][number]['items'][number], lv: number): boolean => {
    if (lv > 0) return true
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
          return { ...it, lv, unlocked, isMax: lv >= it.max && it.max > 0 }
        })
        .filter((it) => it.unlocked)
      return { titleKo: sec.titleKo, items }
    })
    .filter((s) => s.items.length > 0)

  const cols = 5
  const rowH = 22
  const secHeaderH = 22
  const secGap = 10
  let contentH = 0
  for (const s of sections) {
    contentH += secHeaderH + Math.ceil(s.items.length / cols) * rowH + secGap
  }
  const h = 44 + Math.max(40, contentH) + 10

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `연구 전체 (해금 ${totalUnlocked}종 · 마스터 ${totalMaxed}종 / 전체 ${totalAll}종)`,
        `미해금 숨김 · Lv.0 포함`,
        '#fde68a',
      )

      if (sections.length === 0) {
        ctx.font = `500 12px ${FONT_SANS}`
        ctx.fillStyle = '#64748b'
        ctx.fillText('표시할 연구 데이터가 없습니다.', PAD + 16, y + 66)
        return
      }

      const gap = 6
      const cw = (INNER_W - 32 - gap * (cols - 1)) / cols
      let curY = y + 42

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
            it.isMax
              ? 'rgba(251,191,36,0.34)'
              : it.lv > 0
                ? 'rgba(148,163,184,0.14)'
                : 'rgba(148,163,184,0.07)',
          )
          ctx.font = `500 10.5px ${FONT_SANS}`
          ctx.fillStyle = it.isMax ? '#fde68a' : it.lv > 0 ? '#cbd5e1' : '#64748b'
          ctx.fillText(fitText(ctx, it.ko, cw - 60), cx + 6, cy + 13)

          ctx.font = `700 10px ${FONT_MONO}`
          ctx.fillStyle = it.isMax ? '#fbbf24' : it.lv > 0 ? '#7dd3fc' : '#475569'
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
  const h = 44 + colBoxH + 14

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

  const cols = 5
  const rowH = 24
  const rows = Math.ceil(cards.length / cols)
  const h = 46 + rows * rowH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        `카드 & 마스터리 (보유 ${ownedCount}/${cards.length} · MAX ${maxCount} · 마스터리 ${masteryCount})`,
        `해금 슬롯 ${ov.cardSlotsUnlocked}칸`,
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
  const h = 48 + rowH + 14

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
  const h = 114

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
    },
  }
}

// 8. Bots (5 Bots)
function buildBotsBlock(saveInfo: ParsedSaveInfo): SectionBlock {
  const bots = computeBotRows(saveInfo, createInitialBotAdjustments(saveInfo))
  const h = 122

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
  const h = 44 + boxH + 14

  return {
    height: h,
    draw(ctx, y) {
      drawRoundRect(ctx, PAD, y, INNER_W, h, 14, '#0f172a', 'rgba(148,163,184,0.18)')
      drawSectionHeader(
        ctx,
        y,
        '특전 (Perk) 설정',
        `자동 선택 랭킹 연구 Lv.${autoPickLabLv} · 보유 유물 ${ov.relicsOwnedCount}/${ov.relicsTotalCount || '?'}종`,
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
        drawRoundRect(ctx, rx, curY, rw, runCardH, 10, '#070b14', 'rgba(148,163,184,0.15)')

        const d = r.details

        // Line 1: Tier, Wave, Time (Real / Game), Date, KilledBy, Note
        ctx.font = `700 12px ${FONT_MONO}`
        ctx.fillStyle = '#c7d2fe'
        ctx.fillText(`T${r.tier}`, rx + 12, curY + 20)

        ctx.fillStyle = '#34d399'
        ctx.fillText(`W${r.wave.toLocaleString()}`, rx + 54, curY + 20)

        ctx.font = `500 11px ${FONT_MONO}`
        ctx.fillStyle = '#cbd5e1'
        const timeStr =
          r.gameTimeSec > 0
            ? `실제 ${formatDuration(r.realTimeSec)} · 게임 ${formatDuration(r.gameTimeSec)}`
            : `실제 ${formatDuration(r.realTimeSec)}`
        ctx.fillText(timeStr, rx + 135, curY + 20)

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
  ctx.fillText("Sy's The Tower · 전체 모아보기", PAD, 36)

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
  ctx.fillText("Generated by Sy's The Tower Page", PAD, totalHeight - 12)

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
