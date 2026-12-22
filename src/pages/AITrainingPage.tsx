import { Navigate, useLocation } from "react-router-dom";
import { ProfessorPrescription } from "@/components/students/ProfessorPrescription";
import { LegacyAIDrafts } from "@/components/students/LegacyAIDrafts";
import { SectionBoundary } from "@/components/system/SectionBoundary";

export function AITrainingWorkspace() {
  return (
    <div className="space-y-5">
      <SectionBoundary label="Editor de prescrição">
        <ProfessorPrescription />
      </SectionBoundary>
      <SectionBoundary label="Histórico de gerações anteriores">
        <LegacyAIDrafts />
      </SectionBoundary>
    </div>
  );
}

export default function AITrainingPage() {
  const location = useLocation();
  return <Navigate replace state={location.state} to={{ pathname: "/app/assistente-ia", search: location.search, hash: location.hash }} />;
}

