import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado no Sistema.'
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#030712] p-4 text-slate-100">
          <div className="sys-window w-full max-w-md rounded-2xl border-red-500/70 p-5 text-center">
            <div className="text-3xl">⚠️</div>
            <h1 className="font-display mt-2 text-lg font-bold text-red-300">
              [ERRO NO SISTEMA]
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Ocorreu uma falha de sincronização ou permissão. Seus dados locais permanecem
              protegidos.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] w-full rounded-lg border border-sky-400 bg-sky-500/20 px-4 py-2 text-xs font-bold uppercase text-white"
            >
              Recarregar Sistema
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
