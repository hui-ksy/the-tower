import type { SlotId } from '@/types/module'
import { COMMON_INDEXES, MODULE_BY_INDEX, RARE_INDEXES, SLOT_MAP, slotByInfoIndex } from '@/data/modules'

export const MODULE_EFFECT_GRADES = ['일반', '희귀', '에픽', '전설', '신화', '선조'] as const
export type ModuleEffectGradeName = (typeof MODULE_EFFECT_GRADES)[number]

export const MODULE_REROLL_GRADE_TO_RARITY: Record<string, number> = {
  일반: 1,
  희귀: 2,
  에픽: 4,
  전설: 6,
  신화: 8,
  선조: 10,
}

export const MODULE_RARITY_NAMES: Record<number, string> = {
  0: '없음',
  1: '일반',
  2: '희귀',
  3: '희귀+',
  4: '에픽',
  5: '에픽+',
  6: '전설',
  7: '전설+',
  8: '신화',
  9: '신화+',
  10: '선조',
  11: '선조*',
  12: '선조**',
  13: '선조***',
  14: '선조****',
  15: '선조*****',
}

export const MODULE_RARITY_LEVEL_CAPS: Record<number, number> = {
  1: 20,
  2: 30,
  3: 40,
  4: 60,
  5: 80,
  6: 100,
  7: 120,
  8: 140,
  9: 160,
  10: 200,
  11: 220,
  12: 240,
  13: 260,
  14: 280,
  15: 300,
}

export const MODULE_RARITY_EPIC_COPIES: Record<number, number> = {
  4: 1,
  5: 2,
  6: 2,
  7: 4,
  8: 4,
  9: 4,
  10: 8,
  11: 10,
  12: 12,
  13: 14,
  14: 16,
  15: 18,
}

export const MODULE_EFFECT_SLOT_REQUIRED_LEVEL = [0, 0, 41, 101, 141, 161, 201, 241] as const

export const MODULE_BAN_MAX_LEVELS: Record<SlotId, number> = {
  cannon: 4,
  armor: 4,
  generator: 3,
  core: 7,
}

export const MODULE_EFFECT_RAW_MAX = 1000
export const MODULE_V30_FIRST_EFFECT_RAW = 332

export const MODULE_REROLL_COST_BY_LOCKS = [40, 160, 500, 1000, 1600, 2250, 3000, 0] as const
export const MODULE_REROLL_BASE_COST = 10

// Vault Harmony node indices in `harmonyNodesUnlocked` that give "리롤 비용 -2.5%"
export const VAULT_HARMONY_REROLL_DISCOUNT_INDICES = [2, 8, 14, 20, 26, 32, 37, 43] as const

export const MODULE_SUBSTAT_CLUSTER_NAMES: Record<number, string> = {
  1: '공격 속도',
  2: '치명타 확률',
  3: '치명타 계수',
  4: '공격 범위',
  5: '대미지/미터',
  6: '멀티샷 확률',
  7: '멀티샷 표적',
  8: '고속 발사 확률',
  9: '고속 발사 지속 시간',
  10: '바운스 샷 확률',
  11: '바운스 샷 표적',
  12: '바운스 샷 범위',
  13: '슈퍼 치명타 확률',
  14: '슈퍼 치명타 승수',
  15: '방어구 가르기 확률',
  16: '방어구 가르기 승수',
  17: '방어구 가르기 최대',
  18: '체력 재생',
  19: '방어 %',
  20: '절대 방어',
  21: '가시 대미지',
  22: '생명력 흡수',
  23: '넉백 확률',
  24: '넉백 강도',
  25: '오브 속도',
  26: '오브',
  27: '충격파 크기',
  28: '충격파 빈도',
  29: '지뢰 확률',
  30: '지뢰 대미지',
  31: '지뢰 반경',
  32: '죽음 저항',
  33: '장벽 체력',
  34: '장벽 재건',
  35: '캐시 보너스',
  36: '캐시/웨이브',
  37: '코인/처치 보너스',
  38: '코인/웨이브',
  39: '무료 공격 업그레이드',
  40: '무료 방어 업그레이드',
  41: '무료 유틸리티 업그레이드',
  42: '이익/웨이브',
  43: '회복량',
  44: '최대 회복',
  45: '패키지 확률',
  46: '적 공격력 레벨 건너뛰기',
  47: '적 체력 레벨 건너뛰기',
  48: '연쇄 번개 대미지',
  49: '연쇄 번개 수량',
  50: '연쇄 번개 확률',
  51: '스마트 미사일 대미지',
  52: '스마트 미사일 수량',
  53: '스마트 미사일 쿨다운',
  54: '죽음의 파동 대미지',
  55: '죽음의 파동 수량',
  56: '죽음의 파동 쿨다운',
  57: '크로노 필드 지속 시간',
  58: '크로노 필드 속도 감소',
  59: '크로노 필드 쿨다운',
  60: '내부 지뢰 대미지',
  61: '내부 지뢰 수량',
  62: '내부 지뢰 쿨다운',
  63: '황금 타워 보너스',
  64: '황금 타워 지속 시간',
  65: '황금 타워 쿨다운',
  66: '유독성 늪 대미지',
  67: '유독성 늪 지속시간',
  68: '유독성 늪 쿨다운',
  69: '블랙홀 크기',
  70: '블랙홀 지속 시간',
  71: '블랙홀 쿨다운',
  72: '스포트라이트 보너스',
  73: '스포트라이트 각도',
  74: '스포트라이트 수량',
  75: '돔 차단율',
  76: '돔 증폭',
  77: '돔 쿨다운',
}

