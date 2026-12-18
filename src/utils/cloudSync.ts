import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore';
import { CHALLENGE_TYPES, createWeeklyBossState, SCHEMA_VERSION } from '../data/gameData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BossContribution,
  GameState,
  GuildChallenge,
  GuildFriend,
  WeeklyBossState
} from '../types/game';
import {
  calculateHunterBossDamage,
  ensureBossWeekAndDaySync,
  getDailyBossAttackLimit
} from './bossEngine';
import { isBossTrialUnlockedForCurrentStrike } from './bossTrialEngine';
import { getBrasiliaDateString, getBrasiliaWeekKey } from './brasiliaTime';
import { sanitizePositiveInt, sanitizeText, truncateUtf8Bytes } from './sanitize';
import { getCombatPower, getRankObj } from './workoutEngine';

export interface OnlineRaidSnapshot {
  raidId: string;
  weekKey: string;
  roomCode: string;
  bossIndex: number;
  templateId: string;
  name: string;
  title: string;
  rankLabel: string;
  maxHp: number;
  hp: number;
  defeated: boolean;
  awaitingAllyFinisher: boolean;
  contributorCount: number;
  totalDamage: number;
  lastAttackerId: string;
  lastAttackerName: string;
  rewardPool: {
    xp: number;
    gold: number;
    honor: number;
  };
}

export interface OnlineChallengeDoc extends GuildChallenge {
  participants: string[];
  winnerUid: string;
  rewardedUids: string[];
}

export function normalizeRoomCode(raw: string | undefined): string {
  const clean = (raw || 'AHJIN')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return clean.length >= 2 ? clean : 'AHJIN';
}

export function getRaidId(weekKey: string, roomCode: string): string {
  return `${weekKey}_${normalizeRoomCode(roomCode)}`.slice(0, 64);
}

export function getFriendCodeForUid(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
  return clean.padEnd(8, 'X');
}

