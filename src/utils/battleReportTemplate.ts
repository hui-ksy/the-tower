import type { BattleHistoryEntry } from '@/types/module'
import { formatCompactNumber, formatDateTime, formatDuration, getDissonanceTypeLabel } from '@/utils/battleReport'

export type BattleStatKind = 'short' | 'count' | 'cash'
export type BattlePercentBase = 'damageDealt' | 'totalEnemies' | 'coinsEarned'

export interface BattleStatRowDef {
  keys: readonly string[]
  label: string
  kind: BattleStatKind
  entryField?: 'coins' | 'cells' | 'rerollShards'
  skipPercent?: boolean
}

export interface BattleStatSectionDef {
  title: string
  percentBase?: BattlePercentBase
  showPerHour?: boolean
  rows: readonly BattleStatRowDef[]
}

export const BATTLE_REPORT_SECTIONS: readonly BattleStatSectionDef[] = [
  {
    title: '기록',
    rows: [
      { keys: ['highestCoinsPerMinute', 'mostCoinsPerMinute', 'highestCPM'], label: '분당 최고 코인 수', kind: 'short' },
      { keys: ['maxWavesSkipped', 'mostWavesSkipped', 'maxWaveSkip', 'largestWaveSkip'], label: '최대 웨이브 건너뛰기', kind: 'count' },
      { keys: ['mostCoinsFromWaveSkip', 'highestCoinsFromWaveSkip'], label: '웨이브 건너뛰기 최대 코인', kind: 'short' },
      { keys: ['mostCellsFromWaveSkip', 'highestCellsFromWaveSkip'], label: '웨이브 건너뛰기 최대 셀', kind: 'count' },
      { keys: ['maxSmartMissileStack', 'maxSmartMissileStacks', 'maxSmartMissiles', 'largestSmartMissileStack'], label: '최대 스마트 미사일 중첩', kind: 'count' },
      { keys: ['maxGoldenCombo', 'highestGoldenCombo', 'largestGoldenCombo'], label: '최대 골든 콤보', kind: 'count' },
      { keys: ['mostCoinsFromGoldenCombo', 'highestCoinsFromGoldenCombo'], label: '골든 콤보 최대 코인', kind: 'short' },
      { keys: ['maxInnerLandMineCharge', 'maxInnerLandMineCharges', 'maxInnerMineCharge', 'largestILMCharge'], label: '최대 내부 지뢰 충전', kind: 'count' },
    ],
  },
  {
    title: '대미지',
    percentBase: 'damageDealt',
    rows: [
      { keys: ['damageDealt'], label: '입힌 대미지', kind: 'short', skipPercent: true },
      { keys: ['projectilesDamage', 'projectileDamage'], label: '투사체', kind: 'short' },
      { keys: ['rendArmorDamage', 'rendDamage'], label: '방어구 가르기', kind: 'short' },
      { keys: ['deathRayDamage', 'deathrayDamage'], label: '죽음의 광선', kind: 'short' },
      { keys: ['thornDamage', 'thornsDamage'], label: '가시', kind: 'short' },
      { keys: ['orbDamage'], label: '오브', kind: 'short' },
      { keys: ['landMineDamage', 'landminesDamage'], label: '지뢰', kind: 'short' },
      { keys: ['chainLightningDamage', 'chainThunderDamage'], label: '연쇄 번개', kind: 'short' },
      { keys: ['smartMissileDamage', 'smartMissilesDamage'], label: '스마트 미사일', kind: 'short' },
      { keys: ['innerLandMineDamage', 'innerMineDamage'], label: '내부 지뢰', kind: 'short' },
      { keys: ['swampDamage', 'poisonSwampDamage'], label: '유독성 늪', kind: 'short' },
      { keys: ['deathWaveDamage', 'deathwaveDamage'], label: '죽음의 파동', kind: 'short' },
      { keys: ['blackHoleDamage', 'blackholeDamage'], label: '블랙홀', kind: 'short' },
      { keys: ['flameBotDamage'], label: '화염 봇', kind: 'short' },
      { keys: ['attackChipDamage'], label: '공격 칩', kind: 'short' },
      { keys: ['guardianDamage'], label: '가디언', kind: 'short' },
      { keys: ['smiteDamage'], label: '강타', kind: 'short' },
      { keys: ['electronsDamage', 'orbitingAugerDamage'], label: '전자', kind: 'short' },
    ],
  },
  {
    title: '받은 대미지',
    rows: [
      { keys: ['damageTaken', 'towerDamageTaken'], label: '타워', kind: 'short' },
      { keys: ['damageTakenWall', 'wallDamageTaken'], label: '장벽', kind: 'short' },
      { keys: ['damageTakenWhileBerserked'], label: '광전사 중 받은 대미지', kind: 'short' },
      { keys: ['damageGainFromBerserk'], label: '광전사 대미지 배수', kind: 'short' },
    ],
  },
  {
    title: '보너스 체력 획득',
    rows: [{ keys: ['hpFromDeathWave', 'healthFromDeathWave'], label: '죽음의 파동으로부터', kind: 'short' }],
  },
  {
    title: '체력 재생됨',
    rows: [
      { keys: ['lifesteal', 'lifeSteal'], label: '생명력 흡수', kind: 'short' },
      { keys: ['towerHealthRegen', 'healthRegen', 'towerRegen'], label: '타워 체력 재생', kind: 'short' },
      { keys: ['wallHealthRegen', 'wallRegen'], label: '장벽 체력 재생', kind: 'short' },
      { keys: ['recoveryPackagesRegen', 'recoveryPackagesRegenThisRound'], label: '회복 패키지', kind: 'short' },
    ],
  },
  {
    title: '대미지 차단',
    rows: [
      { keys: ['damageBlockedByDefensePercent', 'defensePercentBlocked'], label: '방어 %', kind: 'short' },
      { keys: ['damageBlockedByDefenseAbsolute', 'defenseAbsoluteBlocked'], label: '절대 방어', kind: 'short' },
      { keys: ['damageBlockedByChronoField', 'chronoFieldBlocked'], label: '크로노 필드', kind: 'short' },
      { keys: ['theDomeBlocked'], label: '돔', kind: 'short' },
      { keys: ['damageBlockedByChainThunder', 'chainThunderBlocked'], label: '연쇄 천둥', kind: 'short' },
      { keys: ['damageBlockedByFlameBot', 'flameBotBlocked'], label: '화염 봇', kind: 'short' },
      { keys: ['damageBlockedByAncestralCollapse', 'primordialCollapseBlocked'], label: '태고의 붕괴', kind: 'short' },
      { keys: ['damageBlockedByVocalMassProjector', 'magicOrbBlocked'], label: '음성 질량 프로젝터', kind: 'short' },
    ],
  },
  {
    title: '유틸리티',
    rows: [
      { keys: ['recoveryPackages'], label: '회복 패키지', kind: 'count' },
      { keys: ['freeAttackUpgrades'], label: '무료 공격 업그레이드', kind: 'count' },
      { keys: ['freeDefenseUpgrades'], label: '무료 방어 업그레이드', kind: 'count' },
      { keys: ['freeUtilityUpgrades'], label: '무료 유틸리티 업그레이드', kind: 'count' },
      { keys: ['enemyAttackLevelSkip', 'enemyAttackSkips', 'attackLevelSkips'], label: '적 공격 레벨 건너뜀', kind: 'count' },
      { keys: ['enemyHealthLevelSkip', 'enemyHealthSkips', 'healthLevelSkips'], label: '적 체력 레벨 건너뜀', kind: 'count' },
    ],
  },
  {
    title: '수치',
    rows: [
      { keys: ['projectilesCount'], label: '투사체 수', kind: 'short' },
      { keys: ['landMinesSpawned', 'landMineSpawns'], label: '생성된 지뢰', kind: 'count' },
      { keys: ['thunderBotStuns'], label: '천둥 봇 기절', kind: 'count' },
      { keys: ['wavesSkipped'], label: '건너뛴 웨이브', kind: 'count' },
      { keys: ['deathDefy'], label: '죽음 저항', kind: 'count' },
      { keys: ['hitsAbsorbedByEnergyShield', 'energyShieldHitsAbsorbed'], label: '에너지 보호막으로 흡수한 타격 수', kind: 'count' },
      { keys: ['nukesUsed', 'nuke'], label: '핵무기', kind: 'count' },
      { keys: ['secondWindUsed', 'secondWind', 'secondWindsUsed'], label: '세컨드 윈드', kind: 'count' },
      { keys: ['demonModeUsed', 'demonMode', 'demonModesUsed'], label: '데몬 모드', kind: 'count' },
    ],
  },
  {
    title: '적 타격 수',
    rows: [
      { keys: ['projectileHits', 'enemiesHitByProjectilesThisRound'], label: '투사체', kind: 'short' },
      { keys: ['thornsHits', 'enemiesHitByThornsThisRound'], label: '가시', kind: 'short' },
      { keys: ['orbHits'], label: '오브', kind: 'short' },
      { keys: ['deathRayHits', 'enemiesHitByDeathRayThisRound'], label: '죽음의 광선', kind: 'short' },
      { keys: ['chainLightningHits', 'enemiesHitByChainLightningThisRound'], label: '연쇄 번개', kind: 'short' },
      { keys: ['smartMissileHits', 'enemiesHitBySmartMissilesThisRound'], label: '스마트 미사일', kind: 'short' },
      { keys: ['innerLandMineHits', 'enemiesHitByInnerLandMinesThisRound'], label: '내부 지뢰', kind: 'short' },
      { keys: ['swampHits', 'enemiesHitByPoisonSwampThisRound'], label: '유독성 늪', kind: 'short' },
      { keys: ['deathWaveHits', 'taggedByDeathwave'], label: '죽음의 파동', kind: 'short' },
      { keys: ['blackHoleHits', 'enemiesHitByBlackHoleThisRound'], label: '블랙홀', kind: 'short' },
      { keys: ['chronoFieldHits', 'enemiesHitByChronoFieldThisRound'], label: '크로노 필드', kind: 'short' },
      { keys: ['landMineHits', 'enemiesHitByLandMineThisRound'], label: '지뢰', kind: 'short' },
      { keys: ['thunderBotHits', 'enemiesHitByThunderBotThisRound'], label: '천둥 봇', kind: 'short' },
      { keys: ['flameBotHits', 'enemiesHitByFlameBotThisRound'], label: '화염 봇', kind: 'short' },
      { keys: ['attackChipHits', 'enemiesHitByAttackChipThisRound'], label: '공격 칩', kind: 'short' },
      { keys: ['orbitingAugerHits', 'electronsHits', 'enemiesHitByOrbitalAugmentThisRound'], label: '궤도 증강', kind: 'short' },
    ],
  },
  {
    title: '효과 활성 상태에서 처치',
    percentBase: 'totalEnemies',
    rows: [
      { keys: ['enemiesKilledInGoldenTower', 'destroyedInGoldenTower'], label: '황금 타워', kind: 'count' },
      { keys: ['taggedByDeathwave', 'enemiesKilledInDeathWave'], label: '죽음의 파동', kind: 'count' },
      { keys: ['destroyedInSpotlight', 'enemiesKilledInSpotlight'], label: '스포트라이트', kind: 'count' },
      { keys: ['enemiesKilledInAmplifyBot', 'destroyedInAmplifyBot'], label: '증폭 봇', kind: 'count' },
      { keys: ['enemiesKilledInGoldenBot', 'destroyedInGoldenBot'], label: '황금 봇', kind: 'count' },
      { keys: ['enemiesKilledByDeathSentence', 'destroyedByDeathPenalty', 'enemiesDestroyedByDeathPenaltyThisRound'], label: '사형 선고', kind: 'count' },
      { keys: ['destroyedInBlackhole', 'destroyedInBlackHole', 'enemiesDestroyedInBlackholeThisRound'], label: '블랙홀', kind: 'count' },
      { keys: ['destroyedInOrbs', 'enemiesDestroyedInOrbsThisRound'], label: '오브', kind: 'count' },
    ],
  },
  {
    title: '적 합계',
    percentBase: 'totalEnemies',
    showPerHour: true,
    rows: [
      { keys: ['totalEnemies'], label: '적 합계', kind: 'count', skipPercent: true },
      { keys: ['totalBasic'], label: '기본', kind: 'count' },
      { keys: ['totalFast'], label: '신속', kind: 'count' },
      { keys: ['totalTank'], label: '탱킹', kind: 'count' },
      { keys: ['totalRanged'], label: '원거리', kind: 'count' },
      { keys: ['totalBoss'], label: '보스', kind: 'count' },
      { keys: ['totalProtector'], label: '수호자', kind: 'count' },
      { keys: ['totalElites'], label: '엘리트', kind: 'count' },
      { keys: ['totalVampire'], label: '뱀파이어', kind: 'count' },
      { keys: ['totalRays'], label: '광선', kind: 'count' },
      { keys: ['totalScatters'], label: '스캐터', kind: 'count' },
      { keys: ['totalSaboteurs'], label: '파괴 공작원', kind: 'count' },
      { keys: ['totalCommanders'], label: '지휘관', kind: 'count' },
      { keys: ['totalOvercharges'], label: '과전하', kind: 'count' },
      { keys: ['guardianSummoned', 'summonedEnemies'], label: '소환된 적', kind: 'count' },
    ],
  },
  {
    title: '코인',
    percentBase: 'coinsEarned',
    showPerHour: true,
    rows: [
      { keys: ['coinsEarned'], label: '코인 획득', kind: 'short', entryField: 'coins', skipPercent: true },
      { keys: ['coinsFromCoinUpgrade'], label: '코인/처치', kind: 'short' },
      { keys: ['coinsFromCoinBonuses'], label: '기타 코인 보너스', kind: 'short' },
      { keys: ['coinsFromCriticalCoin', 'coinsFromCritCoin'], label: '치명타 코인', kind: 'short' },
      { keys: ['coinsFromGoldenTower'], label: '황금 타워', kind: 'short' },
      { keys: ['coinsFromGoldenTowerPlus', 'coinsFromGoldenCombo'], label: '골든 콤보', kind: 'short' },
      { keys: ['coinsFromDeathWave'], label: '죽음의 파동', kind: 'short' },
      { keys: ['coinsFromSpotlight'], label: '스포트라이트', kind: 'short' },
      { keys: ['coinsFromBlackHole'], label: '블랙홀', kind: 'short' },
      { keys: ['coinsFromOrbs'], label: '오브', kind: 'short' },
      { keys: ['goldenBotCoinsEarned'], label: '황금 봇', kind: 'short' },
      { keys: ['coinsFromWaveSkip', 'coinsEarnedWaveSkip'], label: '웨이브 건너뛰기', kind: 'short' },
      { keys: ['coinsPerWave', 'coinsEarnedCPW'], label: '코인/웨이브', kind: 'short' },
      { keys: ['guardianCoinsFetched', 'coinsRecovered'], label: '회수한 코인', kind: 'short' },
      { keys: ['guardianCoinsStolen'], label: '가디언이 훔친 코인', kind: 'short' },
      { keys: ['bountyCoins', 'coinsFromBounty', 'bountyRewardCoins', 'coinsFromBounties'], label: '현상금 코인', kind: 'short' },
    ],
  },
  {
    title: '캐시',
    showPerHour: true,
    rows: [
      { keys: ['cashEarned'], label: '캐시 획득', kind: 'cash' },
      { keys: ['cashFromGoldenTower'], label: '황금 타워', kind: 'cash' },
      { keys: ['interestEarned'], label: '이익 획득', kind: 'cash' },
    ],
  },
  {
    title: '화폐',
    showPerHour: true,
    rows: [
      { keys: ['cellsEarned'], label: '획득한 셀', kind: 'short', entryField: 'cells' },
      { keys: ['gemsThisRound', 'gems', 'guardianGems'], label: '보석', kind: 'count' },
      { keys: ['adGemsThisRound', 'adGems'], label: '광고 보석', kind: 'count' },
      { keys: ['gemBlocksTapped'], label: '보석 블록 탭', kind: 'count' },
      { keys: ['gemsCollected', 'guardianGems'], label: '보석 수집', kind: 'count' },
      { keys: ['guardianMedals', 'medals'], label: '메달', kind: 'count' },
      { keys: ['rerollShardsEarned'], label: '다시 뽑기 파편 획득함', kind: 'short', entryField: 'rerollShards' },
      { keys: ['guardianRerollShards', 'rerollShards'], label: '다시 뽑기 파편', kind: 'count' },
      { keys: ['guardianCannonShards', 'cannonShards'], label: '대포 파편', kind: 'count' },
      { keys: ['guardianArmorShards', 'armorShards'], label: '방어구 파편', kind: 'count' },
      { keys: ['guardianGeneratorShards', 'generatorShards'], label: '발전기 파편', kind: 'count' },
      { keys: ['guardianCoreShards', 'coreShards'], label: '코어 파편', kind: 'count' },
      { keys: ['guardianCommonModules', 'commonModules'], label: '일반 모듈', kind: 'count' },
      { keys: ['guardianRareModules', 'rareModules'], label: '희귀 모듈', kind: 'count' },
    ],
  },
  {
    title: '다음으로 파괴한 적',
    percentBase: 'totalEnemies',
    rows: [
      { keys: ['destroyedByProjectiles'], label: '투사체', kind: 'count' },
      { keys: ['destroyedByThorns'], label: '가시', kind: 'count' },
      { keys: ['destroyedByLandMine'], label: '지뢰', kind: 'count' },
      { keys: ['destroyedByOrbs'], label: '오브', kind: 'count' },
      { keys: ['destroyedByChainLightning'], label: '연쇄 번개', kind: 'count' },
      { keys: ['destroyedBySmartMissile', 'destroyedBySmartMissiles'], label: '스마트 미사일', kind: 'count' },
      { keys: ['destroyedByInnerLandMine', 'destroyedByInnerLandMines'], label: '내부 지뢰', kind: 'count' },
      { keys: ['destroyedBySwamp', 'destroyedByPoisonSwamp'], label: '유독성 늪', kind: 'count' },
      { keys: ['destroyedByDeathWave'], label: '죽음의 파동', kind: 'count' },
      { keys: ['destroyedByDeathRay'], label: '죽음의 광선', kind: 'count' },
      { keys: ['destroyedByBlackHole'], label: '블랙홀', kind: 'count' },
      { keys: ['destroyedByFlameBot'], label: '화염 봇', kind: 'count' },
      { keys: ['destroyedByDeathPenalty'], label: '죽음 페널티', kind: 'count' },
      { keys: ['destroyedByOther', 'destroyedByOthers'], label: '기타', kind: 'count' },
    ],
  },
]