export const MODULE_EFFECT_OPTIONS: Record<SlotId, readonly string[]> = {
  cannon: [
    '공격 속도',
    '치명타 확률',
    '치명타 계수',
    '공격 범위',
    '대미지/미터',
    '멀티샷 확률',
    '멀티샷 표적',
    '고속 발사 확률',
    '고속 발사 지속 시간',
    '바운스 샷 확률',
    '바운스 샷 표적',
    '바운스 샷 범위',
    '슈퍼 치명타 확률',
    '슈퍼 치명타 승수',
    '방어구 가르기 확률',
    '방어구 가르기 승수',
    '방어구 가르기 최대',
  ],
  armor: [
    '체력 재생',
    '방어 %',
    '절대 방어',
    '가시 대미지',
    '생명력 흡수',
    '넉백 확률',
    '넉백 강도',
    '오브 속도',
    '오브',
    '충격파 크기',
    '충격파 빈도',
    '지뢰 확률',
    '지뢰 대미지',
    '지뢰 반경',
    '죽음 저항',
    '장벽 체력',
    '장벽 재건',
  ],
  generator: [
    '캐시 보너스',
    '캐시/웨이브',
    '코인/처치 보너스',
    '코인/웨이브',
    '무료 공격 업그레이드',
    '무료 방어 업그레이드',
    '무료 유틸리티 업그레이드',
    '이익/웨이브',
    '회복량',
    '최대 회복',
    '패키지 확률',
    '적 공격력 레벨 건너뛰기',
    '적 체력 레벨 건너뛰기',
  ],
  core: [
    '연쇄 번개 대미지',
    '연쇄 번개 수량',
    '연쇄 번개 확률',
    '스마트 미사일 대미지',
    '스마트 미사일 수량',
    '스마트 미사일 쿨다운',
    '죽음의 파동 대미지',
    '죽음의 파동 수량',
    '죽음의 파동 쿨다운',
    '크로노 필드 지속 시간',
    '크로노 필드 속도 감소',
    '크로노 필드 쿨다운',
    '내부 지뢰 대미지',
    '내부 지뢰 수량',
    '내부 지뢰 쿨다운',
    '황금 타워 보너스',
    '황금 타워 지속 시간',
    '황금 타워 쿨다운',
    '유독성 늪 대미지',
    '유독성 늪 지속시간',
    '유독성 늪 쿨다운',
    '블랙홀 크기',
    '블랙홀 지속 시간',
    '블랙홀 쿨다운',
    '스포트라이트 보너스',
    '스포트라이트 각도',
    '돔 차단율',
    '돔 증폭',
    '돔 쿨다운',
  ],
}

