import { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { reportClientError } from '@/lib/clientErrorReport';
import { isChunkLoadError } from '@/lib/chunkRecovery';
import { appUpdate } from '@/lib/appUpdate';

interface Props { children: ReactNode; }
interface State { hasError: boolean; errorId: string; chunkError: boolean; }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorId: "", chunkError: false };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, errorId: crypto.randomUUID(), chunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError(this.state.chunkError ? 'chunk_load' : 'render', this.state.errorId);
    console.error("[AppErrorBoundary]", {
      errorId: this.state.errorId,
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
    });
  }

  private recover = () => {
    appUpdate.requestReload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <section className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold">{this.state.chunkError ? 'Não foi possível carregar esta versão' : 'Ocorreu um erro inesperado'}</h1>
          <p className="text-sm text-muted-foreground">
            A tela não conseguiu carregar. Tente novamente; seus dados persistidos não serão apagados.
          </p>
          <p className="text-xs text-muted-foreground">Código: {this.state.errorId}</p>
          <Button onClick={this.recover} className="w-full">Tentar novamente</Button>
        </section>
      </main>
    );
  }
}
