import { ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EXTERNAL_MODULES, type ExternalModuleKey } from "@/lib/moduleUrls";
import { safeExternalAppUrl } from "@/lib/externalApps";
import { goBackOrHome } from "@/lib/ninefitNavigation";
import { Link } from "react-router-dom";

/** Página de saída para módulos externos: abre o destino oficial em nova aba, sem encaminhar tokens. */
export default function ExternalModuleExit({ moduleKey }: { moduleKey: ExternalModuleKey }) {
  const navigate = useNavigate();
  const mod = EXTERNAL_MODULES[moduleKey];
  const href = safeExternalAppUrl(mod.url);

  return (
    <div className="px-4 pt-20 pb-28 max-w-lg mx-auto">
      <section className="nine-card p-6">
        <p className="nine-label">{mod.label}</p>
        <h1 className="nine-title text-3xl mt-2">{mod.title}</h1>
        {moduleKey === "events" ? (
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">Estado:</span> nenhum evento é confirmado aqui dentro. A agenda oficial abre fora do app, em nova aba — data, local e inscrição valem lá. Enquanto isso, você já pode se preparar:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li><Link className="text-primary underline" to="/9fit/community">Comunidade</Link> — avisos e conversa com outros alunos.</li>
              <li><Link className="text-primary underline" to="/9fit/mensagens">9Zap</Link> — tire dúvida com seu profissional antes do evento.</li>
              <li><Link className="text-primary underline" to="/9fit/hub">Hub</Link> — registre o dia e acompanhe seu Sync.</li>
            </ul>
            <p>Se a agenda externa não carregar, volte aqui e tente de novo; nenhum dado seu é enviado para o site de eventos.</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground mt-3">{mod.description} Abre em uma nova aba, fora do app.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="nine-btn">
              Abrir {mod.title} <ArrowUpRight className="w-4 h-4" />
            </a>
          ) : (
            <p className="text-sm text-destructive">Agenda externa indisponível no momento — nenhum evento foi perdido ou confirmado por aqui. Volte e tente de novo mais tarde.</p>
          )}
          <button type="button" onClick={() => goBackOrHome(navigate)} className="nine-btn-outline">
            Voltar
          </button>
        </div>
      </section>
    </div>
  );
}