export const MODULE_EFFECT_VALUES: Record<SlotId, Record<string, readonly (string | null)[]>> = {
  cannon: {
    '공격 속도': ['0.3', '0.5', '0.7', '1', '3', '5'],
    '치명타 확률': ['2%', '3%', '4%', '6%', '8%', '10%'],
    '치명타 계수': ['2x', '4x', '6x', '8x', '12x', '15x'],
    '공격 범위': ['2m', '4m', '8m', '12m', '20m', '30m'],
    '대미지/미터': ['0.005x', '0.01x', '0.025x', '0.04x', '0.075x', '0.15x'],
    '멀티샷 확률': [null, '3%', '5%', '7%', '10%', '13%'],
    '멀티샷 표적': [null, null, '1', '2', '3', '4'],
    '고속 발사 확률': [null, '2%', '4%', '6%', '9%', '12%'],
    '고속 발사 지속 시간': [null, '0.4s', '0.8s', '1.4s', '2.5s', '3.5s'],
    '바운스 샷 확률': [null, '2%', '3%', '5%', '9%', '12%'],
    '바운스 샷 표적': [null, null, '1', '2', '3', '4'],
    '바운스 샷 범위': [null, '0.5m', '0.8m', '1.2m', '1.8m', '2.0m'],
    '슈퍼 치명타 확률': [null, null, '3%', '5%', '7%', '10%'],
    '슈퍼 치명타 승수': [null, null, '2x', '3x', '5x', '7x'],
    '방어구 가르기 확률': [null, null, null, '2%', '5%', '8%'],
    '방어구 가르기 승수': [null, null, null, '2%', '5%', '8%'],
    '방어구 가르기 최대': [null, null, null, '200%', '300%', '500%'],
  },
  armor: {
    '체력 재생': ['20%', '40%', '60%', '100%', '200%', '400%'],
    '방어 %': ['1%', '2%', '3%', '5%', '6%', '8%'],
    '절대 방어': ['15%', '25%', '40%', '100%', '500%', '1000%'],
    '가시 대미지': [null, null, '2%', '4%', '7%', '10%'],
    '생명력 흡수': [null, null, '0.3%', '0.5%', '1.5%', '2%'],
    '넉백 확률': [null, null, '2%', '4%', '6%', '9%'],
    '넉백 강도': [null, null, '0.1', '0.4', '0.9', '1.5'],
    '오브 속도': [null, null, '1', '1.5', '2', '3'],
    오브: [null, null, null, null, '1', '2'],
    '충격파 크기': [null, null, '0.1', '0.3', '0.7', '1'],
    '충격파 빈도': [null, null, '-1s', '-2s', '-3s', '-4s'],
    '지뢰 대미지': [null, '30%', '50%', '150%', '500%', '800%'],
    '지뢰 확률': [null, '1.5%', '3%', '6%', '9%', '12%'],
    '지뢰 반경': [null, '0.1', '0.15', '0.3', '0.75', '1'],
    '죽음 저항': [null, null, null, '1.5%', '3.5%', '5%'],
    '장벽 체력': [null, null, '20%', '40%', '90%', '120%'],
    '장벽 재건': [null, null, '-20s', '-40s', '-80s', '-100s'],
  },
  generator: {
    '캐시 보너스': ['0.1x', '0.2x', '0.3x', '0.5x', '1.2x', '2.5x'],
    '캐시/웨이브': ['30', '50', '100', '200', '500', '1000'],
    '코인/처치 보너스': ['0.1x', '0.2x', '0.3x', '0.4x', '0.5x', '0.6x'],
    '코인/웨이브': ['20', '35', '60', '120', '200', '350'],
    '무료 공격 업그레이드': ['2%', '4%', '6%', '8%', '10%', '12%'],
    '무료 방어 업그레이드': ['2%', '4%', '6%', '8%', '10%', '12%'],
    '무료 유틸리티 업그레이드': ['2%', '4%', '6%', '8%', '10%', '12%'],
    '이익/웨이브': [null, null, '2%', '4%', '6%', '8%'],
    회복량: [null, null, '3%', '5%', '7%', '10%'],
    '최대 회복': [null, null, '0.4x', '0.7x', '1x', '1.5x'],
    '패키지 확률': [null, null, '5%', '8%', '11%', '15%'],
    '적 공격력 레벨 건너뛰기': [null, null, '2%', '4%', '6%', '8%'],
    '적 체력 레벨 건너뛰기': [null, null, '2%', '4%', '6%', '8%'],
  },
  core: {
    '연쇄 번개 대미지': ['8x', '15x', '25x', '50x', '100x', '250x'],
    '연쇄 번개 수량': [null, null, '1', '2', '3', '4'],
    '연쇄 번개 확률': ['2%', '4%', '6%', '9%', '12%', '15%'],
    '스마트 미사일 대미지': ['8x', '15x', '25x', '50x', '100x', '250x'],
    '스마트 미사일 수량': [null, null, '1', '2', '4', '5'],
    '스마트 미사일 쿨다운': [null, null, null, '-2s', '-4s', '-6s'],
    '죽음의 파동 대미지': ['8x', '15x', '25x', '50x', '100x', '250x'],
    '죽음의 파동 수량': [null, null, null, '1', '2', '3'],
    '죽음의 파동 쿨다운': [null, null, null, '-6s', '-10s', '-13s'],
    '크로노 필드 지속 시간': [null, null, null, '4s', '7s', '10s'],
    '크로노 필드 속도 감소': [null, null, '+3%', '+8%', '+11%', '+15%'],
    '크로노 필드 쿨다운': [null, null, null, '-4s', '-7s', '-10s'],
    '내부 지뢰 대미지': ['8x', '15x', '25x', '50x', '100x', '250x'],
    '내부 지뢰 수량': [null, null, null, '1', '2', '3'],
    '내부 지뢰 쿨다운': [null, null, '-5s', '-8s', '-10s', '-13s'],
    '황금 타워 보너스': [null, null, '1x', '2x', '3x', '4x'],
    '황금 타워 지속 시간': [null, null, null, '2s', '4s', '7s'],
    '황금 타워 쿨다운': [null, null, null, '-5s', '-8s', '-12s'],
    '유독성 늪 대미지': ['8x', '15x', '25x', '50x', '100x', '250x'],
    '유독성 늪 지속시간': [null, null, null, '2s', '5s', '10s'],
    '유독성 늪 쿨다운': [null, '-2s', '-4s', '-6s', '-8s', '-10s'],
    '블랙홀 크기': ['2m', '4m', '6m', '8m', '10m', '12m'],
    '블랙홀 지속 시간': [null, null, null, '2s', '3s', '4s'],
    '블랙홀 쿨다운': [null, null, null, '-2s', '-3s', '-4s'],
    '스포트라이트 보너스': ['1.2x', '2.5x', '3.5x', '10x', '15x', '20x'],
    '스포트라이트 각도': [null, null, '3', '6', '11', '15'],
    '돔 차단율': [null, null, null, null, null, '5%'],
    '돔 증폭': [null, null, null, null, '1%', '1.5%'],
    '돔 쿨다운': [null, null, null, null, '-5s', '-10s'],
  },
}

