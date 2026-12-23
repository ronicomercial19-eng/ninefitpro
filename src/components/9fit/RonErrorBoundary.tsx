import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportClientError } from "@/lib/clientErrorReport";
import { classifyRenderFailure, createErrorReference, friendlyErrorCode } from "@/lib/renderRecovery";

interface Props {
  children: ReactNode;
  /** Tenta de novo remontando o chat (novo import do chunk). */
  onRetry: () => void;
  /** Fecha só o RON; a tela de baixo nunca desmontou, o estado dela fica. */
  onClose: () => void;
}

interface State { hasError: boolean; errorId: string; }

/**
 * Boundary LOCAL do RON. Auditoria 22/dez: tocar em "RON IA" derrubava a tela
 * inteira ("Algo deu errado") e "Tentar novamente" perdia o estado da página,
 * porque qualquer erro de import/render do chat subia pro AppErrorBoundary
 * global. Aqui o erro fica contido no overlay do RON: a página atrás continua
 * montada, e fechar devolve o aluno exatamente onde ele estava.
 */
export class RonErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorId: "" };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true, errorId: createErrorReference() };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    try { reportClientError(`ron_${classifyRenderFailure(error)}`, this.state.errorId); } catch { /* telemetria não bloqueia */ }
    console.error("[RonErrorBoundary]", {
      errorId: this.state.errorId,
      message: error instanceof Error ? error.message : String(error),
      componentStack: info.componentStack,
    });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" role="alert">
        <section className="w-full max-w-md rounded-t-2xl border border-white/10 bg-[#0c0d12] p-6 text-center shadow-2xl sm:rounded-2xl">
          <h2 className="text-base font-bold text-white">O RON não abriu</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {offline
              ? "Você está sem conexão. Conecte-se e tente de novo — sua tela continua onde estava."
              : "Algo falhou ao abrir o chat. Sua tela continua onde estava; tente de novo ou feche e siga no app."}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Código: {friendlyErrorCode(this.state.errorId)}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={this.props.onClose}
              className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={this.props.onRetry}
              className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground"
            >
              Tentar novamente
            </button>
          </div>
        </section>
      </div>
    );
  }
}
