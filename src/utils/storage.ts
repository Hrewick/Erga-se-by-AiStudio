import {
  createFreshResetState,
  createInitialSeedState,
  createWeeklyBossState,
  SCHEMA_VERSION,
  STORAGE_KEY
} from '../data/gameData';
import type {
  BossContribution,
  GameState,
  GuildChallenge,
  GuildFriend,
  ShadowUnit,
  StatKey,
  WeeklyBossState
} from '../types/game';
import { getBrasiliaDateString, getBrasiliaWeekKey } from './brasiliaTime';
import { sanitizeImageDataUrl, sanitizePositiveInt, sanitizeText } from './sanitize';

function sanitizeContributions(raw: unknown): BossContribution[] {
  if (!Array.isArray(raw)) return [];
  const out: BossContribution[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const playerId = sanitizeText(obj.playerId, { maxLength: 64, allowEmpty: false, fallback: '' });
    if (!playerId) continue;
    out.push({
      playerId,
      playerName: sanitizeText(obj.playerName, { maxLength: 40, allowEmpty: false, fallback: 'Caçador' }),
      isSimulated: Boolean(obj.isSimulated),
      damage: sanitizePositiveInt(obj.damage, 0, 0, 5_000_000),
      attacks: sanitizePositiveInt(obj.attacks, 1, 0, 500),
      lastAttackAt: sanitizePositiveInt(obj.lastAttackAt, Date.now(), 0, 9_999_999_999_999)
    });
  }
  return out;
}

function sanitizeWeeklyBoss(raw: unknown, currentWeek: string): WeeklyBossState {
  const fallback = createWeeklyBossState(currentWeek, 0);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const weekKey = sanitizeText(obj.weekKey, { maxLength: 16, allowEmpty: false, fallback: currentWeek });
  const bossIndex = sanitizePositiveInt(obj.bossIndex, 0, 0, 9999);
  const templateBase = createWeeklyBossState(weekKey, bossIndex);

  const maxHp = sanitizePositiveInt(obj.maxHp, templateBase.maxHp, 100, 10_000_000);
  const hp = sanitizePositiveInt(obj.hp, maxHp, 0, maxHp);
  const contributions = sanitizeContributions(obj.contributions);
  const claimedBy = Array.isArray(obj.claimedBy)
    ? obj.claimedBy.map((id) => sanitizeText(id, { maxLength: 64, fallback: '' })).filter(Boolean)
    : [];

  return {
    weekKey,
    bossIndex,
    templateId: sanitizeText(obj.templateId, { maxLength: 40, allowEmpty: false, fallback: templateBase.templateId }),
    name: sanitizeText(obj.name, { maxLength: 60, allowEmpty: false, fallback: templateBase.name }),
    title: sanitizeText(obj.title, { maxLength: 80, allowEmpty: false, fallback: templateBase.title }),
    rankLabel: sanitizeText(obj.rankLabel, { maxLength: 40, allowEmpty: false, fallback: templateBase.rankLabel }),
    maxHp,
    hp,
    defeated: Boolean(obj.defeated) && hp === 0,
    awaitingAllyFinisher: Boolean(obj.awaitingAllyFinisher) && hp === 1,
    simulatedAllyAttacksUsed: sanitizePositiveInt(obj.simulatedAllyAttacksUsed, 0, 0, 50),
    contributions,
    claimedBy,
    rewardPool: {
      xp: sanitizePositiveInt((obj.rewardPool as Record<string, unknown> | undefined)?.xp, templateBase.rewardPool.xp, 10, 500_000),
      gold: sanitizePositiveInt((obj.rewardPool as Record<string, unknown> | undefined)?.gold, templateBase.rewardPool.gold, 10, 500_000),
      honor: sanitizePositiveInt((obj.rewardPool as Record<string, unknown> | undefined)?.honor, templateBase.rewardPool.honor, 5, 100_000)
    }
  };
}