interface EffectRawConfigRow {
  name: string
  normalStart?: number
  rareStart?: number
  epicStart?: number
  legendStart?: number
  mythicStart?: number
  ancestralStart?: number
}

const MODULE_GRADE_KEY_BY_INDEX = [
  'normalStart',
  'rareStart',
  'epicStart',
  'legendStart',
  'mythicStart',
  'ancestralStart',
] as const

export const MODULE_CANNON_EFFECT_CONFIG: readonly EffectRawConfigRow[] = [
  { name: '공격 속도', normalStart: 1 },
  { name: '치명타 확률', normalStart: 7 },
  { name: '치명타 계수', rareStart: 14 },
  { name: '공격 범위', normalStart: 19 },
  { name: '대미지/미터', normalStart: 25 },
  { name: '멀티샷 확률', epicStart: 32 },
  { name: '멀티샷 표적', epicStart: 36 },
  { name: '고속 발사 확률', legendStart: 42 },
  { name: '고속 발사 지속 시간', rareStart: 45 },
  { name: '바운스 샷 확률', epicStart: 51 },
  { name: '바운스 샷 표적', epicStart: 55 },
  { name: '바운스 샷 범위', rareStart: 59 },
  { name: '슈퍼 치명타 확률', epicStart: 64 },
  { name: '슈퍼 치명타 승수', epicStart: 68 },
  { name: '방어구 가르기 확률', legendStart: 72 },
  { name: '방어구 가르기 승수', legendStart: 75 },
  { name: '방어구 가르기 최대', legendStart: 78 },
]

