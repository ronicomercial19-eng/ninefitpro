import { CoreRequests } from "@/components/students/CoreRequests";
import { CareWorkspace } from "@/components/students/CareWorkspace";
import { useProfessorWorkspace } from "@/contexts/ProfessorWorkspace";
import {SelectedStudentFile} from '@/components/students/SelectedStudentFile';
import { PendingAccessPanel } from '@/components/students/PendingAccessPanel';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
export default function ProfessorWorkspacePage() {
  const w = useProfessorWorkspace();
  const [params] = useSearchParams();
  const [accessOpen, setAccessOpen] = useState(params.get('access') === '1');
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="nine-core-kicker">Acompanhamento</p>
          <h1 className="nine-core-title">{w.selected?.name ?? "Carteira de alunos"}</h1>
        </div>
        <Button variant="outline" className="min-h-11 gap-2" aria-expanded={accessOpen} aria-controls="professor-access-panel" onClick={() => setAccessOpen((open) => !open)}>
          <UserPlus className="h-5 w-5" /> Liberar acesso
        </Button>
      </div>
      {accessOpen && <div id="professor-access-panel"><PendingAccessPanel /></div>}
      {w.athleteId ? (
        <SelectedStudentFile key={w.athleteId} athleteId={w.athleteId} />
      ) : (
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-label="Acompanhamento da carteira">
          <h2 className="text-lg font-semibold">Acompanhe pela carteira ou por um aluno</h2>
          <p className="text-sm text-muted-foreground">
            Sem aluno selecionado, a caixa de acompanhamento abaixo reúne as solicitações de toda a carteira.
            Para ver ficha, check-in e registros de uma pessoa, selecione o aluno no contexto acima.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link to="/app/alunos">Abrir carteira de alunos</Link></Button>
            <Button asChild variant="outline"><Link to="/app/mensagens">Ver conversas</Link></Button>
            <Button asChild variant="outline"><Link to="/app/agenda">Ver agenda</Link></Button>
            <Button asChild variant="outline"><Link to="/app/assistente-ia">Prescrever treino</Link></Button>
          </div>
        </section>
      )}
      <CoreRequests athleteId={w.athleteId} />
      <CareWorkspace professional athleteId={w.athleteId} />
    </div>
  );
}
