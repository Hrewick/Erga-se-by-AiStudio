import { ALL_SHADOWS, AVATAR_PRESETS, BOSS_DROPS, CATALOG_ITEMS, RANKS } from '../data/gameData';
import type {
  DominantMode,
  GameState,
  HunterStats,
  RankDef,
  StatKey,
  WorkoutExercise
} from '../types/game';

export function getRankObj(level: number): RankDef {
  return RANKS.find((r) => level >= r.minLvl && level <= r.maxLvl) || RANKS[RANKS.length - 1];
}

export function getXpNeeded(level: number): number {
  return Math.round(100 + Math.pow(Math.max(1, level), 1.65) * 28);
}

export function getEffectiveStats(state: GameState): HunterStats {
  const total: HunterStats = { ...state.stats };
  const allItems = [...CATALOG_ITEMS, ...BOSS_DROPS];

  (['weapon', 'armor', 'accessory', 'title'] as const).forEach((slot) => {
    const itemId = state.equipped[slot];
    if (!itemId) return;
    const item = allItems.find((i) => i.id === itemId);
    if (item && item.bonus) {
      (Object.entries(item.bonus) as [StatKey, number][]).forEach(([k, v]) => {
        total[k] = (total[k] || 0) + v;
      });
    }
  });

  state.shadows
    .filter((s) => s.equipped)
    .forEach((s) => {
      const meta = ALL_SHADOWS.find((m) => m.id === s.id);
      if (meta) {
        total[meta.bonusStat] += meta.baseBonus + Math.floor(s.lvl * 1.5);
      }
    });

  return total;
}

export function getCombatPower(state: GameState): number {
  const s = getEffectiveStats(state);
  const baseStatGain =
    Math.max(0, (s.FOR || 10) - 10) +
    Math.max(0, (s.AGI || 10) - 10) +
    Math.max(0, (s.VIT || 10) - 10) +
    Math.max(0, (s.SEN || 10) - 10) +
    Math.max(0, (s.INT || 10) - 10);
  const levelGain = Math.max(0, (state.level || 1) - 1) * 5;
  return baseStatGain + levelGain;
}

export function getDominantAttribute(stats: HunterStats): DominantMode {
  const entries = (['FOR', 'AGI', 'VIT', 'SEN', 'INT'] as StatKey[]).map((key) => ({
    key,
    val: Math.max(0, stats[key] || 0)
  }));

  const maxVal = Math.max(...entries.map((e) => e.val));
  if (maxVal <= 0) return 'EQUILIBRADO';

  const leaders = entries.filter((e) => e.val === maxVal);
  if (leaders.length !== 1) {
    return 'EQUILIBRADO';
  }
  return leaders[0].key;
}

export function getDominantFocusLabel(mode: DominantMode): string {
  switch (mode) {
    case 'FOR':
      return 'Dominante FOR · Força Bruta & Alavancas';
    case 'AGI':
      return 'Dominante AGI · Explosão, Velocidade & Corrida';
    case 'VIT':
      return 'Dominante VIT · Volume, Resistência & Core';
    case 'SEN':
      return 'Dominante SEN · Controle Unilateral & Pegada';
    case 'INT':
      return 'Dominante INT · Cadência Tática & Tempo Sob Tensão';
    case 'EQUILIBRADO':
    default:
      return 'Modo Equilibrado · Condicionamento Completo';
  }
}

export function getExerciseRestSeconds(
  state: GameState,
  category: 'cardio' | 'standard' | 'heavy' = 'standard'
): number {
  const eff = getEffectiveStats(state);
  const baseMap = { cardio: 35, standard: 60, heavy: 95 };
  const base = baseMap[category];
  const recoveryBonus = Math.round((eff.AGI - 10) * 0.85 + (eff.SEN - 10) * 0.25);
  const loadAdjustment =
    category === 'heavy' ? Math.round((eff.FOR - 10) * 0.35) : Math.round((eff.VIT - 10) * 0.2);
  return Math.max(20, Math.min(180, base + loadAdjustment - recoveryBonus));
}

export function getActiveAvatarSrc(state: GameState): string {
  if (state.avatar) return state.avatar;
  if (state.avatarPreset) {
    const p = AVATAR_PRESETS.find((item) => item.id === state.avatarPreset);
    if (p) return p.src;
  }
  if (state.googleUser?.photoURL) {
    return state.googleUser.photoURL;
  }
  return '';
}