export const MODULE_ARMOR_EFFECT_CONFIG: readonly EffectRawConfigRow[] = [
  { name: '체력 재생', normalStart: 81 },
  { name: '방어 %', normalStart: 87 },
  { name: '절대 방어', normalStart: 93 },
  { name: '가시 대미지', epicStart: 99 },
  { name: '생명력 흡수', epicStart: 103 },
  { name: '넉백 확률', epicStart: 107 },
  { name: '넉백 강도', epicStart: 111 },
  { name: '오브 속도', epicStart: 115 },
  { name: '오브', mythicStart: 119 },
  { name: '충격파 크기', epicStart: 121 },
  { name: '충격파 빈도', epicStart: 125 },
  { name: '지뢰 확률', rareStart: 129 },
  { name: '지뢰 대미지', rareStart: 134 },
  { name: '지뢰 반경', rareStart: 139 },
  { name: '죽음 저항', legendStart: 144 },
  { name: '장벽 체력', epicStart: 147 },
  { name: '장벽 재건', epicStart: 151 },
]

export const MODULE_GENERATOR_EFFECT_CONFIG: readonly EffectRawConfigRow[] = [
  { name: '캐시 보너스', normalStart: 155 },
  { name: '캐시/웨이브', epicStart: 163 },
  { name: '코인/처치 보너스', normalStart: 167 },
  { name: '코인/웨이브', normalStart: 173 },
  { name: '무료 공격 업그레이드', epicStart: 181 },
  { name: '무료 방어 업그레이드', normalStart: 185 },
  { name: '무료 유틸리티 업그레이드', epicStart: 193 },
  { name: '이익/웨이브', epicStart: 197 },
  { name: '회복량', epicStart: 201 },
  { name: '최대 회복', epicStart: 328 },
  { name: '패키지 확률', epicStart: 205 },
  { name: '적 공격력 레벨 건너뛰기', epicStart: 209 },
  { name: '적 체력 레벨 건너뛰기', epicStart: 213 },
]

export const MODULE_CORE_EFFECT_CONFIG: readonly EffectRawConfigRow[] = [
  { name: '연쇄 번개 대미지', legendStart: 220 },
  { name: '연쇄 번개 수량', epicStart: 223 },
  { name: '연쇄 번개 확률', rareStart: 228 },
  { name: '스마트 미사일 대미지', normalStart: 233 },
  { name: '스마트 미사일 수량', epicStart: 239 },
  { name: '스마트 미사일 쿨다운', legendStart: 243 },
  { name: '죽음의 파동 대미지', epicStart: 248 },
  { name: '죽음의 파동 수량', legendStart: 252 },
  { name: '죽음의 파동 쿨다운', legendStart: 255 },
  { name: '크로노 필드 지속 시간', legendStart: 258 },
  { name: '크로노 필드 속도 감소', epicStart: 261 },
  { name: '크로노 필드 쿨다운', legendStart: 265 },
  { name: '내부 지뢰 대미지', normalStart: 268 },
  { name: '내부 지뢰 수량', legendStart: 274 },
  { name: '내부 지뢰 쿨다운', epicStart: 277 },
  { name: '황금 타워 보너스', epicStart: 281 },
  { name: '황금 타워 지속 시간', legendStart: 285 },
  { name: '황금 타워 쿨다운', legendStart: 288 },
  { name: '유독성 늪 대미지', rareStart: 292 },
  { name: '유독성 늪 지속시간', legendStart: 297 },
  { name: '유독성 늪 쿨다운', rareStart: 300 },
  { name: '블랙홀 크기', epicStart: 307 },
  { name: '블랙홀 지속 시간', legendStart: 311 },
  { name: '블랙홀 쿨다운', legendStart: 314 },
  { name: '스포트라이트 보너스', legendStart: 320 },
  { name: '스포트라이트 각도', epicStart: 323 },
  { name: '돔 차단율', ancestralStart: 332 },
  { name: '돔 증폭', mythicStart: 333 },
  { name: '돔 쿨다운', mythicStart: 335 },
]

