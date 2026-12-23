import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { reportClientError } from "@/lib/clientErrorReport";
import { classifyRenderFailure, createErrorReference, friendlyErrorCode, recoverApplication, shouldAutoRecover, type RenderFailure } from "@/lib/renderRecovery";

interface Props { children: ReactNode; }
interface State { hasError: boolean; errorId: string; kind: RenderFailure; recovering: boolean; }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorId: "", kind: "render", recovering: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { hasError: true, errorId: createErrorReference(), kind: classifyRenderFailure(error), recovering: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    try { reportClientError(this.state.kind, this.state.errorId); } catch { /* Reporting must not block recovery. */ }
    console.error("[AppErrorBoundary]", {
      errorId: this.state.errorId, kind: this.state.kind,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined, componentStack: info.componentStack,
    });
    if (this.state.kind === "module_load" && shouldAutoRecover()) {
      void this.recover();
    }
  }

  private recover = async () => {
    if (this.state.recovering) return;
    this.setState({ recovering: true });
    try { await recoverApplication(this.state.kind); }
    catch { this.setState({ recovering: false }); }
  };

  /**
   * Voltar sem recarregar o app: os providers (sessão, cache de consultas)
   * ficam montados acima do boundary, então o estado deles é preservado.
   * O reset limpa o erro para a tela anterior montar; sem histórico,
   * só o reset (remonta a tela atual).
   */
  private goBack = () => {
    if (window.history.length > 1) window.history.back();
    this.setState({ hasError: false, errorId: "", recovering: false });
  };

  /**
   * Tentar de novo: erro de render remonta a tela sem reload (estado dos
   * providers preservado). Só module_load (chunk velho pós-deploy) precisa
   * da recuperação completa com navegação.
   */
  private retry = () => {
    if (this.state.kind === "module_load") { void this.recover(); return; }
    this.setState({ hasError: false, errorId: "", recovering: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <section role="alert" className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold">Ocorreu um erro inesperado</h1>
          <p className="text-sm text-muted-foreground">
            {offline ? "Você está sem conexão. Conecte-se à internet e tente novamente."
              : this.state.kind === "module_load"
                ? "Uma parte da tela não carregou. Tente abrir a versão atual do app."
                : "A tela não conseguiu carregar. Tente novamente."}
          </p>
          <p className="text-xs text-muted-foreground">Código: {friendlyErrorCode(this.state.errorId)}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={this.goBack} disabled={this.state.recovering} className="flex-1">
              Voltar
            </Button>
            <Button onClick={this.retry} disabled={this.state.recovering} className="flex-1">
              {this.state.recovering ? "Recuperando…" : "Tentar novamente"}
            </Button>
          </div>
        </section>
      </main>
    );
  }
}
