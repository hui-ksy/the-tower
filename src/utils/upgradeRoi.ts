import labTablesRaw from '@/data/labTables.json'
import uwTablesRaw from '@/data/uwTables.json'
import type { RoiGoal, SaveProgressData, UpgradeRecommendation } from '@/types/module'

type LabTableRow = [number, number, number, string] // [level, timeSeconds, costCoins, value]
interface LabTableEntry {
  maxLevel: number
  rows: LabTableRow[]
}
const LAB_TABLES = labTablesRaw as unknown as Record<string, LabTableEntry>

function getLabRow(key: string, level: number): LabTableRow | null {
  const entry = LAB_TABLES[key]
  if (!entry) return null
  return entry.rows.find((r) => r[0] === level) ?? null
}

function getExactLabSpeedMult(labSpeedLv: number): number {
  if (labSpeedLv <= 0) return 1
  const row = getLabRow('Lab Speed', labSpeedLv)
  if (row) {
    const v = parseFloat(row[3])
    if (Number.isFinite(v) && v > 0) return v
  }
  return 1 + labSpeedLv * 0.02
}

function getExactLabCoinDiscountRatio(discountLv: number): number {
  if (discountLv <= 0) return 0
  const row = getLabRow('Labs Coin Discount', discountLv)
  if (row) {
    const v = parseFloat(row[3].replace('%', ''))
    if (Number.isFinite(v) && v >= 0) return Math.min(0.9, v / 100)
  }
  return Math.min(0.3, discountLv * 0.003)
}

function formatDurationSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '즉시'
  const totalMin = Math.max(1, Math.round(sec / 60))
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (days > 0) return hours > 0 ? `${days}일 ${hours}시간` : `${days}일`
  if (hours > 0) return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`
  return `${mins}분`
}

interface UwTableRow {
  val: string
  cost: number
}

interface UwTableDef {
  id: number
  name: string
  short: string
  stats: [string, string, string]
  tables: [UwTableRow[], UwTableRow[], UwTableRow[]]
}

const UW_TABLES = uwTablesRaw as UwTableDef[]

function parseNumericVal(s: string): number {
  const m = s.match(/[\d.]+/)
  return m ? parseFloat(m[0]) : 0
}

export function formatCompactNumber(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return '-'
  const abs = Math.abs(n)
  if (abs >= 1e15) return `${(n / 1e15).toFixed(2)}q`
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return Math.floor(n).toLocaleString()
}

interface LabDef {
  absIdx: number
  dataKey: string
  name: string
  group: string
  max: number
  goals: Partial<Record<RoiGoal, number>> // impact weight per goal
  stepDesc: (lv: number) => [string, string]
  marginalGainPct: (lv: number) => number
  requireUw?: number
}

const LAB_DEFS: LabDef[] = [
  // Common / Core progression
  {
    absIdx: 36,
    dataKey: 'Lab Speed',
    name: '연구 속도',
    group: '핵심',
    max: 99,
    goals: { eecon: 1.15, ehp: 1.15, edamage: 1.15 },
    stepDesc: (lv) => [`×${(1 + lv * 0.02).toFixed(2)}`, `×${(1 + (lv + 1) * 0.02).toFixed(2)}`],
    marginalGainPct: (lv) => (0.02 / (1 + lv * 0.02)) * 100,
  },
  {
    absIdx: 83,
    dataKey: 'Standard Perks Bonus',
    name: '표준 특전 보너스',
    group: '특전',
    max: 25,
    goals: { eecon: 1.5, ehp: 1.6, edamage: 1.4 },
    stepDesc: (lv) => [`+${lv}%`, `+${lv + 1}%`],
    marginalGainPct: (lv) => (1 / (100 + lv)) * 220,
  },
  {
    absIdx: 88,
    dataKey: 'Improve Trade-off Perks',
    name: '트레이드오프 특전 강화',
    group: '특전',
    max: 10,
    goals: { eecon: 1.45, ehp: 1.35, edamage: 1.1 },
    stepDesc: (lv) => [`+${lv}%`, `+${lv + 1}%`],
    marginalGainPct: (lv) => (1 / (100 + lv)) * 180,
  },

  // eEcon Labs
  {
    absIdx: 22,
    dataKey: 'Coins / Kill Bonus',
    name: '코인/처치 보너스',
    group: '경제',
    max: 99,
    goals: { eecon: 1.2 },
    stepDesc: (lv) => [`×${(1 + lv * 0.02).toFixed(2)}`, `×${(1 + (lv + 1) * 0.02).toFixed(2)}`],
    marginalGainPct: (lv) => (0.02 / (1 + lv * 0.02)) * 100,
  },
  {
    absIdx: 60,
    dataKey: 'Golden Tower Bonus',
    name: '황금 타워 보너스',
    group: '궁극무기 경제',
    max: 25,
    goals: { eecon: 1.3 },
    stepDesc: (lv) => [`+${(lv * 0.15).toFixed(2)}x`, `+${((lv + 1) * 0.15).toFixed(2)}x`],
    marginalGainPct: (lv) => (0.15 / (10 + lv * 0.15)) * 100,
    requireUw: 5,
  },
  {
    absIdx: 61,
    dataKey: 'Golden Tower Duration',
    name: '황금 타워 지속 시간',
    group: '궁극무기 경제',
    max: 20,
    goals: { eecon: 1.4 },
    stepDesc: (lv) => [`+${lv}s`, `+${lv + 1}s`],
    marginalGainPct: (lv) => (1 / (20 + lv)) * 100,
    requireUw: 5,
  },
  {
    absIdx: 96,
    dataKey: 'Black Hole Coin Bonus',
    name: '블랙홀 코인 보너스',
    group: '궁극무기 경제',
    max: 20,
    goals: { eecon: 1.85 },
    stepDesc: (lv) => [`×${(1 + lv * 0.5).toFixed(1)}`, `×${(1 + (lv + 1) * 0.5).toFixed(1)}`],
    marginalGainPct: (lv) => (0.5 / (1 + lv * 0.5)) * 100,
    requireUw: 7,
  },
  {
    absIdx: 95,
    dataKey: 'Extra Black Hole',
    name: '추가 블랙홀',
    group: '궁극무기 경제',
    max: 1,
    goals: { eecon: 3.0, ehp: 1.2 },
    stepDesc: (lv) => [`${lv + 1}개`, `${lv + 2}개`],
    marginalGainPct: () => 55,
    requireUw: 7,
  },
  {
    absIdx: 66,
    dataKey: 'Death Wave Coin Bonus',
    name: '죽음의 파동 코인 보너스',
    group: '궁극무기 경제',
    max: 20,
    goals: { eecon: 1.45 },
    stepDesc: (lv) => [`×${(1.5 + lv * 0.05).toFixed(2)}`, `×${(1.5 + (lv + 1) * 0.05).toFixed(2)}`],
    marginalGainPct: (lv) => (0.05 / (1.5 + lv * 0.05)) * 100,
    requireUw: 2,
  },
  {
    absIdx: 190,
    dataKey: 'Death Wave Cells Bonus',
    name: '죽음의 파동 셀 보너스',
    group: '궁극무기 경제',
    max: 20,
    goals: { eecon: 1.45 },
    stepDesc: (lv) => [`×${(1 + lv * 0.1).toFixed(1)}`, `×${(1 + (lv + 1) * 0.1).toFixed(1)}`],
    marginalGainPct: (lv) => (0.1 / (1 + lv * 0.1)) * 100,
    requireUw: 2,
  },
  {
    absIdx: 97,
    dataKey: 'Spotlight Coin Bonus',
    name: '스포트라이트 코인 보너스',
    group: '궁극무기 경제',
    max: 20,
    goals: { eecon: 1.55 },
    stepDesc: (lv) => [`×${(1 + lv * 0.1).toFixed(1)}`, `×${(1 + (lv + 1) * 0.1).toFixed(1)}`],
    marginalGainPct: (lv) => (0.1 / (1 + lv * 0.1)) * 100,
    requireUw: 8,
  },
  {
    absIdx: 140,
    dataKey: 'Daily Mission Shards',
    name: '일일 미션 파편',
    group: '모듈 성장',
    max: 50,
    goals: { eecon: 1.15, ehp: 0.9, edamage: 0.9 },
    stepDesc: (lv) => [`+${lv}`, `+${lv + 1}`],
    marginalGainPct: (lv) => (1 / (15 + lv)) * 100,
  },
  {
    absIdx: 139,
    dataKey: 'Reroll Shards',
    name: '리롤 파편',
    group: '모듈 성장',
    max: 100,
    goals: { eecon: 1.0, ehp: 0.9, edamage: 0.9 },
    stepDesc: (lv) => [`+${lv}`, `+${lv + 1}`],
    marginalGainPct: (lv) => (1 / (20 + lv)) * 100,
  },

  // eHP Labs
  {
    absIdx: 10,
    dataKey: 'Health',
    name: '체력',
    group: '방어',
    max: 99,
    goals: { ehp: 1.25 },
    stepDesc: (lv) => [`×${(1 + lv * 0.03).toFixed(2)}`, `×${(1 + (lv + 1) * 0.03).toFixed(2)}`],
    marginalGainPct: (lv) => (0.03 / (1 + lv * 0.03)) * 100,
  },
  {
    absIdx: 11,
    dataKey: 'Health Regen',
    name: '체력 재생',
    group: '방어',
    max: 99,
    goals: { ehp: 1.3 },
    stepDesc: (lv) => [`×${(1 + lv * 0.03).toFixed(2)}`, `×${(1 + (lv + 1) * 0.03).toFixed(2)}`],
    marginalGainPct: (lv) => (0.03 / (1 + lv * 0.03)) * 100,
  },
  {
    absIdx: 13,
    dataKey: 'Defense %',
    name: '방어 %',
    group: '방어',
    max: 50,
    goals: { ehp: 1.9 },
    stepDesc: (lv) => [`+${(lv * 0.2).toFixed(1)}%`, `+${((lv + 1) * 0.2).toFixed(1)}%`],
    marginalGainPct: (lv) => {
      const effDef = Math.min(97.6, 85 + lv * 0.2)
      const before = 100 - effDef
      const after = Math.max(2, before - 0.2)
      return (before / after - 1) * 100
    },
  },
  {
    absIdx: 65,
    dataKey: 'Death Wave Health',
    name: '죽음의 파동 체력',
    group: '궁극무기 방어',
    max: 30,
    goals: { ehp: 1.65 },
    stepDesc: (lv) => [`×${(5 + lv * 0.25).toFixed(2)}`, `×${(5 + (lv + 1) * 0.25).toFixed(2)}`],
    marginalGainPct: (lv) => (0.25 / (5 + lv * 0.25)) * 100,
    requireUw: 2,
  },
  {
    absIdx: 126,
    dataKey: 'Wall Health',
    name: '장벽 체력',
    group: '장벽',
    max: 50,
    goals: { ehp: 1.35 },
    stepDesc: (lv) => [`+${lv * 2}%`, `+${(lv + 1) * 2}%`],
    marginalGainPct: (lv) => (2 / (100 + lv * 2)) * 100,
  },
  {
    absIdx: 128,
    dataKey: 'Wall Regen',
    name: '장벽 재생',
    group: '장벽',
    max: 30,
    goals: { ehp: 1.85 },
    stepDesc: (lv) => [`${lv * 10}%`, `${(lv + 1) * 10}%`],
    marginalGainPct: (lv) => (10 / Math.max(10, lv * 10)) * 100,
  },
  {
    absIdx: 144,
    dataKey: 'Wall Fortification',
    name: '장벽 요새화',
    group: '장벽',
    max: 60,
    goals: { ehp: 1.75 },
    stepDesc: (lv) => [`+${lv * 20}%`, `+${(lv + 1) * 20}%`],
    marginalGainPct: (lv) => (20 / (100 + lv * 20)) * 100,
  },
  {
    absIdx: 129,
    dataKey: 'Wall Thorns',
    name: '장벽 가시',
    group: '장벽',
    max: 20,
    goals: { ehp: 1.5 },
    stepDesc: (lv) => [`${lv}%`, `${lv + 1}%`],
    marginalGainPct: (lv) => (1 / Math.max(1, lv)) * 65,
  },
  {
    absIdx: 124,
    dataKey: 'Enemy Attack Level Skip',
    name: '적 공격력 레벨 건너뛰기',
    group: '유틸',
    max: 20,
    goals: { ehp: 1.55, eecon: 1.1 },
    stepDesc: (lv) => [`+${(lv * 0.1).toFixed(1)}%`, `+${((lv + 1) * 0.1).toFixed(1)}%`],
    marginalGainPct: (lv) => (0.1 / (30 + lv * 0.1)) * 450,
  },

  // eDamage Labs
  {
    absIdx: 1,
    dataKey: 'Attack Speed',
    name: '공격 속도',
    group: '공격',
    max: 99,
    goals: { edamage: 1.65, ehp: 0.9 },
    stepDesc: (lv) => [`×${(1 + lv * 0.02).toFixed(2)}`, `×${(1 + (lv + 1) * 0.02).toFixed(2)}`],
    marginalGainPct: (lv) => (0.02 / (1 + lv * 0.02)) * 100,
  },
  {
    absIdx: 0,
    dataKey: 'Damage',
    name: '대미지',
    group: '공격',
    max: 99,
    goals: { edamage: 1.35 },
    stepDesc: (lv) => [`×${(1 + lv * 0.02).toFixed(2)}`, `×${(1 + (lv + 1) * 0.02).toFixed(2)}`],
    marginalGainPct: (lv) => (0.02 / (1 + lv * 0.02)) * 100,
  },
  {
    absIdx: 2,
    dataKey: 'Critical Factor',
    name: '치명타 계수',
    group: '공격',
    max: 99,
    goals: { edamage: 1.45 },
    stepDesc: (lv) => [`×${(1 + lv * 0.03).toFixed(2)}`, `×${(1 + (lv + 1) * 0.03).toFixed(2)}`],
    marginalGainPct: (lv) => (0.03 / (1 + lv * 0.03)) * 100,
  },
  {
    absIdx: 5,
    dataKey: 'Super Crit Chance',
    name: '슈퍼 치명타 확률',
    group: '공격',
    max: 50,
    goals: { edamage: 1.15 },
    stepDesc: (lv) => [`+${(lv * 0.1).toFixed(1)}%`, `+${((lv + 1) * 0.1).toFixed(1)}%`],
    marginalGainPct: (lv) => (0.1 / (15 + lv * 0.1)) * 100,
  },
  {
    absIdx: 6,
    dataKey: 'Super Crit Mult',
    name: '슈퍼 치명타 승수',
    group: '공격',
    max: 50,
    goals: { edamage: 1.2 },
    stepDesc: (lv) => [`+${(lv * 0.02).toFixed(2)}x`, `+${((lv + 1) * 0.02).toFixed(2)}x`],
    marginalGainPct: (lv) => (0.02 / (1 + lv * 0.02)) * 100,
  },
  {
    absIdx: 63,
    dataKey: 'Shock Chance',
    name: '충격 확률 (CL)',
    group: '궁극무기 공격',
    max: 30,
    goals: { edamage: 1.6 },
    stepDesc: (lv) => [`+${(lv * 0.5).toFixed(1)}%`, `+${((lv + 1) * 0.5).toFixed(1)}%`],
    marginalGainPct: (lv) => (0.5 / (10 + lv * 0.5)) * 100,
    requireUw: 0,
  },
  {
    absIdx: 64,
    dataKey: 'Shock Multiplier',
    name: '충격 배수 (CL)',
    group: '궁극무기 공격',
    max: 14,
    goals: { edamage: 1.7 },
    stepDesc: (lv) => [`×${(1 + lv * 0.09).toFixed(2)}`, `×${(1 + (lv + 1) * 0.09).toFixed(2)}`],
    marginalGainPct: (lv) => (0.09 / (1 + lv * 0.09)) * 100,
    requireUw: 0,
  },
  {
    absIdx: 125,
    dataKey: 'Enemy Health Level Skip',
    name: '적 체력 레벨 건너뛰기',
    group: '유틸',
    max: 20,
    goals: { edamage: 1.55 },
    stepDesc: (lv) => [`+${(lv * 0.1).toFixed(1)}%`, `+${((lv + 1) * 0.1).toFixed(1)}%`],
    marginalGainPct: (lv) => (0.1 / (30 + lv * 0.1)) * 450,
  },
]

function assignTiers(list: UpgradeRecommendation[]): UpgradeRecommendation[] {
  const sorted = [...list].sort((a, b) => b.score - a.score)
  const top = sorted[0]?.score || 1
  return sorted.map((item, idx) => ({
    ...item,
    tier: idx < 3 || item.score >= top * 0.68 ? 'S' : item.score >= top * 0.35 ? 'A' : 'B',
  }))
}

export function computeLabRecommendations(
  progress: SaveProgressData,
  goal: RoiGoal,
  cellBoost = 1,
): UpgradeRecommendation[] {
  const labSpeedLv = progress.researchLevels[36] ?? 0
  const discountLv = progress.researchLevels[35] ?? 0
  const speedMult = getExactLabSpeedMult(labSpeedLv) * Math.max(1, cellBoost)
  const coinDiscount = getExactLabCoinDiscountRatio(discountLv)
  const out: UpgradeRecommendation[] = []

  for (const lab of LAB_DEFS) {
    const weight = lab.goals[goal]
    if (!weight) continue
    if (lab.requireUw !== undefined && !progress.uwUnlocked[lab.requireUw]) continue

    const tableMax = LAB_TABLES[lab.dataKey]?.maxLevel ?? lab.max
    const maxLv = Math.max(lab.max, tableMax)
    const curLv = Math.max(0, Math.floor(progress.researchLevels[lab.absIdx] ?? 0))
    if (curLv >= maxLv) continue

    const nextRow = getLabRow(lab.dataKey, curLv + 1)
    const rawSec = nextRow ? nextRow[1] : 86400
    const actualSec = rawSec / speedMult
    const actualDays = actualSec / 86400
    const rawCoins = nextRow ? nextRow[2] : 0
    const discountedCoins = rawCoins > 0 ? Math.round(rawCoins * (1 - coinDiscount)) : 0

    const gainPct = lab.marginalGainPct(curLv)
    // Exact real duration ROI: marginal % gain per actual lab-day
    const score = (gainPct * weight) / Math.max(0.015, Math.pow(actualDays, 0.72))
    const [curTxt, nextTxt] = lab.stepDesc(curLv)
    const timeStr = formatDurationSeconds(actualSec)
    const coinStr = discountedCoins > 0 ? ` · ${formatCompactNumber(discountedCoins)} 코인` : ''

    out.push({
      id: `lab_${lab.absIdx}`,
      category: 'lab',
      name: lab.name,
      subLabel: lab.group,
      currentLevel: curLv,
      maxLevel: maxLv,
      currentValueText: curTxt,
      nextValueText: nextTxt,
      costText: `${timeStr}${coinStr}`,
      affordable:
        discountedCoins > 0 && progress.coins !== null ? progress.coins >= discountedCoins : undefined,
      gainPct,
      score,
      tier: 'B',
    })
  }

  return assignTiers(out)
}

// Goal weights per (uwId, statIdx)
const UW_GOAL_WEIGHTS: Record<string, Partial<Record<RoiGoal, number>>> = {
  // CL (0): Damage, Qty, Chance
  '0_0': { edamage: 1.55 },
  '0_1': { edamage: 1.7 },
  '0_2': { edamage: 1.6 },
  // SM (1): Damage, Qty, CD
  '1_0': { edamage: 1.1 },
  '1_1': { edamage: 1.2 },
  '1_2': { edamage: 1.25 },
  // DW (2): Damage, Qty, CD
  '2_0': { ehp: 0.9, edamage: 0.7 },
  '2_1': { eecon: 1.55, ehp: 1.35 },
  '2_2': { eecon: 1.65, ehp: 1.3 },
  // CF (3): Duration, Slow, CD
  '3_0': { ehp: 1.35, edamage: 1.35 },
  '3_1': { ehp: 1.45, edamage: 1.5 },
  '3_2': { ehp: 1.35, edamage: 1.35 },
  // GT (5): Bonus, Duration, CD
  '5_0': { eecon: 1.75 },
  '5_1': { eecon: 1.65 },
  '5_2': { eecon: 1.85 },
  // BH (7): Size, Duration, CD
  '7_0': { eecon: 1.5, ehp: 1.0 },
  '7_1': { eecon: 1.65, ehp: 1.2 },
  '7_2': { eecon: 1.7, ehp: 1.25 },
  // SL (8): Bonus, Angle, Qty
  '8_0': { edamage: 1.6 },
  '8_1': { eecon: 1.55, edamage: 1.55 },
  '8_2': { eecon: 1.8, edamage: 1.8 },
}

export function computeUwRecommendations(
  progress: SaveProgressData,
  goal: RoiGoal,
): UpgradeRecommendation[] {
  const out: UpgradeRecommendation[] = []

  // Detect GT / BH / DW cooldown sync to display helpful warning
  const gtCd =
    progress.uwUnlocked[5]
      ? parseNumericVal(UW_TABLES[5]!.tables[2][progress.uwLevels[17] ?? 0]?.val ?? '300s')
      : null
  const bhCd =
    progress.uwUnlocked[7]
      ? parseNumericVal(UW_TABLES[7]!.tables[2][progress.uwLevels[23] ?? 0]?.val ?? '200s')
      : null
  const dwCd =
    progress.uwUnlocked[2]
      ? parseNumericVal(UW_TABLES[2]!.tables[2][progress.uwLevels[8] ?? 0]?.val ?? '300s')
      : null

  const gtBhSynced = gtCd !== null && bhCd !== null && gtCd === bhCd
  const gtDwSynced = gtCd !== null && dwCd !== null && gtCd === dwCd

  for (const uw of UW_TABLES) {
    if (!progress.uwUnlocked[uw.id]) continue

    for (let statIdx = 0; statIdx < 3; statIdx++) {
      const weight = UW_GOAL_WEIGHTS[`${uw.id}_${statIdx}`]?.[goal]
      if (!weight) continue

      const table = uw.tables[statIdx]!
      const maxLv = table.length - 1
      const curLv = Math.max(0, Math.min(maxLv, Math.floor(progress.uwLevels[uw.id * 3 + statIdx] ?? 0)))
      if (curLv >= maxLv) continue

      const curRow = table[curLv]!
      const nextRow = table[curLv + 1]!
      const stoneCost = nextRow.cost
      if (stoneCost <= 0) continue

      const curVal = parseNumericVal(curRow.val)
      const nextVal = parseNumericVal(nextRow.val)
      const isCooldown = uw.stats[statIdx] === '쿨다운'

      let gainPct = 0
      if (isCooldown && nextVal > 0 && curVal > 0) {
        gainPct = ((curVal / nextVal) - 1) * 100
      } else if (curVal > 0) {
        gainPct = ((nextVal - curVal) / curVal) * 100
      } else {
        gainPct = 10
      }

      const score = (gainPct * weight * 100) / Math.max(5, stoneCost)

      let note: string | undefined
      if (isCooldown && uw.id === 5 && gtBhSynced) {
        note = `현재 GT·BH ${gtCd}s 싱크 중 — 동시 업그레이드 권장`
      } else if (isCooldown && uw.id === 7 && gtBhSynced) {
        note = `현재 GT·BH ${bhCd}s 싱크 중 — 단독 낮추면 싱크 해제 주의`
      } else if (isCooldown && uw.id === 2 && gtDwSynced) {
        note = `현재 GT·DW ${dwCd}s 싱크 중`
      } else if (uw.id === 7 && statIdx === 1 && gtCd !== null && progress.uwUnlocked[5]) {
        const gtDur = parseNumericVal(UW_TABLES[5]!.tables[1][progress.uwLevels[16] ?? 0]?.val ?? '15s')
        if (nextVal + 12 > gtDur) {
          note = `특전(+12s) 포함 시 GT 지속시간(${gtDur}s) 초과`
        }
      }

      out.push({
        id: `uw_${uw.id}_${statIdx}`,
        category: 'uw',
        name: `${uw.name} ${uw.stats[statIdx]}`,
        subLabel: uw.short,
        currentLevel: curLv,
        maxLevel: maxLv,
        currentValueText: curRow.val,
        nextValueText: nextRow.val,
        costText: `${stoneCost.toLocaleString()} 스톤`,
        affordable: progress.stones !== null && progress.stones >= stoneCost,
        gainPct,
        score,
        tier: 'B',
        note,
      })
    }
  }

  return assignTiers(out)
}

interface EnhDef {
  id: string
  tab: 'attack' | 'defense' | 'utility'
  idx: number
  name: string
  group: string
  goals: Partial<Record<RoiGoal, number>>
  stepPct: number // per level % gain (e.g. 1% per enhancement level)
}

const ENH_DEFS: EnhDef[] = [
  { id: 'enh_atk_0', tab: 'attack', idx: 0, name: '공격 강화 · 대미지+', group: '공격 강화', goals: { edamage: 1.5 }, stepPct: 1 },
  { id: 'enh_atk_1', tab: 'attack', idx: 1, name: '공격 강화 · 치명타 계수+', group: '공격 강화', goals: { edamage: 1.45 }, stepPct: 1 },
  { id: 'enh_atk_2', tab: 'attack', idx: 2, name: '공격 강화 · 슈퍼 치명타+', group: '공격 강화', goals: { edamage: 1.35 }, stepPct: 1 },
  { id: 'enh_def_0', tab: 'defense', idx: 0, name: '방어 강화 · 체력+', group: '방어 강화', goals: { ehp: 1.55 }, stepPct: 1 },
  { id: 'enh_def_1', tab: 'defense', idx: 1, name: '방어 강화 · 체력 재생+', group: '방어 강화', goals: { ehp: 1.5 }, stepPct: 1 },
  { id: 'enh_def_2', tab: 'defense', idx: 2, name: '방어 강화 · 장벽 체력+', group: '방어 강화', goals: { ehp: 1.4 }, stepPct: 1 },
  { id: 'enh_util_0', tab: 'utility', idx: 0, name: '유틸 강화 · 캐시 보너스+', group: '유틸 강화', goals: { eecon: 0.7 }, stepPct: 1 },
  { id: 'enh_util_1', tab: 'utility', idx: 1, name: '유틸 강화 · 코인 보너스+', group: '유틸 강화', goals: { eecon: 1.8 }, stepPct: 1 },
  { id: 'enh_util_2', tab: 'utility', idx: 2, name: '유틸 강화 · 셀 보너스+', group: '유틸 강화', goals: { eecon: 1.6 }, stepPct: 1 },
]

export function computeWorkshopRecommendations(
  progress: SaveProgressData,
  goal: RoiGoal,
): UpgradeRecommendation[] {
  const out: UpgradeRecommendation[] = []

  // Core Workshop levels
  const wsItems: Array<{
    id: string
    name: string
    group: string
    cur: number
    max: number
    weight: number
    note?: string
  }> = []

  const dmgLv = progress.workshopAttack[0] ?? 0
  const hpLv = progress.workshopDefense[0] ?? 0
  const regenLv = progress.workshopDefense[1] ?? 0
  const ealsLv = progress.workshopUtility[8] ?? 0
  const ehlsLv = progress.workshopUtility[9] ?? 0

  if (goal === 'edamage' && dmgLv < 6000) {
    wsItems.push({ id: 'ws_dmg', name: '워크샵 · 대미지', group: '공격 워크샵', cur: dmgLv, max: 6000, weight: 1.3, note: '인런 골드박스 조기 달성용' })
  }
  if (goal === 'ehp' && hpLv < 6000) {
    wsItems.push({ id: 'ws_hp', name: '워크샵 · 체력', group: '방어 워크샵', cur: hpLv, max: 6000, weight: 1.4, note: '인런 골드박스 조기 달성용' })
  }
  if (goal === 'ehp' && regenLv < 6000) {
    wsItems.push({ id: 'ws_regen', name: '워크샵 · 체력 재생', group: '방어 워크샵', cur: regenLv, max: 6000, weight: 1.35, note: '장벽/웜홀 빌드 핵심 스탯' })
  }
  if ((goal === 'ehp' || goal === 'eecon') && ealsLv < 699) {
    wsItems.push({ id: 'ws_eals', name: '워크샵 · 적 공격력 레벨 스킵 (EALS)', group: '유틸 워크샵', cur: ealsLv, max: 699, weight: 1.7, note: '웨이브 연장 효율 최상' })
  }
  if (goal === 'edamage' && ehlsLv < 699) {
    wsItems.push({ id: 'ws_ehls', name: '워크샵 · 적 체력 레벨 스킵 (EHLS)', group: '유틸 워크샵', cur: ehlsLv, max: 699, weight: 1.7, note: 'GC/대미지 빌드 웨이브 연장 핵심' })
  }

  for (const w of wsItems) {
    const remainingRatio = (w.max - w.cur) / w.max
    const gainPct = Math.max(0.2, remainingRatio * 4)
    const score = gainPct * w.weight * (1 + (1 - w.cur / w.max))
    out.push({
      id: w.id,
      category: 'workshop',
      name: w.name,
      subLabel: w.group,
      currentLevel: w.cur,
      maxLevel: w.max,
      currentValueText: `Lv.${w.cur.toLocaleString()}`,
      nextValueText: `목표 Lv.${Math.min(w.max, w.cur + 100).toLocaleString()}`,
      costText: '코인 투자',
      gainPct,
      score,
      tier: 'B',
      note: w.note,
    })
  }

  // Workshop Enhancements
  for (const enh of ENH_DEFS) {
    const weight = enh.goals[goal]
    if (!weight) continue
    const arr =
      enh.tab === 'attack'
        ? progress.enhAttack
        : enh.tab === 'defense'
          ? progress.enhDefense
          : progress.enhUtility
    const curLv = Math.max(0, Math.floor(arr[enh.idx] ?? 0))
    const curMult = 1 + curLv * (enh.stepPct / 100)
    const nextMult = 1 + (curLv + 1) * (enh.stepPct / 100)
    const gainPct = ((nextMult / curMult) - 1) * 100
    // Enhancement cost scales steeply with level
    const relativeCost = Math.pow(1.18, curLv)
    const score = (gainPct * weight * 12) / relativeCost

    out.push({
      id: enh.id,
      category: 'workshop',
      name: enh.name,
      subLabel: enh.group,
      currentLevel: curLv,
      maxLevel: 300,
      currentValueText: `×${curMult.toFixed(2)}`,
      nextValueText: `×${nextMult.toFixed(2)}`,
      costText: curLv === 0 ? '해금/초기 투자' : `강화 Lv.${curLv}→${curLv + 1}`,
      gainPct,
      score,
      tier: 'B',
    })
  }

  return assignTiers(out)
}