export function getActiveEquipmentSummary(state: GameState): string {
  const eq = state.equipment;
  const labels: string[] = [];
  if (eq.dumbbells && state.hasDumbbells) labels.push(`Halteres ${state.dumbbellKg}kg`);
  if (eq.pullupBar) labels.push('Barra Fixa');
  if (eq.dipBars) labels.push('Paralelas');
  if (eq.bands) labels.push('Elásticos');
  if (eq.grip) labels.push('Pegada/Antebraço');
  if (eq.running) labels.push('Corrida');
  if (eq.bodyweight || labels.length === 0) labels.unshift('Peso Corporal');
  return labels.join(' · ');
}

interface WorkoutTierProfile {
  tierIndex: number;
  label: string;
  sets: number;
  condSets: number;
  repScale: number;
  plankSec: number;
  runKm: number;
  dumbbellRatio: number;
}

/**
 * Computes consistent difficulty scaling:
 * - Level 1-5 (Rank E early): Very light, joint-friendly beginner start (2 sets, low reps)
 * - Rank D -> Rank C -> Rank B -> Rank A: Progressive overload across volume & leverage
 * - Rank S (Lv 85+): Professional athlete workload (5 sets, advanced/weighted skills)
 */
export function getWorkoutTierProfile(level: number, eff: HunterStats): WorkoutTierProfile {
  const safeLvl = Math.max(1, level);
  const vitBonus = Math.floor(Math.max(0, eff.VIT - 10) / 14);
  const senBonus = Math.max(0, eff.SEN - 10);
  const agiBonus = Math.max(0, eff.AGI - 10);

  if (safeLvl <= 5) {
    return {
      tierIndex: 0,
      label: 'Iniciante Leve (Rank E)',
      sets: 2,
      condSets: 2,
      repScale: 0.55 + (safeLvl - 1) * 0.06,
      plankSec: Math.min(25, 15 + (safeLvl - 1) * 2 + Math.floor(senBonus * 0.5)),
      runKm: Number((0.8 + (safeLvl - 1) * 0.15).toFixed(1)),
      dumbbellRatio: 0.14 + (safeLvl - 1) * 0.02
    };
  }

  if (safeLvl <= 15) {
    return {
      tierIndex: 1,
      label: 'Iniciante Progressivo (Rank E)',
      sets: Math.min(3, 2 + (safeLvl >= 10 ? 1 : 0)),
      condSets: 2,
      repScale: 0.8 + (safeLvl - 6) * 0.03,
      plankSec: Math.min(40, 24 + (safeLvl - 6) * 1.5 + Math.floor(senBonus * 0.5)),
      runKm: Number((1.5 + (safeLvl - 6) * 0.12).toFixed(1)),
      dumbbellRatio: 0.24 + (safeLvl - 6) * 0.018
    };
  }

  if (safeLvl <= 32) {
    return {
      tierIndex: 2,
      label: 'Base Sólida (Rank D)',
      sets: Math.min(4, 3 + (vitBonus >= 2 ? 1 : 0)),
      condSets: 3,
      repScale: 1.05 + (safeLvl - 16) * 0.018,
      plankSec: Math.min(60, 40 + (safeLvl - 16) + Math.floor(senBonus * 0.6)),
      runKm: Number((2.6 + (safeLvl - 16) * 0.08 + agiBonus * 0.03).toFixed(1)),
      dumbbellRatio: 0.42 + (safeLvl - 16) * 0.012
    };
  }

  if (safeLvl <= 50) {
    return {
      tierIndex: 3,
      label: 'Intermediário Avançado (Rank C)',
      sets: Math.min(4, 3 + (safeLvl >= 40 ? 1 : 0)),
      condSets: 3,
      repScale: 1.32 + (safeLvl - 33) * 0.015,
      plankSec: Math.min(78, 55 + (safeLvl - 33) + Math.floor(senBonus * 0.6)),
      runKm: Number((4.0 + (safeLvl - 33) * 0.08 + agiBonus * 0.03).toFixed(1)),
      dumbbellRatio: 0.62 + (safeLvl - 33) * 0.008
    };
  }

  if (safeLvl <= 68) {
    return {
      tierIndex: 4,
      label: 'Avançado (Rank B)',
      sets: 4,
      condSets: 4,
      repScale: 1.55 + (safeLvl - 51) * 0.012,
      plankSec: Math.min(95, 72 + Math.floor((safeLvl - 51) * 0.9) + Math.floor(senBonus * 0.6)),
      runKm: Number((5.5 + (safeLvl - 51) * 0.1 + agiBonus * 0.04).toFixed(1)),
      dumbbellRatio: 0.78 + (safeLvl - 51) * 0.006
    };
  }

  if (safeLvl <= 84) {
    return {
      tierIndex: 5,
      label: 'Elite de Combate (Rank A)',
      sets: Math.min(5, 4 + (safeLvl >= 76 ? 1 : 0)),
      condSets: 4,
      repScale: 1.75 + (safeLvl - 69) * 0.012,
      plankSec: Math.min(115, 90 + Math.floor((safeLvl - 69) * 1.1) + Math.floor(senBonus * 0.6)),
      runKm: Number((7.2 + (safeLvl - 69) * 0.12 + agiBonus * 0.04).toFixed(1)),
      dumbbellRatio: 0.88 + (safeLvl - 69) * 0.005
    };
  }

  return {
    tierIndex: 6,
    label: 'Nível Profissional (Rank S)',
    sets: 5,
    condSets: 5,
    repScale: Math.min(2.35, 1.95 + (safeLvl - 85) * 0.012),
    plankSec: Math.min(150, 110 + (safeLvl - 85) + Math.floor(senBonus * 0.7)),
    runKm: Number(Math.min(16, 9.5 + (safeLvl - 85) * 0.15 + agiBonus * 0.05).toFixed(1)),
    dumbbellRatio: 1.0
  };
}