function sanitizeGuildFriends(raw: unknown, fallback: GuildFriend[]): GuildFriend[] {
  if (!Array.isArray(raw)) return fallback;
  const out: GuildFriend[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const uid = sanitizeText(obj.uid, { maxLength: 64, allowEmpty: false, fallback: '' });
    if (!uid) continue;
    out.push({
      uid,
      name: sanitizeText(obj.name, { maxLength: 40, allowEmpty: false, fallback: 'Caçador' }),
      rank: sanitizeText(obj.rank, { maxLength: 20, allowEmpty: false, fallback: 'Rank E' }),
      email: sanitizeText(obj.email, { maxLength: 80, fallback: '' }),
      level: sanitizePositiveInt(obj.level, 1, 1, 200),
      photo: sanitizeImageDataUrl(obj.photo),
      power: sanitizePositiveInt(obj.power, 0, 0, 999_999),
      streak: sanitizePositiveInt(obj.streak, 0, 0, 99_999),
      hunterClass: sanitizeText(obj.hunterClass, { maxLength: 32, allowEmpty: false, fallback: 'Nenhuma' }),
      shadowsCount: sanitizePositiveInt(obj.shadowsCount, 0, 0, 16),
      friendCode: obj.friendCode ? sanitizeText(obj.friendCode, { maxLength: 12 }) : undefined,
      isOnline: Boolean(obj.isOnline)
    });
  }
  return out;
}

function sanitizeChallenges(raw: unknown): GuildChallenge[] {
  if (!Array.isArray(raw)) return [];
  const out: GuildChallenge[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = sanitizeText(obj.id, { maxLength: 64, allowEmpty: false, fallback: '' });
    if (!id) continue;
    const typeKey =
      obj.typeKey === 'pushups' || obj.typeKey === 'squats' || obj.typeKey === 'power' ? obj.typeKey : 'pushups';
    out.push({
      id,
      fromUid: sanitizeText(obj.fromUid, { maxLength: 64, fallback: 'me' }),
      fromName: sanitizeText(obj.fromName, { maxLength: 40, fallback: 'Caçador' }),
      toUid: sanitizeText(obj.toUid, { maxLength: 64, fallback: 'ally' }),
      toName: sanitizeText(obj.toName, { maxLength: 40, fallback: 'Aliado' }),
      typeKey,
      title: sanitizeText(obj.title, { maxLength: 100, fallback: 'Desafio da Guilda' }),
      xp: sanitizePositiveInt(obj.xp, 100, 0, 10_000),
      gold: sanitizePositiveInt(obj.gold, 50, 0, 10_000),
      honor: sanitizePositiveInt(obj.honor, 15, 0, 1_000),
      status: obj.status === 'completed' ? 'completed' : 'active',
      createdAt: sanitizePositiveInt(obj.createdAt, Date.now(), 0, 9_999_999_999_999),
      completedAt: obj.completedAt ? sanitizePositiveInt(obj.completedAt, Date.now(), 0, 9_999_999_999_999) : undefined
    });
  }
  return out;
}

function sanitizeShadows(raw: unknown): ShadowUnit[] {
  if (!Array.isArray(raw)) return [];
  const out: ShadowUnit[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = sanitizeText(obj.id, { maxLength: 40, allowEmpty: false, fallback: '' });
    if (!id) continue;
    out.push({
      id,
      lvl: sanitizePositiveInt(obj.lvl, 1, 1, 200),
      xp: sanitizePositiveInt(obj.xp, 0, 0, 1_000_000),
      equipped: Boolean(obj.equipped)
    });
  }
  return out;
}

/**
 * Migrates and sanitizes any saved/imported state (including backup JSON v2/v3)
 * into a complete, valid GameState without breaking older fields.
 */
