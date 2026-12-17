import React from 'react';
import type { GameState } from '../types/game';
import { formatBrasiliaReadableDate } from '../utils/brasiliaTime';
import {
  buildAdaptiveDailyWorkout,
  getActiveEquipmentSummary,
  getRankObj,
  getXpNeeded
} from '../utils/workoutEngine';

interface DailyTabProps {
  state: GameState;
  brasiliaDateStr: string;
  midnightCountdown: string;
  restSecondsLeft: number | null;
  restLabel: string;
  onStartRest: (seconds: number, label: string) => void;
  onCancelRest: () => void;
  onToggleCheck: (idx: number) => void;
  onRotateVariation: () => void;
  onClaimDaily: () => void;
  onTriggerPenalty: () => void;
  onCompletePenalty: () => void;
}

export const DailyTab: React.FC<DailyTabProps> = ({
  state,
  brasiliaDateStr,
  midnightCountdown,
  restSecondsLeft,
  restLabel,
  onStartRest,
  onCancelRest,
  onToggleCheck,
  onRotateVariation,
  onClaimDaily,
  onTriggerPenalty,
  onCompletePenalty
}) => {
  const rank = getRankObj(state.level);
  const xpNext = getXpNeeded(state.level);
  const xpPct = Math.min(100, Math.round((state.xp / xpNext) * 100));
  const rankLocked = state.level >= rank.maxLvl && rank.id !== 'S';

  const workout = buildAdaptiveDailyWorkout(state);
  const equipmentSummary = getActiveEquipmentSummary(state);

  const canRotate = !state.dailyCompleted && !state.dailyChecks.some(Boolean);

  return (
    <div className="space-y-4">
      {state.penaltyMode && (
        <div className="sys-window rounded-xl border-red-600/80 p-4">
          <div className="mb-3 flex items-center justify-between border-b border-red-500/30 pb-2">
            <span className="text-xs font-bold tracking-wider text-red-400">
              ⚠️ ZONA DE PENALIDADE ATIVA
            </span>
            <span className="text-xs font-bold text-red-300">SOBREVIVÊNCIA</span>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-slate-200">
            A missão diária não foi concluída antes da meia-noite de Brasília (00:00 UTC-3). Loja,
            promoções e ataques ao Boss permanecem bloqueados até concluir a punição.
          </p>
          <div className="mb-3 space-y-2">
            <div className="rounded-lg border border-red-800/70 bg-[#140507] p-2.5">
              <div className="text-sm font-bold text-white">Corrida / Polichinelos de Sobrevivência</div>
              <div className="text-xs text-slate-300">4 km ou 250 Polichinelos contínuos</div>
            </div>
            <div className="rounded-lg border border-red-800/70 bg-[#140507] p-2.5">
              <div className="text-sm font-bold text-white">Circuito de Punição</div>
              <div className="text-xs text-slate-300">50 Flexões + 50 Agachamentos + 2 min Prancha</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCompletePenalty}
            className="min-h-[44px] w-full rounded-lg border border-red-500 bg-red-600/25 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-red-100 transition-transform active:scale-[0.98]"
          >
            Concluir Punição e Sair da Zona
          </button>
        </div>
      )}

      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2.5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
              [MISSÃO DIÁRIA: PREPARAÇÃO]
            </h2>
            <p className="font-mono-num mt-0.5 text-[11px] text-slate-400">
              Data Brasília: {formatBrasiliaReadableDate(brasiliaDateStr)} · Reset 00:00 BRT
            </p>
          </div>
          <div className="font-mono-num rounded-md border border-[var(--sys-accent)]/40 bg-sky-500/12 px-2.5 py-1 text-xs font-bold text-[var(--sys-accent)]">
            ⏳ {midnightCountdown}
          </div>
        </div>

        <div className="mb-1 flex items-center justify-between text-xs">
          <span>
            Nível <strong className="text-white">{state.level}</strong> ({rank.name})
          </span>
          <span className="font-mono-num text-slate-300">
            XP: <strong className="text-white">{state.xp}</strong> / {xpNext}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--sys-border)] bg-[#040914]">
          <div
            className="h-full bg-gradient-to-r from-sky-600 to-sky-400 transition-all duration-300"
            style={{ width: `${xpPct}%` }}
          />
        </div>

        {rankLocked && (
          <p className="mt-2 text-xs text-yellow-300">
            🔒 <strong>Trava de Rank ativa:</strong> conclua a Quest de Promoção na aba <em>Status</em> para avançar além do Nível {rank.maxLvl}.
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sys-border)] bg-[#040914]/70 p-2.5 text-xs">
          <div className="min-w-0">
            <div className="font-semibold text-[var(--sys-accent)]">
              {workout.cycleLabel} · {workout.tierLabel}
            </div>
            <div className="mt-0.5 text-slate-300">{workout.focusLabel}</div>
            <div className="mt-0.5 text-slate-400">Equipamentos: {equipmentSummary}</div>
          </div>
          {canRotate && (
            <button
              type="button"
              onClick={onRotateVariation}
              title="Alternar o ciclo muscular de hoje para variar estímulos"
              className="min-h-[38px] shrink-0 rounded-lg border border-[var(--sys-border)] bg-[#0f1c38] px-3 py-1.5 text-xs font-bold text-sky-200 hover:border-[var(--sys-accent)]"
            >
              ↻ Variar Ciclo
            </button>
          )}
        </div>

        {restSecondsLeft !== null && (
          <div className="mt-3 rounded-lg border border-[var(--sys-accent)] bg-[#040914] p-3 text-center">
            <div className="text-xs text-[var(--sys-accent)]">
              RECUPERAÇÃO ({restLabel}):{' '}
              <strong className="font-mono-num text-base text-white">{restSecondsLeft}s</strong>
            </div>
            <button
              type="button"
              onClick={onCancelRest}
              className="mt-2 min-h-[38px] rounded-md border border-red-500/70 bg-red-500/20 px-3 py-1.5 text-xs font-bold text-red-200"
            >
              ✕ Cancelar Descanso
            </button>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {workout.exercises.map((ex, idx) => {
            const done = Boolean(state.dailyChecks[idx]);
            return (
              <div
                key={ex.id}
                onClick={() => onToggleCheck(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onToggleCheck(idx);
                  }
                }}
                className={`flex min-h-[68px] cursor-pointer items-center justify-between gap-2.5 rounded-xl border p-3 transition-colors ${
                  done
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-[var(--sys-border)] bg-[#040a18]/75 hover:border-[var(--sys-accent)]/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white">{ex.title}</div>
                  <div className="font-mono-num mt-0.5 text-xs text-slate-300">
                    {ex.detail} · Descanso {ex.restSec}s
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-[var(--sys-accent)]">
                    {ex.focus} · {ex.equipmentTag}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartRest(ex.restSec, ex.title);
                    }}
                    className="font-mono-num min-h-[40px] rounded-lg border border-[var(--sys-border)] bg-[#0f1c38] px-2.5 py-1.5 text-xs font-bold text-sky-300"
                  >
                    ⏱️ {ex.restSec}s
                  </button>
                  <input
                    type="checkbox"
                    checked={done}
                    readOnly
                    aria-label={`Marcar ${ex.title}`}
                    className="h-5 w-5 accent-emerald-500 pointer-events-none"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={state.dailyCompleted}
            onClick={onClaimDaily}
            className="min-h-[46px] flex-1 rounded-lg border border-[var(--sys-accent)] bg-sky-500/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {state.dailyCompleted
              ? '✅ Missão Diária Concluída (+250 XP · +120 Ouro)'
              : 'Concluir Missão (+250 XP · +120 Ouro · +1 Ataque Boss)'}
          </button>
          <button
            type="button"
            onClick={onTriggerPenalty}
            title="Simular falha da missão diária"
            className="min-h-[46px] rounded-lg border border-red-500/70 bg-red-500/15 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-red-200 transition-transform active:scale-[0.98]"
          >
            Falhar
          </button>
        </div>
      </div>
    </div>
  );
};
