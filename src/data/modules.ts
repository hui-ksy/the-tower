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
  { id: 'ad', slot: 'cannon', name: '아스트랄 구조' },
  { id: 'ba', slot: 'cannon', name: '절멸자' },
  { id: 'dp', slot: 'cannon', name: '사형 선고' },
  { id: 'hb', slot: 'cannon', name: '혼란 도래자' },
  { id: 'sr', slot: 'cannon', name: '축소 광선' },
  { id: 'as', slot: 'cannon', name: '증폭 일격' },
  { id: 'gs', slot: 'cannon', name: '황금 저격수' },

  // 방어구 (Armor)
  { id: 'acp', slot: 'armor', name: '큐브 방지 포털' },
  { id: 'nmp', slot: 'armor', name: '음성 질량 프로젝터' },
  { id: 'sd', slot: 'armor', name: '공간 변위기' },
  { id: 'wr', slot: 'armor', name: '웜홀 재지향기' },
  { id: 'sf', slot: 'armor', name: '날카로운 용기' },
  { id: 'oa', slot: 'armor', name: '궤도 증강' },
  { id: 'wp', slot: 'armor', name: '감시 프로토콜' },

  // 발전기 (Generator)
  { id: 'bhd', slot: 'generator', name: '블랙홀 소화기' },
  { id: 'gc', slot: 'generator', name: '은하 압축기' },
  { id: 'sh', slot: 'generator', name: '특이성 하네스' },
  { id: 'ph', slot: 'generator', name: '펄서 수확기' },
  { id: 'pf', slot: 'generator', name: '프로젝트 자금' },
  { id: 'rb', slot: 'generator', name: '회복 보너스' },
  { id: 'it', slot: 'generator', name: '무한 임계값' },

  // 코어 (Core)
  { id: 'mvn', slot: 'core', name: '멀티버스 넥서스' },
  { id: 'dc', slot: 'core', name: '차원 코어' },
  { id: 'hc', slot: 'core', name: '하모니 도체' },
  { id: 'om', slot: 'core', name: 'Om 칩' },
  { id: 'mh', slot: 'core', name: '자석 후크' },
  { id: 'pc', slot: 'core', name: '태고의 붕괴' },
  { id: 'tb', slot: 'core', name: '전술 탄막' },
]

export const MODULES_BY_SLOT: Record<SlotId, ModuleItem[]> = {
  cannon: MODULES.filter((m) => m.slot === 'cannon'),
  armor: MODULES.filter((m) => m.slot === 'armor'),
  generator: MODULES.filter((m) => m.slot === 'generator'),
  core: MODULES.filter((m) => m.slot === 'core'),
}

export const SLOT_MAP: Record<SlotId, SlotInfo> = Object.fromEntries(
  SLOTS.map((s) => [s.id, s]),
) as Record<SlotId, SlotInfo>
