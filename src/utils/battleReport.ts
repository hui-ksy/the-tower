import type { BattleHistoryEntry, TournamentRecordEntry } from '@/types/module'

export const BATTLE_HISTORY_STORAGE_KEY = 'the_tower_battle_history_v1'
export const TOURNAMENT_RECORDS_STORAGE_KEY = 'the_tower_tournament_records_v1'
const MAX_STORED_BATTLE_RUNS = 1500
const MAX_STORED_TOURNAMENT_RECORDS = 500

export interface TournamentLeagueInfo {
  id: number
  name: string
  shortName: string
  badgeClass: string
  barColor: string
}

export const TOURNAMENT_LEAGUES: readonly TournamentLeagueInfo[] = [
  { id: 0, name: '브론즈', shortName: '브론즈', badgeClass: 'league-bronze', barColor: '#cd7f32' },
  { id: 1, name: '실버', shortName: '실버', badgeClass: 'league-silver', barColor: '#94a3b8' },
  { id: 2, name: '골드', shortName: '골드', badgeClass: 'league-gold', barColor: '#fbbf24' },
  { id: 3, name: '플래티넘', shortName: '플래', badgeClass: 'league-platinum', barColor: '#38bdf8' },
  { id: 4, name: '챔피언', shortName: '챔피언', badgeClass: 'league-champion', barColor: '#a855f7' },
  { id: 5, name: '레전드', shortName: '레전드', badgeClass: 'league-legend', barColor: '#fb7185' },
  { id: 6, name: '신화', shortName: '신화', badgeClass: 'league-mythic', barColor: '#34d399' },
] as const

export function getTournamentLeague(leagueId: number): TournamentLeagueInfo {
  const clamped = Math.max(0, Math.min(TOURNAMENT_LEAGUES.length - 1, Math.floor(leagueId || 0)))
  return TOURNAMENT_LEAGUES[clamped] ?? TOURNAMENT_LEAGUES[0]!
}

export interface TournamentRankRewardRow {
  label: string
  minRank: number
  maxRank: number
  gems: number
  stones: number
  keys: number
}

export interface TournamentLeagueRewardTable {
  leagueId: number
  leagueName: string
  hasKeys: boolean
  demoteFromRank: number | null
  ranks: readonly TournamentRankRewardRow[]
}

export interface TournamentRewardResult {
  gems: number
  stones: number
  keys: number
  hasKeys: boolean
}

export type TournamentOutcome = 'promote' | 'stay' | 'demote' | 'none'

type RawRewardTuple = readonly [string, number, number, number?]

function parseRewardRows(raw: readonly RawRewardTuple[]): TournamentRankRewardRow[] {
  return raw.map(([label, gems, stones, keys]) => {
    const parts = label.split('-').map((v) => Number(v))
    const minRank = parts[0] || 1
    const maxRank = parts.length > 1 ? parts[1] || minRank : minRank
    return { label, minRank, maxRank, gems, stones, keys: keys ?? 0 }
  })
}

