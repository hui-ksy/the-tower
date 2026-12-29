export type ModuleTierKey = 'epic' | 'legendary' | 'mythic' | 'ancestral'

export interface ModuleUniqueDesc {
  enName: string
  desc: string
  values: Record<ModuleTierKey, string>
}

export const MODULE_TIER_META: readonly { key: ModuleTierKey; label: string }[] = [
  { key: 'epic', label: '에픽' },
  { key: 'legendary', label: '전설' },
  { key: 'mythic', label: '신화' },
  { key: 'ancestral', label: '선조' },
]

export const MODULE_UNIQUE_DESC_BY_INDEX: Record<number, ModuleUniqueDesc> = {
  // 대포 (Cannon)
  10: {
    enName: 'Astral Deliverance',
    desc: '바운스 샷의 범위가 타워 총 범위의 3%만큼 증가합니다. 튕길 때마다 투사체가 가하는 피해가 {v} 증가합니다.',
    values: { epic: '20%', legendary: '40%', mythic: '60%', ancestral: '80%' },
  },
  9: {
    enName: 'Being Annihilator',
    desc: '슈퍼 치명타 확률에 {v}를 더합니다. 슈퍼 치명타가 발생하면 다음 5발은 확정 슈퍼 치명타가 됩니다.',
    values: { epic: '+5%p', legendary: '+7%p', mythic: '+10%p', ancestral: '+14%p' },
  },
  8: {
    enName: 'Death Penalty',
    desc: '{v} 확률로 적 생성 시 죽음의 표식을 적용해 첫 번째 타격으로 파괴합니다.',
    values: { epic: '5%', legendary: '8%', mythic: '11%', ancestral: '15%' },
  },
  7: {
    enName: 'Havoc Bringer',
    desc: '{v} 확률로 방어구 가르기가 즉시 최대가 됩니다.',
    values: { epic: '10%', legendary: '13%', mythic: '15%', ancestral: '20%' },
  },
  41: {
    enName: 'Shrink Ray',
    desc: '공격 시 1% 확률로 적의 질량을 {v} 줄입니다.',
    values: { epic: '10%', legendary: '20%', mythic: '30%', ancestral: '40%' },
  },
  45: {
    enName: 'Amplifying Strike',
    desc: '보스 또는 엘리트 적을 처치하면 {v} 동안 타워 대미지가 5배 증가합니다.',
    values: { epic: '5s', legendary: '11s', mythic: '18s', ancestral: '26s' },
  },
  51: {
    enName: 'Gilded Sniper',
    desc: '적 사망 시: 범위 밖이어도 {v} 확률로 활성화된 모든 코인 보너스가 적용됩니다.',
    values: { epic: '10%', legendary: '20%', mythic: '30%', ancestral: '40%' },
  },

  // 방어구 (Armor)
  20: {
    enName: 'Anti-Cube Portal',
    desc: '적이 충격파에 맞은 후 7초 동안 {v} 대미지를 입습니다.',
    values: { epic: 'x10', legendary: 'x15', mythic: 'x20', ancestral: 'x25' },
  },
  18: {
    enName: 'Negative Mass Projector',
    desc: '오브가 적을 죽이지 않으면 중첩되는 디버프를 적용하여 가격당 대미지와 속도를 {v}씩, 최대 50% 감소시킵니다.',
    values: { epic: '1%', legendary: '1.5%', mythic: '2%', ancestral: '2.5%' },
  },
  19: {
    enName: 'Space Displacer',
    desc: '지뢰가 {v} 확률로 일반 지뢰 대신 내부 지뢰(최대 20)로 생성됩니다. 이런 지뢰는 타워 주변에서 자율적으로 움직이고 정리합니다.',
    values: { epic: '15%', legendary: '20%', mythic: '25%', ancestral: '30%' },
  },
  17: {
    enName: 'Wormhole Redirector',
    desc: '체력 재생으로 패키지 최대 회복의 {v}까지 치료 가능합니다.',
    values: { epic: '25%', legendary: '50%', mythic: '75%', ancestral: '100%' },
  },
  42: {
    enName: 'Sharp Fortitude',
    desc: '벽의 체력과 재생력을 {v}만큼 증가시킵니다. 적은 벽 가시에 연속으로 공격받을 때마다 1%씩 추가 피해를 받습니다.',
    values: { epic: 'x1.25', legendary: 'x1.5', mythic: 'x2', ancestral: 'x2.5' },
  },
  46: {
    enName: 'Orbital Augment',
    desc: '타워 주변에 {v}개의 궤도 전자를 추가합니다. 각 전자는 명중시키는 적에게 웨이브 체력의 10%에 해당하는 대미지를 줍니다.',
    values: { epic: '2', legendary: '4', mythic: '6', ancestral: '8' },
  },
  50: {
    enName: 'Sentry Protocol',
    desc: '오브의 속도가 0으로 감소합니다. 대신 오브는 {v}개의 미니 오브를 발사합니다.',
    values: { epic: '1', legendary: '2', mythic: '3', ancestral: '4' },
  },

  // 발전기 (Generator)
  27: {
    enName: 'Black Hole Digestor',
    desc: '현재 웨이브에서 획득한 각 무료 업그레이드당 일시적으로 {v} 추가 코인/킬 보너스를 받습니다. 무료 업그레이드는 타워 범위를 증가시킬 수 없습니다.',
    values: { epic: '3%', legendary: '5%', mythic: '7%', ancestral: '10%' },
  },
  29: {
    enName: 'Galaxy Compressor',
    desc: '회복 패키지를 수집 시 모든 궁극 무기의 쿨다운이 {v} 감소합니다.',
    values: { epic: '10s', legendary: '13s', mythic: '17s', ancestral: '20s' },
  },
  30: {
    enName: 'Singularity Harness',
    desc: '각 봇의 범위가 {v}만큼 증가합니다. 화염봇에 타격당한 적은 두 배의 데미지를 받습니다.',
    values: { epic: '5m', legendary: '8m', mythic: '11m', ancestral: '15m' },
  },
  28: {
    enName: 'Pulsar Harvester',
    desc: '투사체가 적을 가격할 때마다 {v} 확률로 적의 체력과 공격레벨을 1씩 감소시킵니다.',
    values: { epic: '1%', legendary: '1.5%', mythic: '2%', ancestral: '2.5%' },
  },
  43: {
    enName: 'Project Funding',
    desc: '타워 피해량은 현재 보유 현금의 자릿수 {v} 배로 곱해집니다.',
    values: { epic: '12.5%', legendary: '25%', mythic: '50%', ancestral: '100%' },
  },
  47: {
    enName: 'Restorative Bonus',
    desc: '패키지를 획득하면 {v} 동안 공격 속도가 50% 증가하며, 이후 60초 동안 점차 감소합니다.',
    values: { epic: '15s', legendary: '20s', mythic: '25s', ancestral: '30s' },
  },
  53: {
    enName: 'Infinity Threshold',
    desc: '공격력, 체력, 체력 회복 속도에 대한 무료 업그레이드는 게임 내 제한을 {v} 레벨까지 초과할 수 있습니다.',
    values: { epic: '1000', legendary: '2000', mythic: '3000', ancestral: '4000' },
  },

  // 코어 (Core)
  37: {
    enName: 'Multiverse Nexus',
    desc: '죽음의 파동, 황금 타워, 블랙홀이 항상 동시에 활성화되지만, 쿨다운은 평균 {v}이 됩니다.',
    values: { epic: '+20s', legendary: '+10s', mythic: '+1s', ancestral: '-10s' },
  },
  38: {
    enName: 'Dimension Core',
    desc: '연쇄 번개는 최초 대상에 60% 확률로 명중합니다. 감전 확률과 배율이 두 배가 됩니다. 동일한 적에게 감전이 다시 적용될 경우, 감전 배율이 최대 {v}까지 누적됩니다.',
    values: { epic: '5개', legendary: '10개', mythic: '15개', ancestral: '20개' },
  },
  39: {
    enName: 'Harmony Conductor',
    desc: '{v} 확률로 중독된 적이 공격을 빗맞힙니다. 보스에 대한 확률은 절반입니다.',
    values: { epic: '15%', legendary: '20%', mythic: '25%', ancestral: '30%' },
  },
  40: {
    enName: 'Om Chip',
    desc: '스포트라이트가 회전하여 보스를 집중시킵니다. 보스는 주변의 빛을 근처 적들에게 반사하여 그들이 받는 피해량을 {v}만큼 증가시킵니다.',
    values: { epic: 'x2', legendary: 'x4', mythic: 'x7', ancestral: 'x15' },
  },
  44: {
    enName: 'Magnetic Hook',
    desc: '{v}의 내부 지뢰는 보스가 타워 범위에 진입할 때 발사됩니다. 엘리트의 25%는 타워 범위에 진입할 때 내부 지뢰가 발사됩니다.',
    values: { epic: '1개', legendary: '2개', mythic: '3개', ancestral: '4개' },
  },
  48: {
    enName: 'Primordial Collapse',
    desc: '블랙홀을 1개 추가 생성합니다. 블랙홀 안의 적이 주는 대미지가 {v}만큼 감소합니다.',
    values: { epic: '60%', legendary: '65%', mythic: '75%', ancestral: '90%' },
  },
  52: {
    enName: 'Tactical Barrage',
    desc: '스마트 미사일의 사거리와 증폭기 연구 보너스를 2배로 늘립니다. {v}마다 유도 미사일을 발사해 미사일 스택이 가장 많은 적을 노리고, 활성화된 스마트 미사일을 그 대상으로 모읍니다.',
    values: { epic: '14s', legendary: '10s', mythic: '6s', ancestral: '2s' },
  },
}

export function getModuleUniqueDesc(infoIndex: number): ModuleUniqueDesc | null {
  const idx = Math.floor(Number(infoIndex) || 0)
  return MODULE_UNIQUE_DESC_BY_INDEX[idx] ?? null
}

export function getTierKeyFromRarity(rarity: number): ModuleTierKey | null {
  const r = Math.floor(Number(rarity) || 0)
  if (r >= 4 && r <= 5) return 'epic'
  if (r >= 6 && r <= 7) return 'legendary'
  if (r >= 8 && r <= 9) return 'mythic'
  if (r >= 10 && r <= 15) return 'ancestral'
  return null
}