export async function hashEmailSha256(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clampFirestoreText(
  input: unknown,
  maxBytes: number,
  fallback: string = '',
  allowEmpty: boolean = true
): string {
  const cleaned = truncateUtf8Bytes(
    sanitizeText(input, { maxLength: maxBytes, allowEmpty, fallback }),
    maxBytes
  ).trim();
  if (!cleaned && !allowEmpty) {
    return truncateUtf8Bytes(fallback, maxBytes);
  }
  return cleaned;
}

export function buildCloudUserPayload(state: GameState, user: User) {
  const rawAvatar = state.avatar || '';
  const safeAvatar =
    rawAvatar && new TextEncoder().encode(rawAvatar).length <= 135000 ? rawAvatar : '';
  const friendUids = Array.from(
    new Set(
      [
        ...state.friends,
        ...state.guildFriends
          .filter((f) => f.isOnline || (!f.uid.startsWith('npc_') && !f.uid.startsWith('friend_') && f.uid !== user.uid))
          .map((f) => f.uid)
      ].filter((id) => id && id !== user.uid && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id))
    )
  ).slice(0, 50);

  const fallbackBrDate = getBrasiliaDateString();
  const cleanDailyDateBr = clampFirestoreText(state.lastDailyDateBr, 16, fallbackBrDate, false);
  const rawTrackerDate = clampFirestoreText(state.dailyBossTracker?.dateBr, 16, fallbackBrDate, false);
  const cleanTrackerDate = rawTrackerDate.length >= 8 ? rawTrackerDate : fallbackBrDate;
  const safeDailyStartTs = Number.isFinite(Number(state.dailyStartTs))
    ? Math.max(0, Math.round(Number(state.dailyStartTs)))
    : Date.now();
  const safeNextPortalTs = Number.isFinite(Number(state.nextPortalUnlockTs))
    ? Math.max(0, Math.round(Number(state.nextPortalUnlockTs)))
    : 0;
  const safeShadows = (Array.isArray(state.shadows) ? state.shadows : [])
    .filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && s.id.trim().length > 0)
    .slice(0, 16)
    .map((s) => ({
      id: clampFirestoreText(s.id, 40, 'igris', false),
      lvl: sanitizePositiveInt(s.lvl, 1, 1, 999),
      xp: sanitizePositiveInt(s.xp, 0, 0, 10_000_000),
      equipped: Boolean(s.equipped)
    }));

  const safeWeapon = state.equipped.weapon ? clampFirestoreText(state.equipped.weapon, 40) : '';
  const safeArmor = state.equipped.armor ? clampFirestoreText(state.equipped.armor, 40) : '';
  const safeAccessory = state.equipped.accessory ? clampFirestoreText(state.equipped.accessory, 40) : '';
  const safeTitle = state.equipped.title ? clampFirestoreText(state.equipped.title, 40) : '';

  return {
    uid: user.uid,
    email: clampFirestoreText(user.email || state.googleUser?.email || '', 120),
    displayName: clampFirestoreText(user.displayName || state.name, 60),
    name: clampFirestoreText(state.name, 32, 'Caçador', false),
    avatarPreset: clampFirestoreText(state.avatarPreset, 24),
    avatar: safeAvatar,
    level: sanitizePositiveInt(state.level, 1, 1, 200),
    xp: sanitizePositiveInt(state.xp, 0, 0, 10_000_000),
    gold: sanitizePositiveInt(state.gold, 0, 0, 100_000_000),
    guildHonor: sanitizePositiveInt(state.guildHonor, 0, 0, 10_000_000),
    points: sanitizePositiveInt(state.points, 0, 0, 9999),
    stats: {
      FOR: sanitizePositiveInt(state.stats.FOR, 10, 0, 9999),
      AGI: sanitizePositiveInt(state.stats.AGI, 10, 0, 9999),
      VIT: sanitizePositiveInt(state.stats.VIT, 10, 0, 9999),
      SEN: sanitizePositiveInt(state.stats.SEN, 10, 0, 9999),
      INT: sanitizePositiveInt(state.stats.INT, 10, 0, 9999)
    },
    hasDumbbells: Boolean(state.hasDumbbells),
    dumbbellKg: sanitizePositiveInt(state.dumbbellKg, 10, 2, 200),
    equipment: {
      bodyweight: Boolean(state.equipment.bodyweight),
      dumbbells: Boolean(state.equipment.dumbbells),
      pullupBar: Boolean(state.equipment.pullupBar),
      dipBars: Boolean(state.equipment.dipBars),
      bands: Boolean(state.equipment.bands),
      grip: Boolean(state.equipment.grip),
      running: Boolean(state.equipment.running)
    },
    streak: sanitizePositiveInt(state.streak, 0, 0, 99999),
    dailyStartTs: safeDailyStartTs,
    lastDailyDateBr: cleanDailyDateBr,
    workoutVersion: sanitizePositiveInt(state.workoutVersion, 1, 1, 999999),
    dailyCompleted: Boolean(state.dailyCompleted),
    dailyChecks: [
      Boolean(state.dailyChecks?.[0]),
      Boolean(state.dailyChecks?.[1]),
      Boolean(state.dailyChecks?.[2]),
      Boolean(state.dailyChecks?.[3])
    ],
    penaltyMode: Boolean(state.penaltyMode),
    consumables: {
      potion: sanitizePositiveInt(state.consumables?.potion, 0, 0, 9999),
      purified_water: sanitizePositiveInt(state.consumables?.purified_water, 0, 0, 9999),
      mana_stone: sanitizePositiveInt(state.consumables?.mana_stone, 0, 0, 9999),
      crystal_shard: sanitizePositiveInt(state.consumables?.crystal_shard, 0, 0, 9999)
    },
    portalRotation: sanitizePositiveInt(state.portalRotation, 0, 0, 999999),
    redPortalRotation: sanitizePositiveInt(state.redPortalRotation, 0, 0, 999999),
    nextPortalUnlockTs: safeNextPortalTs,
    inventory: state.inventory.slice(0, 60).map((id) => clampFirestoreText(id, 40)).filter(Boolean),
    equipped: {
      weapon: safeWeapon || null,
      armor: safeArmor || null,
      accessory: safeAccessory || null,
      title: safeTitle || null
    },
    promoProgress: sanitizePositiveInt(state.promoProgress, 0, 0, 9999),
    hunterClass: clampFirestoreText(state.hunterClass, 40, 'Nenhuma', false),
    castleFloor: sanitizePositiveInt(state.castleFloor, 1, 1, 100),
    keyCastle: Boolean(state.keyCastle),
    keyGate: Boolean(state.keyGate),
    keyCartenon: Boolean(state.keyCartenon),
    shadows: safeShadows,
    friendUids,
    muted: Boolean(state.muted),
    alarmTime: clampFirestoreText(state.alarmTime, 10, '19:00', false),
    activeRaidRoom: normalizeRoomCode(state.activeRaidRoom),
    dailyBossTracker: {
      dateBr: cleanTrackerDate,
      attacksUsed: sanitizePositiveInt(state.dailyBossTracker?.attacksUsed, 0, 0, 10),
      bonusAttacksEarned: sanitizePositiveInt(state.dailyBossTracker?.bonusAttacksEarned, 0, 0, 4)
    },
    updatedAt: serverTimestamp()
  };
}