const V28_RAW_REWARDS: ReadonlyArray<{
  leagueId: number
  leagueName: string
  hasKeys: boolean
  demoteFromRank: number | null
  ranks: readonly RawRewardTuple[]
}> = [
  {
    leagueId: 0,
    leagueName: '브론즈',
    hasKeys: false,
    demoteFromRank: null,
    ranks: [
      ['1', 100, 20], ['2', 80, 18], ['3-4', 65, 16], ['5-6', 50, 12], ['7-8', 45, 10],
      ['9-10', 40, 9], ['11-12', 30, 8], ['13-15', 20, 7], ['16-22', 15, 6], ['23-30', 10, 5],
    ],
  },
  {
    leagueId: 1,
    leagueName: '실버',
    hasKeys: false,
    demoteFromRank: 23,
    ranks: [
      ['1', 200, 40], ['2', 150, 35], ['3-4', 100, 30], ['5-6', 75, 20], ['7-8', 65, 19],
      ['9-10', 60, 18], ['11-12', 55, 17], ['13-15', 50, 16], ['16-22', 45, 14], ['23-30', 40, 12],
    ],
  },
  {
    leagueId: 2,
    leagueName: '골드',
    hasKeys: false,
    demoteFromRank: 23,
    ranks: [
      ['1', 300, 80], ['2', 250, 70], ['3-4', 200, 60], ['5-6', 150, 40], ['7-8', 125, 30],
      ['9-10', 100, 28], ['11-12', 90, 26], ['13-15', 80, 24], ['16-22', 70, 22], ['23-30', 50, 20],
    ],
  },
  {
    leagueId: 3,
    leagueName: '플래티넘',
    hasKeys: false,
    demoteFromRank: 25,
    ranks: [
      ['1', 400, 160], ['2', 350, 140], ['3-4', 300, 120], ['5-6', 250, 70], ['7-8', 225, 65],
      ['9-10', 200, 60], ['11-12', 175, 56], ['13-15', 150, 53], ['16-24', 125, 50], ['25-30', 100, 20],
    ],
  },
  {
    leagueId: 4,
    leagueName: '챔피언',
    hasKeys: false,
    demoteFromRank: 25,
    ranks: [
      ['1', 600, 320], ['2', 500, 300], ['3-4', 400, 280], ['5-6', 350, 200], ['7-8', 325, 175],
      ['9-10', 300, 150], ['11-12', 275, 125], ['13-15', 250, 100], ['16-24', 200, 90], ['25-30', 150, 20],
    ],
  },
  {
    leagueId: 5,
    leagueName: '레전드',
    hasKeys: true,
    demoteFromRank: 25,
    ranks: [
      ['1', 800, 425, 25], ['2', 700, 400, 20], ['3-4', 600, 375, 15], ['5-6', 500, 350, 10], ['7-8', 475, 325, 8],
      ['9-10', 450, 300, 6], ['11-12', 425, 275, 4], ['13-15', 400, 250, 2], ['16-24', 375, 225, 0], ['25-30', 200, 120, 0],
    ],
  },
]

const V29_RAW_REWARDS: ReadonlyArray<{
  leagueId: number
  leagueName: string
  hasKeys: boolean
  demoteFromRank: number | null
  ranks: readonly RawRewardTuple[]
}> = [
  V28_RAW_REWARDS[0]!,
  V28_RAW_REWARDS[1]!,
  V28_RAW_REWARDS[2]!,
  {
    leagueId: 3,
    leagueName: '플래티넘',
    hasKeys: false,
    demoteFromRank: 25,
    ranks: [
      ['1', 425, 180], ['2', 400, 160], ['3-4', 375, 140], ['5-6', 275, 80], ['7-8', 260, 70],
      ['9-10', 245, 60], ['11-12', 230, 56], ['13-15', 215, 53], ['16-24', 200, 50], ['25-30', 100, 20],
    ],
  },
  {
    leagueId: 4,
    leagueName: '챔피언',
    hasKeys: false,
    demoteFromRank: 25,
    ranks: [
      ['1', 550, 300], ['2', 525, 280], ['3-4', 500, 260], ['5-6', 375, 180], ['7-8', 360, 170],
      ['9-10', 345, 160], ['11-12', 330, 150], ['13-15', 315, 125], ['16-24', 300, 100], ['25-30', 175, 20],
    ],
  },
  {
    leagueId: 5,
    leagueName: '레전드',
    hasKeys: true,
    demoteFromRank: 25,
    ranks: [
      ['1', 675, 375, 25], ['2', 650, 350, 20], ['3-4', 625, 325, 15], ['5-6', 475, 275, 10], ['7-8', 460, 260, 8],
      ['9-10', 445, 245, 6], ['11-12', 430, 230, 4], ['13-15', 415, 215, 2], ['16-24', 400, 200, 1], ['25-30', 250, 100, 0],
    ],
  },
  {
    leagueId: 6,
    leagueName: '신화',
    hasKeys: true,
    demoteFromRank: 25,
    ranks: [
      ['1', 900, 475, 50], ['2', 800, 450, 45], ['3-4', 700, 425, 40], ['5-6', 650, 400, 37], ['7-8', 600, 385, 34],
      ['9-10', 575, 370, 31], ['11-12', 550, 355, 28], ['13-15', 525, 340, 25], ['16-24', 500, 325, 20], ['25-30', 335, 225, 8],
    ],
  },
]