export const MODULE_EFFECT_CONFIG_BY_SLOT: Record<SlotId, readonly EffectRawConfigRow[]> = {
  cannon: MODULE_CANNON_EFFECT_CONFIG,
  armor: MODULE_ARMOR_EFFECT_CONFIG,
  generator: MODULE_GENERATOR_EFFECT_CONFIG,
  core: MODULE_CORE_EFFECT_CONFIG,
}

export interface DecodedModuleEffect {
  raw: number
  slot: SlotId
  optionIndex: number
  gradeIndex: number
  optionName: string
  gradeName: ModuleEffectGradeName
  valueText: string
  label: string
}

export interface ModuleOptionCandidate {
  raw: number
  rarity: number
  name: string
  grade: ModuleEffectGradeName
  gradeIndex: number
  valueText: string
}

function getEffectStartGradeIndex(slot: SlotId, optionName: string): number {
  const row = MODULE_EFFECT_VALUES[slot]?.[optionName]
  if (Array.isArray(row)) {
    const idx = row.findIndex((v) => v !== null && v !== undefined && v !== '')
    if (idx >= 0 && idx < MODULE_EFFECT_GRADES.length) return idx
  }
  return 0
}

function resolveConfiguredStart(
  slot: SlotId,
  optionName: string,
  cfg: EffectRawConfigRow,
): { startGradeIdx: number; startIndex: number } | null {
  const startGradeIdx = getEffectStartGradeIndex(slot, optionName)
  let anchorGradeIdx = -1
  let anchorValue = NaN
  for (let i = 0; i < MODULE_GRADE_KEY_BY_INDEX.length; i++) {
    const key = MODULE_GRADE_KEY_BY_INDEX[i]!
    const n = cfg[key]
    if (typeof n !== 'number' || !Number.isFinite(n)) continue
    anchorGradeIdx = i
    anchorValue = n
    break
  }
  if (!Number.isFinite(anchorValue) || anchorGradeIdx < 0) return null
  const startIndex = anchorValue - (anchorGradeIdx - startGradeIdx)
  if (!Number.isFinite(startIndex)) return null
  return { startGradeIdx, startIndex }
}

const decodedTableBySlot: Record<SlotId, Map<number, DecodedModuleEffect>> = {
  cannon: new Map(),
  armor: new Map(),
  generator: new Map(),
  core: new Map(),
}

// Precompute exact raw -> DecodedModuleEffect tables for all 4 slots
for (const slot of ['cannon', 'armor', 'generator', 'core'] as const) {
  const cfgRows = MODULE_EFFECT_CONFIG_BY_SLOT[slot]
  const options = MODULE_EFFECT_OPTIONS[slot]
  const table = decodedTableBySlot[slot]
  for (let i = 0; i < cfgRows.length; i++) {
    const cfg = cfgRows[i]!
    const optionName = cfg.name || options[i] || ''
    const resolved = resolveConfiguredStart(slot, optionName, cfg)
    if (!resolved) continue
    for (let gradeIdx = resolved.startGradeIdx; gradeIdx < MODULE_EFFECT_GRADES.length; gradeIdx++) {
      const raw = resolved.startIndex + (gradeIdx - resolved.startGradeIdx)
      const gradeName = MODULE_EFFECT_GRADES[gradeIdx]!
      const valueText = MODULE_EFFECT_VALUES[slot]?.[optionName]?.[gradeIdx] ?? ''
      table.set(raw, {
        raw,
        slot,
        optionIndex: i,
        gradeIndex: gradeIdx,
        optionName,
        gradeName,
        valueText,
        label: `${gradeName} ${optionName} (${raw})`,
      })
    }
  }
}

export function decodeModuleEffectValue(slot: SlotId, rawValue: number): DecodedModuleEffect | null {
  const raw = Number(rawValue || 0)
  if (!Number.isFinite(raw) || raw <= 0) return null
  return decodedTableBySlot[slot]?.get(raw) ?? null
}

export function decodeModuleEffectByInfoIndex(
  infoIndex: number,
  rawValue: number,
): DecodedModuleEffect | null {
  if (!(Number(infoIndex) > 0)) return null
  return decodeModuleEffectValue(slotByInfoIndex(infoIndex), rawValue)
}

const candidateCache = new Map<string, ModuleOptionCandidate[]>()