export function buildCloudSyncSignature(state: GameState): string {
  return JSON.stringify({
    name: state.name,
    avatarPreset: state.avatarPreset,
    hasAvatar: Boolean(state.avatar),
    level: state.level,
    xp: state.xp,
    gold: state.gold,
    guildHonor: state.guildHonor,
    points: state.points,
    stats: state.stats,
    hasDumbbells: state.hasDumbbells,
    dumbbellKg: state.dumbbellKg,
    equipment: state.equipment,
    streak: state.streak,
    lastDailyDateBr: state.lastDailyDateBr,
    workoutVersion: state.workoutVersion,
    dailyCompleted: state.dailyCompleted,
    dailyChecks: state.dailyChecks,
    penaltyMode: state.penaltyMode,
    consumables: state.consumables,
    portalRotation: state.portalRotation,
    redPortalRotation: state.redPortalRotation,
    nextPortalUnlockTs: state.nextPortalUnlockTs,
    inventory: state.inventory,
    equipped: state.equipped,
    promoProgress: state.promoProgress,
    hunterClass: state.hunterClass,
    castleFloor: state.castleFloor,
    keyCastle: state.keyCastle,
    keyGate: state.keyGate,
    keyCartenon: state.keyCartenon,
    shadows: state.shadows,
    friends: state.friends,
    guildFriendIds: state.guildFriends.map((f) => f.uid),
    muted: state.muted,
    alarmTime: state.alarmTime,
    activeRaidRoom: state.activeRaidRoom,
    dailyBossTracker: state.dailyBossTracker
  });
}