const TOURNAMENT_REWARD_V29_FROM = '2026-08-27'

export const TOURNAMENT_REWARD_TABLES_V28: readonly TournamentLeagueRewardTable[] = V28_RAW_REWARDS.map(
  (t) => ({ ...t, ranks: parseRewardRows(t.ranks) }),
)

export const TOURNAMENT_REWARD_TABLES_CURRENT: readonly TournamentLeagueRewardTable[] =
  V29_RAW_REWARDS.map((t) => ({ ...t, ranks: parseRewardRows(t.ranks) }))

export function getTournamentReward(
  leagueId: number,
  rank: number | null,
  dateIso?: string | null,
): TournamentRewardResult | null {
  if (rank === null || !Number.isFinite(rank) || rank <= 0) return null
  const r = Math.floor(rank)
  const isoDay = String(dateIso ?? '').slice(0, 10)
  const tables =
    isoDay && isoDay < TOURNAMENT_REWARD_V29_FROM
      ? TOURNAMENT_REWARD_TABLES_V28
      : TOURNAMENT_REWARD_TABLES_CURRENT
  const lg = tables[Math.floor(leagueId || 0)]
  if (!lg) return null
  const row = lg.ranks.find((x) => r >= x.minRank && r <= x.maxRank)
  if (!row) return null
  return {
    gems: row.gems,
    stones: row.stones,
    keys: row.keys,
    hasKeys: lg.hasKeys,
  }
}

export function getTournamentOutcome(leagueId: number, rank: number | null): TournamentOutcome {
  if (rank === null || !Number.isFinite(rank) || rank <= 0) return 'none'
  const r = Math.floor(rank)
  const lg = TOURNAMENT_REWARD_TABLES_CURRENT[Math.floor(leagueId || 0)]
  if (!lg) return 'none'
  if (r <= 4 && lg.leagueId < 6) return 'promote'
  if (lg.demoteFromRank !== null && r >= lg.demoteFromRank) return 'demote'
  return 'stay'
}

export interface NextTournamentSchedule {
  isLive: boolean
  label: string
  remainingText: string
}

export function getNextTournamentSchedule(nowMs = Date.now()): NextTournamentSchedule {
  const now = new Date(nowMs)
  const dayStartUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const utcDay = now.getUTCDay() // 0=Sun, 3=Wed, 6=Sat

  const formatRem = (ms: number) => {
    const totalMin = Math.max(0, Math.floor(ms / 60000))
    const d = Math.floor(totalMin / 1440)
    const h = Math.floor((totalMin % 1440) / 60)
    const m = totalMin % 60
    if (d > 0) return `${d}일 ${h}시간 ${m}분`
    if (h > 0) return `${h}시간 ${m}분`
    return `${m}분`
  }

  if (utcDay === 3 || utcDay === 6) {
    const endMs = dayStartUtc + 86400000
    const rem = endMs - nowMs
    return {
      isLive: true,
      label: utcDay === 3 ? '수요일 토너먼트 진행 중' : '토요일 토너먼트 진행 중',
      remainingText: `마감까지 ${formatRem(rem)} (내일 09:00 KST)`,
    }
  }

  const daysUntilWed = (3 - utcDay + 7) % 7 || 7
  const daysUntilSat = (6 - utcDay + 7) % 7 || 7
  const nextDays = Math.min(daysUntilWed, daysUntilSat)
  const nextIsWed = daysUntilWed <= daysUntilSat
  const nextStartMs = dayStartUtc + nextDays * 86400000
  const rem = nextStartMs - nowMs

  return {
    isLive: false,
    label: nextIsWed ? '다음 토너먼트 (수요일 09:00 KST)' : '다음 토너먼트 (토요일 09:00 KST)',
    remainingText: `시작까지 ${formatRem(rem)}`,
  }
}