function hashBrasiliaDate(dateStr: string): number {
  let acc = 0;
  for (let i = 0; i < dateStr.length; i++) {
    acc = (acc * 31 + dateStr.charCodeAt(i)) % 997;
  }
  return acc;
}

const CYCLE_DESCRIPTIONS = [
  'Ciclo A · Empurrar & Base Anterior',
  'Ciclo B · Puxar & Cadeia Posterior',
  'Ciclo C · Corpo Inteiro & Potência Unilateral',
  'Ciclo D · Técnica, Core & Resistência'
] as const;

/**
 * Generates a 4-exercise adaptive daily protocol with:
 * - Beginner-safe Level 1 floor scaling smoothly up to Pro-level Rank S
 * - 4-day muscle-group rotation (A/B/C/D) so groups recover and workouts never repeat mindlessly
 * - Full support for all 7 selectable equipment types & dominant attribute focus
 */
export function buildAdaptiveDailyWorkout(state: GameState): {
  dominant: DominantMode;
  focusLabel: string;
  tierLabel: string;
  cycleLabel: string;
  exercises: WorkoutExercise[];
} {
  const eff = getEffectiveStats(state);
  const dominant = getDominantAttribute(state.stats);
  const tier = getWorkoutTierProfile(state.level, eff);
  const eq = state.equipment;
  const useDumbbells = Boolean(state.hasDumbbells && eq.dumbbells);

  // Safe progressive dumbbell load: never starts a Level 1-2 user at 50kg single-arm curls
  const maxDumbbell = Math.max(2, state.dumbbellKg || 10);
  const forScale = 1 + Math.max(0, eff.FOR - 10) * 0.012;
  const workingKg = useDumbbells
    ? Math.max(2, Math.min(maxDumbbell, Math.round(maxDumbbell * tier.dumbbellRatio * forScale)))
    : 0;
  const lightKg = useDumbbells ? Math.max(2, Math.round(workingKg * 0.7)) : 0;

  const cycleIdx = (hashBrasiliaDate(state.lastDailyDateBr || '2026-12-16') + Math.max(0, state.workoutVersion - 1)) % 4;
  const cycleLabel = CYCLE_DESCRIPTIONS[cycleIdx];

  const calcReps = (base: number, min = 5, max = 28) =>
    Math.max(min, Math.min(max, Math.round(base * tier.repScale)));

  const tempoSuffix =
    dominant === 'INT' && tier.tierIndex >= 1
      ? ' (cadência 3-1-1)'
      : dominant === 'SEN' && tier.tierIndex >= 1
      ? ' (pausa 2s)'
      : '';

  // Select progressive exercise names per tier (0=Very Easy Lv1 -> 6=Pro Rank S) & cycle angle (A/B/C/D)
  const pickPush = (): { title: string; reps: number; tag: string; focus: string } => {
    if (eq.dipBars && (cycleIdx === 0 || cycleIdx === 2) && tier.tierIndex >= 2) {
      return {
        title:
          tier.tierIndex >= 5
            ? `Paralelas Profundas + Flexão Arqueiro${tempoSuffix}`
            : `Mergulho nas Paralelas (Dips)${tempoSuffix}`,
        reps: calcReps(8, 6, 20),
        tag: 'Paralelas',
        focus: 'Peito Inferior, Ombros & Tríceps'
      };
    }

    if (useDumbbells && (cycleIdx === 0 || cycleIdx === 2)) {
      const nameByTier =
        cycleIdx === 0
          ? [
              `Supino Chão Leve com Halteres (${lightKg}kg)`,
              `Supino Chão com Halteres (${workingKg}kg)`,
              `Supino Chão + Crucifixo com Halteres (${workingKg}kg)`,
              `Supino Chão Unilateral com Halter (${workingKg}kg)${tempoSuffix}`,
              `Supino Alternado + Pullover (${workingKg}kg)${tempoSuffix}`,
              `Floor Press Pesado + Crucifixo (${workingKg}kg)${tempoSuffix}`,
              `Floor Press Explosivo + Press Pesado (${workingKg}kg)${tempoSuffix}`
            ]
          : [
              `Desenvolvimento Sentado Leve (${lightKg}kg)`,
              `Desenvolvimento Militar Sentado (${workingKg}kg)`,
              `Arnold Press em Pé com Halteres (${workingKg}kg)`,
              `Push Press com Halteres (${workingKg}kg)${tempoSuffix}`,
              `Desenvolvimento Unilateral em Pé (${workingKg}kg)${tempoSuffix}`,
              `Clean & Press com Halteres (${workingKg}kg)${tempoSuffix}`,
              `Thruster Pesado + Press Estrito (${workingKg}kg)${tempoSuffix}`
            ];
      return {
        title: nameByTier[tier.tierIndex],
        reps: calcReps(10, 6, 18),
        tag: `Halteres ${tier.tierIndex === 0 ? lightKg : workingKg}kg`,
        focus: cycleIdx === 0 ? 'Peito & Tríceps' : 'Ombros, Estabilidade & Potência'
      };
    }

    if (eq.bands && cycleIdx === 3) {
      return {
        title:
          tier.tierIndex === 0
            ? 'Tríceps Testa / Press Leve com Elástico'
            : `Crucifixo + Tríceps Francês com Elástico${tempoSuffix}`,
        reps: calcReps(10, 6, 22),
        tag: 'Elásticos',
        focus: 'Tríceps, Peito & Controle Escapular'
      };
    }

    // Bodyweight push rotated by cycle so back-to-back days emphasize different angles
    const bwPushA = [
      'Flexão na Parede (Pegada Confortável)',
      'Flexão com Joelhos Apoiados',
      'Flexão de Braço Padrão Controlada',
      `Flexão Declinada (Pés Elevados)${tempoSuffix}`,
      `Flexão Arqueiro Alternada${tempoSuffix}`,
      `Flexão Pliométrica Explosiva${tempoSuffix}`,
      `Flexão Unilateral Assistida / Planche Lean${tempoSuffix}`
    ];
    const bwPushB = [
      'Extensão de Tríceps na Parede (Inclinada)',
      'Mergulho Leve no Banco/Cadeira (Joelhos Flexionados)',
      'Flexão Fechada (Foco em Tríceps)',
      `Flexão Diamante Controlada${tempoSuffix}`,
      `Mergulho no Banco Pés Elevados + Diamante${tempoSuffix}`,
      `Extensão Corporal de Tríceps (Sphinx Push-Up)${tempoSuffix}`,
      `Impossible Dip / Flexão Esfinge Pro${tempoSuffix}`
    ];
    const bwPushC = [
      'Flexão Inclinada Alta (Mãos na Mesa/Sofá)',
      'Flexão Inclinada Média + Toque nos Ombros',
      'Flexão Pike Leve (Foco em Ombros)',
      `Flexão Pike Profunda${tempoSuffix}`,
      `Flexão Pike Pés Elevados${tempoSuffix}`,
      `Handstand Push-Up (Parede, Excêntrica)${tempoSuffix}`,
      `Flexão em Parada de Mãos (HSPU Completa)${tempoSuffix}`
    ];
    const bwPushD = [
      'Prancha Alta com Retração Escapular na Parede',
      'Flexão Negativa Lenta (3s descida, joelhos)',
      `Flexão Escapular + Pausa 2s embaixo`,
      `Flexão Tática Cadenciada (3-1-1)`,
      `Pseudo-Planche Push-Up Controlada${tempoSuffix}`,
      `Pseudo-Planche com Pausa Isométrica 2s`,
      `Planche Push-Up Tuck / Pseudo-Planche Pro`
    ];
    const pool = [bwPushA, bwPushB, bwPushC, bwPushD][cycleIdx];

    return {
      title: pool[tier.tierIndex],
      reps: calcReps(9, 5, 25),
      tag: 'Peso Corporal',
      focus:
        cycleIdx === 1
          ? 'Tríceps & Braços'
          : cycleIdx === 2
          ? 'Ombros & Deltoides'
          : cycleIdx === 3
          ? 'Escápulas & Tempo Sob Tensão'
          : 'Peito & Empurrar Horizontal'
    };
  };

  const pickPull = (): { title: string; reps: number; tag: string; focus: string } => {
    if (eq.pullupBar && (cycleIdx === 1 || cycleIdx === 2)) {
      const barByTier =
        cycleIdx === 1
          ? [
              'Suspensão Escapular na Barra (Ativação Leve)',
              'Barra Australiana Baixa / Negativa Controlada',
              'Barra Fixa Supinada (Chin-up)',
              `Barra Fixa Pronada Estrita${tempoSuffix}`,
              `Barra Fixa Pegada Larga + Pausa no Topo${tempoSuffix}`,
              `Barra Fixa Explosiva (Peito na Barra)${tempoSuffix}`,
              `Muscle-Up / Barra Fixa Lastreada Pro${tempoSuffix}`
            ]
          : [
              'Pendura Ativa Leve na Barra (15-20s)',
              'Barra Australiana Pegada Neutra/Supinada',
              'Chin-up com Pausa de 2s no Topo',
              `Barra Fixa Comando (Alternando Lados)${tempoSuffix}`,
              `Barra Fixa Arqueiro na Barra${tempoSuffix}`,
              `L-Sit Pull-Up (Barra Fixa em L)${tempoSuffix}`,
              `Barra Fixa Unilateral Assistida / L-Sit Pro${tempoSuffix}`
            ];
      return {
        title: barByTier[tier.tierIndex],
        reps: tier.tierIndex <= 1 ? calcReps(6, 4, 12) : calcReps(7, 4, 18),
        tag: eq.grip ? 'Barra + Pegada' : 'Barra Fixa',
        focus: cycleIdx === 1 ? 'Dorsal & Amplitude' : 'Bíceps, Core & Tração Dinâmica'
      };
    }

    if (useDumbbells && (cycleIdx === 1 || cycleIdx === 3)) {
      const dbPullByTier =
        cycleIdx === 1
          ? [
              `Remada Apoiada Leve com Halter (${lightKg}kg)`,
              `Remada Unilateral (Serrote) (${workingKg}kg)`,
              `Remada Curvada Bilateral (${workingKg}kg)${tempoSuffix}`,
              `Remada Serrote Pesada + Encolhimento (${workingKg}kg)${tempoSuffix}`,
              `Remada Pendlay com Halteres (${workingKg}kg)${tempoSuffix}`,
              `Remada Renegada + Remada Alta (${workingKg}kg)${tempoSuffix}`,
              `Kroc Row Pesada (Alta Intensidade) (${workingKg}kg)${tempoSuffix}`
            ]
          : [
              `Rosca Martelo Leve + Encolhimento (${lightKg}kg)`,
              `Crucifixo Inverso com Halter (${lightKg}kg)`,
              `Rosca Direta + Crucifixo Inverso (${workingKg}kg)${tempoSuffix}`,
              `Pullover com Halter + Face Pull Inclinado (${workingKg}kg)${tempoSuffix}`,
              `Remada Inclinada 45° + Rosca Martelo (${workingKg}kg)${tempoSuffix}`,
              `High Pull (Remada Alta Explosiva) (${workingKg}kg)${tempoSuffix}`,
              `Snatch Unilateral + High Pull Pro (${workingKg}kg)${tempoSuffix}`
            ];
      return {
        title: dbPullByTier[tier.tierIndex],
        reps: calcReps(10, 6, 18),
        tag: `Halteres ${tier.tierIndex === 0 ? lightKg : workingKg}kg`,
        focus: cycleIdx === 1 ? 'Costas & Dorsal Média' : 'Posterior de Ombros, Trapézio & Bíceps'
      };
    }

    if (eq.bands) {
      return {
        title:
          tier.tierIndex === 0
            ? 'Puxada Leve com Elástico + Abertura Escapular'
            : cycleIdx === 0 || cycleIdx === 2
            ? `Pull-Apart Escapular + Remada Alta com Elástico${tempoSuffix}`
            : `Remada Baixa + Face Pull com Elástico${tempoSuffix}`,
        reps: calcReps(11, 6, 24),
        tag: 'Elásticos',
        focus: 'Posterior de Ombros & Dorsal'
      };
    }

    const bwPullA = [
      'Anjo no Solo (W-Y-T) em Pé ou Deitado',
      'Retração Escapular no Solo + Superman Leve',
      'Remada Invertida na Mesa (Joelhos Flexionados)',
      `Remada Invertida na Mesa (Corpo Reto)${tempoSuffix}`,
      `Remada Invertida Pés Elevados${tempoSuffix}`,
      `Remada Explosiva na Mesa / Barra Baixa`,
      `Front Lever Row Tuck Avançado Pro`
    ];
    const bwPullB = [
      'Superman Alternado Suave (Braço/Perna)',
      'Puxada Isométrica na Toalha (5s por rep)',
      'Remada na Toalha Presa na Porta',
      `Remada Unilateral Assistida na Toalha${tempoSuffix}`,
      `Remada Unilateral na Toalha (Pés à Frente)${tempoSuffix}`,
      `Tuck Front Lever + Remada Unilateral`,
      `Front Lever Isométrico + Remada Pro`
    ];
    const pullPool = cycleIdx === 1 || cycleIdx === 3 ? bwPullB : bwPullA;
    return {
      title: pullPool[tier.tierIndex],
      reps: calcReps(9, 5, 22),
      tag: 'Peso Corporal',
      focus: cycleIdx === 1 || cycleIdx === 3 ? 'Dorsal & Antebraço' : 'Postura, Romboides & Costas'
    };
  };

  const pickLegs = (): { title: string; reps: number; tag: string; focus: string } => {
    const isPosteriorDay = cycleIdx === 1 || cycleIdx === 3;

    if (useDumbbells && (cycleIdx === 0 || cycleIdx === 1 || cycleIdx === 2)) {
      if (isPosteriorDay) {
        return {
          title:
            tier.tierIndex === 0
              ? `Ponte Glútea no Solo + Terra Leve (${lightKg}kg)`
              : `Levantamento Terra Romeno (Stiff) com Halteres (${workingKg}kg)${tempoSuffix}`,
          reps: calcReps(10, 6, 18),
          tag: `Halteres ${tier.tierIndex === 0 ? lightKg : workingKg}kg`,
          focus: 'Posterior de Coxa & Glúteos'
        };
      }
      const dbLegByTier =
        cycleIdx === 0
          ? [
              `Agachamento na Cadeira com Halter Leve (${lightKg}kg)`,
              `Agachamento Goblet Controlado (${workingKg}kg)`,
              `Agachamento Sumô com Halter (${workingKg}kg)`,
              `Agachamento Goblet Profundo + Pausa 2s (${workingKg}kg)${tempoSuffix}`,
              `Front Squat com Dois Halteres (${workingKg}kg)${tempoSuffix}`,
              `Front Squat Pesado + Jump Squat (${workingKg}kg)${tempoSuffix}`,
              `Front Squat Pro + Sissy Controlado (${workingKg}kg)${tempoSuffix}`
            ]
          : [
              `Passo à Frente (Afundo Curto) sem Peso / (${lightKg}kg)`,
              `Afundo Estático com Halteres (${workingKg}kg)`,
              `Passada Caminhando (Walking Lunge) (${workingKg}kg)`,
              `Agachamento Búlgaro com Halteres (${workingKg}kg)${tempoSuffix}`,
              `Búlgaro Pesado + Pausa Inferior (${workingKg}kg)${tempoSuffix}`,
              `Agachamento Búlgaro + Salto Alternado (${workingKg}kg)${tempoSuffix}`,
              `Pistol Squat Assistido / Búlgaro Pesado Pro (${workingKg}kg)${tempoSuffix}`
            ];
      return {
        title: dbLegByTier[tier.tierIndex],
        reps: calcReps(10, 6, 18),
        tag: `Halteres ${tier.tierIndex === 0 ? lightKg : workingKg}kg`,
        focus: cycleIdx === 0 ? 'Quadríceps & Core' : 'Unilateral, Glúteos & Equilíbrio'
      };
    }

    if (isPosteriorDay) {
      const postByTier =
        cycleIdx === 1
          ? [
              'Elevação Pélvica Bilateral no Solo (Ponte)',
              'Elevação Pélvica com Pausa de 2s no Topo',
              'Ponte Glútea Unilateral (1 perna)',
              'Bom Dia (Good Morning) + Panturrilha Unilateral',
              `Deslizamento Posterior (Hamstring Curl) + Ponte Unilateral${tempoSuffix}`,
              `Nordic Curl Excêntrico Controlado + Salto Horizontal`,
              `Nordic Hamstring Curl Completo + Pistol Excêntrico`
            ]
          : [
              'Ponte Glútea + Marcha Alternada no Solo',
              'Ponte Glútea Pés Afastados (Borboleta)',
              'Stiff Unilateral sem Peso (Equilíbrio)',
              `Stiff Unilateral com Pausa 2s${tempoSuffix}`,
              `Ponte Unilateral Pés Elevados no Sofá`,
              `Nordic Curl Excêntrico + Ponte Explosiva`,
              `Single-Leg Nordic / Nordic Completo Pro`
            ];
      return {
        title: postByTier[tier.tierIndex],
        reps: calcReps(10, 6, 22),
        tag: eq.bands ? 'Peso Corporal / Elástico' : 'Peso Corporal',
        focus: 'Cadeia Posterior & Glúteos'
      };
    }

    const bwLegByTier =
      cycleIdx === 0
        ? [
            'Agachamento Parcial com Apoio de Cadeira',
            'Agachamento Livre Completo (Ritmo Confortável)',
            'Agachamento Sumô + Pausa 1s embaixo',
            `Agachamento 1.5 Rep (Sobe Metade e Desce)${tempoSuffix}`,
            `Agachamento Sissy Assistido / Camarão`,
            `Jump Squat Explosivo + Agachamento Profundo`,
            `Pistol Squat Profundo + Sissy Squat Pro${tempoSuffix}`
          ]
        : [
            'Afundo Curto Apoiado na Parede/Cadeira',
            'Afundo Alternado no Lugar',
            'Afundo Reverso + Elevação de Joelho',
            `Agachamento Búlgaro no Sofá/Banco${tempoSuffix}`,
            `Agachamento Camarão (Shrimp Squat)`,
            `Pistol Squat Alternado + Salto Unilateral`,
            `Dragon Squat / Pistol Squat Profundo Pro${tempoSuffix}`
          ];
    return {
      title: bwLegByTier[tier.tierIndex],
      reps: calcReps(10, 6, 26),
      tag: 'Peso Corporal',
      focus: cycleIdx === 0 ? 'Quadríceps & Joelho Saudável' : 'Pernas Unilateral & Equilíbrio'
    };
  };

  const pickConditioning = (): { title: string; detail: string; tag: string; focus: string } => {
    if (eq.running && (cycleIdx === 0 || cycleIdx === 2 || cycleIdx === 3)) {
      if (tier.tierIndex === 0) {
        return {
          title: 'Caminhada Rápida / Trote Muito Leve + Prancha nos Joelhos',
          detail: `${tier.runKm} km ritmo leve + ${tier.condSets}x ${tier.plankSec}s Prancha`,
          tag: 'Corrida / Espaço Aberto',
          focus: 'Cardio Iniciante & Core'
        };
      }
      if (dominant === 'AGI' || cycleIdx === 2) {
        const sprints = Math.min(12, 3 + tier.tierIndex * 2);
        return {
          title: 'Tiros Intervalados (HIIT) + Prancha Core',
          detail: `${sprints}x 30s Sprint / 30s Recuperação + ${tier.condSets}x ${tier.plankSec}s Prancha`,
          tag: 'Corrida / Espaço Aberto',
          focus: 'Velocidade AGI & Potência Aeróbica'
        };
      }
      return {
        title: 'Corrida Contínua em Espaço Aberto + Core',
        detail: `${tier.runKm} km ritmo estável + ${tier.condSets}x ${tier.plankSec}s Prancha`,
        tag: 'Corrida / Espaço Aberto',
        focus: 'Resistência Cardiovascular'
      };
    }

    if (eq.grip && (cycleIdx === 1 || cycleIdx === 3)) {
      const holdSec = Math.min(90, 20 + tier.tierIndex * 10);
      return {
        title:
          tier.tierIndex === 0
            ? 'Aperto de Toalha / Pinça Leve + Prancha nos Joelhos'
            : 'Farmer Walk / Sustentação de Pegada + Prancha Lateral',
        detail: `${tier.condSets}x ${holdSec}s Pegada + ${tier.condSets}x ${tier.plankSec}s Core`,
        tag: 'Pegada/Antebraço',
        focus: 'Força de Pegada, Antebraço & Core'
      };
    }

    if (cycleIdx === 1) {
      return {
        title:
          tier.tierIndex === 0
            ? 'Abdominal Supra Curto + Prancha nos Joelhos'
            : tier.tierIndex >= 5
            ? 'Dragon Flag / Toes-to-Bar + Prancha Lateral'
            : 'Abdômen Bicicleta Controlado + Prancha Lateral',
        detail: `${tier.condSets}x ${calcReps(12, 6, 28)} reps + ${tier.plankSec}s Prancha`,
        tag: 'Peso Corporal',
        focus: 'Core Rotacional & Estabilidade'
      };
    }

    if (cycleIdx === 3) {
      return {
        title:
          tier.tierIndex === 0
            ? 'Elevação de Panturrilha + Respiração e Prancha Leve'
            : 'Hollow Body Hold (Canoa) + Panturrilha Unilateral',
        detail: `${tier.condSets}x ${tier.plankSec}s Isometria + ${calcReps(14, 8, 30)} Panturrilhas`,
        tag: 'Peso Corporal',
        focus: 'Técnica, Core & Recuperação Ativa'
      };
    }

    const condByTier = [
      'Polichinelos Lentos (Sem Impacto) + Prancha nos Joelhos',
      'Polichinelos Ritmados + Prancha Tradicional',
      'Escalada (Mountain Climber) + Prancha Abdominal',
      'Burpee Sem Flexão (Sprawl) + Prancha com Toque no Ombro',
      'Burpees Explosivos + Escalada Rápida',
      'Burpees com Salto Alto + Hollow Hold',
      'Complexo Pro: Burpee + Salto Agrupado + L-Sit / Hollow Hold'
    ];
    return {
      title: condByTier[tier.tierIndex],
      detail: `${tier.condSets} rounds: ${calcReps(10, 5, 24)} reps + ${tier.plankSec}s Core`,
      tag: 'Peso Corporal',
      focus: dominant === 'AGI' ? 'Explosão AGI & Fôlego' : 'Condicionamento & Core'
    };
  };

  const push = pickPush();
  const pull = pickPull();
  const legs = pickLegs();
  const cond = pickConditioning();

  const exercises: WorkoutExercise[] = [
    {
      id: `ex_push_c${cycleIdx}`,
      title: push.title,
      detail: `${tier.sets} séries × ${push.reps} reps`,
      focus: push.focus,
      equipmentTag: push.tag,
      restCat: tier.tierIndex <= 1 ? 'standard' : 'heavy',
      restSec: getExerciseRestSeconds(state, tier.tierIndex <= 1 ? 'standard' : 'heavy')
    },
    {
      id: `ex_pull_c${cycleIdx}`,
      title: pull.title,
      detail: `${tier.sets} séries × ${pull.reps} reps`,
      focus: pull.focus,
      equipmentTag: pull.tag,
      restCat: tier.tierIndex <= 1 ? 'standard' : 'heavy',
      restSec: getExerciseRestSeconds(state, tier.tierIndex <= 1 ? 'standard' : 'heavy')
    },
    {
      id: `ex_legs_c${cycleIdx}`,
      title: legs.title,
      detail: `${tier.sets} séries × ${legs.reps} reps`,
      focus: legs.focus,
      equipmentTag: legs.tag,
      restCat: 'standard',
      restSec: getExerciseRestSeconds(state, 'standard')
    },
    {
      id: `ex_cond_c${cycleIdx}`,
      title: cond.title,
      detail: cond.detail,
      focus: cond.focus,
      equipmentTag: cond.tag,
      restCat: 'cardio',
      restSec: getExerciseRestSeconds(state, 'cardio')
    }
  ];

  return {
    dominant,
    focusLabel: getDominantFocusLabel(dominant),
    tierLabel: tier.label,
    cycleLabel,
    exercises
  };
}
