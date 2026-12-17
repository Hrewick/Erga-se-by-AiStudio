import { createWeeklyBossState } from '../data/gameData';
import type { BossContribution, GameState, WeeklyBossState } from '../types/game';
import { getBrasiliaDateString, getBrasiliaWeekKey } from './brasiliaTime';
import { isBossTrialUnlockedForCurrentStrike } from './bossTrialEngine';
import { sanitizePositiveInt, sanitizeText } from './sanitize';
import { getCombatPower, getEffectiveStats } from './workoutEngine';

export const BASE_DAILY_BOSS_ATTACKS = 2;
export const MAX_DAILY_BOSS_ATTACKS = 4;
export const SIMULATED_ALLY_MAX_ATTACKS = 2;
export const SIMULATED_ALLY_ID = 'sim_ally_ahjin';
export const SIMULATED_ALLY_NAME = 'Aliado Simulado (Ahjin Bot)';

export function getMainPlayerId(state: GameState): string {
  return state.googleUser?.uid || `local_${sanitizeText(state.name, { maxLength: 32, fallback: 'hunter' }).toLowerCase().replace(/\s+/g, '_')}`;
}

export function getDailyBossAttackLimit(state: GameState, nowMs: number = Date.now()): {
  dateBr: string;
  used: number;
  bonusEarned: number;
  limit: number;
  remaining: number;
} {
  const todayBr = getBrasiliaDateString(nowMs);
  const tracker =
    state.dailyBossTracker?.dateBr === todayBr
      ? state.dailyBossTracker
      : { dateBr: todayBr, attacksUsed: 0, bonusAttacksEarned: 0 };

  const limit = Math.min(
    MAX_DAILY_BOSS_ATTACKS,
    BASE_DAILY_BOSS_ATTACKS + Math.max(0, tracker.bonusAttacksEarned)
  );
  const used = Math.max(0, tracker.attacksUsed);
  return {
    dateBr: todayBr,
    used,
    bonusEarned: Math.max(0, tracker.bonusAttacksEarned),
    limit,
    remaining: Math.max(0, limit - used)
  };
}

export function ensureBossWeekAndDaySync(state: GameState, nowMs: number = Date.now()): GameState {
  const currentWeek = getBrasiliaWeekKey(nowMs);
  const currentDay = getBrasiliaDateString(nowMs);
  let next = state;

  if (!state.weeklyBoss || state.weeklyBoss.weekKey !== currentWeek) {
    const nextIndex = state.weeklyBoss ? state.weeklyBoss.bossIndex + 1 : 0;
    next = {
      ...next,
      weeklyBoss: createWeeklyBossState(currentWeek, nextIndex)
    };
  }

  if (!state.dailyBossTracker || state.dailyBossTracker.dateBr !== currentDay) {
    next = {
      ...next,
      dailyBossTracker: {
        dateBr: currentDay,
        attacksUsed: 0,
        bonusAttacksEarned: 0
      }
    };
  }

  if (!state.bossTrial || state.bossTrial.dateBr !== currentDay) {
    next = {
      ...next,
      bossTrial: {
        dateBr: currentDay,
        unlockedAttacksToday: 0,
        selectedOptionIdx: 0,
        lastCompletedTitle: ''
      }
    };
  }

  return next;
}

export function getUniqueContributorsCount(boss: WeeklyBossState): number {
  const ids = new Set<string>();
  for (const c of boss.contributions) {
    if (c.damage > 0 && c.playerId) {
      ids.add(c.playerId);
    }
  }
  return ids.size;
}

export function getTotalBossDamage(boss: WeeklyBossState): number {
  return boss.contributions.reduce((acc, c) => acc + Math.max(0, c.damage), 0);
}

export function calculateHunterBossDamage(state: GameState): number {
  const eff = getEffectiveStats(state);
  const power = getCombatPower(state);
  return Math.max(120, Math.round(140 + power * 2.4 + eff.FOR * 4 + eff.AGI * 2.5 + state.level * 14));
}

function upsertContribution(
  contributions: BossContribution[],
  playerId: string,
  playerName: string,
  damage: number,
  isSimulated: boolean,
  nowMs: number
): BossContribution[] {
  const safeId = sanitizeText(playerId, { maxLength: 64, fallback: 'ally_unknown' });
  const safeName = sanitizeText(playerName, { maxLength: 40, fallback: 'Caçador Aliado' });
  const safeDmg = sanitizePositiveInt(damage, 1, 1, 1_000_000);

  const existingIdx = contributions.findIndex((c) => c.playerId === safeId);
  if (existingIdx >= 0) {
    return contributions.map((c, idx) =>
      idx === existingIdx
        ? {
            ...c,
            playerName: safeName,
            damage: c.damage + safeDmg,
            attacks: c.attacks + 1,
            lastAttackAt: nowMs
          }
        : c
    );
  }

  return [
    ...contributions,
    {
      playerId: safeId,
      playerName: safeName,
      isSimulated,
      damage: safeDmg,
      attacks: 1,
      lastAttackAt: nowMs
    }
  ];
}