const COMPACT_SUFFIXES: ReadonlyArray<{ value: number; symbol: string }> = [
  { value: 1e33, symbol: 'D' },
  { value: 1e30, symbol: 'N' },
  { value: 1e27, symbol: 'O' },
  { value: 1e24, symbol: 'S' },
  { value: 1e21, symbol: 's' },
  { value: 1e18, symbol: 'Q' },
  { value: 1e15, symbol: 'q' },
  { value: 1e12, symbol: 'T' },
  { value: 1e9, symbol: 'B' },
  { value: 1e6, symbol: 'M' },
  { value: 1e3, symbol: 'K' },
]

export function getDissonanceTypeLabel(type?: number): string {
  if (type === 1) return '불협화(공격)'
  if (type === 2) return '불협화(방어)'
  if (type === 3) return '불협화(유틸)'
  if (type === 4) return '불협화(궁무)'
  return '일반'
}

export function getDissonanceTypeColor(type?: number): string {
  if (type === 1) return '#64b5f6'
  if (type === 2) return '#ef5350'
  if (type === 3) return '#ffd54f'
  if (type === 4) return '#66bb6a'
  return '#94a3b8'
}

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return '-'
  if (n === 0) return '0'

  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)

  if (abs < 1000) {
    const rounded = Number.isInteger(abs) ? abs.toString() : abs.toFixed(1).replace(/\.0$/, '')
    return `${sign}${rounded}`
  }

  if (abs >= 1e36) {
    return `${sign}${abs.toExponential(2)}`
  }

  for (const { value, symbol } of COMPACT_SUFFIXES) {
    if (abs >= value) {
      const scaled = abs / value
      const decimals = scaled >= 100 ? 1 : 2
      const formatted = scaled.toFixed(decimals).replace(/\.?0+$/, '')
      return `${sign}${formatted}${symbol}`
    }
  }

  return `${sign}${Math.round(abs).toLocaleString()}`
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '-'
  const totalSec = Math.floor(sec)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d ${minutes}m`
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`
  }
  return `${seconds}s`
}

