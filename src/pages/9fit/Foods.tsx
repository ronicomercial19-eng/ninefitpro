import { useState } from "react";
import { Link } from "react-router-dom";
import { EcoEmbed } from "@/components/9fit/EcoEmbed";
import { NutritionTodaySummary } from "@/components/9fit/NutritionTodaySummary";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

/**
 * Foods: a Dieta nativa é o caminho principal (água e refeições sincronizadas
 * com Hub/Início). O 9Foods externo continua ativo, mas é outro aplicativo:
 * pode pedir login próprio (sem SSO do 9FIT) e o que for registrado lá não
 * confirma sincronização aqui. Nada escondido, estado explicado.
 */
export default function NineFitFoods() {
  const [external, setExternal] = useState(false);
  if (external)
    return <EcoEmbed title="9Foods" url="https://ninefoodss.lovable.app" backTo="/9fit/foods" onClose={() => setExternal(false)} />;
  return (
    <div className="min-h-screen bg-background pb-28">
      <StudentSectionHeader
        kicker="9FIT // ALIMENTAÇÃO"
        title="Sua alimentação"
        description="Registre refeições e água aqui: é a mesma leitura do Hub e do Início."
      />
      <main className="mx-auto max-w-3xl space-y-4 px-4">
        <NutritionTodaySummary interactive />
        <section className="rounded-xl border border-white/10 p-4 space-y-3" aria-label="9Foods externo">
          <h2 className="text-base font-semibold">9Foods (aplicativo externo)</h2>
          <p className="text-sm text-muted-foreground">
            O 9Foods abre fora do 9FIT e pode pedir um acesso próprio — o login
            do app não entra automaticamente lá. Registros feitos no 9Foods não
            atualizam sua água e suas refeições aqui; para sincronizar, use a
            Dieta nativa acima.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setExternal(true)}
              className="min-h-11 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary"
            >
              Abrir 9Foods mesmo assim
            </button>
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
