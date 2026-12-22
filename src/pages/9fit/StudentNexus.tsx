import { Link } from "react-router-dom";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useSyncScore } from "@/hooks/useSyncScore";
import { usePushNotifications } from "@/hooks/usePushNotifications";

export default function StudentNexus() {
  const profile = useAthleteId();
  const scores = useSyncScore(profile.athleteId);
  const push = usePushNotifications();
  const action = "min-h-11 rounded-xl border border-primary/50 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-60";
  return <main className="mx-auto min-h-screen max-w-xl space-y-5 bg-background px-5 pb-32 pt-10">
    <Link className="text-sm text-primary" to="/9fit/modules">Voltar aos módulos</Link>
    <h1 className="text-3xl font-display">Nexus</h1>
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Sincronização do dia</h2>
      <p className="text-sm text-muted-foreground">Este é o mesmo Sync do Início e do Hub — uma leitura só, atualizada quando você registra check-in, treino, água ou alimentação. Se a atualização falhar, mostramos a última leitura confirmada, sem trocar o número.</p>
      <p role="status">{profile.loading ? "Buscando perfil…" : !profile.athleteId ? "Perfil de aluno indisponível." :
        scores.status === "loading" ? "Consultando indicadores…" : scores.status === "error" ? "Não foi possível atualizar os indicadores." :
        scores.value == null ? "Sync em calibração." :
        (scores.status === "stale" || scores.status === "offline" ? "Último Sync disponível" : "Sync") + " · " + scores.value + "/100"}</p>
      <button className={action} disabled={profile.loading || scores.status === "loading"}
        onClick={() => profile.athleteId ? void scores.refresh() : void profile.retry()}>Atualizar indicadores</button>
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Avisos neste aparelho</h2>
      {push.supported ? <button className={action} disabled={push.loading}
        onClick={() => void (push.subscribed ? push.unsubscribe() : push.subscribe())}>
        {push.loading ? "Atualizando…" : push.subscribed ? "Desativar notificações" : "Ativar notificações"}
      </button> : <p>Este navegador não oferece notificações.</p>}
      <Link className="block text-sm text-primary underline" to="/9fit/notificacoes">Consultar avisos recebidos</Link>
    </section>
    <BottomNavigation />
  </main>;
}
