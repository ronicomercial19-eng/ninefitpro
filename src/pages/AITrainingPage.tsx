import { Component, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ProfessorPrescription } from "@/components/students/ProfessorPrescription";
import { LegacyAIDrafts } from "@/components/students/LegacyAIDrafts";

/** Isola uma falha de renderização: um bloco quebrado não derruba a tela inteira de Prescrever treino. */
class PrescriptionSectionBoundary extends Component<{ label: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("[Prescrever treino]", this.props.label, error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section role="alert" className="rounded-xl border p-6 space-y-3">
        <p className="font-semibold">{this.props.label} indisponível agora.</p>
        <p className="text-sm text-muted-foreground">O restante da tela continua utilizável. Tente recarregar só este bloco.</p>
        <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => this.setState({ failed: false })}>
          Tentar novamente
        </button>
      </section>
    );
  }
}

export function AITrainingWorkspace() {
  return (
    <div className="space-y-5">
      <PrescriptionSectionBoundary label="Editor de prescrição">
        <ProfessorPrescription />
      </PrescriptionSectionBoundary>
      <PrescriptionSectionBoundary label="Histórico de gerações anteriores">
        <LegacyAIDrafts />
      </PrescriptionSectionBoundary>
    </div>
  );
}

export default function AITrainingPage() {
  const location = useLocation();
  return <Navigate replace state={location.state} to={{ pathname: "/app/assistente-ia", search: location.search, hash: location.hash }} />;
}

