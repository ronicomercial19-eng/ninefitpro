import { Component, type ReactNode } from "react";
export class SectionBoundary extends Component<{ label: string; children: ReactNode }, { failed: boolean; attempt: number; message: string }> {
  state = { failed: false, attempt: 0, message: "" };
  static getDerivedStateFromError(error: Error) { return { failed: true, message: error?.message || "" }; }
  componentDidCatch(error: Error) { console.error("[seção]", this.props.label, error); }
  render() {
    if (!this.state.failed) return <div key={this.state.attempt}>{this.props.children}</div>;
    return (
      <section role="alert" className="rounded-xl border p-6 space-y-3">
        <p className="font-semibold">{this.props.label} não carregou nesta tentativa.</p>
        <p className="text-sm text-muted-foreground">O restante da tela continua utilizável. Recarregue só este bloco.</p>
        {this.state.message && <p className="text-xs text-muted-foreground">Detalhe técnico: {this.state.message}</p>}
        <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))}>Tentar novamente</button>
      </section>
    );
  }
}