export function extractBattleRawStats(
  rawObj: Record<string, unknown>,
  pickNum: (val: unknown) => number | null,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const sec of BATTLE_REPORT_SECTIONS) {
    for (const row of sec.rows) {
      if (row.entryField) continue
      const canonical = row.keys[0]!
      if (out[canonical] !== undefined) continue
      for (const k of row.keys) {
        const rawVal = rawObj[k]
        if (rawVal === undefined || rawVal === null) continue
        const n = pickNum(rawVal)
        if (n !== null && Number.isFinite(n)) {
          if (n > 0) out[canonical] = n
          break
        }
      }
    }
  }
  return out
}

function formatBattleNum(val: number, kind: BattleStatKind): string {
  if (!Number.isFinite(val)) return '0'
  if (kind === 'count') return Math.trunc(val).toLocaleString('en-US')
  const numStr =
    Math.abs(val) >= 1e6
      ? formatCompactNumber(val)
      : Number.isInteger(val)
        ? val.toLocaleString('en-US')
        : val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return kind === 'cash' ? `$${numStr}` : numStr
}

function formatBattlePerHour(val: number, hours: number, kind: BattleStatKind): string {
  if (!(hours > 0) || !(val > 0)) return ''
  const per = val / hours
  if (!Number.isFinite(per) || per <= 0) return ''
  const numStr =
    Math.abs(per) >= 1e6
      ? formatCompactNumber(per)
      : per < 100
        ? per.toLocaleString('en-US', { maximumFractionDigits: 2 })
        : Math.round(per).toLocaleString('en-US')
  return kind === 'cash' ? `$${numStr}/h` : `${numStr}/h`
}

