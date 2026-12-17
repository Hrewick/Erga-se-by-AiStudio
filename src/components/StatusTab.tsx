import React from 'react';
import { CATALOG_ITEMS } from '../data/gameData';
import type { EquipmentConfig, GameState, StatKey } from '../types/game';
import {
  getCombatPower,
  getDominantAttribute,
  getDominantFocusLabel,
  getEffectiveStats,
  getRankObj
} from '../utils/workoutEngine';

interface StatusTabProps {
  state: GameState;
  onAddStat: (key: StatKey) => void;
  onCompletePromotion: () => void;
  onToggleEquipment: (key: keyof EquipmentConfig) => void;
  onUpdateDumbbellKg: (kg: number) => void;
  onUpdateAlarmTime: (time: string) => void;
  onEnableNotifications: () => void;
}

const STAT_META: Record<StatKey, string> = {
  FOR: 'Aumenta carga, alavancas e dano ao Boss',
  AGI: 'Reduz tempo de descanso e eleva explosão',
  VIT: 'Aumenta séries, repetições e resistência',
  SEN: 'Controla cadência isométrica e precisão',
  INT: 'Multiplica Ouro em Portais e orienta tática'
};

const EQUIPMENT_OPTIONS: { key: keyof EquipmentConfig; label: string; hint: string }[] = [
  { key: 'bodyweight', label: 'Peso Corporal', hint: 'Flexões, agachamentos e prancha' },
  { key: 'dumbbells', label: 'Halteres / Carga Extra', hint: 'Supino, remada e goblet squat' },
  { key: 'pullupBar', label: 'Barra Fixa', hint: 'Puxadas pronadas e supinadas' },
  { key: 'dipBars', label: 'Paralelas', hint: 'Mergulho para peito e tríceps' },
  { key: 'bands', label: 'Elásticos / Carga Improvisada', hint: 'Tensão progressiva e face pull' },
  { key: 'grip', label: 'Pegada / Antebraço', hint: 'Suspensão, pinça e farmer walk' },
  { key: 'running', label: 'Corrida / Espaço Aberto', hint: 'Sprints intervalados e rodagem' }
];

