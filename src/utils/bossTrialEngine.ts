import type {
  BossTrialOption,
  BossTrialSet,
  GameState,
  WeeklyBossState
} from '../types/game';
import { getBrasiliaDateString } from './brasiliaTime';
import { getDailyBossAttackLimit } from './bossEngine';
import { getEffectiveStats, getWorkoutTierProfile } from './workoutEngine';

function hashString(input: string): number {
  let acc = 0;
  for (let i = 0; i < input.length; i++) {
    acc = (acc * 33 + input.charCodeAt(i)) % 10007;
  }
  return acc;
}

export function getBossRankMeta(boss: WeeklyBossState): {
  tier: 'C' | 'B' | 'A' | 'S';
  multiplier: number;
  cycleBonus: number;
} {
  const rankUpper = (boss.rankLabel || '').toUpperCase();
  const cycleExtra = Math.floor(Math.max(0, boss.bossIndex || 0) / 4) * 0.1;

  if (rankUpper.includes('RANK S') || (boss.bossIndex % 4) >= 3) {
    return { tier: 'S', multiplier: 1.65 + cycleExtra, cycleBonus: cycleExtra };
  }
  if (rankUpper.includes('RANK A') || (boss.bossIndex % 4) === 2) {
    return { tier: 'A', multiplier: 1.48 + cycleExtra, cycleBonus: cycleExtra };
  }
  if (rankUpper.includes('RANK B') || (boss.bossIndex % 4) === 1) {
    return { tier: 'B', multiplier: 1.32 + cycleExtra, cycleBonus: cycleExtra };
  }
  return { tier: 'C', multiplier: 1.18 + cycleExtra, cycleBonus: cycleExtra };
}

export function isBossTrialUnlockedForCurrentStrike(
  state: GameState,
  nowMs: number = Date.now()
): boolean {
  const todayBr = getBrasiliaDateString(nowMs);
  const limitInfo = getDailyBossAttackLimit(state, nowMs);
  if (limitInfo.remaining <= 0) return false;
  if (!state.bossTrial || state.bossTrial.dateBr !== todayBr) return false;
  return state.bossTrial.unlockedAttacksToday > limitInfo.used;
}

export function completeBossTrialForNextStrike(
  state: GameState,
  completedTitle: string,
  nowMs: number = Date.now()
): { nextState: GameState; unlockedSlot: number; limit: number } {
  const todayBr = getBrasiliaDateString(nowMs);
  const limitInfo = getDailyBossAttackLimit(state, nowMs);
  const prevUnlocked =
    state.bossTrial?.dateBr === todayBr ? Math.max(0, state.bossTrial.unlockedAttacksToday) : 0;

  const targetUnlocked = Math.min(limitInfo.limit, Math.max(prevUnlocked, limitInfo.used) + 1);

  return {
    unlockedSlot: targetUnlocked,
    limit: limitInfo.limit,
    nextState: {
      ...state,
      bossTrial: {
        dateBr: todayBr,
        unlockedAttacksToday: targetUnlocked,
        selectedOptionIdx: state.bossTrial?.selectedOptionIdx ?? 0,
        lastCompletedTitle: completedTitle
      }
    }
  };
}

/**
 * Generates 3 unique, harder-than-normal extra exercises for the upcoming Boss Attack slot.
 * - Strictly harder than regular Daily Workout exercises (extra sets, strict tempo/pauses, tougher leverage)
 * - Scales smoothly by BOTH Hunter Level/Rank (safe for Lv1-5, brutal for Rank S Lv85+) AND Boss Rank (C->B->A->S)
 * - Rotates cleanly per attack slot (#1, #2, #3 Bonus, #4 Bonus) so every new attack requires a brand-new exercise
 */
