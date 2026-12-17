import { Volume2, VolumeX } from 'lucide-react';
import React from 'react';
import type { GameState } from '../types/game';
import { getActiveAvatarSrc, getRankObj } from '../utils/workoutEngine';

interface TopBarProps {
  state: GameState;
  brasiliaClock: string;
  bgmPlaying: boolean;
  onOpenProfile: () => void;
  onToggleAudio: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  brasiliaClock,
  bgmPlaying,
  onOpenProfile,
  onToggleAudio
}) => {
  const rank = getRankObj(state.level);
  const avatarSrc = getActiveAvatarSrc(state);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--sys-border)] bg-[#040812]/92 backdrop-blur-md px-3 py-2 sm:px-5">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-h-[44px] items-center gap-2.5 text-left transition-transform active:scale-[0.98]"
          title="Abrir Licença do Caçador"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 text-lg shadow-[0_0_12px_var(--sys-accent-glow)]">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={state.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <span aria-hidden="true">⚔️</span>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display truncate text-sm font-bold tracking-wider text-white sm:text-base">
              ERGA-SE: Workout
            </h1>
            <div className="font-mono-num flex items-center gap-1.5 text-[11px] text-[var(--sys-accent)]">
              <span className="truncate font-semibold">
                {rank.name.toUpperCase()} · NV. {state.level}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300" title="Horário oficial de Brasília (UTC-3)">
                BRT {brasiliaClock}
              </span>
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <div className="font-mono-num flex min-h-[36px] items-center gap-1 rounded-lg border border-yellow-400/40 bg-yellow-400/10 px-2.5 py-1 text-xs font-bold text-yellow-300">
            <span aria-hidden="true">🪙</span>
            <span>{state.gold}</span>
          </div>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={state.muted ? 'Ativar áudio do sistema' : 'Silenciar áudio do sistema'}
            title={
              state.muted
                ? 'Áudio silenciado (clique para ativar)'
                : bgmPlaying
                ? 'Áudio & Música ativos (clique para silenciar)'
                : 'SFX ativo (clique para silenciar)'
            }
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
              !state.muted
                ? 'border-[var(--sys-accent)] bg-sky-500/15 text-[var(--sys-accent)]'
                : 'border-[var(--sys-border)] bg-[#0f1c38] text-slate-400'
            }`}
          >
            {state.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