export const StatusTab: React.FC<StatusTabProps> = ({
  state,
  onAddStat,
  onCompletePromotion,
  onToggleEquipment,
  onUpdateDumbbellKg,
  onUpdateAlarmTime,
  onEnableNotifications
}) => {
  const rank = getRankObj(state.level);
  const eff = getEffectiveStats(state);
  const power = getCombatPower(state);
  const dominant = getDominantAttribute(state.stats);
  const titleObj = CATALOG_ITEMS.find((i) => i.id === state.equipped.title);
  const promoPct = Math.min(100, Math.round((state.promoProgress / rank.promoGoal) * 100));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [JANELA DE STATUS]
          </h2>
          <span className="font-mono-num rounded-md border border-yellow-400/50 bg-yellow-400/15 px-2.5 py-0.5 text-xs font-bold text-yellow-300">
            PONTOS: {state.points}
          </span>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-2.5">
            <span className="text-slate-400">Classe</span>
            <strong className="text-purple-300">{state.hunterClass}</strong>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-2.5">
            <span className="text-slate-400">Título</span>
            <strong className="truncate pl-2 text-yellow-300">
              {titleObj ? titleObj.name.replace('Título: ', '') : 'O Mais Fraco'}
            </strong>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-2.5">
            <span className="text-slate-400">Sequência</span>
            <strong className="font-mono-num text-white">{state.streak} dias</strong>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-2.5">
            <span className="text-slate-400">Poder Total</span>
            <strong className="font-mono-num text-[var(--sys-accent)]">{power}</strong>
          </div>
        </div>

        <div className="mb-3 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200">
          {getDominantFocusLabel(dominant)}
        </div>

        <div className="space-y-2">
          {(['FOR', 'AGI', 'VIT', 'SEN', 'INT'] as StatKey[]).map((key) => {
            const isDominant = dominant === key;
            return (
              <div
                key={key}
                className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                  isDominant
                    ? 'border-[var(--sys-accent)]/70 bg-sky-500/10'
                    : 'border-[var(--sys-border)] bg-[#040a18]/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {key}{' '}
                    <span className="font-mono-num text-xs font-normal text-slate-400">
                      (Base {state.stats[key]})
                    </span>
                    {isDominant && (
                      <span className="ml-2 text-[11px] font-semibold text-[var(--sys-accent)]">
                        · Dominante
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">{STAT_META[key]}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="font-mono-num min-w-[38px] text-right text-base font-extrabold text-[var(--sys-accent)]">
                    {eff[key]}
                  </span>
                  <button
                    type="button"
                    disabled={state.points <= 0}
                    onClick={() => onAddStat(key)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 text-base font-bold text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Adicionar ponto em ${key}`}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-purple-500/60 bg-purple-500/10 p-3.5">
          <div className="mb-2 flex items-center justify-between border-b border-purple-400/25 pb-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-200">
              [QUEST DE PROMOÇÃO / CLASSE]
            </span>
            <span className="font-mono-num text-xs font-bold text-purple-300">
              {state.promoProgress}/{rank.promoGoal}
            </span>
          </div>
          <p className="mb-2 text-xs text-slate-200">{rank.promoText}</p>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-purple-500/40 bg-[#040914]">
            <div
              className="h-full bg-gradient-to-r from-purple-700 to-purple-400 transition-all"
              style={{ width: `${promoPct}%` }}
            />
          </div>
          <button
            type="button"
            disabled={state.promoProgress < rank.promoGoal || rank.id === 'S'}
            onClick={onCompletePromotion}
            className="mt-3 min-h-[44px] w-full rounded-lg border border-purple-500 bg-purple-600/25 px-4 py-2 text-xs font-bold uppercase tracking-wider text-purple-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Concluir Promoção
          </button>
        </div>
      </div>

      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [EQUIPAMENTOS DE TREINO & ALERTA]
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Ative os equipamentos disponíveis para moldar automaticamente os exercícios da Missão Diária.
          </p>
        </div>

        <div className="space-y-2">
          {EQUIPMENT_OPTIONS.map((opt) => {
            const checked = Boolean(state.equipment[opt.key]);
            return (
              <label
                key={opt.key}
                className={`flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                  checked
                    ? 'border-[var(--sys-accent)]/65 bg-sky-500/10'
                    : 'border-[var(--sys-border)] bg-[#040a18]/65'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-white">{opt.label}</div>
                  <div className="text-xs text-slate-400">{opt.hint}</div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleEquipment(opt.key)}
                  className="h-5 w-5 shrink-0 accent-sky-400"
                />
              </label>
            );
          })}
        </div>

        {state.hasDumbbells && (
          <div className="mt-3 rounded-lg border border-[var(--sys-border)] bg-[#040914] p-3">
            <label htmlFor="cfg-kg" className="block text-xs font-semibold text-slate-300">
              Carga Máxima dos Halteres (kg)
            </label>
            <input
              id="cfg-kg"
              type="number"
              min={2}
              max={150}
              value={state.dumbbellKg}
              onChange={(e) => onUpdateDumbbellKg(Number(e.target.value) || 10)}
              className="font-mono-num mt-1.5 w-full rounded-lg border border-[var(--sys-border)] bg-[#081124] px-3 py-2 text-sm text-white"
            />
          </div>
        )}

        <div className="mt-4 border-t border-sky-400/20 pt-3">
          <label htmlFor="cfg-alarm-time" className="mb-1.5 block text-xs font-semibold text-slate-300">
            Lembrete Diário (Horário de Brasília)
          </label>
          <div className="flex gap-2">
            <input
              id="cfg-alarm-time"
              type="time"
              value={state.alarmTime}
              onChange={(e) => onUpdateAlarmTime(e.target.value)}
              className="font-mono-num min-h-[44px] flex-1 rounded-lg border border-[var(--sys-border)] bg-[#040914] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={onEnableNotifications}
              className="min-h-[44px] rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 px-4 py-2 text-xs font-bold uppercase text-white"
            >
              🔔 Ativar Alerta
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
