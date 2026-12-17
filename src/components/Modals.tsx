import React, { useEffect, useState } from 'react';
import { ALL_SHADOWS, AVATAR_PRESETS, CHALLENGE_TYPES } from '../data/gameData';
import { isNativeAndroidApk, openOnlineWebApp } from '../firebase';
import type { ActivePortalSession, GameState } from '../types/game';
import { getActiveAvatarSrc, getCombatPower, getEffectiveStats, getRankObj } from '../utils/workoutEngine';

/* --------------------------------- AUTH GATE -------------------------------- */
interface AuthGateModalProps {
  open: boolean;
  authBusy: boolean;
  authError: string;
  onGoogleLogin: () => void;
  onContinueOffline: () => void;
  onClose: () => void;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  open,
  authBusy,
  authError,
  onGoogleLogin,
  onContinueOffline,
  onClose
}) => {
  if (!open) return null;

  const isApk = isNativeAndroidApk();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/90 p-4 backdrop-blur-md">
      <div className="sys-window w-full max-w-md rounded-2xl border-[var(--sys-accent)] p-5 text-center shadow-[0_0_32px_var(--sys-accent-glow)]">
        <div className="mb-1 text-4xl" aria-hidden="true">⚔️</div>
        <div className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--sys-accent)]">
          {isApk ? '[MODO LOCAL · ANDROID .APK]' : '[CONEXÃO ONLINE · O SISTEMA]'}
        </div>
        <h2 className="font-display mt-1 text-xl font-bold text-white">ERGA-SE: Workout</h2>

        {isApk ? (
          <>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              No aplicativo <strong>.APK</strong> instalado fora da Play Store, o pop-up de login
              Google não é suportado pelo WebView sem SHA-1 cadastrada no Firebase. Todo o sistema
              de treino, portais e salvamento automático funciona normalmente no aparelho com backup{' '}
              <strong>.JSON</strong>.
            </p>
            <div className="mt-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-2.5 text-left text-[11px] leading-relaxed text-sky-100">
              Para usar a <strong>Guilda Online e Boss Cooperativo</strong> com sua conta Google,
              abra a versão Web no Chrome e sincronize seu progresso via{' '}
              <strong>Exportar / Importar .JSON</strong>.
            </div>
            <button
              type="button"
              onClick={onContinueOffline}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--sys-accent)] bg-sky-500/20 px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_14px_var(--sys-accent-glow)] transition-transform active:scale-[0.98]"
            >
              Continuar Offline (Local + .JSON)
            </button>
            <button
              type="button"
              onClick={() => {
                openOnlineWebApp().catch(() => {});
              }}
              className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-xs font-bold text-slate-900 shadow transition-transform active:scale-[0.98]"
            >
              <span aria-hidden="true">🌐</span>
              Abrir Versão Web no Chrome (Login Google)
            </button>
          </>
        ) : (
          <>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Entre com sua <strong>Conta Google</strong> para salvar seu progresso na nuvem em tempo
              real, adicionar amigos na Guilda, enviar duelos e derrotar o Boss Semanal em
              cooperação!
            </p>

            {authError && (
              <div className="mt-3 rounded-lg border border-red-500/60 bg-red-500/15 p-2.5 text-xs text-red-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={onGoogleLogin}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              <span aria-hidden="true">🔵</span>
              {authBusy ? 'Conectando ao Google...' : 'Entrar com Google (Online)'}
            </button>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={authBusy}
                onClick={onContinueOffline}
                className="min-h-[42px] flex-1 rounded-lg border border-[var(--sys-border)] bg-[#0f1c38] px-3 py-2 text-xs font-bold text-slate-300"
              >
                Jogar Offline (Local)
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={onClose}
                className="min-h-[42px] rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-2 text-xs font-bold text-red-200"
              >
                Fechar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* ------------------------------ PROFILE MODAL ------------------------------- */
interface ProfileModalProps {
  open: boolean;
  state: GameState;
  onClose: () => void;
  onUploadAvatar: (file: File) => void;
  onSelectPreset: (presetId: string) => void;
  onClearAvatar: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  state,
  onClose,
  onUploadAvatar,
  onSelectPreset,
  onClearAvatar
}) => {
  if (!open) return null;

  const rank = getRankObj(state.level);
  const eff = getEffectiveStats(state);
  const power = getCombatPower(state);
  const activeSrc = getActiveAvatarSrc(state);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/85 p-3.5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--sys-accent)] bg-[#081124] p-4 shadow-[0_0_28px_var(--sys-accent-glow)]">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/25 pb-2">
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [LICENÇA DE CAÇADOR]
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-red-500/70 bg-red-500/20 px-3 text-xs font-bold text-red-200"
          >
            ✕
          </button>
        </div>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--sys-accent)] bg-[#040914] text-3xl">
            {activeSrc ? (
              <img
                src={activeSrc}
                alt={state.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span aria-hidden="true">⚔️</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-extrabold text-white">{state.name}</div>
            <div className="font-mono-num text-xs text-[var(--sys-accent)]">
              {rank.name} · Nível {state.level} · Poder {power}
            </div>
            <div className="text-xs text-purple-300">Classe: {state.hunterClass}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <label className="cursor-pointer rounded-md border border-[var(--sys-accent)] bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-white">
                📷 Enviar Foto
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadAvatar(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={onClearAvatar}
                className="rounded-md border border-red-500/70 bg-red-500/15 px-2.5 py-1.5 text-xs font-bold text-red-200"
              >
                ⚔️ Padrão
              </button>
            </div>
          </div>
        </div>

        <div className="mb-2 text-[11px] font-bold uppercase text-yellow-300">Avatares Prontos</div>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {AVATAR_PRESETS.map((p) => {
            const selected = !state.avatar && state.avatarPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p.id)}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] font-bold ${
                  selected
                    ? 'border-[var(--sys-accent)] bg-sky-500/15 text-white'
                    : 'border-[var(--sys-border)] bg-[#040a18] text-slate-300'
                }`}
              >
                <img src={p.src} alt={p.name} className="h-12 w-12 rounded-lg object-cover" />
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          {Object.entries(eff).map(([k, v]) => (
            <div
              key={k}
              className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18] px-3 py-2"
            >
              <span className="text-slate-400">{k}</span>
              <strong className="font-mono-num text-[var(--sys-accent)]">{v}</strong>
            </div>
          ))}
        </div>

        <div className="mb-2 text-xs font-bold uppercase text-purple-300">
          Deck de Sombras (Manhwa)
        </div>
        <div className="grid grid-cols-2 gap-2">
          {ALL_SHADOWS.map((meta) => {
            const owned = state.shadows.find((s) => s.id === meta.id);
            return (
              <div
                key={meta.id}
                className={`rounded-lg border p-2.5 text-xs ${
                  owned
                    ? 'border-purple-500 bg-purple-500/15'
                    : 'border-dashed border-slate-700 bg-slate-900/50 text-slate-400'
                }`}
              >
                <div className="text-base">{meta.icon}</div>
                <strong className="text-white">{meta.name}</strong>
                <div className="font-mono-num text-[11px]">
                  {owned
                    ? `Extraída · Nv.${owned.lvl} (+${meta.baseBonus + Math.floor(owned.lvl * 1.5)} ${meta.bonusStat})`
                    : `Não extraída (+${meta.baseBonus} ${meta.bonusStat})`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ----------------------------- CHALLENGE MODAL ------------------------------ */
interface ChallengeModalProps {
  target: { uid: string; name: string } | null;
  onClose: () => void;
  onConfirm: (typeKey: 'pushups' | 'squats' | 'power') => void;
}

export const ChallengeModal: React.FC<ChallengeModalProps> = ({ target, onClose, onConfirm }) => {
  const [typeKey, setTypeKey] = useState<'pushups' | 'squats' | 'power'>('pushups');

  useEffect(() => {
    if (target) setTypeKey('pushups');
  }, [target]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/85 p-3.5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-purple-500 bg-[#081124] p-4">
        <div className="mb-3 flex items-center justify-between border-b border-purple-400/25 pb-2">
          <span className="text-xs font-bold uppercase tracking-widest text-purple-300">
            ⚔️ DESAFIAR CAÇADOR
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-red-500/70 bg-red-500/20 px-3 text-xs font-bold text-red-200"
          >
            ✕
          </button>
        </div>

        <p className="mb-3 text-xs text-slate-300">
          Desafiando: <strong className="text-white">{target.name}</strong>
        </p>

        <label htmlFor="ch-type-select" className="block text-xs text-slate-400">
          Modalidade do Duelo
        </label>
        <select
          id="ch-type-select"
          value={typeKey}
          onChange={(e) => setTypeKey(e.target.value as 'pushups' | 'squats' | 'power')}
          className="mt-1.5 mb-4 min-h-[44px] w-full rounded-lg border border-[var(--sys-border)] bg-[#040914] px-3 py-2 text-xs text-white"
        >
          {(Object.entries(CHALLENGE_TYPES) as [keyof typeof CHALLENGE_TYPES, (typeof CHALLENGE_TYPES)['pushups']][]).map(
            ([k, v]) => (
              <option key={k} value={k}>
                {v.title} (+{v.xp} XP, +{v.gold} Ouro, +{v.honor} Honra)
              </option>
            )
          )}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[var(--sys-border)] bg-[#0f1c38] px-3 py-2 text-xs font-bold uppercase text-slate-200"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm(typeKey)}
            className="min-h-[44px] rounded-lg border border-purple-500 bg-purple-600/25 px-3 py-2 text-xs font-bold uppercase text-purple-100"
          >
            Enviar Desafio
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------- RESET MODAL -------------------------------- */
interface ResetModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmReset: () => void;
}

export const ResetModal: React.FC<ResetModalProps> = ({ open, onClose, onConfirmReset }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/85 p-3.5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-red-500 bg-[#081124] p-4">
        <div className="mb-3 flex items-center justify-between border-b border-red-500/25 pb-2">
          <span className="text-xs font-bold uppercase tracking-widest text-red-300">
            ⚠️ CONFIRMAR RESET TOTAL
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-red-500/70 bg-red-500/20 px-3 text-xs font-bold text-red-200"
          >
            ✕
          </button>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-slate-200">
          Tem certeza de que deseja <strong>apagar todo o seu progresso</strong>? Seu nível,
          atributos, ouro, equipamentos, chaves do Castelo e sombras serão zerados para o Nível 1.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[var(--sys-border)] bg-[#0f1c38] px-3 py-2 text-xs font-bold uppercase text-white"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirmReset}
            className="min-h-[44px] rounded-lg border border-red-500 bg-red-600/25 px-3 py-2 text-xs font-bold uppercase text-red-100"
          >
            Sim, Resetar Tudo
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------- PORTAL MODAL ------------------------------- */
interface PortalModalProps {
  session: ActivePortalSession | null;
  nowMs: number;
  onToggleTask: (idx: number) => void;
  onAbandon: () => void;
  onComplete: () => void;
}

export const PortalModal: React.FC<PortalModalProps> = ({
  session,
  nowMs,
  onToggleTask,
  onAbandon,
  onComplete
}) => {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    setConfirmed(false);
  }, [session?.startedAt]);

  if (!session) return null;

  const remMs = Math.max(0, session.deadlineTs - nowMs);
  const mins = String(Math.floor(remMs / 60000)).padStart(2, '0');
  const secs = String(Math.floor((remMs % 60000) / 1000)).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/88 p-3.5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onAbandon();
      }}
    >
      <div
        className={`max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-[#081124] p-4 ${
          session.isRed ? 'border-red-500' : 'border-[var(--sys-accent)]'
        }`}
      >
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/25 pb-2">
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            {session.isRed ? '[PORTAL VERMELHO ATIVO]' : '[MASMORRA ATIVA]'}
          </span>
          <span className="font-mono-num text-xs font-bold text-white">
            {mins}:{secs}
          </span>
        </div>

        <div className="mb-2 flex items-center justify-between text-xs">
          <span>
            Chefe: <strong className="text-white">{session.boss}</strong>
          </span>
          <span className="font-bold text-purple-300">
            {session.isRed ? 'VERMELHO · ISOLADO' : `MULT ${session.diffMult}x`}
          </span>
        </div>

        <p className="mb-3 text-xs text-slate-400">{session.desc}</p>

        <div className="mb-3 rounded-lg border border-[var(--sys-border)] bg-[#040a18] p-3 text-xs">
          <div className="mb-1 font-bold text-yellow-300">RECOMPENSAS PREVISTAS</div>
          <div className="font-mono-num text-slate-200">
            ✨ +{session.rewards.xp} XP · 🪙 +{session.rewards.gold} Ouro
            {session.rewards.statGain > 0
              ? ` · +${session.rewards.statGain} ${session.rewards.statKey}`
              : ''}
          </div>
        </div>

        <div className="mb-2 text-[11px] font-bold uppercase text-[var(--sys-accent)]">
          Objetivos da Masmorra
        </div>
        <div className="space-y-2">
          {session.tasks.map((task, idx) => {
            const checked = Boolean(session.checks[idx]);
            return (
              <div
                key={task}
                onClick={() => onToggleTask(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onToggleTask(idx);
                  }
                }}
                className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                  checked
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                    : 'border-[var(--sys-border)] bg-[#040a18] text-slate-200'
                }`}
              >
                <span className="font-semibold">{task}</span>
                <input
                  type="checkbox"
                  checked={checked}
                  readOnly
                  className="h-5 w-5 accent-emerald-500 pointer-events-none"
                />
              </div>
            );
          })}
        </div>

        <label className="my-3 flex cursor-pointer items-center gap-2.5 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="h-5 w-5 accent-emerald-500"
          />
          <span>Confirmo que concluí todos os objetivos da masmorra no prazo de 1 hora.</span>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setConfirmed(false);
              onAbandon();
            }}
            className="min-h-[44px] rounded-lg border border-red-500/70 bg-red-500/20 px-3 py-2 text-xs font-bold uppercase text-red-100"
          >
            Abandonar
          </button>
          <button
            type="button"
            disabled={!confirmed || !session.checks.every(Boolean)}
            onClick={() => {
              setConfirmed(false);
              onComplete();
            }}
            className="min-h-[44px] rounded-lg border border-emerald-500 bg-emerald-500/20 px-3 py-2 text-xs font-bold uppercase text-emerald-100 disabled:opacity-45"
          >
            Concluir Dungeon
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------ APK GUIDE MODAL ----------------------------- */
interface ApkGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApkGuideModal: React.FC<ApkGuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050c]/88 p-3.5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-emerald-500 bg-[#081124] p-4">
        <div className="mb-3 flex items-center justify-between border-b border-emerald-500/25 pb-2">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
            📦 EMPACOTAMENTO ANDROID (.APK)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-red-500/70 bg-red-500/20 px-3 text-xs font-bold text-red-200"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-slate-200">
          <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-3">
            <strong className="text-sky-300">Instalação Rápida no Android (Agora):</strong> abra este
            app no Chrome do Android, toque no menu <strong>⋮ → Instalar aplicativo</strong> (ou{' '}
            <em>Adicionar à tela inicial</em>) para rodar em tela cheia como Web App offline.
          </div>
          <p>
            Para compilar o binário <strong>.APK instalável</strong>, o projeto já está pronto com{' '}
            <code className="text-sky-300">capacitor.config.json</code> (
            <code className="text-sky-300">appId: com.ergase.workout</code>,{' '}
            <code className="text-sky-300">webDir: dist</code>). Como este servidor web não possui
            Android SDK/Gradle instalados, baixe o código e rode localmente no seu PC com Android
            Studio:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[var(--sys-border)] bg-[#040914] p-3 font-mono text-[11px] text-emerald-200">
{`npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug`}
          </pre>
          <p className="text-slate-400">
            O arquivo será gerado em{' '}
            <code className="text-sky-300">android/app/build/outputs/apk/debug/app-debug.apk</code>{' '}
            (ou gere via Android Studio em <strong>Build → Build APK(s)</strong>).
          </p>
        </div>
      </div>
    </div>
  );
};