export function buildBossTrialOptions(
  state: GameState,
  nowMs: number = Date.now()
): BossTrialSet {
  const eff = getEffectiveStats(state);
  const tier = getWorkoutTierProfile(state.level, eff);
  const bossMeta = getBossRankMeta(state.weeklyBoss);
  const limitInfo = getDailyBossAttackLimit(state, nowMs);
  const attackSlot = Math.min(4, Math.max(1, limitInfo.used + 1));
  const isBonusSlot = attackSlot > 2;

  const slotEscalation = (attackSlot - 1) * 0.1; // +0%, +10%, +20%, +30%
  const totalMult = bossMeta.multiplier + slotEscalation;
  const rigorPercent = Math.round((totalMult - 1) * 100);

  const eq = state.equipment;
  const useDumbbells = Boolean(state.hasDumbbells && eq.dumbbells);
  const maxDumbbell = Math.max(2, state.dumbbellKg || 10);
  const forScale = 1 + Math.max(0, eff.FOR - 10) * 0.012;
  const trialDbKg = useDumbbells
    ? Math.max(
        2,
        Math.min(
          maxDumbbell,
          Math.round(maxDumbbell * Math.min(1, tier.dumbbellRatio * 1.15) * forScale)
        )
      )
    : 0;

  // Extra volume relative to daily workout (+1 set minimum, escalated by boss rank & slot)
  const bossSetsBonus = bossMeta.tier === 'S' ? 2 : bossMeta.tier === 'A' ? 2 : 1;
  const slotSetBonus = attackSlot >= 3 ? 1 : 0;
  const extraSets = Math.min(6, tier.sets + bossSetsBonus + (tier.tierIndex === 0 && attackSlot === 1 ? 0 : slotSetBonus));

  const calcTrialReps = (base: number, min = 6, max = 36) =>
    Math.max(min, Math.min(max, Math.round(base * tier.repScale * (1 + (totalMult - 1) * 0.42))));

  const holdSeconds = Math.min(
    180,
    Math.round(tier.plankSec * (1.22 + (totalMult - 1) * 0.35))
  );

  const dateSeed = hashString(`${limitInfo.dateBr}_${state.weeklyBoss.weekKey}_${state.weeklyBoss.bossIndex}`);
  const slotOffset = attackSlot - 1; // guarantees different index across #1, #2, #3, #4

  // --- OPTION 1: FORÇA / SUPERIORES (Strictly tougher than daily push/pull) ---
  const buildUpperOption = (): BossTrialOption => {
    const pickIdx = (dateSeed + slotOffset) % 4;

    if (useDumbbells && (pickIdx === 0 || pickIdx === 2)) {
      const dbBySlot = [
        {
          title:
            tier.tierIndex === 0
              ? `Supino Chão Lento c/ Pausa 2s (${trialDbKg}kg)`
              : `Supino Chão + Remada Renegada (${trialDbKg}kg)`,
          reps: calcTrialReps(10, 8, 22),
          rule: 'Descida controlada em 3s + pausa isométrica de 2s no ponto baixo.'
        },
        {
          title:
            tier.tierIndex === 0
              ? `Remada Unilateral Pesada + Pausa no Topo (${trialDbKg}kg)`
              : `Devil Press / Clean & Press Contínuo (${trialDbKg}kg)`,
          reps: calcTrialReps(9, 6, 20),
          rule: 'Execução sem impulso lombar; descanse no máximo 50s entre séries.'
        },
        {
          title:
            tier.tierIndex === 0
              ? `Desenvolvimento em Pé Unilateral Controlado (${trialDbKg}kg)`
              : `Thruster com Halteres + Pausa 2s embaixo (${trialDbKg}kg)`,
          reps: calcTrialReps(10, 7, 22),
          rule: 'Abdômen travado durante toda a série; transição imediata entre braços.'
        },
        {
          title:
            tier.tierIndex === 0
              ? `Crucifixo Chão + Rosca Martelo em Super-Série (${trialDbKg}kg)`
              : `Remada Kroc / Serrote Até Próximo à Falha (${trialDbKg}kg)`,
          reps: calcTrialReps(11, 8, 24),
          rule: 'Super-série rigorosa sem soltar os halteres até concluir as repetições.'
        }
      ][pickIdx];

      return {
        id: `trial_upper_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Força Bruta / Superiores',
        title: dbBySlot.title,
        prescription: `${extraSets} séries × ${dbBySlot.reps} reps`,
        rigorRule: dbBySlot.rule,
        equipmentTag: `Halteres ${trialDbKg}kg`,
        timerSeconds: 50
      };
    }

    if (eq.pullupBar && (pickIdx === 1 || pickIdx === 3)) {
      const barByTier = [
        'Negativas Lentas na Barra (4s descida)',
        'Barra Australiana + Isometria 3s no Topo',
        'Barra Fixa Estrita (Pausa 2s Queixo Acima)',
        'Barra Fixa Comando / Pegada Larga Lenta',
        'Barra Fixa Arqueiro / Peito na Barra',
        'L-Sit Pull-Up + Pausa Isométrica',
        'Muscle-Up Estrito / Barra Fixa Lastreada'
      ];
      return {
        id: `trial_upper_bar_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Força Bruta / Tração',
        title: `${barByTier[tier.tierIndex]} — Desafio Boss`,
        prescription: `${extraSets} séries × ${calcTrialReps(6, 4, 18)} reps`,
        rigorRule: 'Zero impulso de pernas (sem kipping); pausa completa embaixo e no topo.',
        equipmentTag: 'Barra Fixa',
        timerSeconds: 60
      };
    }

    if (eq.dipBars && pickIdx === 2 && tier.tierIndex >= 1) {
      return {
        id: `trial_upper_dip_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Força Bruta / Paralelas',
        title:
          tier.tierIndex >= 5
            ? 'Mergulho Profundo em L-Sit nas Paralelas'
            : 'Mergulho Profundo nas Paralelas (Pausa 2s embaixo)',
        prescription: `${extraSets} séries × ${calcTrialReps(8, 5, 22)} reps`,
        rigorRule: 'Ombros abaixo dos cotovelos em toda repetição; subida explosiva.',
        equipmentTag: 'Paralelas',
        timerSeconds: 55
      };
    }

    const bwUpperRotations = [
      [
        'Flexão Inclinada Lenta (3s descida, mãos no banco)',
        'Flexão Padrão com Pausa 2s no Peito',
        'Flexão Diamante Controlada',
        'Flexão Declinada Pés Elevados (Pausa 2s)',
        'Flexão Arqueiro Profunda Alternada',
        'Flexão Pliométrica / Palma + Diamante',
        'Pseudo-Planche Push-Up + HSPU na Parede'
      ],
      [
        'Mergulho Curto no Banco (Descida 3s)',
        'Flexão Escapular + Negativa Completa (4s)',
        'Flexão Fechada Tríceps + 10s Prancha Alta',
        'Flexão Esfinge (Extensão Corporal de Tríceps)',
        'Flexão Pike Profunda Pés Elevados',
        'Handstand Push-Up Excêntrica Lenta (4s)',
        'HSPU Completa / Deficit Handstand Push-Up'
      ],
      [
        'Superman Isométrico 3s + Retração Dorsal',
        'Remada na Toalha / Mesa com Pausa 2s no Peito',
        'Flexão Hindu (Dive Bomber) Controlada',
        'Flexão 1.5 Rep (Desce, Sobe Metade, Sobe Tudo)',
        'Flexão Explosiva + Remada Invertida Pés Elevados',
        'Tuck Front Lever Row + Flexão Arqueiro',
        'Planche Tuck Push-Up / One-Arm Assistida'
      ],
      [
        'Flexão na Parede Máxima Cadência (3-2-1)',
        'Flexão Tática (Mãos Alternadas Frente/Trás)',
        'Mergulho no Banco Pés Esticados (Pausa 2s)',
        'Flexão Declinada + Toque Alternado nos Ombros',
        'Flexão Homem-Aranha (Joelho ao Cotovelo)',
        'Flexão Esfinge Explosiva + Pausa Isométrica',
        'Impossible Dip / One-Arm Push-Up Estrita'
      ]
    ];

    const selectedTitle = bwUpperRotations[pickIdx][tier.tierIndex];
    return {
      id: `trial_upper_bw_s${attackSlot}_${bossMeta.tier}`,
      categoryLabel: 'Força Bruta / Superiores',
      title: selectedTitle,
      prescription: `${extraSets} séries × ${calcTrialReps(9, 6, 26)} reps`,
      rigorRule: 'Cada repetição com amplitude total e descida em 3 segundos; descanso máx. 45s.',
      equipmentTag: 'Peso Corporal',
      timerSeconds: 45
    };
  };

  // --- OPTION 2: PERNAS / POTÊNCIA UNILATERAL (Strictly tougher leg stimulus) ---
  const buildLegsOption = (): BossTrialOption => {
    const pickIdx = (dateSeed + slotOffset + 1) % 4;

    if (useDumbbells && (pickIdx === 0 || pickIdx === 2)) {
      const dbLegs = [
        tier.tierIndex === 0
          ? `Agachamento Goblet c/ Pausa 3s no Fundo (${trialDbKg}kg)`
          : `Agachamento Búlgaro Pesado c/ Halteres (${trialDbKg}kg)`,
        tier.tierIndex === 0
          ? `Stiff / RDL Lento com Halteres (${trialDbKg}kg)`
          : `Terra Romeno + Passada Búlgara Contínua (${trialDbKg}kg)`
      ][pickIdx === 0 ? 0 : 1];

      return {
        id: `trial_legs_db_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Pernas & Potência',
        title: dbLegs,
        prescription: `${extraSets} séries × ${calcTrialReps(10, 8, 22)} reps (ou por perna)`,
        rigorRule: 'Pausa de 2s no ponto de maior tensão; sem descansar no topo entre reps.',
        equipmentTag: `Halteres ${trialDbKg}kg`,
        timerSeconds: 55
      };
    }

    const bwLegsRotations = [
      [
        'Agachamento Livre Lento (Descida 3s + Pausa 2s)',
        'Agachamento Profundo 1.5 Rep (Sem Bloquear Joelho)',
        'Agachamento Búlgaro no Sofá/Banco',
        'Agachamento Búlgaro com Pausa 2s embaixo',
        'Agachamento Camarão (Shrimp Squat) Controlado',
        'Pistol Squat Alternado (Profundo)',
        'Pistol Squat com Salto + Isometria 3s no Fundo'
      ],
      [
        'Cadeira Isométrica na Parede (Wall Sit Rigoroso)',
        'Afundo Reverso + Elevação de Joelho Controlada',
        'Salto no Agachamento (Jump Squat) + Pausa',
        'Agachamento Búlgaro + Salto Unilateral',
        'Nordic Hamstring Curl Excêntrico (4s descida)',
        'Nordic Curl Completo + Jump Squat Explosivo',
        'Dragon Squat / Single-Leg Nordic Curl Pro'
      ],
      [
        'Ponte Glútea Unilateral (Segura 2s no Topo)',
        'Afundo Caminhando (Walking Lunge) Sem Pausa',
        'Agachamento Sumô 1.5 Rep + Panturrilha no Topo',
        'Stiff Unilateral Sem Peso + Salto Vertical',
        'Pistol Squat Assistido (Descida 4s)',
        'Sissy Squat Profundo + Búlgaro Sem Pausa',
        'Complexo Pro: Pistol Squat + Jump Lunge Contínuo'
      ],
      [
        'Subida e Descida Lenta no Degrau (Step-Up Alto)',
        'Agachamento Isométrico (Wall Sit) + 10 Agachamentos',
        'Afundo Búlgaro Ritmado (Sem Pausa no Topo)',
        'Agachamento Sissy Assistido Controlado',
        'Sissy Squat Livre + Pausa 2s embaixo',
        'Pistol Squat Pausa 2s embaixo (Cada Perna)',
        'Shrimp Squat Deficit + Pistol Squat Lastreado'
      ]
    ];

    const isWallSit = pickIdx === 1 && tier.tierIndex === 0;
    const title = bwLegsRotations[pickIdx][tier.tierIndex];

    return {
      id: `trial_legs_bw_s${attackSlot}_${bossMeta.tier}`,
      categoryLabel: 'Pernas & Potência',
      title,
      prescription: isWallSit
        ? `${extraSets} séries × ${holdSeconds}s em 90°`
        : `${extraSets} séries × ${calcTrialReps(10, 6, 24)} reps`,
      rigorRule: 'Profundidade completa em cada repetição; mantenha o joelho alinhado à ponta do pé.',
      equipmentTag: eq.bands ? 'Peso Corporal / Elástico' : 'Peso Corporal',
      timerSeconds: isWallSit ? holdSeconds : 50
    };
  };

  // --- OPTION 3: CORE & RESISTÊNCIA DE COMBATE (High metabolic / isometric rigor) ---
  const buildConditioningOption = (): BossTrialOption => {
    const pickIdx = (dateSeed + slotOffset + 2) % 4;

    if (eq.running && (pickIdx === 0 || pickIdx === 3)) {
      const sprintCount = Math.min(14, 4 + tier.tierIndex * 2 + (bossMeta.tier === 'S' ? 2 : 0));
      const runDistance = Number((tier.runKm * (1.25 + (totalMult - 1) * 0.25)).toFixed(1));
      const isSprint = pickIdx === 0 || tier.tierIndex >= 2;
      return {
        id: `trial_cond_run_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Core & Fôlego de Raid',
        title: isSprint
          ? tier.tierIndex === 0
            ? 'Intervalado Firme: Caminhada Rápida + Trote'
            : 'Tiros Máximos em Espaço Aberto (HIIT Boss)'
          : 'Corrida Ritmada de Resistência Estendida',
        prescription: isSprint
          ? `${sprintCount} tiros de 30s forte / 25s recuperação`
          : `${runDistance} km em ritmo constante acima do diário`,
        rigorRule: 'Ritmo sustentado até o último tiro; finalize com respiração nasal controlada.',
        equipmentTag: 'Corrida / Espaço Aberto',
        timerSeconds: 30
      };
    }

    if (eq.grip && pickIdx === 2) {
      const gripHold = Math.min(120, Math.round((25 + tier.tierIndex * 12) * totalMult));
      return {
        id: `trial_cond_grip_s${attackSlot}_${bossMeta.tier}`,
        categoryLabel: 'Pegada & Core de Ferro',
        title:
          tier.tierIndex === 0
            ? 'Sustentação Máxima de Toalha / Carga + Prancha'
            : 'Dead Hang / Farmer Hold + Prancha Lateral',
        prescription: `${extraSets} séries × ${gripHold}s sem soltar`,
        rigorRule: 'Antebraços sob tensão contínua; ombros encaixados sem soltar a pegada antes do tempo.',
        equipmentTag: 'Pegada/Antebraço',
        timerSeconds: gripHold
      };
    }

    const condRotations = [
      [
        'Sprawl (Burpee Sem Flexão) em Ritmo Firme',
        'Burpee Padrão Controlado (Sem Parar)',
        'Burpee com Salto Alto + Escalada 4x',
        'Burpee + Flexão Tática Contínua',
        'Burpee Bastardo (Com Flexão + Salto Agrupado)',
        'Burpee Explosivo + Prancha Comando',
        'Complexo Monarca: Burpee + Tuck Jump + Hollow Hold'
      ],
      [
        'Prancha nos Joelhos Estendida + Toque nos Ombros',
        'Prancha RKC (Contração Máxima de Glúteo e Core)',
        'Prancha Comando (Sobe e Desce Cotovelos) Sem Parar',
        'Hollow Body Hold (Canoa) Estrito',
        'Hollow Body Rock + Prancha Lateral Dinâmica',
        'Dragon Flag Excêntrica (Descida 4s)',
        'Dragon Flag Completa / L-Sit Contínuo no Solo'
      ],
      [
        'Escalada (Mountain Climber) Cadenciada',
        'Polichinelo Rápido + Abdômen Remador',
        'Bear Crawl (Passo do Urso) + Escalada Rápida',
        'Abdômen Canivete (V-Up) + Prancha Lateral',
        'Toes-to-Bar / Canivete Completo Sem Tocar Pés',
        'Devil Complex Sem Peso: Sprawl + Afundo Saltado',
        'EMOM Insano: Burpees Explosivos + V-Ups Contínuos'
      ],
      [
        'Prancha Tradicional com Pausa Firme',
        'Prancha Lateral Alternada (Cada Lado)',
        'Abdominal Bicicleta Lento (Pausa 1s por Giro)',
        'Prancha Estrela / Corpo Estendido (Long Lever)',
        'Turkish Get-Up Técnico / Canivete Unilateral',
        'V-Up Explosivo + Hollow Hold Sem Descanso',
        'L-Sit para V-Sit + Hollow Rock Avançado'
      ]
    ];

    const selectedTitle = condRotations[pickIdx][tier.tierIndex];
    const isTimed = pickIdx === 1 || pickIdx === 3;

    return {
      id: `trial_cond_bw_s${attackSlot}_${bossMeta.tier}`,
      categoryLabel: 'Core & Fôlego de Raid',
      title: selectedTitle,
      prescription: isTimed
        ? `${extraSets} séries × ${holdSeconds}s de tensão máxima`
        : `${extraSets} rounds × ${calcTrialReps(12, 8, 30)} reps contínuas`,
      rigorRule: 'Core contraído do início ao fim; só conte a série se completar sem quebrar a postura.',
      equipmentTag: 'Peso Corporal',
      timerSeconds: holdSeconds
    };
  };

  return {
    attackSlot,
    isBonusSlot,
    bossRankTier: bossMeta.tier,
    rigorPercent,
    options: [buildUpperOption(), buildLegsOption(), buildConditioningOption()]
  };
}