export function migrateAndSanitizeState(rawObj: unknown, nowMs: number = Date.now()): GameState {
  const base = createFreshResetState(null, nowMs);
  if (!rawObj || typeof rawObj !== 'object') {
    return createInitialSeedState(nowMs);
  }

  const raw = rawObj as Record<string, unknown>;
  const todayBr = getBrasiliaDateString(nowMs);
  const weekBr = getBrasiliaWeekKey(nowMs);

  const rawStats = (raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) as Record<string, unknown>;
  const stats = {
    FOR: sanitizePositiveInt(rawStats.FOR, 10, 0, 9999),
    AGI: sanitizePositiveInt(rawStats.AGI, 10, 0, 9999),
    VIT: sanitizePositiveInt(rawStats.VIT, 10, 0, 9999),
    SEN: sanitizePositiveInt(rawStats.SEN, 10, 0, 9999),
    INT: sanitizePositiveInt(rawStats.INT, 10, 0, 9999)
  };

  const hasDumbbells = Boolean(raw.hasDumbbells);
  const rawEquip = (raw.equipment && typeof raw.equipment === 'object' ? raw.equipment : {}) as Record<string, unknown>;
  const equipment = {
    bodyweight: rawEquip.bodyweight !== undefined ? Boolean(rawEquip.bodyweight) : true,
    dumbbells: rawEquip.dumbbells !== undefined ? Boolean(rawEquip.dumbbells) : hasDumbbells,
    pullupBar: Boolean(rawEquip.pullupBar),
    dipBars: Boolean(rawEquip.dipBars),
    bands: Boolean(rawEquip.bands),
    grip: Boolean(rawEquip.grip),
    running: Boolean(rawEquip.running)
  };

  const rawConsumables = (raw.consumables && typeof raw.consumables === 'object'
    ? raw.consumables
    : {}) as Record<string, unknown>;
  const potionLegacy = sanitizePositiveInt(raw.potions, 0, 0, 9999);
  const potionVal = sanitizePositiveInt(rawConsumables.potion, potionLegacy, 0, 9999);

  const rawEquipped = (raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {}) as Record<string, unknown>;
  const rawGoogle = (raw.googleUser && typeof raw.googleUser === 'object' ? raw.googleUser : null) as Record<
    string,
    unknown
  > | null;

  const googleUser = rawGoogle
    ? {
        uid: sanitizeText(rawGoogle.uid, { maxLength: 80, allowEmpty: false, fallback: 'hunter_uid' }),
        displayName: sanitizeText(rawGoogle.displayName, { maxLength: 60, allowEmpty: false, fallback: 'Caçador' }),
        email: sanitizeText(rawGoogle.email, { maxLength: 100, fallback: '' }),
        photoURL: sanitizeImageDataUrl(rawGoogle.photoURL)
      }
    : null;

  const rawDailyChecks = Array.isArray(raw.dailyChecks) && raw.dailyChecks.length === 4
    ? raw.dailyChecks.map(Boolean)
    : [false, false, false, false];

  const rawTracker = (raw.dailyBossTracker && typeof raw.dailyBossTracker === 'object'
    ? raw.dailyBossTracker
    : {}) as Record<string, unknown>;
  const trackerDate = sanitizeText(rawTracker.dateBr, { maxLength: 16, allowEmpty: false, fallback: todayBr });

  const rawTrial = (raw.bossTrial && typeof raw.bossTrial === 'object'
    ? raw.bossTrial
    : {}) as Record<string, unknown>;
  const trialDate = sanitizeText(rawTrial.dateBr, { maxLength: 16, allowEmpty: false, fallback: todayBr });

  let activePortalSession = null;
  if (raw.activePortalSession && typeof raw.activePortalSession === 'object') {
    const aps = raw.activePortalSession as Record<string, unknown>;
    const tasks = Array.isArray(aps.tasks)
      ? aps.tasks.map((t) => sanitizeText(t, { maxLength: 120, fallback: 'Objetivo' }))
      : [];
    const checks = Array.isArray(aps.checks) && aps.checks.length === tasks.length
      ? aps.checks.map(Boolean)
      : tasks.map(() => false);
    const rew = (aps.rewards && typeof aps.rewards === 'object' ? aps.rewards : {}) as Record<string, unknown>;
    const statKeyRaw = sanitizeText(rew.statKey, { maxLength: 5, fallback: 'FOR' });
    const statKey: StatKey =
      statKeyRaw === 'FOR' || statKeyRaw === 'AGI' || statKeyRaw === 'VIT' || statKeyRaw === 'SEN' || statKeyRaw === 'INT'
        ? statKeyRaw
        : 'FOR';
    activePortalSession = {
      name: sanitizeText(aps.name, { maxLength: 80, fallback: 'Masmorra' }),
      boss: sanitizeText(aps.boss, { maxLength: 80, fallback: 'Chefe' }),
      desc: sanitizeText(aps.desc, { maxLength: 200, fallback: '' }),
      isRed: Boolean(aps.isRed),
      diffMult: Number(aps.diffMult) || 1,
      tasks,
      checks,
      rewards: {
        xp: sanitizePositiveInt(rew.xp, 60, 1, 100_000),
        gold: sanitizePositiveInt(rew.gold, 35, 0, 100_000),
        statKey,
        statGain: sanitizePositiveInt(rew.statGain, 0, 0, 50)
      },
      startedAt: sanitizePositiveInt(aps.startedAt, nowMs, 0, 9_999_999_999_999),
      deadlineTs: sanitizePositiveInt(aps.deadlineTs, nowMs + 3600000, 0, 9_999_999_999_999)
    };
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    authDismissed: raw.authDismissed !== undefined ? Boolean(raw.authDismissed) : true,
    googleUser,
    name: sanitizeText(raw.name, { maxLength: 32, allowEmpty: false, fallback: 'Hrewick' }),
    avatar: sanitizeImageDataUrl(raw.avatar),
    avatarPreset: sanitizeText(raw.avatarPreset, { maxLength: 24, fallback: '' }),
    level: sanitizePositiveInt(raw.level, 1, 1, 200),
    xp: sanitizePositiveInt(raw.xp, 0, 0, 10_000_000),
    gold: sanitizePositiveInt(raw.gold, 0, 0, 100_000_000),
    guildHonor: sanitizePositiveInt(raw.guildHonor, 0, 0, 10_000_000),
    points: sanitizePositiveInt(raw.points, 0, 0, 9999),
    stats,
    hasDumbbells,
    dumbbellKg: sanitizePositiveInt(raw.dumbbellKg, 10, 2, 200),
    equipment,
    streak: sanitizePositiveInt(raw.streak, 0, 0, 99_999),
    dailyStartTs: sanitizePositiveInt(raw.dailyStartTs, nowMs, 0, 9_999_999_999_999),
    lastDailyDateBr: sanitizeText(raw.lastDailyDateBr, { maxLength: 16, allowEmpty: false, fallback: todayBr }),
    workoutVersion: sanitizePositiveInt(raw.workoutVersion, 1, 1, 999_999),
    dailyCompleted: Boolean(raw.dailyCompleted),
    dailyChecks: rawDailyChecks,
    penaltyMode: Boolean(raw.penaltyMode),
    potions: potionVal,
    consumables: {
      potion: potionVal,
      purified_water: sanitizePositiveInt(rawConsumables.purified_water, 0, 0, 9999),
      mana_stone: sanitizePositiveInt(rawConsumables.mana_stone, 0, 0, 9999),
      crystal_shard: sanitizePositiveInt(rawConsumables.crystal_shard, 0, 0, 9999)
    },
    portalRotation: sanitizePositiveInt(raw.portalRotation, 0, 0, 999_999),
    redPortalRotation: sanitizePositiveInt(raw.redPortalRotation, 0, 0, 999_999),
    nextPortalUnlockTs: sanitizePositiveInt(raw.nextPortalUnlockTs, 0, 0, 9_999_999_999_999),
    activePortalSession,
    inventory: Array.isArray(raw.inventory)
      ? raw.inventory.map((id) => sanitizeText(id, { maxLength: 40, fallback: '' })).filter(Boolean)
      : [],
    equipped: {
      weapon: rawEquipped.weapon ? sanitizeText(rawEquipped.weapon, { maxLength: 40 }) : null,
      armor: rawEquipped.armor ? sanitizeText(rawEquipped.armor, { maxLength: 40 }) : null,
      accessory: rawEquipped.accessory ? sanitizeText(rawEquipped.accessory, { maxLength: 40 }) : null,
      title: rawEquipped.title ? sanitizeText(rawEquipped.title, { maxLength: 40 }) : null
    },
    promoProgress: sanitizePositiveInt(raw.promoProgress, 0, 0, 9999),
    hunterClass: sanitizeText(raw.hunterClass, { maxLength: 40, allowEmpty: false, fallback: 'Nenhuma' }),
    castleFloor: sanitizePositiveInt(raw.castleFloor, 1, 1, 100),
    keyCastle: Boolean(raw.keyCastle),
    keyGate: Boolean(raw.keyGate),
    keyCartenon: Boolean(raw.keyCartenon),
    shadows: sanitizeShadows(raw.shadows),
    guildFriends: sanitizeGuildFriends(raw.guildFriends, base.guildFriends),
    localChallenges: sanitizeChallenges(raw.localChallenges),
    friends: Array.isArray(raw.friends)
      ? raw.friends.map((f) => sanitizeText(f, { maxLength: 60 })).filter(Boolean)
      : [],
    cloudUrl: sanitizeText(raw.cloudUrl, { maxLength: 200 }),
    cloudToken: sanitizeText(raw.cloudToken, { maxLength: 200 }),
    lastCloudSync: sanitizeText(raw.lastCloudSync, { maxLength: 40 }),
    muted: Boolean(raw.muted),
    alarmTime: sanitizeText(raw.alarmTime, { maxLength: 10, allowEmpty: false, fallback: '19:00' }),
    activeRaidRoom:
      sanitizeText(raw.activeRaidRoom, { maxLength: 24, fallback: 'AHJIN' })
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '') || 'AHJIN',
    weeklyBoss: sanitizeWeeklyBoss(raw.weeklyBoss, weekBr),
    dailyBossTracker:
      trackerDate === todayBr
        ? {
            dateBr: todayBr,
            attacksUsed: sanitizePositiveInt(rawTracker.attacksUsed, 0, 0, 10),
            bonusAttacksEarned: sanitizePositiveInt(rawTracker.bonusAttacksEarned, 0, 0, 4)
          }
        : {
            dateBr: todayBr,
            attacksUsed: 0,
            bonusAttacksEarned: 0
          },
    bossTrial:
      trialDate === todayBr
        ? {
            dateBr: todayBr,
            unlockedAttacksToday: sanitizePositiveInt(rawTrial.unlockedAttacksToday, 0, 0, 4),
            selectedOptionIdx: sanitizePositiveInt(rawTrial.selectedOptionIdx, 0, 0, 2),
            lastCompletedTitle: sanitizeText(rawTrial.lastCompletedTitle, { maxLength: 120 })
          }
        : {
            dateBr: todayBr,
            unlockedAttacksToday: 0,
            selectedOptionIdx: 0,
            lastCompletedTitle: ''
          }
  };
}

