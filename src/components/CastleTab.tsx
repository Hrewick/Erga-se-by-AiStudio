import React from 'react';
import type { GameState } from '../types/game';

interface CastleTabProps {
  state: GameState;
  onAdvanceFloor: () => void;
}

export const CastleTab: React.FC<CastleTabProps> = ({ state, onAdvanceFloor }) => {
  const floor = state.castleFloor;
  const bossLabel =
    floor === 1
      ? 'Cérbero, Guardião do Portão'
      : floor === 75
      ? 'Guardião do 75º Andar'
      : floor === 100
      ? 'Baran, Rei dos Demônios'
      : `Demônio do Andar ${floor}`;

  return (
    <div className="sys-window rounded-xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-purple-400/25 pb-2">
        <h2 className="text-xs font-bold uppercase tracking-widest text-purple-300">
          [CASTELO DEMONÍACO — 100 ANDARES]
        </h2>
        <span className="font-mono-num text-xs font-bold text-purple-200">ANDAR {floor}</span>
      </div>

      {!state.keyCastle ? (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-slate-300">
            🔒 <strong>Acesso Bloqueado:</strong> A <em>Chave do Castelo Demoníaco</em> é concedida
            pelo Sistema ao atingir o <strong>Nível 21</strong>.
          </p>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[#040a18]/50 p-3 opacity-60">
            <div className="text-xs font-bold text-white">
              Prévia: Portão de Entrada — Cérbero (Andar 1)
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Recompensa: Chave da Porta do Castelo + XP Massivo
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[#040a18]/50 p-3 opacity-60">
            <div className="text-xs font-bold text-white">
              Prévia: Andar 75 — Chave Misteriosa (Templo de Cartenon)
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Desbloqueia o retorno ao Covil Duplo no Nível 100.
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1 rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-3 text-xs">
            <div>
              🗝️ Chave do Castelo Demoníaco: <strong className="text-emerald-300">Obtida</strong>
            </div>
            <div>
              🗝️ Chave da Porta (Cérbero):{' '}
              <strong className={state.keyGate ? 'text-emerald-300' : 'text-slate-300'}>
                {state.keyGate ? 'Obtida' : 'Derrote Cérbero (Andar 1)'}
              </strong>
            </div>
            <div>
              🗝️ Chave Misteriosa (Cartenon Nv.100):{' '}
              <strong className={state.keyCartenon ? 'text-emerald-300' : 'text-slate-300'}>
                {state.keyCartenon
                  ? state.level >= 100
                    ? 'Pronta (Templo de Cartenon)'
                    : 'Obtida (Requer Nv. 100)'
                  : 'Alcance o Andar 75'}
              </strong>
            </div>
          </div>

          <div className="rounded-xl border border-purple-500/80 bg-purple-500/10 p-4">
            <div className="text-sm font-bold text-white">🏰 Desafio: {bossLabel}</div>
            <p className="mt-1 text-xs text-slate-300">
              Protocolo Extremo: +{10 + floor}% de volume sobre o treino diário.
            </p>
            <button
              type="button"
              onClick={onAdvanceFloor}
              className="mt-3 min-h-[46px] w-full rounded-lg border border-purple-500 bg-purple-600/25 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-purple-100 transition-transform active:scale-[0.98]"
            >
              Conquistar Andar {floor}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
