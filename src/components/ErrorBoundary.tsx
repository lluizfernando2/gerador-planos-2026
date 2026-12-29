import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public declare props: Props;

  constructor(props: Props) {
    super(props);
  }

  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen p-6 bg-[var(--bg-ground)] text-[var(--ink-primary)]">
          <div className="ui-panel max-w-md w-full p-8 text-center space-y-4">
            <h1 className="text-[20px] font-bold text-[var(--pdf)]">
              Ocorreu um erro inesperado
            </h1>
            <p className="text-[16px] text-[var(--ink-secondary)] leading-relaxed">
              Não foi possível exibir esta tela. Clique abaixo para recarregar o aplicativo com segurança.
            </p>
            <button
              type="button"
              className="ui-btn ui-btn-primary w-full"
              onClick={() => window.location.reload()}
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
