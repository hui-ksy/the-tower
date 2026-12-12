import type { ModuleItem, SlotId, SlotInfo } from '@/types/module'

export const SLOTS: SlotInfo[] = [
  {
    id: 'cannon',
    name: '대포',
    color: 'rose',
    badgeClass: 'slot-badge-rose',
    dotClass: 'slot-dot-rose',
  },
  {
    id: 'armor',
    name: '방어구',
    color: 'sky',
    badgeClass: 'slot-badge-sky',
    dotClass: 'slot-dot-sky',
  },
  {
    id: 'generator',
    name: '발전기',
    color: 'amber',
    badgeClass: 'slot-badge-amber',
    dotClass: 'slot-dot-amber',
  },
  {
    id: 'core',
    name: '코어',
    color: 'purple',
    badgeClass: 'slot-badge-purple',
    dotClass: 'slot-dot-purple',
  },
]

export const MODULES: ModuleItem[] = [
  // 대포 (Cannon)
  { id: 'ad', infoIndex: 10, slot: 'cannon', name: '아스트랄 구조' },
  { id: 'ba', infoIndex: 9, slot: 'cannon', name: '절멸자' },
  { id: 'dp', infoIndex: 8, slot: 'cannon', name: '사형 선고' },
  { id: 'hb', infoIndex: 7, slot: 'cannon', name: '혼란 도래자' },
  { id: 'sr', infoIndex: 41, slot: 'cannon', name: '축소 광선' },
  { id: 'as', infoIndex: 45, slot: 'cannon', name: '증폭 일격' },
  { id: 'gs', infoIndex: 51, slot: 'cannon', name: '황금 저격수' },

  // 방어구 (Armor)
  { id: 'acp', infoIndex: 20, slot: 'armor', name: '큐브 방지 포털' },
  { id: 'nmp', infoIndex: 18, slot: 'armor', name: '음성 질량 프로젝터' },
  { id: 'sd', infoIndex: 19, slot: 'armor', name: '공간 변위기' },
  { id: 'wr', infoIndex: 17, slot: 'armor', name: '웜홀 재지향기' },
  { id: 'sf', infoIndex: 42, slot: 'armor', name: '날카로운 용기' },
  { id: 'oa', infoIndex: 46, slot: 'armor', name: '궤도 증강' },
  { id: 'wp', infoIndex: 50, slot: 'armor', name: '감시 프로토콜' },

  // 발전기 (Generator)
  { id: 'bhd', infoIndex: 27, slot: 'generator', name: '블랙홀 소화기' },
  { id: 'gc', infoIndex: 29, slot: 'generator', name: '은하 압축기' },
  { id: 'sh', infoIndex: 30, slot: 'generator', name: '특이성 하네스' },
  { id: 'ph', infoIndex: 28, slot: 'generator', name: '펄서 수확기' },
  { id: 'pf', infoIndex: 43, slot: 'generator', name: '프로젝트 자금' },
  { id: 'rb', infoIndex: 47, slot: 'generator', name: '회복 보너스' },
  { id: 'it', infoIndex: 53, slot: 'generator', name: '무한 임계값' },

  // 코어 (Core)
  { id: 'mvn', infoIndex: 37, slot: 'core', name: '멀티버스 넥서스' },
  { id: 'dc', infoIndex: 38, slot: 'core', name: '차원 코어' },
  { id: 'hc', infoIndex: 39, slot: 'core', name: '하모니 도체' },
  { id: 'om', infoIndex: 40, slot: 'core', name: 'Om 칩' },
  { id: 'mh', infoIndex: 44, slot: 'core', name: '자석 후크' },
  { id: 'pc', infoIndex: 48, slot: 'core', name: '태고의 붕괴' },
  { id: 'tb', infoIndex: 52, slot: 'core', name: '전술 탄막' },
]

export const MODULES_BY_SLOT: Record<SlotId, ModuleItem[]> = {
  cannon: MODULES.filter((m) => m.slot === 'cannon'),
  armor: MODULES.filter((m) => m.slot === 'armor'),
  generator: MODULES.filter((m) => m.slot === 'generator'),
  core: MODULES.filter((m) => m.slot === 'core'),
}

export const MODULE_BY_INDEX: Record<number, ModuleItem> = Object.fromEntries(
  MODULES.map((m) => [m.infoIndex, m]),
)

export const SLOT_MAP: Record<SlotId, SlotInfo> = Object.fromEntries(
  SLOTS.map((s) => [s.id, s]),
) as Record<SlotId, SlotInfo>

// Standard Banner v30.0.0 pools (descending order, matching Unity APK)
export const COMMON_INDEXES: readonly number[] = [32, 31, 22, 21, 12, 11, 2, 1]
export const RARE_INDEXES: readonly number[] = [
  36, 35, 34, 33, 26, 25, 24, 23, 16, 15, 14, 13, 6, 5, 4, 3,
]
export const STANDARD_EPIC_INDEXES: readonly number[] = MODULES.map((m) => m.infoIndex).sort(
  (a, b) => b - a,
)

export function slotByInfoIndex(idx: number): SlotId {
  if ((idx >= 1 && idx <= 10) || idx === 41 || idx === 45 || idx === 51) return 'cannon'
  if ((idx >= 11 && idx <= 20) || idx === 42 || idx === 46 || idx === 50) return 'armor'
  if ((idx >= 21 && idx <= 30) || idx === 43 || idx === 47 || idx === 53) return 'generator'
  return 'core'
}
