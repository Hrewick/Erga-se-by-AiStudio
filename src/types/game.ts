export type TabId =
  | 'daily'
  | 'status'
  | 'equip'
  | 'portals'
  | 'castle'
  | 'shop'
  | 'guild'
  | 'account';

export type StatKey = 'FOR' | 'AGI' | 'VIT' | 'SEN' | 'INT';
export type DominantMode = StatKey | 'EQUILIBRADO';

export type EquipSlot = 'weapon' | 'armor' | 'accessory' | 'title';
export type ConsumableId = 'potion' | 'purified_water' | 'mana_stone' | 'crystal_shard';

export interface HunterStats {
  FOR: number;
  AGI: number;
  VIT: number;
  SEN: number;
  INT: number;
}

export interface GoogleUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface EquipmentConfig {
  bodyweight: boolean;
  dumbbells: boolean;
  pullupBar: boolean;
  dipBars: boolean;
  bands: boolean;
  grip: boolean;
  running: boolean;
}

export interface WorkoutExercise {
  id: string;
  title: string;
  detail: string;
  focus: string;
  equipmentTag: string;
  restCat: 'cardio' | 'standard' | 'heavy';
  restSec: number;
}

export interface ConsumablesMap {
  potion: number;
  purified_water: number;
  mana_stone: number;
  crystal_shard: number;
}

export interface EquippedMap {
  weapon: string | null;
  armor: string | null;
  accessory: string | null;
  title: string | null;
}

export interface ShadowUnit {
  id: string;
  lvl: number;
  xp: number;
  equipped: boolean;
}

export interface GuildFriend {
  uid: string;
  name: string;
  rank: string;
  email: string;
  level: number;
  photo: string;
  power: number;
  streak: number;
  hunterClass: string;
  shadowsCount: number;
  friendCode?: string;
  isOnline?: boolean;
}

export interface GuildChallenge {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  typeKey: 'pushups' | 'squats' | 'power';
  title: string;
  xp: number;
  gold: number;
  honor: number;
  status: 'active' | 'completed';
  createdAt: number;
  completedAt?: number;
}

export interface ActivePortalSession {
  name: string;
  boss: string;
  desc: string;
  isRed: boolean;
  diffMult: number;
  tasks: string[];
  checks: boolean[];
  rewards: {
    xp: number;
    gold: number;
    statKey: StatKey;
    statGain: number;
  };
  startedAt: number;
  deadlineTs: number;
}

export interface BossContribution {
  playerId: string;
  playerName: string;
  isSimulated: boolean;
  damage: number;
  attacks: number;
  lastAttackAt: number;
}

export interface WeeklyBossState {
  weekKey: string;
  bossIndex: number;
  templateId: string;
  name: string;
  title: string;
  rankLabel: string;
  maxHp: number;
  hp: number;
  defeated: boolean;
  awaitingAllyFinisher: boolean;
  simulatedAllyAttacksUsed: number;
  contributions: BossContribution[];
  claimedBy: string[];
  rewardPool: {
    xp: number;
    gold: number;
    honor: number;
  };
}

export interface DailyBossAttackTracker {
  dateBr: string;
  attacksUsed: number;
  bonusAttacksEarned: number;
}

export interface BossTrialProgress {
  dateBr: string;
  unlockedAttacksToday: number;
  selectedOptionIdx: number;
  lastCompletedTitle?: string;
}

export interface BossTrialOption {
  id: string;
  categoryLabel: string;
  title: string;
  prescription: string;
  rigorRule: string;
  equipmentTag: string;
  timerSeconds: number;
}

export interface BossTrialSet {
  attackSlot: number;
  isBonusSlot: boolean;
  bossRankTier: 'C' | 'B' | 'A' | 'S';
  rigorPercent: number;
  options: BossTrialOption[];
}

export interface GameState {
  schemaVersion: number;
  authDismissed: boolean;
  googleUser: GoogleUser | null;
  name: string;
  avatar: string;
  avatarPreset: string;
  level: number;
  xp: number;
  gold: number;
  guildHonor: number;
  points: number;
  stats: HunterStats;
  hasDumbbells: boolean;
  dumbbellKg: number;
  equipment: EquipmentConfig;
  streak: number;
  dailyStartTs: number;
  lastDailyDateBr: string;
  workoutVersion: number;
  dailyCompleted: boolean;
  dailyChecks: boolean[];
  penaltyMode: boolean;
  potions: number;
  consumables: ConsumablesMap;
  portalRotation: number;
  redPortalRotation: number;
  nextPortalUnlockTs: number;
  activePortalSession: ActivePortalSession | null;
  inventory: string[];
  equipped: EquippedMap;
  promoProgress: number;
  hunterClass: string;
  castleFloor: number;
  keyCastle: boolean;
  keyGate: boolean;
  keyCartenon: boolean;
  shadows: ShadowUnit[];
  guildFriends: GuildFriend[];
  localChallenges: GuildChallenge[];
  friends: string[];
  cloudUrl: string;
  cloudToken: string;
  lastCloudSync: string;
  muted: boolean;
  alarmTime: string;
  activeRaidRoom?: string;
  weeklyBoss: WeeklyBossState;
  dailyBossTracker: DailyBossAttackTracker;
  bossTrial: BossTrialProgress;
}

export interface RankDef {
  id: 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
  name: string;
  minLvl: number;
  maxLvl: number;
  promoGoal: number;
  promoText: string;
}

export interface CatalogItem {
  id: string;
  category: 'consumable' | 'equipment' | 'title';
  type: 'consumable' | EquipSlot;
  name: string;
  price: number;
  bonus?: Partial<HunterStats>;
  desc: string;
}

export interface BossDropItem {
  id: string;
  type: EquipSlot;
  name: string;
  bonus: Partial<HunterStats>;
  desc: string;
}

export interface ShadowMeta {
  id: string;
  name: string;
  icon: string;
  bonusStat: StatKey;
  baseBonus: number;
}

export interface PortalTemplate {
  title: string;
  boss: string;
  desc: string;
  tasks: string[];
}

export interface WeeklyBossTemplate {
  id: string;
  name: string;
  title: string;
  lore: string;
  baseHp: number;
  baseXp: number;
  baseGold: number;
  baseHonor: number;
}
