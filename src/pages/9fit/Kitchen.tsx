import { Link } from "react-router-dom";
import { EcoEmbed } from "@/components/9fit/EcoEmbed";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

/**
 * 9KITCHEN: o endereço externo antigo (9foods.lovable.app) não responde
 * mais — aluno não cai em iframe morto. Sem VITE_KITCHEN_EMBED_URL
 * configurada, o módulo continua visível com estado honesto e ação para a
 * Dieta nativa viva (/9fit/foods e /9fit/dieta), que é onde refeição e
 * água sincronizam com Hub/Início.
 */
export default function Kitchen() {
  const url = (import.meta as any).env?.VITE_KITCHEN_EMBED_URL as
    | string
    | undefined;
  if (url) return <EcoEmbed title="9KITCHEN — 9Foods" url={url} />;
  return (
    <div className="min-h-screen bg-background pb-28">
      <StudentSectionHeader
        kicker="9FIT // 9KITCHEN"
        title="Cozinha e receitas"
        description="O aplicativo externo da cozinha está indisponível no momento. Sua alimentação continua aqui dentro, sem perder registro."
      />
      <main className="mx-auto max-w-3xl space-y-4 px-4">
        <section
          className="rounded-xl border border-white/10 p-4 space-y-3"
          aria-label="9Kitchen indisponível"
        >
          <h2 className="text-base font-semibold">
            Use a Dieta nativa do 9FIT
          </h2>
          <p className="text-sm text-muted-foreground">
            Registre refeições e água na Dieta: é a mesma leitura do Hub e do
            Início. Quando o 9Kitchen voltar, ele reaparece nesta tela.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/9fit/foods"
              className="inline-flex min-h-11 items-center rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary"
            >
              Abrir minha alimentação
            </Link>
            <Link
              to="/9fit/dieta"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold"
            >
              Abrir dieta completa
            </Link>
          </div>
        </section>
      </main>
      <BottomNavigation />
    </div>
  );
}