export async function syncHunterProfileAndSave(state: GameState, user: User): Promise<void> {
  const rank = getRankObj(state.level);
  const friendCode = getFriendCodeForUid(user.uid);
  const safeName = clampFirestoreText(state.name, 32, 'Caçador', false);
  const safePhoto =
    user.photoURL && user.photoURL.startsWith('https://') && user.photoURL.length <= 500
      ? user.photoURL
      : '';

  const userPath = `users/${user.uid}`;
  try {
    await setDoc(doc(db, 'users', user.uid), buildCloudUserPayload(state, user));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const hunterPath = `hunters/${user.uid}`;
  try {
    await setDoc(doc(db, 'hunters', user.uid), {
      uid: user.uid,
      name: safeName,
      photoURL: safePhoto,
      avatarPreset: clampFirestoreText(state.avatarPreset, 24),
      rank: clampFirestoreText(rank.name, 20, 'Rank E', false),
      level: sanitizePositiveInt(state.level, 1, 1, 200),
      hunterClass: clampFirestoreText(state.hunterClass, 40, 'Nenhuma', false),
      power: sanitizePositiveInt(getCombatPower(state), 0, 0, 999999),
      streak: sanitizePositiveInt(state.streak, 0, 0, 99999),
      shadowsCount: sanitizePositiveInt(state.shadows.length, 0, 0, 16),
      friendCode,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, hunterPath);
  }

  const codePath = `friendCodes/${friendCode}`;
  try {
    await setDoc(doc(db, 'friendCodes', friendCode), {
      uid: user.uid,
      name: safeName,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, codePath);
  }

  if (user.email) {
    const emailHash = await hashEmailSha256(user.email);
    const lookupPath = `emailLookup/${emailHash}`;
    try {
      await setDoc(doc(db, 'emailLookup', emailHash), {
        uid: user.uid,
        name: safeName,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, lookupPath);
    }
  }
}

export async function loadCloudUserSave(user: User, localBase: GameState): Promise<{
  mergedState: GameState;
  hadCloudSave: boolean;
}> {
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) {
      const withAuth: GameState = {
        ...localBase,
        authDismissed: true,
        googleUser: {
          uid: user.uid,
          displayName: user.displayName || localBase.name,
          email: user.email || '',
          photoURL: user.photoURL || ''
        }
      };
      return { mergedState: withAuth, hadCloudSave: false };
    }

    const d = snap.data();
    const friendUids: string[] = Array.isArray(d.friendUids)
      ? d.friendUids.filter((x): x is string => typeof x === 'string')
      : [];

    const hydrated: GameState = ensureBossWeekAndDaySync(
      {
        ...localBase,
        schemaVersion: SCHEMA_VERSION,
        authDismissed: true,
        googleUser: {
          uid: user.uid,
          displayName: sanitizeText(d.displayName || user.displayName || d.name, { maxLength: 60 }),
          email: sanitizeText(d.email || user.email || '', { maxLength: 120 }),
          photoURL: user.photoURL || ''
        },
        name: sanitizeText(d.name, { maxLength: 32, allowEmpty: false, fallback: localBase.name }),
        avatarPreset: sanitizeText(d.avatarPreset, { maxLength: 24 }),
        avatar: typeof d.avatar === 'string' ? d.avatar : localBase.avatar,
        level: sanitizePositiveInt(d.level, localBase.level, 1, 200),
        xp: sanitizePositiveInt(d.xp, 0, 0, 10_000_000),
        gold: sanitizePositiveInt(d.gold, 0, 0, 100_000_000),
        guildHonor: sanitizePositiveInt(d.guildHonor, 0, 0, 10_000_000),
        points: sanitizePositiveInt(d.points, 0, 0, 9999),
        stats: d.stats || localBase.stats,
        hasDumbbells: Boolean(d.hasDumbbells),
        dumbbellKg: sanitizePositiveInt(d.dumbbellKg, 10, 2, 200),
        equipment: d.equipment || localBase.equipment,
        streak: sanitizePositiveInt(d.streak, 0, 0, 99999),
        dailyStartTs: Number(d.dailyStartTs) || Date.now(),
        lastDailyDateBr: sanitizeText(d.lastDailyDateBr, { maxLength: 16, fallback: getBrasiliaDateString() }),
        workoutVersion: sanitizePositiveInt(d.workoutVersion, 1, 1, 999999),
        dailyCompleted: Boolean(d.dailyCompleted),
        dailyChecks: Array.isArray(d.dailyChecks) && d.dailyChecks.length === 4 ? d.dailyChecks.map(Boolean) : [false, false, false, false],
        penaltyMode: Boolean(d.penaltyMode),
        consumables: d.consumables || localBase.consumables,
        potions: d.consumables?.potion || 0,
        portalRotation: sanitizePositiveInt(d.portalRotation, 0, 0, 999999),
        redPortalRotation: sanitizePositiveInt(d.redPortalRotation, 0, 0, 999999),
        nextPortalUnlockTs: Number(d.nextPortalUnlockTs) || 0,
        inventory: Array.isArray(d.inventory) ? d.inventory : [],
        equipped: d.equipped || localBase.equipped,
        promoProgress: sanitizePositiveInt(d.promoProgress, 0, 0, 9999),
        hunterClass: sanitizeText(d.hunterClass, { maxLength: 40, fallback: 'Nenhuma' }),
        castleFloor: sanitizePositiveInt(d.castleFloor, 1, 1, 100),
        keyCastle: Boolean(d.keyCastle),
        keyGate: Boolean(d.keyGate),
        keyCartenon: Boolean(d.keyCartenon),
        shadows: Array.isArray(d.shadows) ? d.shadows : [],
        friends: friendUids,
        muted: Boolean(d.muted),
        alarmTime: sanitizeText(d.alarmTime, { maxLength: 10, fallback: '19:00' }),
        activeRaidRoom: normalizeRoomCode(d.activeRaidRoom),
        dailyBossTracker: d.dailyBossTracker || localBase.dailyBossTracker,
        lastCloudSync: new Date().toISOString()
      },
      Date.now()
    );

    return { mergedState: hydrated, hadCloudSave: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function mapHunterDocToFriend(data: Record<string, unknown>): GuildFriend {
  return {
    uid: sanitizeText(data.uid, { maxLength: 128 }),
    name: sanitizeText(data.name, { maxLength: 40, fallback: 'Caçador' }),
    rank: sanitizeText(data.rank, { maxLength: 20, fallback: 'Rank E' }),
    email: 'Online (Firebase)',
    level: sanitizePositiveInt(data.level, 1, 1, 200),
    photo: typeof data.photoURL === 'string' ? data.photoURL : '',
    power: sanitizePositiveInt(data.power, 0, 0, 999999),
    streak: sanitizePositiveInt(data.streak, 0, 0, 99999),
    hunterClass: sanitizeText(data.hunterClass, { maxLength: 40, fallback: 'Nenhuma' }),
    shadowsCount: sanitizePositiveInt(data.shadowsCount, 0, 0, 16),
    friendCode: typeof data.friendCode === 'string' ? data.friendCode : undefined,
    isOnline: true
  };
}

export async function findHunterOnline(rawQuery: string): Promise<GuildFriend | null> {
  const q = rawQuery.trim();
  if (!q) return null;

  let targetUid: string | null = null;

  // 1. Check Base64 Invite Payload
  try {
    const decoded = JSON.parse(decodeURIComponent(escape(atob(q))));
    if (decoded && typeof decoded.uid === 'string' && /^[a-zA-Z0-9_-]{6,128}$/.test(decoded.uid)) {
      targetUid = decoded.uid;
    }
  } catch {
    // not base64
  }

  // 2. Check Email Hash Lookup
  if (!targetUid && q.includes('@')) {
    const hash = await hashEmailSha256(q);
    const lookupPath = `emailLookup/${hash}`;
    try {
      const snap = await getDoc(doc(db, 'emailLookup', hash));
      if (snap.exists()) {
        targetUid = String(snap.data().uid || '');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, lookupPath);
    }
  }

  // 3. Check Friend Code Lookup
  const upperCode = q.toUpperCase();
  if (!targetUid && /^[A-Z0-9]{6,12}$/.test(upperCode)) {
    const codePath = `friendCodes/${upperCode}`;
    try {
      const snap = await getDoc(doc(db, 'friendCodes', upperCode));
      if (snap.exists()) {
        targetUid = String(snap.data().uid || '');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, codePath);
    }
  }

  // 4. Direct UID Fallback
  if (!targetUid && /^[a-zA-Z0-9_-]{10,128}$/.test(q)) {
    targetUid = q;
  }

  if (!targetUid) return null;

  const hunterPath = `hunters/${targetUid}`;
  try {
    const hunterSnap = await getDoc(doc(db, 'hunters', targetUid));
    if (!hunterSnap.exists()) return null;
    return mapHunterDocToFriend(hunterSnap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, hunterPath);
  }
}

export async function fetchLiveFriends(uids: string[]): Promise<GuildFriend[]> {
  const unique = Array.from(new Set(uids.filter((u) => /^[a-zA-Z0-9_-]{6,128}$/.test(u)))).slice(0, 30);
  const results = await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'hunters', uid));
        return snap.exists() ? mapHunterDocToFriend(snap.data()) : null;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `hunters/${uid}`);
      }
    })
  );
  return results.filter((f): f is GuildFriend => f !== null);
}