export function getModuleOptionCandidates(
  infoIndex: number,
  isV30: boolean,
): ModuleOptionCandidate[] {
  const slot = slotByInfoIndex(infoIndex)
  const key = `${slot}|${isV30 ? 1 : 0}`
  const cached = candidateCache.get(key)
  if (cached) return cached

  const out: ModuleOptionCandidate[] = []
  const maxRaw = isV30 ? MODULE_EFFECT_RAW_MAX : MODULE_V30_FIRST_EFFECT_RAW - 1
  for (let raw = 1; raw <= maxRaw; raw++) {
    const d = decodeModuleEffectValue(slot, raw)
    if (!d || !d.optionName) continue
    const rar = MODULE_REROLL_GRADE_TO_RARITY[d.gradeName]
    if (!rar) continue
    out.push({
      raw,
      rarity: rar,
      name: d.optionName,
      grade: d.gradeName,
      gradeIndex: d.gradeIndex,
      valueText: d.valueText,
    })
  }
  candidateCache.set(key, out)
  return out
}

export function getModuleOptionNames(infoIndex: number, isV30: boolean): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const c of getModuleOptionCandidates(infoIndex, isV30)) {
    if (!seen.has(c.name)) {
      seen.add(c.name)
      names.push(c.name)
    }
  }
  return names
}

export function getModuleUnlockedSlotCount(level: number): number {
  const lv = Math.max(0, Math.floor(Number(level || 0)))
  let n = 0
  for (let i = 0; i < 8; i++) {
    const req = i < MODULE_EFFECT_SLOT_REQUIRED_LEVEL.length ? MODULE_EFFECT_SLOT_REQUIRED_LEVEL[i]! : 281
    if (lv >= req) n = i + 1
    else break
  }
  return n
}

export function getModuleMaxGradeIdx(rarity: number): number {
  const mr = Number(rarity) || 0
  if (mr < 2) return 0
  if (mr < 4) return 1
  if (mr < 6) return 2
  if (mr < 8) return 3
  if (mr < 10) return 4
  return 5
}

export function getModuleBannedNamesFromIds(ids: number[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    const nm = MODULE_SUBSTAT_CLUSTER_NAMES[Number(id)]
    if (nm && !seen.has(nm)) {
      seen.add(nm)
      out.push(nm)
    }
  }
  return out
}

export function getModuleRerollCost(lockedCount: number, discount: number): number {
  const count = Math.max(0, Math.floor(Number(lockedCount) || 0))
  const idx = count - 1
  const base =
    idx >= 0 && idx < MODULE_REROLL_COST_BY_LOCKS.length
      ? MODULE_REROLL_COST_BY_LOCKS[idx]!
      : MODULE_REROLL_BASE_COST
  const clampedDiscount = Math.max(0, Math.min(0.95, Number(discount) || 0))
  const cost = base * (1 - clampedDiscount)
  const f = Math.floor(cost)
  const d = cost - f
  let r: number
  if (d > 0.5) r = f + 1
  else if (d < 0.5) r = f
  else r = f % 2 === 0 ? f : f + 1
  return Math.max(0, r)
}

export function getModuleRarityName(rarity: number): string {
  const n = Math.floor(Number(rarity) || 0)
  return MODULE_RARITY_NAMES[n] ?? '기타'
}

export function getModuleRarityLevelCap(rarity: number): number {
  const n = Math.floor(Number(rarity) || 0)
  return MODULE_RARITY_LEVEL_CAPS[n] ?? 300
}

export function getEpicCopiesForRarity(rarity: number): number {
  const n = Math.floor(Number(rarity) || 0)
  return MODULE_RARITY_EPIC_COPIES[n] ?? 0
}

export function getModuleDisplayName(infoIndex: number): string {
  const idx = Math.floor(Number(infoIndex) || 0)
  if (idx <= 0) return '미확인 모듈'
  const epic = MODULE_BY_INDEX[idx]
  if (epic) return epic.name
  const slot = slotByInfoIndex(idx)
  const slotName = SLOT_MAP[slot]?.name ?? slot
  if (COMMON_INDEXES.includes(idx)) return `일반 ${slotName} #${idx}`
  if (RARE_INDEXES.includes(idx)) return `희귀 ${slotName} #${idx}`
  return `${slotName} 모듈 #${idx}`
}
