import React from 'react';
import { PORTAL_TEMPLATES, RANKS, RED_PORTAL_TEMPLATES } from '../data/gameData';
import type { GameState, PortalTemplate } from '../types/game';
import { getRankObj } from '../utils/workoutEngine';

interface PortalsTabProps {
  state: GameState;
  diffMult: number;
  nowMs: number;
  onChangeDiff: (mult: number) => void;
  onEnterPortal: (portal: PortalTemplate & { isRed: boolean; name: string }, diffMult: number) => void;
}

export const PortalsTab: React.FC<PortalsTabProps> = ({
  state,
  diffMult,
  nowMs,
  onChangeDiff,
  onEnterPortal
}) => {
  const rank = getRankObj(state.level);
  const idx = state.portalRotation % PORTAL_TEMPLATES.length;
  const idx2 = (state.portalRotation + 1) % PORTAL_TEMPLATES.length;

  const currentPortals = [
    {
      ...PORTAL_TEMPLATES[idx],
      isRed: false,
      name: `${PORTAL_TEMPLATES[idx].title} (${rank.name})`
    },
    {
      ...PORTAL_TEMPLATES[idx2],
      isRed: false,
      name: `${PORTAL_TEMPLATES[idx2].title} (${rank.name})`
    }
  ];

  const redIdx = state.redPortalRotation % RED_PORTAL_TEMPLATES.length;
  const redPortals = [
    {
      ...RED_PORTAL_TEMPLATES[redIdx],
      isRed: true,
      name: `${RED_PORTAL_TEMPLATES[redIdx].title} [${rank.name}]`
    }
  ];

  const cdRem = Math.max(0, (state.nextPortalUnlockTs || 0) - nowMs);
  const cdLabel = cdRem > 0 ? `Intervalo: ${Math.ceil(cdRem / 60000)} min` : 'Prazo: até 1h';

  const rankIdx = RANKS.findIndex((r) => r.id === rank.id);
  const nextTwo = RANKS.slice(rankIdx + 1, rankIdx + 3);

  return (
    <div className="space-y-4">
      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [PORTAIS DO SEU RANK]
          </h2>
          <span className="text-xs font-bold text-[var(--sys-accent)]">{rank.name.toUpperCase()}</span>
        </div>

        <label htmlFor="portal-diff" className="block text-xs text-slate-400">
          Dificuldade da Masmorra
        </label>
        <select
          id="portal-diff"
          value={diffMult}
          onChange={(e) => onChangeDiff(parseFloat(e.target.value) || 1)}
          className="mt-1.5 mb-3 min-h-[44px] w-full rounded-lg border border-[var(--sys-border)] bg-[#040914] px-3 py-2 text-sm text-white"
        >
          <option value={1}>Normal (1.0x XP & Ouro)</option>
          <option value={1.5}>Difícil (1.5x Recompensa + Atributo)</option>
          <option value={2.2}>Pesadelo (2.2x Recompensa + Atributo)</option>
        </select>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {currentPortals.map((p) => (
            <div
              key={p.name}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sys-border)] bg-[#040a18]/75 p-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-white">{p.name}</div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {p.desc} · Chefe: {p.boss} · {cdLabel}
                </div>
              </div>
              <button
                type="button"
                disabled={cdRem > 0}
                onClick={() => onEnterPortal(p, diffMult)}
                className="min-h-[44px] shrink-0 rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 px-3.5 py-2 text-xs font-bold uppercase text-white disabled:opacity-45"
              >
                Entrar
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="sys-window rounded-xl border-red-500/60 p-4">
        <div className="mb-2 flex items-center justify-between border-b border-red-500/25 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-red-300">
            [PORTAIS VERMELHOS — ISOLAMENTO]
          </h2>
          <span className="text-xs font-bold text-red-300">ALTO RISCO</span>
        </div>
        <p className="mb-3 text-xs text-slate-400">
          Portais isolados (Floresta Nevada, Abismo de Fogo). Recompensas superiores em XP, Ouro,
          Atributos e chance maior de Sombra/Drop + ataque bônus no Boss.
        </p>

        {redPortals.map((p) => (
          <div
            key={p.name}
            className="flex items-center justify-between gap-3 rounded-xl border border-red-500/55 bg-[#19070b]/80 p-3"
          >
            <div className="min-w-0">
              <div className="text-sm font-bold text-red-200">{p.name}</div>
              <div className="mt-0.5 text-xs text-slate-300">
                {p.desc} · Chefe: {p.boss} · {cdLabel}
              </div>
            </div>
            <button
              type="button"
              disabled={cdRem > 0}
              onClick={() => onEnterPortal(p, diffMult)}
              className="min-h-[44px] shrink-0 rounded-lg border border-red-500 bg-red-500/25 px-3.5 py-2 text-xs font-bold uppercase text-red-100 disabled:opacity-45"
            >
              Entrar
            </button>
          </div>
        ))}
      </div>

      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [PORTAIS SELADOS — PRÓXIMOS RANKS]
          </h2>
          <span className="text-xs font-bold text-red-300">BLOQUEADOS</span>
        </div>

        {nextTwo.length === 0 ? (
          <p className="text-xs font-semibold text-yellow-300">
            Todos os Ranks principais foram desbloqueados!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {nextTwo.map((nr) => (
              <div
                key={nr.id}
                className="rounded-xl border border-[var(--sys-border)] bg-[#040a18]/50 p-3 opacity-60"
              >
                <div className="text-xs font-bold text-white">
                  🔒 Portal {nr.name} (Nível {nr.minLvl}+)
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Recompensas elevadas e chefes de elite desbloqueados no {nr.name}.
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
