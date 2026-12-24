import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { ProfessionalMessages } from "@/components/students/ProfessionalMessages";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { whatsappUrlWithText } from "@/lib/diagnosticoCta";
export default function NineFitMensagens() {
  const { user } = useAuth();
  // WhatsApp da equipe só com número real configurado; sem número, sem botão.
  const teamWhatsappUrl = whatsappUrlWithText(
    import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined,
    "Olá! Quero suporte 9FIT PRO.",
  );
  const q = useQuery({
    queryKey: ["student-professional", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        "fn_student_professional" as any,
      );
      if (error) throw error;
      return data as unknown as {
        athlete_id: string;
        coach_name: string | null;
        available: boolean;
      };
    },
  });
  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-5 p-5 pt-16 pb-28">
      <h1 className="text-2xl font-display">9ZAP · Mensagens</h1>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link to="/9fit/acompanhamento" className="text-primary underline">
          Solicitações e devolutivas
        </Link>
        <Link to="/9fit/ron" className="text-primary underline">
          Falar com RON · IA
        </Link>
        <Link to="/9fit/ron?tab=equipe" className="text-primary underline">
          Atendimento da equipe
        </Link>
      </div>
      {q.isLoading ? (
        <p>Carregando seu vínculo…</p>
      ) : q.isError ? (
        <p role="alert">
          Não foi possível confirmar seu profissional.{" "}
          <button onClick={() => void q.refetch()} className="underline">
            Tentar novamente
          </button>
        </p>
      ) : q.data?.available ? (
        <ProfessionalMessages
          key={user?.id + ":" + q.data.athlete_id}
          athleteId={q.data.athlete_id}
          name={q.data.coach_name ?? undefined}
        />
      ) : (
        <section className="rounded-2xl border border-white/10 p-5 space-y-3" aria-label="Sem profissional vinculado">
          <h2 className="font-semibold">Nenhum profissional vinculado ainda</h2>
          <p className="text-sm text-muted-foreground">
            O 9Zap abre a conversa quando existe um profissional acompanhando você.
            Sem vínculo, nenhuma mensagem fica esperando resposta aqui — escolha o próximo passo:
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/9fit/staff" className="inline-flex min-h-11 items-center rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary">Encontrar profissional</Link>
            <Link to="/9fit/ron?tab=equipe" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold">Falar com a equipe</Link>
            {teamWhatsappUrl && (
              <a href={teamWhatsappUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary">WhatsApp da equipe</a>
            )}
          </div>
          {!teamWhatsappUrl && (
            <p className="text-xs text-muted-foreground">WhatsApp da equipe ainda não ligado neste app — os caminhos acima já respondem.</p>
          )}
        </section>
      )}
      <BottomNavigation />
    </div>
  );
}
