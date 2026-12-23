import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useAthleteId } from "@/hooks/useAthleteId";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { timelinePeriod, type StrengthRecord, type TimelineWorkout } from "@/lib/recordTimeline";
import { drawRecordCard, recordCardFile, recordTimelineVideo, recordVideoType, downloadRecordMedia } from "@/services/recordTimelineMedia";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function StrengthRecordTimeline() {
  const { user } = useAuth(), { athleteId, athleteName } = useAthleteId(); const today = businessDate();
  const [start, setStart] = useState(`${today.slice(0, 4)}-01-01`), [end, setEnd] = useState(today), [page, setPage] = useState(0), [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end && end <= today;
  const records = useQuery({ queryKey: ["strength-record-timeline", user?.id, athleteId, start, end], enabled: !!user && !!athleteId && valid,
    queryFn: async ({ signal }) => {
      const rows: StrengthRecord[] = []; for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("strength_records").select("id,exercise_name,weight_kg,reps,recorded_at,origem").eq("user_id", user!.id)
          .order("recorded_at").order("id").range(offset, offset + 499).abortSignal(signal);
        if (error) throw error; rows.push(...(data || [])); if ((data?.length || 0) < 500) break;
      }
      const workouts: TimelineWorkout[] = []; for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("workout_executions").select("id,workout_date,duration_minutes").eq("athlete_id", athleteId!).eq("status", "completed").eq("completion_valid", true)
          .gte("workout_date", start).lte("workout_date", end).order("workout_date").order("id").range(offset, offset + 499).abortSignal(signal);
        if (error) throw error; workouts.push(...(data || [])); if ((data?.length || 0) < 500) break;
      }
      return timelinePeriod(rows, workouts, start, end);
    },
  });
  const pages = Math.max(1, Math.ceil((records.data?.records.length || 0) / 8)); const currentPage = Math.min(page, pages - 1);
  const card = { name: athleteName || "Minha evolução", start, end, records: records.data?.records.slice(currentPage * 8, currentPage * 8 + 8) || [], sessions: records.data?.sessions || 0, months: records.data?.months || [], page: currentPage, pages };
  useEffect(() => { if (canvas.current && records.data) drawRecordCard(canvas.current, card); }, [records.data, athleteName, start, end, currentPage]);
  async function exportMedia(kind: "card" | "share" | "video") {
    if (busy || !records.data) return; setBusy(true); controller.current = new AbortController();
    try { const file = kind === "video" ? await recordTimelineVideo({ ...card, records: records.data.records }, controller.current.signal) : await recordCardFile(card);
      if (kind === "share" && navigator.canShare?.({ files: [file] })) await navigator.share({ title: "Meus recordes 9FIT", files: [file] }); else downloadRecordMedia(file);
    } catch (error) { if ((error as Error).name !== "AbortError" && !controller.current.signal.aborted) toast.error((error as Error).message); } finally { setBusy(false); }
  }
  return <section className="space-y-4" aria-label="Recordes e timeline de treino">
    <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-primary">NINE / Progresso</p><h1 className="text-3xl font-bold tracking-tight">Seus recordes.</h1><p className="text-sm text-muted-foreground">Card ou vídeo do período. Só carga registrada.</p>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm">De<input aria-label="Início da timeline" type="date" value={start} max={end} disabled={busy} onChange={event => { setStart(event.target.value); setPage(0); }} className="mt-1 block min-h-11 w-full rounded border bg-background p-2" /></label><label className="text-sm">Até<input aria-label="Fim da timeline" type="date" value={end} min={start} max={today} disabled={busy} onChange={event => { setEnd(event.target.value); setPage(0); }} className="mt-1 block min-h-11 w-full rounded border bg-background p-2" /></label></div>
    {!valid ? <p role="alert">Selecione um período válido, até hoje.</p> : records.isPending ? <p role="status">Preparando seus registros…</p> : records.isError ? <p role="alert">Falha ao consultar seus registros. <button className="underline" onClick={() => void records.refetch()}>Tentar novamente</button></p> : records.data && <>
      <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground"><span><strong className="text-2xl italic text-foreground [font-family:Georgia,serif]">{records.data.sessions}</strong> treinos</span><span><strong className="text-2xl italic text-foreground [font-family:Georgia,serif]">{records.data.milestones.length}</strong> marcas</span><span><strong className="text-2xl italic text-foreground [font-family:Georgia,serif]">{records.data.records.length}</strong> recordes</span></p>
      {!records.data.records.length && <p className="text-sm text-muted-foreground">Sem recorde novo no período.</p>}
      <canvas ref={canvas} className="mx-auto w-full max-w-sm rounded-xl border" aria-label="Prévia do card com cargas e datas" />
      {pages > 1 && <div className="flex items-center gap-3"><Button size="sm" variant="outline" disabled={busy || currentPage === 0} onClick={() => setPage(value => value - 1)}>Anterior</Button><span className="text-sm">Card {currentPage + 1}/{pages}</span><Button size="sm" variant="outline" disabled={busy || currentPage === pages - 1} onClick={() => setPage(value => value + 1)}>Próximo</Button></div>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy || (!records.data.records.length && !records.data.sessions)} onClick={() => void exportMedia("card")}>Baixar card</Button><Button variant="outline" disabled={busy || (!records.data.records.length && !records.data.sessions)} onClick={() => void exportMedia("share")}>Compartilhar card</Button><Button variant="outline" disabled={busy || !recordVideoType() || (!records.data.records.length && !records.data.sessions)} onClick={() => void exportMedia("video")}>Exportar vídeo da timeline</Button></div>
      {busy && <p role="status">Gerando seu arquivo…</p>}
      <ul className="space-y-2">{records.data.records.map(record => <li key={record.id} className="flex justify-between gap-2 border-b border-white/[0.07] py-3 text-sm last:border-b-0"><span>{record.exercise_name}<time className="block text-xs text-muted-foreground">{new Date(record.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time></span><strong>{record.weight_kg} kg</strong></li>)}</ul>
    </>}
  </section>;
}
