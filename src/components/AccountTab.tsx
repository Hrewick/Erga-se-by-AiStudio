import React, { useEffect, useState } from 'react';
import { isNativeAndroidApk } from '../firebase';
import type { GameState } from '../types/game';
import { getFriendCodeForUid } from '../utils/cloudSync';
import { getActiveAvatarSrc } from '../utils/workoutEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountTabProps {
  state: GameState;
  isOnline: boolean;
  firebaseUid: string | null;
  syncingCloud: boolean;
  onSaveName: (name: string) => void;
  onOpenProfile: () => void;
  onShareProgress: () => void;
  onToggleMute: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenAuthModal: () => void;
  onSyncNow: () => void;
  onCopyFriendCode: (code: string) => void;
  onDisconnectGoogle: () => void;
  onOpenApkGuide: () => void;
  onOpenResetConfirm: () => void;
}

export const AccountTab: React.FC<AccountTabProps> = ({
  state,
  isOnline,
  firebaseUid,
  syncingCloud,
  onSaveName,
  onOpenProfile,
  onShareProgress,
  onToggleMute,
  onExportJson,
  onImportJson,
  onOpenAuthModal,
  onSyncNow,
  onCopyFriendCode,
  onDisconnectGoogle,
  onOpenApkGuide,
  onOpenResetConfirm
}) => {
  const [nameInput, setNameInput] = useState(state.name);
  const avatarSrc = getActiveAvatarSrc(state);
  const myFriendCode = firebaseUid ? getFriendCodeForUid(firebaseUid) : '';
  const isApk = isNativeAndroidApk();

  useEffect(() => {
    setNameInput(state.name);
  }, [state.name]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="sys-window rounded-xl p-4">
          <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
              [CONTA GOOGLE & NUVEM]
            </h2>
            <span
              className={`text-xs font-bold ${
                isOnline ? 'text-emerald-300' : 'text-yellow-300'
              }`}
            >
              {isOnline ? '🟢 ONLINE (FIREBASE)' : isApk ? '📱 OFFLINE (APK)' : '⚪ OFFLINE'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--sys-accent)] bg-[#040914] text-lg">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={state.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">⚔️</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">
                  {state.googleUser?.displayName || state.name}
                </div>
                <div className="truncate text-xs text-slate-400">
                  {isOnline
                    ? state.googleUser?.email || 'Autenticado no Firebase'
                    : isApk
                    ? 'Salvo localmente no aparelho (.JSON disponível abaixo)'
                    : 'Modo offline — faça login com Google para sincronizar na nuvem'}
                </div>
              </div>
            </div>
            {isOnline ? (
              <button
                type="button"
                onClick={onDisconnectGoogle}
                className="min-h-[40px] shrink-0 rounded-lg border border-red-500/70 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200"
              >
                Sair
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="min-h-[40px] shrink-0 rounded-lg border border-emerald-400 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-100"
              >
                {isApk ? '🌐 Web / Chrome' : 'Entrar Google'}
              </button>
            )}
          </div>

          {isOnline ? (
            <div className="mt-3 space-y-2 rounded-lg border border-emerald-500/35 bg-emerald-500/8 p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300">
                  Seu Código de Amigo:{' '}
                  <strong className="font-mono-num text-yellow-300">{myFriendCode}</strong>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCopyFriendCode(myFriendCode)}
                    className="rounded-md border border-yellow-400/60 bg-yellow-400/15 px-2.5 py-1 text-[11px] font-bold text-yellow-200"
                  >
                    📋 Copiar Código
                  </button>
                  <button
                    type="button"
                    disabled={syncingCloud}
                    onClick={onSyncNow}
                    className="rounded-md border border-[var(--sys-accent)] bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-100 disabled:opacity-50"
                  >
                    {syncingCloud ? 'Salvando...' : '☁️ Sincronizar'}
                  </button>
                </div>
              </div>
              {state.lastCloudSync && (
                <div className="font-mono-num text-[11px] text-slate-400">
                  Último sync: {new Date(state.lastCloudSync).toLocaleTimeString('pt-BR')}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
              {isApk
                ? 'No APK, seu progresso é salvo automaticamente no dispositivo e pode ser exportado/importado em .JSON. Para login Google na nuvem, abra a versão Web no Chrome.'
                : 'Conecte sua conta Google para salvar seu progresso automaticamente na nuvem e jogar a Guilda e o Boss Cooperativo ao vivo com amigos.'}
            </p>
          )}
        </div>

        <div className="sys-window rounded-xl p-4">
          <div className="mb-3 border-b border-sky-400/20 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
              [IDENTIDADE DO CAÇADOR]
            </h2>
          </div>

          <div className="mb-3 flex gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Nome do Caçador..."
              className="min-h-[44px] flex-1 rounded-lg border border-[var(--sys-border)] bg-[#040914] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => onSaveName(nameInput)}
              className="min-h-[44px] rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 px-4 py-2 text-xs font-bold uppercase text-white"
            >
              Salvar
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              className="min-h-[44px] rounded-lg border border-[var(--sys-accent)] bg-sky-500/15 px-3 py-2 text-xs font-bold uppercase text-white"
            >
              🪪 Licença & Foto
            </button>
            <button
              type="button"
              onClick={onShareProgress}
              className="min-h-[44px] rounded-lg border border-purple-500 bg-purple-600/20 px-3 py-2 text-xs font-bold uppercase text-purple-100"
            >
              📤 Compartilhar
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="sys-window rounded-xl p-4">
          <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
              [BACKUP .JSON, ÁUDIO & ANDROID .APK]
            </h2>
            <span className="font-mono-num text-xs text-slate-400">v{state.schemaVersion}</span>
          </div>

          <div className="mb-2.5 flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040a18]/75 p-3">
            <div>
              <div className="text-xs font-bold text-white">Sintetizador de Áudio (Web Audio)</div>
              <div className="text-[11px] text-slate-400">
                Estado salvo no JSON ({state.muted ? 'muted: true' : 'muted: false'})
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-bold uppercase ${
                state.muted
                  ? 'border-red-500/70 bg-red-500/15 text-red-200'
                  : 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {state.muted ? '🔇 Silenciado' : '🔊 Ativo'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="min-h-[44px] rounded-lg border border-yellow-400/70 bg-yellow-400/15 px-3 py-2 text-xs font-bold uppercase text-yellow-200"
            >
              ⬇️ Exportar .JSON
            </button>
            <label className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-purple-500 bg-purple-600/20 px-3 py-2 text-xs font-bold uppercase text-purple-100">
              ♻️ Importar .JSON
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportJson(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="mt-2.5 space-y-2">
            <PWAInstallButton variant="card" />
            <button
              type="button"
              onClick={onOpenApkGuide}
              className="min-h-[44px] w-full rounded-lg border border-emerald-500/70 bg-emerald-500/15 px-3 py-2 text-xs font-bold uppercase text-emerald-100"
            >
              📦 Gerar .APK Nativo via Capacitor (Desenvolvedor)
            </button>
          </div>
        </div>

        <div className="sys-window rounded-xl border-red-500/50 p-4">
          <div className="mb-3 border-b border-red-500/25 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-red-300">
              [REINICIAR PROGRESSO]
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenResetConfirm}
            className="min-h-[44px] w-full rounded-lg border border-red-500 bg-red-600/25 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-100"
          >
            🗑️ Resetar Tudo
          </button>
        </div>
      </div>
    </div>
  );
};