export function formatDateTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '-'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '-'
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${mm}/${dd} ${hh}:${min}`
}

export function getBattleStorageBytes(): number {
  try {
    if (typeof localStorage === 'undefined') return 0
    const b = localStorage.getItem(BATTLE_HISTORY_STORAGE_KEY) ?? ''
    const t = localStorage.getItem(TOURNAMENT_RECORDS_STORAGE_KEY) ?? ''
    return new Blob([b, t]).size
  } catch {
    return 0
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function readStorage<T>(key: string): T[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeStorage<T>(key: string, data: T[]): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Ignore quota or storage access errors
  }
}

function battleDedupKey(entry: Pick<BattleHistoryEntry, 'tier' | 'wave' | 'dateMs'>): string {
  const minuteBucket = entry.dateMs > 0 ? Math.round(entry.dateMs / 60000) : 0
  return `${entry.tier}|${entry.wave}|${minuteBucket}`
}

function sortBattleHistory(entries: BattleHistoryEntry[]): BattleHistoryEntry[] {
  return [...entries].sort((a, b) => {
    if (b.dateMs !== a.dateMs) return b.dateMs - a.dateMs
    if (b.wave !== a.wave) return b.wave - a.wave
    return b.id.localeCompare(a.id)
  })
}

export function mergeBattleHistory(saveEntries: BattleHistoryEntry[]): BattleHistoryEntry[] {
  const persisted = readStorage<BattleHistoryEntry>(BATTLE_HISTORY_STORAGE_KEY)
  const merged: BattleHistoryEntry[] = persisted.map((e) => ({ ...e }))
  const byId = new Map<string, number>()
  const byKey = new Map<string, number>()

  merged.forEach((entry, idx) => {
    byId.set(entry.id, idx)
    byKey.set(battleDedupKey(entry), idx)
  })

  for (const incoming of saveEntries) {
    const key = battleDedupKey(incoming)
    const existingIdx = byId.get(incoming.id) ?? byKey.get(key)
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx]!
      const preservedNote = existing.note ?? incoming.note
      const preservedRawStats = incoming.rawStats ?? existing.rawStats
      merged[existingIdx] = {
        ...existing,
        ...incoming,
        id: existing.source === 'save' ? existing.id : incoming.id,
        note: preservedNote,
        rawStats: preservedRawStats,
      }
      byId.set(merged[existingIdx]!.id, existingIdx)
      byKey.set(battleDedupKey(merged[existingIdx]!), existingIdx)
    } else {
      const nextIdx = merged.length
      merged.push({ ...incoming })
      byId.set(incoming.id, nextIdx)
      byKey.set(key, nextIdx)
    }
  }

  const sorted = sortBattleHistory(merged).slice(0, MAX_STORED_BATTLE_RUNS)
  const MAX_STORED_RAW_STATS_RUNS = 50
  const forStorage = sorted.map((entry, idx) =>
    idx < MAX_STORED_RAW_STATS_RUNS || !entry.rawStats ? entry : { ...entry, rawStats: undefined },
  )
  writeStorage(BATTLE_HISTORY_STORAGE_KEY, forStorage)
  return sorted
}

export function saveBattleNote(id: string, note: string): BattleHistoryEntry[] {
  const entries = readStorage<BattleHistoryEntry>(BATTLE_HISTORY_STORAGE_KEY)
  const trimmed = note.trim()
  const updated = entries.map((e) =>
    e.id === id ? { ...e, note: trimmed ? trimmed : undefined } : e,
  )
  const sorted = sortBattleHistory(updated)
  writeStorage(BATTLE_HISTORY_STORAGE_KEY, sorted)
  return sorted
}

export function addPastedBattleEntry(entry: BattleHistoryEntry): BattleHistoryEntry[] {
  const entries = readStorage<BattleHistoryEntry>(BATTLE_HISTORY_STORAGE_KEY)
  const key = battleDedupKey(entry)
  const existingIdx = entries.findIndex((e) => e.id === entry.id || battleDedupKey(e) === key)

  if (existingIdx >= 0) {
    const existing = entries[existingIdx]!
    entries[existingIdx] = {
      ...existing,
      ...entry,
      note: entry.note ?? existing.note,
    }
  } else {
    entries.push({ ...entry })
  }

  const sorted = sortBattleHistory(entries)
  writeStorage(BATTLE_HISTORY_STORAGE_KEY, sorted)
  return sorted
}

export function deleteBattleEntry(id: string): BattleHistoryEntry[] {
  const entries = readStorage<BattleHistoryEntry>(BATTLE_HISTORY_STORAGE_KEY)
  const filtered = entries.filter((e) => e.id !== id)
  const sorted = sortBattleHistory(filtered)
  writeStorage(BATTLE_HISTORY_STORAGE_KEY, sorted)
  return sorted
}

function sortTournamentRecords(records: TournamentRecordEntry[]): TournamentRecordEntry[] {
  return [...records].sort((a, b) => {
    if (b.tournamentNumber !== a.tournamentNumber) return b.tournamentNumber - a.tournamentNumber
    if (b.dateMs !== a.dateMs) return b.dateMs - a.dateMs
    return b.id.localeCompare(a.id)
  })
}

export function mergeTournamentRecords(
  saveRecords: TournamentRecordEntry[],
): TournamentRecordEntry[] {
  const persisted = readStorage<TournamentRecordEntry>(TOURNAMENT_RECORDS_STORAGE_KEY)
  const merged: TournamentRecordEntry[] = persisted.map((r) => ({ ...r }))
  const byId = new Map<string, number>()
  const byNum = new Map<number, number>()

  merged.forEach((rec, idx) => {
    byId.set(rec.id, idx)
    if (rec.tournamentNumber > 0) byNum.set(rec.tournamentNumber, idx)
  })

  for (const incoming of saveRecords) {
    const existingIdx =
      (incoming.tournamentNumber > 0 ? byNum.get(incoming.tournamentNumber) : undefined) ??
      byId.get(incoming.id)

    if (existingIdx !== undefined) {
      const existing = merged[existingIdx]!
      merged[existingIdx] = {
        ...existing,
        ...incoming,
        id: existing.id,
        rank: incoming.rank ?? existing.rank,
        note: existing.note ?? incoming.note,
      }
      byId.set(merged[existingIdx]!.id, existingIdx)
      if (merged[existingIdx]!.tournamentNumber > 0) {
        byNum.set(merged[existingIdx]!.tournamentNumber, existingIdx)
      }
    } else {
      const nextIdx = merged.length
      merged.push({ ...incoming })
      byId.set(incoming.id, nextIdx)
      if (incoming.tournamentNumber > 0) byNum.set(incoming.tournamentNumber, nextIdx)
    }
  }

  const sorted = sortTournamentRecords(merged).slice(0, MAX_STORED_TOURNAMENT_RECORDS)
  writeStorage(TOURNAMENT_RECORDS_STORAGE_KEY, sorted)
  return sorted
}

export function saveTournamentNote(id: string, note: string): TournamentRecordEntry[] {
  const records = readStorage<TournamentRecordEntry>(TOURNAMENT_RECORDS_STORAGE_KEY)
  const trimmed = note.trim()
  const updated = records.map((r) =>
    r.id === id ? { ...r, note: trimmed ? trimmed : undefined } : r,
  )
  const sorted = sortTournamentRecords(updated)
  writeStorage(TOURNAMENT_RECORDS_STORAGE_KEY, sorted)
  return sorted
}

export interface ManualTournamentInput {
  tournamentNumber: number
  leagueId: number
  wave: number
  rank: number | null
  dateMs?: number
  note?: string
}

export function addManualTournamentRecord(rec: ManualTournamentInput): TournamentRecordEntry[] {
  const records = readStorage<TournamentRecordEntry>(TOURNAMENT_RECORDS_STORAGE_KEY)
  const now = rec.dateMs && rec.dateMs > 0 ? rec.dateMs : Date.now()
  const trimmedNote = rec.note?.trim()
  const newEntry: TournamentRecordEntry = {
    id: `manual_tourney_${rec.tournamentNumber}_${now}`,
    tournamentNumber: Math.max(1, Math.floor(rec.tournamentNumber)),
    leagueId: Math.max(0, Math.min(TOURNAMENT_LEAGUES.length - 1, Math.floor(rec.leagueId))),
    wave: Math.max(0, Math.floor(rec.wave)),
    rank: rec.rank !== null && Number.isFinite(rec.rank) && rec.rank > 0 ? Math.floor(rec.rank) : null,
    dateMs: now,
    dateIso: new Date(now).toISOString(),
    fromBattleHistory: false,
    note: trimmedNote ? trimmedNote : undefined,
  }

  const existingIdx = records.findIndex(
    (r) => r.tournamentNumber > 0 && r.tournamentNumber === newEntry.tournamentNumber,
  )

  if (existingIdx >= 0) {
    const existing = records[existingIdx]!
    records[existingIdx] = {
      ...existing,
      leagueId: newEntry.leagueId,
      wave: newEntry.wave,
      rank: newEntry.rank ?? existing.rank,
      dateMs: existing.dateMs || newEntry.dateMs,
      dateIso: existing.dateIso ?? newEntry.dateIso,
      note: newEntry.note ?? existing.note,
    }
  } else {
    records.push(newEntry)
  }

  const sorted = sortTournamentRecords(records)
  writeStorage(TOURNAMENT_RECORDS_STORAGE_KEY, sorted)
  return sorted
}

export function deleteTournamentRecord(id: string): TournamentRecordEntry[] {
  const records = readStorage<TournamentRecordEntry>(TOURNAMENT_RECORDS_STORAGE_KEY)
  const filtered = records.filter((r) => r.id !== id)
  const sorted = sortTournamentRecords(filtered)
  writeStorage(TOURNAMENT_RECORDS_STORAGE_KEY, sorted)
  return sorted
}

const SUFFIX_MULTIPLIERS: Record<string, number> = {
  k: 1e3,
  K: 1e3,
  m: 1e6,
  M: 1e6,
  b: 1e9,
  B: 1e9,
  t: 1e12,
  T: 1e12,
  q: 1e15,
  Q: 1e18,
  s: 1e21,
  S: 1e24,
  o: 1e27,
  O: 1e27,
  n: 1e30,
  N: 1e30,
  d: 1e33,
  D: 1e33,
}

export function parseCompactNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim()
  if (!cleaned) return 0

  const sciMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)[eE]([+-]?\d+)$/)
  if (sciMatch) {
    const val = Number(cleaned)
    return Number.isFinite(val) ? val : 0
  }

  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*([kKmMbBtTqQsSoOnNdD])?$/)
  if (!match) return 0

  const base = Number(match[1])
  if (!Number.isFinite(base)) return 0
  const suffix = match[2]
  if (!suffix) return base
  return base * (SUFFIX_MULTIPLIERS[suffix] ?? 1)
}

export function parseDurationText(raw: string): number {
  const trimmed = raw.trim()
  if (!trimmed) return 0

  let totalSec = 0
  let matched = false

  const dMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:d|days?|일)/i)
  if (dMatch) {
    totalSec += Number(dMatch[1]) * 86400
    matched = true
  }
  const hMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?|시간)/i)
  if (hMatch) {
    totalSec += Number(hMatch[1]) * 3600
    matched = true
  }
  const mMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:m(?!s)|mins?|minutes?|분)/i)
  if (mMatch) {
    totalSec += Number(mMatch[1]) * 60
    matched = true
  }
  const sMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?|초)/i)
  if (sMatch) {
    totalSec += Number(sMatch[1])
    matched = true
  }

  if (matched) return Math.round(totalSec)

  const colonParts = trimmed.split(':').map((p) => Number(p.trim()))
  if (colonParts.length >= 2 && colonParts.length <= 4 && colonParts.every((n) => Number.isFinite(n))) {
    if (colonParts.length === 2) return Math.round(colonParts[0]! * 60 + colonParts[1]!)
    if (colonParts.length === 3) {
      return Math.round(colonParts[0]! * 3600 + colonParts[1]! * 60 + colonParts[2]!)
    }
    return Math.round(
      colonParts[0]! * 86400 + colonParts[1]! * 3600 + colonParts[2]! * 60 + colonParts[3]!,
    )
  }

  return 0
}

function extractLineValue(lines: string[], patterns: RegExp[]): string | null {
  for (const line of lines) {
    for (const pattern of patterns) {
      const m = line.match(pattern)
      if (m && m[1] !== undefined) {
        return m[1].trim()
      }
    }
  }
  return null
}

export function parseBattleReportText(text: string): BattleHistoryEntry | null {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized) return null

  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  const tierRaw = extractLineValue(lines, [
    /^(?:Tier|티어)\s*[:\t-]?\s*(\d+\+?)/i,
    /\b(?:Tier|티어)\s+(\d+\+?)/i,
  ])
  const waveRaw = extractLineValue(lines, [
    /^(?:Wave|웨이브)\s*[:\t-]?\s*([\d,]+)/i,
    /\b(?:Wave|웨이브)\s+([\d,]+)/i,
  ])

  if (!tierRaw || !waveRaw) return null

  const isTournamentTier = tierRaw.includes('+') || /tournament|토너먼트/i.test(normalized)
  const tier = parseInt(tierRaw.replace(/\D/g, ''), 10)
  const wave = parseInt(waveRaw.replace(/,/g, ''), 10)

  if (!Number.isFinite(tier) || tier <= 0 || !Number.isFinite(wave) || wave <= 0) {
    return null
  }

  const realTimeRaw = extractLineValue(lines, [
    /^(?:Real\s*Time|실제\s*시간)\s*[:\t-]?\s*(.+)$/i,
  ])
  const gameTimeRaw = extractLineValue(lines, [
    /^(?:Game\s*Time|게임\s*시간)\s*[:\t-]?\s*(.+)$/i,
  ])
  const coinsRaw = extractLineValue(lines, [
    /^(?:Coins\s*Earned|획득한\s*코인|코인\s*획득|총\s*코인)\s*[:\t-]?\s*([^\s/]+(?:\s*[kKmMbBtTqQsSoOnNdD])?)/i,
  ])
  const cellsRaw = extractLineValue(lines, [
    /^(?:Cells\s*Earned|획득한\s*셀|셀\s*획득)\s*[:\t-]?\s*([^\s/]+(?:\s*[kKmMbBtTqQsSoOnNdD])?)/i,
  ])
  const shardsRaw = extractLineValue(lines, [
    /^(?:Reroll\s*Shards\s*Earned|Reroll\s*Shards|획득한\s*리롤\s*파편|리롤\s*파편(?:\s*획득)?)\s*[:\t-]?\s*([^\s/]+(?:\s*[kKmMbBtTqQsSoOnNdD])?)/i,
  ])
  const killedByRaw = extractLineValue(lines, [
    /^(?:Killed\s*By|처치한\s*적|사망\s*원인)\s*[:\t-]?\s*(.+)$/i,
  ])
  const dateRaw = extractLineValue(lines, [
    /^(?:Battle\s*Date|전투\s*날짜|날짜)\s*[:\t-]?\s*(.+)$/i,
  ])

  let dateMs = Date.now()
  if (dateRaw) {
    const parsedDate = Date.parse(dateRaw)
    if (Number.isFinite(parsedDate) && parsedDate > 0) {
      dateMs = parsedDate
    }
  }

  const realTimeSec = realTimeRaw ? parseDurationText(realTimeRaw) : 0
  const gameTimeSec = gameTimeRaw ? parseDurationText(gameTimeRaw) : 0
  const coins = coinsRaw ? parseCompactNumber(coinsRaw) : 0
  const cells = cellsRaw ? parseCompactNumber(cellsRaw) : 0
  const rerollShards = shardsRaw ? parseCompactNumber(shardsRaw) : 0

  const hours = realTimeSec > 0 ? realTimeSec / 3600 : 0
  const coinsPerHour = hours > 0 ? coins / hours : 0
  const cellsPerHour = hours > 0 ? cells / hours : 0
  const rerollShardsPerHour = hours > 0 ? rerollShards / hours : 0

  return {
    id: `paste_${dateMs}_${Math.random().toString(36).slice(2, 7)}`,
    dateMs,
    dateIso: new Date(dateMs).toISOString(),
    tier,
    wave,
    realTimeSec,
    gameTimeSec,
    coins,
    cells,
    rerollShards,
    coinsPerHour,
    cellsPerHour,
    rerollShardsPerHour,
    isTournament: isTournamentTier,
    killedBy: killedByRaw ?? '-',
    source: 'paste',
  }
}

function escapeCsvCell(val: string | number): string {
  const str = String(val)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildBattleHistoryCsv(entries: BattleHistoryEntry[]): string {
  const headers = [
    '날짜',
    '티어',
    '토너먼트',
    '웨이브',
    '실제 시간(초)',
    '게임 시간(초)',
    '코인',
    '코인/시간',
    '셀',
    '셀/시간',
    '리롤 파편',
    '파편/시간',
    '처치한 적',
    '출처',
    '메모',
  ]

  const rows = entries.map((e) => [
    e.dateIso ?? (e.dateMs > 0 ? new Date(e.dateMs).toISOString() : ''),
    e.tier,
    e.isTournament ? 'Y' : 'N',
    e.wave,
    Math.round(e.realTimeSec),
    Math.round(e.gameTimeSec),
    Math.round(e.coins),
    Math.round(e.coinsPerHour),
    Math.round(e.cells),
    Math.round(e.cellsPerHour),
    Math.round(e.rerollShards),
    Math.round(e.rerollShardsPerHour),
    e.killedBy || '',
    e.source === 'paste' ? '붙여넣기' : '세이브',
    e.note ?? '',
  ])

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','))
  return `\uFEFF${lines.join('\r\n')}`
}

export function downloadBattleHistoryCsv(
  entries: BattleHistoryEntry[],
  filename = `the-tower-battle-history-${new Date().toISOString().slice(0, 10)}.csv`,
): void {
  const csv = buildBattleHistoryCsv(entries)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
