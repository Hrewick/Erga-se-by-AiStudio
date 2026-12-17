import React, { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'card'
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'compact'
            ? 'flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.28)] transition hover:bg-sky-500/30'
            : 'flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-sky-400 bg-sky-500/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.3)] transition hover:bg-sky-500/30'
        }
      >
        <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
        {variant === 'compact' ? 'Instalar App' : '📲 Instalar Aplicativo no Android / Chrome'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'compact'
              ? 'flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/70 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-100'
              : 'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-sky-400/70 bg-sky-500/15 px-4 py-2 text-xs font-bold uppercase text-sky-100'
          }
        >
          📲 Instalar no iPhone / iPad
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="sys-window w-full max-w-sm rounded-xl p-5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--sys-accent)]">
                Instalar no iPhone / iPad
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                <br />
                2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 min-h-[42px] w-full rounded-lg border border-[var(--sys-accent)] bg-sky-500/20 py-2 text-xs font-bold uppercase text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (variant === 'compact') {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-sky-400/70 bg-sky-500/15 px-4 py-2 text-xs font-bold uppercase text-sky-100"
      >
        📲 Instalar no Android via Chrome
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="sys-window w-full max-w-sm rounded-xl p-5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--sys-accent)]">
              Instalar ERGA-SE no Android (Chrome)
            </h3>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
              1. Abra o link do aplicativo diretamente no <strong>Google Chrome</strong> do celular.
              <br />
              2. Toque no menu <strong>⋮</strong> (canto superior direito) e selecione{' '}
              <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
              <br />
              3. O ícone do Sistema aparecerá na sua gaveta de apps como aplicativo nativo em tela cheia!
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[42px] w-full rounded-lg border border-[var(--sys-accent)] bg-sky-500/20 py-2 text-xs font-bold uppercase text-white"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+var(--safe-bottom))] left-[max(1rem,var(--safe-left))] z-50 flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-600/90 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      Sem conexão — usando dados locais em cache.
    </div>
  );
};