export interface BossAttackOutcome {
  ok: boolean;
  message: string;
  nextState: GameState;
  dealtDamage: number;
  lockedAtOneHp: boolean;
  bossDefeatedNow: boolean;
}

/**
 * Registers the main player's attack on the Cooperative Weekly Boss,
 * enforcing Brasília daily limit (2 base, up to 4 with bonus) and the 2-contributor lock at 1 HP.
 */
export function attackBossAsMainPlayer(state: GameState, nowMs: number = Date.now()): BossAttackOutcome {
  const synced = ensureBossWeekAndDaySync(state, nowMs);
  const boss = synced.weeklyBoss;

  if (synced.penaltyMode) {
    return {
      ok: false,
      message: 'Saia da Zona de Penalidade antes de atacar o Boss da Guilda!',
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  if (boss.defeated) {
    return {
      ok: false,
      message: 'O Boss desta semana já foi derrotado! Resgate sua recompensa proporcional.',
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  const limitInfo = getDailyBossAttackLimit(synced, nowMs);
  if (limitInfo.remaining <= 0) {
    return {
      ok: false,
      message: `Limite diário de Brasília atingido (${limitInfo.used}/${limitInfo.limit}). Conclua Missão Diária ou Portais para liberar até 4 ataques/dia.`,
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  if (!isBossTrialUnlockedForCurrentStrike(synced, nowMs)) {
    return {
      ok: false,
      message: `🔒 Conclua 1 Exercício de Prova do Boss (Ataque #${limitInfo.used + 1}) antes de atacar!`,
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  const rawDmg = calculateHunterBossDamage(synced);
  const playerId = getMainPlayerId(synced);
  const playerName = sanitizeText(synced.name, { maxLength: 32, fallback: 'Caçador' });

  return applyBossStrike(
    synced,
    {
      playerId,
      playerName,
      damage: rawDmg,
      isSimulated: false,
      consumeDailySlot: true
    },
    nowMs
  );
}

/**
 * Applies a cooperative strike from either a real ally or the local test simulator.
 * Both write into the exact same `contributions` structure.
 */
export function attackBossAsAlly(
  state: GameState,
  params: {
    playerId: string;
    playerName: string;
    damage: number;
    isSimulated: boolean;
  },
  nowMs: number = Date.now()
): BossAttackOutcome {
  const synced = ensureBossWeekAndDaySync(state, nowMs);
  const boss = synced.weeklyBoss;

  if (boss.defeated) {
    return {
      ok: false,
      message: 'O Boss semanal já foi derrotado.',
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  if (params.isSimulated && boss.simulatedAllyAttacksUsed >= SIMULATED_ALLY_MAX_ATTACKS) {
    return {
      ok: false,
      message: `Limite do Simulador de Aliado atingido (${SIMULATED_ALLY_MAX_ATTACKS}/${SIMULATED_ALLY_MAX_ATTACKS} nesta semana). Use um aliado real ou importe o .JSON de um amigo!`,
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  return applyBossStrike(
    synced,
    {
      playerId: params.playerId,
      playerName: params.playerName,
      damage: params.damage,
      isSimulated: params.isSimulated,
      consumeDailySlot: false
    },
    nowMs
  );
}

function applyBossStrike(
  state: GameState,
  strike: {
    playerId: string;
    playerName: string;
    damage: number;
    isSimulated: boolean;
    consumeDailySlot: boolean;
  },
  nowMs: number
): BossAttackOutcome {
  const boss = state.weeklyBoss;
  const effectiveDamage = Math.max(1, Math.min(strike.damage, boss.hp));
  const nextContributions = upsertContribution(
    boss.contributions,
    strike.playerId,
    strike.playerName,
    effectiveDamage,
    strike.isSimulated,
    nowMs
  );

  const uniqueAfter = new Set(nextContributions.filter((c) => c.damage > 0).map((c) => c.playerId)).size;
  const projectedHp = boss.hp - effectiveDamage;

  let nextHp = projectedHp;
  let awaitingAllyFinisher = false;
  let defeated = false;
  let lockedAtOneHp = false;

  if (projectedHp <= 0) {
    if (uniqueAfter < 2) {
      // Mandatory Coop Lock: cannot defeat solo!
      nextHp = 1;
      awaitingAllyFinisher = true;
      defeated = false;
      lockedAtOneHp = true;
    } else {
      nextHp = 0;
      awaitingAllyFinisher = false;
      defeated = true;
    }
  }

  const nextBoss: WeeklyBossState = {
    ...boss,
    hp: nextHp,
    defeated,
    awaitingAllyFinisher,
    simulatedAllyAttacksUsed: boss.simulatedAllyAttacksUsed + (strike.isSimulated ? 1 : 0),
    contributions: nextContributions
  };

  const todayBr = getBrasiliaDateString(nowMs);
  const nextTracker = strike.consumeDailySlot
    ? {
        dateBr: todayBr,
        attacksUsed: (state.dailyBossTracker?.dateBr === todayBr ? state.dailyBossTracker.attacksUsed : 0) + 1,
        bonusAttacksEarned: state.dailyBossTracker?.dateBr === todayBr ? state.dailyBossTracker.bonusAttacksEarned : 0
      }
    : state.dailyBossTracker;

  const nextState: GameState = {
    ...state,
    weeklyBoss: nextBoss,
    dailyBossTracker: nextTracker
  };

  let message = `${strike.playerName} causou ${effectiveDamage} de dano ao Boss!`;
  if (lockedAtOneHp) {
    message =
      '🔒 Cooperação Obrigatória: HP travado em 1! Um 2º contribuinte distinto precisa participar para derrotar o Boss.';
  } else if (defeated) {
    message = `🏆 ${boss.name} foi derrotado em cooperação! Resgate sua recompensa proporcional.`;
  }

  return {
    ok: true,
    message,
    nextState,
    dealtDamage: effectiveDamage,
    lockedAtOneHp,
    bossDefeatedNow: defeated
  };
}

export function getContributionRewardBreakdown(boss: WeeklyBossState, playerId: string): {
  damage: number;
  sharePct: number;
  xp: number;
  gold: number;
  honor: number;
  canClaim: boolean;
  alreadyClaimed: boolean;
} {
  const totalDamage = getTotalBossDamage(boss);
  const entry = boss.contributions.find((c) => c.playerId === playerId && !c.isSimulated);
  const damage = entry?.damage || 0;
  const shareRatio = totalDamage > 0 ? damage / totalDamage : 0;
  const sharePct = Math.round(shareRatio * 100);
  const alreadyClaimed = boss.claimedBy.includes(playerId);

  return {
    damage,
    sharePct,
    xp: damage > 0 ? Math.max(25, Math.round(boss.rewardPool.xp * shareRatio)) : 0,
    gold: damage > 0 ? Math.max(15, Math.round(boss.rewardPool.gold * shareRatio)) : 0,
    honor: damage > 0 ? Math.max(10, Math.round(boss.rewardPool.honor * shareRatio)) : 0,
    canClaim: boss.defeated && damage > 0 && !alreadyClaimed,
    alreadyClaimed
  };
}

/**
 * Merges real ally contributions from an imported .JSON file into the current week's Boss.
 */
export function mergeAllyJsonContributions(
  currentState: GameState,
  importedState: GameState,
  nowMs: number = Date.now()
): { ok: boolean; message: string; nextState: GameState } {
  const synced = ensureBossWeekAndDaySync(currentState, nowMs);
  const currentBoss = synced.weeklyBoss;
  if (currentBoss.defeated) {
    return { ok: false, message: 'O Boss semanal atual já foi derrotado.', nextState: synced };
  }

  const allyId = getMainPlayerId(importedState);
  const myId = getMainPlayerId(synced);
  if (allyId === myId) {
    return {
      ok: false,
      message: 'Este .JSON pertence ao mesmo Caçador atual. Importe o .JSON de outro aliado.',
      nextState: synced
    };
  }

  const allyName = sanitizeText(importedState.name, { maxLength: 32, fallback: 'Aliado Externo' });
  const allyMatchingContrib = importedState.weeklyBoss?.weekKey === currentBoss.weekKey
    ? importedState.weeklyBoss.contributions.find((c) => c.playerId === allyId && !c.isSimulated)
    : undefined;

  const damageToRecord = allyMatchingContrib?.damage
    ? Math.max(1, allyMatchingContrib.damage)
    : calculateHunterBossDamage(importedState);

  const outcome = applyBossStrike(
    synced,
    {
      playerId: allyId,
      playerName: allyName,
      damage: damageToRecord,
      isSimulated: false,
      consumeDailySlot: false
    },
    nowMs
  );

  return {
    ok: outcome.ok,
    message: `Aliado real ${allyName} sincronizado via .JSON (+${outcome.dealtDamage} dano). ${outcome.lockedAtOneHp ? 'HP em 1!' : ''}`,
    nextState: outcome.nextState
  };
}