export async function ensureOnlineRaidExists(
  roomCode: string,
  uid: string,
  nowMs: number = Date.now()
): Promise<string> {
  const weekKey = getBrasiliaWeekKey(nowMs);
  const normRoom = normalizeRoomCode(roomCode);
  const raidId = getRaidId(weekKey, normRoom);
  const raidPath = `raids/${raidId}`;
  const raidRef = doc(db, 'raids', raidId);

  try {
    const existingSnap = await getDoc(raidRef);
    if (existingSnap.exists()) return raidId;

    const weekNum = Number(weekKey.split('-W')[1] || 0);
    const bossIndex = Math.max(0, weekNum % 4);
    const tpl = createWeeklyBossState(weekKey, bossIndex);

    await setDoc(raidRef, {
      raidId,
      weekKey,
      roomCode: normRoom,
      bossIndex: tpl.bossIndex,
      templateId: tpl.templateId,
      name: tpl.name,
      title: tpl.title,
      rankLabel: tpl.rankLabel,
      maxHp: tpl.maxHp,
      hp: tpl.maxHp,
      defeated: false,
      awaitingAllyFinisher: false,
      contributorCount: 0,
      totalDamage: 0,
      lastAttackerId: '',
      lastAttackerName: '',
      createdBy: uid,
      rewardPool: tpl.rewardPool,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return raidId;
  } catch (err) {
    // Handle race condition if another ally created it milliseconds earlier
    const check = await getDoc(raidRef).catch(() => null);
    if (check && check.exists()) return raidId;
    handleFirestoreError(err, OperationType.WRITE, raidPath);
  }
}

export function subscribeOnlineRaid(
  raidId: string,
  onRaidUpdate: (raid: OnlineRaidSnapshot | null) => void,
  onContributionsUpdate: (contribs: BossContribution[], claimedBy: string[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const raidPath = `raids/${raidId}`;
  const unsubRaid = onSnapshot(
    doc(db, 'raids', raidId),
    (snap) => {
      if (!snap.exists()) {
        onRaidUpdate(null);
        return;
      }
      const d = snap.data();
      onRaidUpdate({
        raidId: String(d.raidId || raidId),
        weekKey: String(d.weekKey || ''),
        roomCode: String(d.roomCode || 'AHJIN'),
        bossIndex: Number(d.bossIndex || 0),
        templateId: String(d.templateId || 'igris_crimson'),
        name: String(d.name || 'Boss Semanal'),
        title: String(d.title || ''),
        rankLabel: String(d.rankLabel || 'RANK C'),
        maxHp: Number(d.maxHp || 1200),
        hp: Number(d.hp ?? 1200),
        defeated: Boolean(d.defeated),
        awaitingAllyFinisher: Boolean(d.awaitingAllyFinisher),
        contributorCount: Number(d.contributorCount || 0),
        totalDamage: Number(d.totalDamage || 0),
        lastAttackerId: String(d.lastAttackerId || ''),
        lastAttackerName: String(d.lastAttackerName || ''),
        rewardPool: {
          xp: Number(d.rewardPool?.xp || 420),
          gold: Number(d.rewardPool?.gold || 260),
          honor: Number(d.rewardPool?.honor || 80)
        }
      });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, raidPath);
    }
  );

  const contribPath = `raids/${raidId}/contributions`;
  const contribQuery = query(collection(db, 'raids', raidId, 'contributions'), limit(30));
  const unsubContribs = onSnapshot(
    contribQuery,
    (snapshot) => {
      const contribs: BossContribution[] = [];
      const claimedBy: string[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const pid = String(d.playerId || docSnap.id);
        contribs.push({
          playerId: pid,
          playerName: String(d.playerName || 'Caçador'),
          isSimulated: false,
          damage: Number(d.damage || 0),
          attacks: Number(d.attacks || 1),
          lastAttackAt: Date.now()
        });
        if (d.claimed) claimedBy.push(pid);
      });
      contribs.sort((a, b) => b.damage - a.damage);
      onContributionsUpdate(contribs, claimedBy);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, contribPath);
    }
  );

  return () => {
    unsubRaid();
    unsubContribs();
  };
}

export async function attackOnlineRaidBoss(
  roomCode: string,
  state: GameState,
  user: User,
  nowMs: number = Date.now()
): Promise<{
  ok: boolean;
  message: string;
  nextState: GameState;
  dealtDamage: number;
  lockedAtOneHp: boolean;
  bossDefeatedNow: boolean;
}> {
  const synced = ensureBossWeekAndDaySync(state, nowMs);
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

  const raidId = await ensureOnlineRaidExists(roomCode, user.uid, nowMs);
  const raidRef = doc(db, 'raids', raidId);
  const contribRef = doc(db, 'raids', raidId, 'contributions', user.uid);
  const rawDamage = calculateHunterBossDamage(synced);
  const safeName = sanitizeText(synced.name, { maxLength: 32, allowEmpty: false, fallback: 'Caçador' });

  let dealtDamage = 0;
  let lockedAtOneHp = false;
  let bossDefeatedNow = false;
  let alreadyDefeated = false;

  try {
    await runTransaction(db, async (tx) => {
      const raidSnap = await tx.get(raidRef);
      if (!raidSnap.exists()) {
        throw new Error('RAID_NOT_FOUND');
      }
      const raid = raidSnap.data();
      if (raid.defeated) {
        alreadyDefeated = true;
        return;
      }

      const contribSnap = await tx.get(contribRef);
      const isNewContributor = !contribSnap.exists();
      const nextContributorCount = Number(raid.contributorCount || 0) + (isNewContributor ? 1 : 0);

      const currentHp = Number(raid.hp || 0);
      const effectiveDamage = Math.max(1, Math.min(rawDamage, currentHp));
      const projectedHp = currentHp - effectiveDamage;

      let nextHp = projectedHp;
      let awaitingAllyFinisher = false;
      let defeated = false;

      if (projectedHp <= 0) {
        if (nextContributorCount < 2) {
          nextHp = 1;
          awaitingAllyFinisher = true;
          defeated = false;
          lockedAtOneHp = true;
        } else {
          nextHp = 0;
          awaitingAllyFinisher = false;
          defeated = true;
          bossDefeatedNow = true;
        }
      }

      dealtDamage = effectiveDamage;
      const prevDamage = contribSnap.exists() ? Number(contribSnap.data().damage || 0) : 0;
      const prevAttacks = contribSnap.exists() ? Number(contribSnap.data().attacks || 0) : 0;

      tx.update(raidRef, {
        hp: nextHp,
        defeated,
        awaitingAllyFinisher,
        contributorCount: nextContributorCount,
        totalDamage: Number(raid.totalDamage || 0) + effectiveDamage,
        lastAttackerId: user.uid,
        lastAttackerName: safeName,
        updatedAt: serverTimestamp()
      });

      if (contribSnap.exists()) {
        tx.update(contribRef, {
          playerName: safeName,
          damage: prevDamage + effectiveDamage,
          attacks: prevAttacks + 1,
          updatedAt: serverTimestamp()
        });
      } else {
        tx.set(contribRef, {
          playerId: user.uid,
          playerName: safeName,
          damage: effectiveDamage,
          attacks: 1,
          claimed: false,
          updatedAt: serverTimestamp()
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `raids/${raidId}`);
  }

  if (alreadyDefeated) {
    return {
      ok: false,
      message: 'O Boss desta sala já foi derrotado! Resgate sua recompensa proporcional.',
      nextState: synced,
      dealtDamage: 0,
      lockedAtOneHp: false,
      bossDefeatedNow: false
    };
  }

  const todayBr = getBrasiliaDateString(nowMs);
  const nextState: GameState = {
    ...synced,
    dailyBossTracker: {
      dateBr: todayBr,
      attacksUsed: limitInfo.used + 1,
      bonusAttacksEarned: limitInfo.bonusEarned
    }
  };

  let message = `⚔️ Ataque online registrado: ${dealtDamage} de dano ao Boss!`;
  if (lockedAtOneHp) {
    message =
      '🔒 Cooperação Obrigatória: HP travado em 1! Peça para seu amigo entrar na sala e dar o golpe final!';
  } else if (bossDefeatedNow) {
    message = '🏆 Boss derrotado em cooperação online! Resgate sua recompensa proporcional.';
  }

  return { ok: true, message, nextState, dealtDamage, lockedAtOneHp, bossDefeatedNow };
}

export async function claimOnlineRaidReward(raidId: string, uid: string): Promise<void> {
  const path = `raids/${raidId}/contributions/${uid}`;
  try {
    await updateDoc(doc(db, 'raids', raidId, 'contributions', uid), {
      claimed: true,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeOnlineChallenges(
  uid: string,
  onUpdate: (challenges: OnlineChallengeDoc[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'challenges';
  const q = query(collection(db, path), where('participants', 'array-contains', uid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: OnlineChallengeDoc[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const typeKey: 'pushups' | 'squats' | 'power' =
          d.typeKey === 'pushups' || d.typeKey === 'squats' || d.typeKey === 'power'
            ? d.typeKey
            : 'pushups';
        list.push({
          id: String(d.id || docSnap.id),
          fromUid: String(d.fromUid || ''),
          fromName: String(d.fromName || 'Caçador'),
          toUid: String(d.toUid || ''),
          toName: String(d.toName || 'Aliado'),
          participants: Array.isArray(d.participants) ? d.participants.map(String) : [],
          typeKey,
          title: String(d.title || CHALLENGE_TYPES[typeKey].title),
          xp: Number(d.xp || 100),
          gold: Number(d.gold || 50),
          honor: Number(d.honor || 15),
          status: d.status === 'completed' ? 'completed' : 'active',
          winnerUid: String(d.winnerUid || ''),
          rewardedUids: Array.isArray(d.rewardedUids) ? d.rewardedUids.map(String) : [],
          createdAt: d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now()
        });
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createOnlineChallenge(
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
  typeKey: 'pushups' | 'squats' | 'power'
): Promise<void> {
  const challengeId = `ch_${Date.now()}_${fromUid.slice(0, 6)}`;
  const meta = CHALLENGE_TYPES[typeKey];
  const path = `challenges/${challengeId}`;
  try {
    await setDoc(doc(db, 'challenges', challengeId), {
      id: challengeId,
      fromUid,
      fromName: sanitizeText(fromName, { maxLength: 40, allowEmpty: false, fallback: 'Caçador' }),
      toUid,
      toName: sanitizeText(toName, { maxLength: 40, allowEmpty: false, fallback: 'Aliado' }),
      participants: [fromUid, toUid],
      typeKey,
      title: meta.title,
      xp: meta.xp,
      gold: meta.gold,
      honor: meta.honor,
      status: 'active',
      winnerUid: '',
      rewardedUids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function completeOnlineChallenge(
  challengeId: string,
  winnerUid: string
): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'completed',
      winnerUid,
      rewardedUids: [winnerUid],
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function mergeRaidIntoWeeklyBossState(
  localBoss: WeeklyBossState,
  raid: OnlineRaidSnapshot | null,
  contribs: BossContribution[],
  claimedBy: string[]
): WeeklyBossState {
  if (!raid) return localBoss;
  return {
    weekKey: raid.weekKey || localBoss.weekKey,
    bossIndex: raid.bossIndex,
    templateId: raid.templateId,
    name: raid.name,
    title: raid.title,
    rankLabel: raid.rankLabel,
    maxHp: raid.maxHp,
    hp: raid.hp,
    defeated: raid.defeated,
    awaitingAllyFinisher: raid.awaitingAllyFinisher,
    simulatedAllyAttacksUsed: 0,
    contributions: contribs,
    claimedBy,
    rewardPool: raid.rewardPool
  };
}
