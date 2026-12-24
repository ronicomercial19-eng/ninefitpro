import { Link } from "react-router-dom";
import { EcoEmbed } from "@/components/9fit/EcoEmbed";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

/**
 * 9RECOVERY: o endereço externo antigo (9recovery.lovable.app) não
 * responde mais — aluno não cai em iframe morto, inclusive quando o RON
 * dispara TRIGGER_RECOVERY para /9fit/recovery. Sem
 * VITE_RECOVERY_EMBED_URL configurada, o módulo continua visível com
 * estado honesto e ação para os protocolos nativos vivos
 * (/9fit/protocolo e /9fit/protocols).
 */
export default function Recovery() {
  const url = (import.meta as any).env?.VITE_RECOVERY_EMBED_URL as
    | string
    | undefined;
  if (url) return <EcoEmbed title="9RECOVERY" url={url} />;
  return (
    <div className="min-h-screen bg-background pb-28">
      <StudentSectionHeader
        kicker="9FIT // 9RECOVERY"
        title="Recuperação"
        description="O aplicativo externo de recuperação está indisponível no momento. Seus protocolos continuam aqui dentro."
      />
      <main className="mx-auto max-w-3xl space-y-4 px-4">
        <section
          className="rounded-xl border border-white/10 p-4 space-y-3"
          aria-label="9Recovery indisponível"
        >
          <h2 className="text-base font-semibold">
            Siga pelos protocolos do 9FIT
          </h2>
          <p className="text-sm text-muted-foreground">
            Veja os protocolos atribuídos pelo seu profissional e a biblioteca
            de recuperação. Quando o 9Recovery voltar, ele reaparece nesta
            tela.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/9fit/protocolo"
              className="inline-flex min-h-11 items-center rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary"
            >
              Abrir meus protocolos
            </Link>
            <Link
              to="/9fit/protocols"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold"
            >
              Ver biblioteca de protocolos
            </Link>
          </div>
        </section>
      </main>
      <BottomNavigation />
    </div>
  );
}
