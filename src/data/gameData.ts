import type {
  BossDropItem,
  CatalogItem,
  GameState,
  PortalTemplate,
  RankDef,
  ShadowMeta,
  WeeklyBossTemplate
} from '../types/game';
import { getBrasiliaDateString, getBrasiliaWeekKey } from '../utils/brasiliaTime';

export const SCHEMA_VERSION = 3;
export const STORAGE_KEY = 'ergase_workout_v1';
export const ONE_HOUR_MS = 60 * 60 * 1000;

function makeAvatarSvg(label: string, bg1: string, bg2: string, accent: string, glyph: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/>
    </linearGradient></defs>
    <rect width="240" height="240" rx="36" fill="url(#g)"/>
    <circle cx="120" cy="96" r="42" fill="${accent}" opacity="0.22" stroke="${accent}" stroke-width="3.5"/>
    <text x="120" y="112" font-size="50" text-anchor="middle" fill="#ffffff">${glyph}</text>
    <text x="120" y="192" font-family="Arial, sans-serif" font-size="20" font-weight="bold" text-anchor="middle" fill="${accent}">${label}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export const AVATAR_PRESETS = [
  { id: 'monarch', name: 'Monarca', src: makeAvatarSvg('MONARCA', '#16072b', '#070b19', '#c084fc', '👑') },
  { id: 'hunter', name: 'Caçador S', src: makeAvatarSvg('RANK S', '#071b33', '#040914', '#38bdf8', '⚡') },
  { id: 'igris', name: 'Carmesim', src: makeAvatarSvg('CARMESIM', '#2b0711', '#0d0508', '#fb7185', '🗡️') },
  { id: 'flame', name: 'Chama', src: makeAvatarSvg('CHAMA', '#291204', '#0d0704', '#fb923c', '🔥') },
  { id: 'wolf', name: 'Lobo', src: makeAvatarSvg('SOLITÁRIO', '#081826', '#040810', '#93c5fd', '🐺') },
  { id: 'abyss', name: 'Abismo', src: makeAvatarSvg('ABISMO', '#0a0824', '#04030c', '#a855f7', '🌑') }
];

export const RANKS: RankDef[] = [
  {
    id: 'E',
    name: 'Rank E',
    minLvl: 1,
    maxLvl: 15,
    promoGoal: 3,
    promoText: 'Conclua 3 Missões Diárias ou Portais Rank E para despertar para o Rank D.'
  },
  {
    id: 'D',
    name: 'Rank D',
    minLvl: 16,
    maxLvl: 32,
    promoGoal: 6,
    promoText: 'Conclua 6 Portais Rank D para avançar ao Rank C.'
  },
  {
    id: 'C',
    name: 'Rank C',
    minLvl: 33,
    maxLvl: 50,
    promoGoal: 10,
    promoText: 'Conclua a Quest de Mudança de Classe (10 desafios) para despertar como Necromante e atingir o Rank B.'
  },
  {
    id: 'B',
    name: 'Rank B',
    minLvl: 51,
    maxLvl: 68,
    promoGoal: 15,
    promoText: 'Conclua 15 desafios de alto nível para evoluir ao Rank A.'
  },
  {
    id: 'A',
    name: 'Rank A',
    minLvl: 69,
    maxLvl: 84,
    promoGoal: 20,
    promoText: 'Conclua 20 desafios Rank A para ascender ao Rank S.'
  },
  {
    id: 'S',
    name: 'Rank S',
    minLvl: 85,
    maxLvl: 120,
    promoGoal: 999,
    promoText: 'Ápice alcançado: Monarca das Sombras.'
  }
];

export const CATALOG_ITEMS: CatalogItem[] = [
  {
    id: 'potion',
    category: 'consumable',
    type: 'consumable',
    name: 'Poção de Recuperação',
    price: 90,
    desc: 'Protege automaticamente contra 1 falha na Zona de Penalidade.'
  },
  {
    id: 'purified_water',
    category: 'consumable',
    type: 'consumable',
    name: 'Água Benta / Elixir Purificador',
    price: 140,
    desc: 'Purifica o corpo e concede +35 XP imediato + 15 de Ouro.'
  },
  {
    id: 'mana_stone',
    category: 'consumable',
    type: 'consumable',
    name: 'Pedra de Mana de Alta Pureza',
    price: 180,
    desc: 'Concede +50 XP imediato e +1 Ponto de Atributo livre.'
  },
  {
    id: 'crystal_shard',
    category: 'consumable',
    type: 'consumable',
    name: 'Fragmento de Cristal',
    price: 260,
    desc: 'Amplifica atributos base: +1 FOR e +1 AGI permanentes.'
  },
  {
    id: 'kasaka',
    category: 'equipment',
    type: 'weapon',
    name: 'Presa de Kasaka',
    price: 180,
    bonus: { FOR: 3, AGI: 2 },
    desc: '+3 FOR, +2 AGI (Veneno Paralisante).'
  },
  {
    id: 'knight_killer',
    category: 'equipment',
    type: 'weapon',
    name: 'Assassino de Cavaleiros',
    price: 420,
    bonus: { FOR: 6, SEN: 4 },
    desc: '+6 FOR, +4 SEN (Perfura Armaduras).'
  },
  {
    id: 'kamish',
    category: 'equipment',
    type: 'weapon',
    name: 'Ira de Kamish',
    price: 1100,
    bonus: { FOR: 14, AGI: 8 },
    desc: '+14 FOR, +8 AGI (Relíquia Dracônica).'
  },
  {
    id: 'igris_armor',
    category: 'equipment',
    type: 'armor',
    name: 'Armadura do Cavaleiro Carmesim',
    price: 360,
    bonus: { VIT: 6, FOR: 2 },
    desc: '+6 VIT, +2 FOR.'
  },
  {
    id: 'monarch_armor',
    category: 'equipment',
    type: 'armor',
    name: 'Armadura Negra do Monarca',
    price: 950,
    bonus: { VIT: 12, INT: 6 },
    desc: '+12 VIT, +6 INT.'
  },
  {
    id: 'demon_ring',
    category: 'equipment',
    type: 'accessory',
    name: 'Anel do Lorde Demônio',
    price: 500,
    bonus: { INT: 6, SEN: 5 },
    desc: '+6 INT (+Ouro), +5 SEN.'
  },
  {
    id: 'title_wolf',
    category: 'title',
    type: 'title',
    name: 'Título: O Lobo Solitário',
    price: 150,
    bonus: { AGI: 3, SEN: 2 },
    desc: '+3 AGI, +2 SEN.'
  },
  {
    id: 'title_slayer',
    category: 'title',
    type: 'title',
    name: 'Título: Assassino de Cavaleiros',
    price: 480,
    bonus: { FOR: 6, VIT: 4 },
    desc: '+6 FOR, +4 VIT.'
  },
  {
    id: 'title_castle_conqueror',
    category: 'title',
    type: 'title',
    name: 'Título: Conquistador do Castelo Demoníaco',
    price: 760,
    bonus: { FOR: 7, INT: 6, SEN: 4 },
    desc: '+7 FOR, +6 INT, +4 SEN.'
  },
  {
    id: 'title_adversity',
    category: 'title',
    type: 'title',
    name: 'Título: Aquele que Superou a Adversidade',
    price: 980,
    bonus: { VIT: 9, AGI: 7, FOR: 6 },
    desc: '+9 VIT, +7 AGI, +6 FOR.'
  },
  {
    id: 'title_monarch',
    category: 'title',
    type: 'title',
    name: 'Título: Monarca das Sombras',
    price: 1200,
    bonus: { FOR: 10, AGI: 8, VIT: 8, INT: 8 },
    desc: 'Bônus Supremo de Soberano.'
  }
];

export const BOSS_DROPS: BossDropItem[] = [
  {
    id: 'drop_golem',
    type: 'armor',
    name: 'Couraça de Pedra do Golem',
    bonus: { VIT: 4, FOR: 2 },
    desc: 'Drop de Chefe: +4 VIT, +2 FOR.'
  },
  {
    id: 'drop_igris_blade',
    type: 'weapon',
    name: 'Espada Longa de Igris',
    bonus: { FOR: 8, AGI: 5 },
    desc: 'Drop de Chefe: +8 FOR, +5 AGI.'
  },
  {
    id: 'drop_orc_axe',
    type: 'weapon',
    name: 'Machado de Presas de Kargalgan',
    bonus: { FOR: 11, VIT: 5 },
    desc: 'Drop de Chefe: +11 FOR, +5 VIT.'
  }
];

export const ALL_SHADOWS: ShadowMeta[] = [
  { id: 'sh_igris', name: 'Igris', icon: '🗡️', bonusStat: 'FOR', baseBonus: 4 },
  { id: 'sh_tank', name: 'Tank', icon: '🐻', bonusStat: 'VIT', baseBonus: 5 },
  { id: 'sh_iron', name: 'Iron', icon: '🛡️', bonusStat: 'FOR', baseBonus: 5 },
  { id: 'sh_tusk', name: 'Presas (Tusk)', icon: '🔥', bonusStat: 'INT', baseBonus: 6 },
  { id: 'sh_kaisel', name: 'Kaisel', icon: '🐉', bonusStat: 'AGI', baseBonus: 6 },
  { id: 'sh_greed', name: 'Ganância (Greed)', icon: '⚡', bonusStat: 'FOR', baseBonus: 7 },
  { id: 'sh_beru', name: 'Beru', icon: '🐜', bonusStat: 'AGI', baseBonus: 8 },
  { id: 'sh_bellion', name: 'Bellion', icon: '👑', bonusStat: 'FOR', baseBonus: 10 }
];

export const PORTAL_TEMPLATES: PortalTemplate[] = [
  {
    title: 'Fenda Subterrânea',
    boss: 'Guardiã de Pedra do Subsolo',
    desc: 'Masmorra de entrada com foco em ritmo cardiorrespiratório e estabilidade de tronco.',
    tasks: [
      '3 rounds de 40s Polichinelos + 30s Prancha',
      '4x15 Agachamento Livre com pausa de 2s',
      '3x12 Flexão de Braço controlada'
    ]
  },
  {
    title: 'Covil da Besta',
    boss: 'Lobo Alfa das Sombras',
    desc: 'Terreno instável que exige potência explosiva de membros inferiores e tração.',
    tasks: [
      '4x12 Afundo Alternado / Passada',
      '4x10 Remada Invertida ou Superman',
      '3 rounds de 25s Escalada (Mountain Climber)'
    ]
  },
  {
    title: 'Ruínas de Joben',
    boss: 'Golem Ancestral de Ruínas',
    desc: 'Combate de atrito contínuo para elevar resistência muscular e controle sob fadiga.',
    tasks: [
      '4x15 Agachamento Profundo + 10 Flexões',
      '3x45s Prancha Lateral (cada lado)',
      '3x12 Burpee controlado'
    ]
  }
];

export const RED_PORTAL_TEMPLATES: PortalTemplate[] = [
  {
    title: 'Portal Vermelho: Floresta Nevada',
    boss: 'Baruka, Líder dos Elfos de Gelo',
    desc: 'Isolamento total em nevasca mortal. Exige alta cadência, força e resistência extrema.',
    tasks: [
      '5x15 Agachamento Explosivo / Goblet',
      '5x12 Flexão Diamante ou com Carga',
      '4 rounds de 45s Burpees + 45s Prancha'
    ]
  },
  {
    title: 'Portal Vermelho: Abismo de Fogo',
    boss: 'Vulcan, Lorde Demônio das Chamas',
    desc: 'Calor sufocante e pressão constante. Concede bônus direto de atributo ao vencer.',
    tasks: [
      '5x12 Flexão Declinada / Arqueiro',
      '4x16 Afundo com Carga / Elevação Pélvica',
      '4x50s Abdômen Remador / Hollow Hold'
    ]
  }
];

export const WEEKLY_BOSS_TEMPLATES: WeeklyBossTemplate[] = [
  {
    id: 'igris_crimson',
    name: 'Igris, o Cavaleiro Carmesim',
    title: 'Comandante da Sala do Trono Vermelho',
    lore: 'Esgrima implacável e velocidade letal. Exige coordenação de ao menos 2 Caçadores para quebrar sua guarda.',
    baseHp: 1200,
    baseXp: 420,
    baseGold: 260,
    baseHonor: 80
  },
  {
    id: 'baran_demon_king',
    name: 'Baran, o Rei dos Demônios',
    title: 'Soberano das Chamas Brancas (Andar 100)',
    lore: 'Tempestade de relâmpagos demoníacos e força bruta. Nenhum Caçador sobrevive sozinho ao golpe final.',
    baseHp: 1550,
    baseXp: 540,
    baseGold: 340,
    baseHonor: 110
  },
  {
    id: 'jeju_ant_queen',
    name: 'Rainha das Formigas de Jeju',
    title: 'Matriarca da Colmeia Rank S',
    lore: 'Regeneração agressiva e enxame incessante. Cooperação da Guilda é obrigatória para selar a colônia.',
    baseHp: 1900,
    baseXp: 680,
    baseGold: 420,
    baseHonor: 140
  },
  {
    id: 'system_architect',
    name: 'O Arquiteto do Sistema',
    title: 'Criador das Provas do Templo de Cartenon',
    lore: 'Manipula estátuas colossais e o próprio código do Sistema. Requer golpe conjunto para colapsar o núcleo.',
    baseHp: 2300,
    baseXp: 850,
    baseGold: 520,
    baseHonor: 180
  }
];

export const CHALLENGE_TYPES = {
  pushups: {
    title: 'Duelo de Força: 50 Flexões + 2 min Prancha',
    xp: 120,
    gold: 60,
    honor: 15
  },
  squats: {
    title: 'Duelo de Resistência: 80 Agachamentos + 100 Polichinelos',
    xp: 140,
    gold: 70,
    honor: 20
  },
  power: {
    title: 'Confronto Direto de Poder & Sequência',
    xp: 100,
    gold: 50,
    honor: 25
  }
} as const;

export function createWeeklyBossState(weekKey: string, bossIndex: number) {
  const safeIdx = Math.max(0, bossIndex);
  const tpl = WEEKLY_BOSS_TEMPLATES[safeIdx % WEEKLY_BOSS_TEMPLATES.length];
  const hpScale = 1 + safeIdx * 0.35;
  const rewardScale = 1 + safeIdx * 0.25;
  const maxHp = Math.round(tpl.baseHp * hpScale);

  const rankTier = safeIdx === 0 ? 'RANK C' : safeIdx === 1 ? 'RANK B' : safeIdx === 2 ? 'RANK A' : 'RANK S';

  return {
    weekKey,
    bossIndex: safeIdx,
    templateId: tpl.id,
    name: tpl.name,
    title: tpl.title,
    rankLabel: `${rankTier} · CICLO #${safeIdx + 1}`,
    maxHp,
    hp: maxHp,
    defeated: false,
    awaitingAllyFinisher: false,
    simulatedAllyAttacksUsed: 0,
    contributions: [],
    claimedBy: [],
    rewardPool: {
      xp: Math.round(tpl.baseXp * rewardScale),
      gold: Math.round(tpl.baseGold * (1 + safeIdx * 0.25)),
      honor: Math.round(tpl.baseHonor * (1 + safeIdx * 0.2))
    }
  };
}

/**
 * Initial seeded profile preserving the user's provided backup JSON v2/v3
 * ("Hrewick", Level 2, 79 Gold, 50kg dumbbells, Victor Henrick, Yoo Jin-Ho & Cha Hae-In).
 */
export function createInitialSeedState(nowMs: number = Date.now()): GameState {
  const todayBr = getBrasiliaDateString(nowMs);
  const weekBr = getBrasiliaWeekKey(nowMs);

  return {
    schemaVersion: SCHEMA_VERSION,
    authDismissed: false,
    googleUser: {
      uid: 'd3622ff3-14a7-4708-b3f5-45ee101152ba',
      displayName: 'Victor Henrick',
      email: 'hrewickfotos2.0@gmail.com',
      photoURL:
        'https://lh3.googleusercontent.com/a/ACg8ocJ-pezJ-bMyxpZFdVEML5bUe8wV506MVNIFVSRsfjqdS7RSqw=s96-c'
    },
    name: 'Hrewick',
    avatar: '',
    avatarPreset: 'hunter',
    level: 2,
    xp: 20,
    gold: 79,
    guildHonor: 0,
    points: 0,
    stats: {
      AGI: 10,
      FOR: 11,
      INT: 15,
      SEN: 10,
      VIT: 10
    },
    hasDumbbells: true,
    dumbbellKg: 50,
    equipment: {
      bodyweight: true,
      dumbbells: true,
      pullupBar: false,
      dipBars: false,
      bands: false,
      grip: false,
      running: false
    },
    streak: 1,
    dailyStartTs: nowMs,
    lastDailyDateBr: todayBr,
    workoutVersion: 1,
    dailyCompleted: false,
    dailyChecks: [false, false, false, false],
    penaltyMode: false,
    potions: 0,
    consumables: {
      potion: 0,
      mana_stone: 0,
      crystal_shard: 0,
      purified_water: 0
    },
    portalRotation: 1,
    redPortalRotation: 0,
    nextPortalUnlockTs: 0,
    activePortalSession: null,
    inventory: [],
    equipped: {
      armor: null,
      title: null,
      weapon: null,
      accessory: null
    },
    promoProgress: 2,
    hunterClass: 'Nenhuma',
    castleFloor: 1,
    keyCastle: false,
    keyGate: false,
    keyCartenon: false,
    shadows: [],
    guildFriends: [
      {
        uid: 'npc_jinho',
        name: 'Yoo Jin-Ho',
        rank: 'Rank D',
        email: 'jinho.ahjin@guild.com',
        level: 18,
        photo: '',
        power: 45,
        streak: 7,
        hunterClass: 'Tanque',
        shadowsCount: 1
      },
      {
        uid: 'npc_cha',
        name: 'Cha Hae-In',
        rank: 'Rank S',
        email: 'hae.in@hunters.com',
        level: 88,
        photo: '',
        power: 495,
        streak: 42,
        hunterClass: 'Espadachim',
        shadowsCount: 4
      }
    ],
    localChallenges: [],
    friends: [],
    cloudUrl: '',
    cloudToken: '',
    lastCloudSync: '',
    muted: false,
    alarmTime: '19:00',
    activeRaidRoom: 'AHJIN',
    weeklyBoss: createWeeklyBossState(weekBr, 0),
    dailyBossTracker: {
      dateBr: todayBr,
      attacksUsed: 0,
      bonusAttacksEarned: 0
    },
    bossTrial: {
      dateBr: todayBr,
      unlockedAttacksToday: 0,
      selectedOptionIdx: 0,
      lastCompletedTitle: ''
    }
  };
}

/**
 * Clean Level 1 state used on full reset.
 */
export function createFreshResetState(
  keepGoogleUser: GameState['googleUser'] = null,
  nowMs: number = Date.now()
): GameState {
  const todayBr = getBrasiliaDateString(nowMs);
  const weekBr = getBrasiliaWeekKey(nowMs);

  return {
    schemaVersion: SCHEMA_VERSION,
    authDismissed: true,
    googleUser: keepGoogleUser,
    name: keepGoogleUser?.displayName || 'Caçador',
    avatar: '',
    avatarPreset: '',
    level: 1,
    xp: 0,
    gold: 0,
    guildHonor: 0,
    points: 3,
    stats: { FOR: 10, AGI: 10, VIT: 10, SEN: 10, INT: 10 },
    hasDumbbells: false,
    dumbbellKg: 10,
    equipment: {
      bodyweight: true,
      dumbbells: false,
      pullupBar: false,
      dipBars: false,
      bands: false,
      grip: false,
      running: false
    },
    streak: 0,
    dailyStartTs: nowMs,
    lastDailyDateBr: todayBr,
    workoutVersion: 1,
    dailyCompleted: false,
    dailyChecks: [false, false, false, false],
    penaltyMode: false,
    potions: 0,
    consumables: { potion: 0, purified_water: 0, mana_stone: 0, crystal_shard: 0 },
    portalRotation: 0,
    redPortalRotation: 0,
    nextPortalUnlockTs: 0,
    activePortalSession: null,
    inventory: [],
    equipped: { weapon: null, armor: null, accessory: null, title: null },
    promoProgress: 0,
    hunterClass: 'Nenhuma',
    castleFloor: 1,
    keyCastle: false,
    keyGate: false,
    keyCartenon: false,
    shadows: [],
    guildFriends: [
      {
        uid: 'npc_jinho',
        name: 'Yoo Jin-Ho',
        rank: 'Rank D',
        email: 'jinho.ahjin@guild.com',
        level: 18,
        photo: '',
        power: 45,
        streak: 7,
        hunterClass: 'Tanque',
        shadowsCount: 1
      },
      {
        uid: 'npc_cha',
        name: 'Cha Hae-In',
        rank: 'Rank S',
        email: 'hae.in@hunters.com',
        level: 88,
        photo: '',
        power: 495,
        streak: 42,
        hunterClass: 'Espadachim',
        shadowsCount: 4
      }
    ],
    localChallenges: [],
    friends: [],
    cloudUrl: '',
    cloudToken: '',
    lastCloudSync: '',
    muted: false,
    alarmTime: '19:00',
    activeRaidRoom: 'AHJIN',
    weeklyBoss: createWeeklyBossState(weekBr, 0),
    dailyBossTracker: {
      dateBr: todayBr,
      attacksUsed: 0,
      bonusAttacksEarned: 0
    },
    bossTrial: {
      dateBr: todayBr,
      unlockedAttacksToday: 0,
      selectedOptionIdx: 0,
      lastCompletedTitle: ''
    }
  };
}