export function loadGameState(nowMs: number = Date.now()): {
  state: GameState;
  recoveredFromCorruption: boolean;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedState(nowMs);
      saveGameState(seed);
      return { state: seed, recoveredFromCorruption: false };
    }
    const parsed = JSON.parse(raw);
    const dataNode = parsed && typeof parsed === 'object' && 'data' in parsed ? parsed.data : parsed;
    if (!dataNode || typeof dataNode !== 'object') {
      throw new Error('INVALID_STATE_OBJECT');
    }
    return {
      state: migrateAndSanitizeState(dataNode, nowMs),
      recoveredFromCorruption: false
    };
  } catch {
    const fallback = createInitialSeedState(nowMs);
    saveGameState(fallback);
    return { state: fallback, recoveredFromCorruption: true };
  }
}

export function saveGameState(state: GameState): void {
  try {
    const normalized: GameState = {
      ...state,
      schemaVersion: SCHEMA_VERSION,
      potions: state.consumables?.potion || 0
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function buildExportPayload(state: GameState, nowMs: number = Date.now()) {
  const dateBr = getBrasiliaDateString(nowMs);
  return {
    app: 'ERGA-SE: Workout',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    exportedDateBr: dateBr,
    data: {
      ...state,
      schemaVersion: SCHEMA_VERSION,
      potions: state.consumables?.potion || 0,
      muted: Boolean(state.muted)
    }
  };
}

export function downloadBackupFile(state: GameState, nowMs: number = Date.now()): string {
  const dateBr = getBrasiliaDateString(nowMs);
  const safeHunter = sanitizeText(state.name, { maxLength: 24, fallback: 'hunter' })
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');
  const filename = `ergase-workout-${safeHunter}-nv${state.level}-${dateBr}.json`;
  const payload = buildExportPayload(state, nowMs);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

export function parseImportedJsonState(jsonText: string, nowMs: number = Date.now()): GameState | null {
  try {
    const obj = JSON.parse(jsonText);
    if (!obj || typeof obj !== 'object') return null;
    const node = 'data' in obj && obj.data && typeof obj.data === 'object' ? obj.data : obj;
    return migrateAndSanitizeState(node, nowMs);
  } catch {
    return null;
  }
}