function formatBattlePct(val: number, base: number): string {
  if (!Number.isFinite(val) || !Number.isFinite(base) || !(base > 0) || !(val > 0)) return ''
  const pct = Number(((val / base) * 100).toFixed(2))
  return ` (${pct}%)`
}

export function formatBattleReportMarkdownLines(run: BattleHistoryEntry): string[] {
  const lines: string[] = []
  const hrs = run.realTimeSec > 0 ? run.realTimeSec / 3600 : 0
  const speedRatio = run.gameTimeSec > 0 && run.realTimeSec > 0 ? run.gameTimeSec / run.realTimeSec : 0
  const modeTxt = getDissonanceTypeLabel(run.dissonanceType)
  const dateTxt = run.dateMs ? formatDateTime(run.dateMs) : '-'

  lines.push(`#### T${run.tier} [${modeTxt}] W${run.wave.toLocaleString('en-US')} (${dateTxt})`)

  // 전투 상세
  const detailParts: string[] = []
  detailParts.push(`전투 날짜 ${dateTxt}`)
  if (run.gameTimeSec > 0) detailParts.push(`게임 시간 ${formatDuration(run.gameTimeSec)}`)
  if (run.realTimeSec > 0) {
    detailParts.push(
      `실시간 ${formatDuration(run.realTimeSec)}${speedRatio > 0 ? ` (x${speedRatio.toFixed(2)})` : ''}`,
    )
  }
  detailParts.push(`티어 ${run.tier}`)
  detailParts.push(`웨이브 ${run.wave.toLocaleString('en-US')}`)
  if (run.killedBy) detailParts.push(`처치자 ${run.killedBy}`)
  if (run.coins > 0) {
    const cphVal = hrs > 0 ? formatBattlePerHour(run.coins, hrs, 'short') : ''
    const cph = cphVal ? ` (${cphVal})` : ''
    detailParts.push(`코인 획득 ${formatBattleNum(run.coins, 'short')}${cph}`)
  }
  if (run.cells > 0) {
    const cellPhVal = hrs > 0 ? formatBattlePerHour(run.cells, hrs, 'short') : ''
    const cellPh = cellPhVal ? ` (${cellPhVal})` : ''
    detailParts.push(`획득한 셀 ${formatBattleNum(run.cells, 'short')}${cellPh}`)
  }
  if (run.note) {
    const safeNote = run.note.replace(/\r?\n+/g, ' ').trim()
    if (safeNote) detailParts.push(`메모 ${safeNote}`)
  }
  lines.push(`- **전투 상세**: ${detailParts.join(' · ')}`)

  const raw = run.rawStats
  if (raw && Object.keys(raw).length > 0) {
    const getBase = (base?: BattlePercentBase): number => {
      if (!base) return 0
      if (base === 'coinsEarned') return run.coins
      return raw[base] ?? 0
    }

    for (const sec of BATTLE_REPORT_SECTIONS) {
      const base = getBase(sec.percentBase)
      const parts: string[] = []
      for (const row of sec.rows) {
        const val = row.entryField ? run[row.entryField] : (raw[row.keys[0]!] ?? 0)
        if (!(val > 0)) continue
        const valStr = formatBattleNum(val, row.kind)
        const pctStr = !row.skipPercent && base > 0 ? formatBattlePct(val, base) : ''
        const phVal = sec.showPerHour && hrs > 0 ? formatBattlePerHour(val, hrs, row.kind) : ''
        const phStr = phVal ? ` [${phVal}]` : ''
        parts.push(`${row.label} ${valStr}${pctStr}${phStr}`)
      }
      if (parts.length > 0) {
        lines.push(`- **${sec.title}**: ${parts.join(' · ')}`)
      }
    }
    return lines
  }

  // Fallback for older cached runs that only have the 17-field `details`
  const d = run.details
  if (d) {
    const coinParts: string[] = []
    if ((d.coinsGoldenTower ?? 0) > 0) coinParts.push(`황타 ${formatCompactNumber(d.coinsGoldenTower!)}`)
    if ((d.coinsBlackHole ?? 0) > 0) coinParts.push(`블홀 ${formatCompactNumber(d.coinsBlackHole!)}`)
    if ((d.coinsDeathWave ?? 0) > 0) coinParts.push(`죽파 ${formatCompactNumber(d.coinsDeathWave!)}`)
    if ((d.coinsSpotlight ?? 0) > 0) coinParts.push(`스라 ${formatCompactNumber(d.coinsSpotlight!)}`)
    if ((d.coinsGoldenBot ?? 0) > 0) coinParts.push(`황금봇 ${formatCompactNumber(d.coinsGoldenBot!)}`)
    if ((d.coinsCriticalCoin ?? 0) > 0) coinParts.push(`치명코인 ${formatCompactNumber(d.coinsCriticalCoin!)}`)
    if ((d.coinsWaveSkip ?? 0) > 0) coinParts.push(`스킵 ${formatCompactNumber(d.coinsWaveSkip!)}`)
    if ((d.highestCpm ?? 0) > 0) coinParts.push(`최고CPM ${formatCompactNumber(d.highestCpm!)}/m`)
    const combatParts: string[] = []
    if ((d.damageDealt ?? 0) > 0) combatParts.push(`총딜 ${formatCompactNumber(d.damageDealt!)}`)
    if ((d.totalEnemies ?? 0) > 0) combatParts.push(`처치 ${formatCompactNumber(d.totalEnemies!)}`)
    if ((d.totalElites ?? 0) > 0) combatParts.push(`엘리트 ${d.totalElites!.toLocaleString('en-US')}`)
    if ((d.totalBoss ?? 0) > 0) combatParts.push(`보스 ${d.totalBoss!.toLocaleString('en-US')}`)
    if ((d.wavesSkipped ?? 0) > 0) combatParts.push(`스킵 ${d.wavesSkipped!.toLocaleString('en-US')}W`)
    if ((d.attackLevelSkips ?? 0) > 0 || (d.healthLevelSkips ?? 0) > 0) {
      combatParts.push(`ALS ${d.attackLevelSkips ?? 0} / HLS ${d.healthLevelSkips ?? 0}`)
    }
    if ((d.deathDefy ?? 0) > 0) combatParts.push(`데스디파이 ${d.deathDefy}회`)
    if ((d.gemsThisRound ?? 0) > 0) combatParts.push(`보석 +${d.gemsThisRound}`)
    if (coinParts.length > 0) lines.push(`- **코인 상세**: ${coinParts.join(' · ')}`)
    if (combatParts.length > 0) lines.push(`- **전투 통계**: ${combatParts.join(' · ')}`)
  }
  return lines
}
