import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function CoachStudentNotes({ athleteId }: { athleteId: string }) {
  const { user } = useAuth(); const qc = useQueryClient();
  const [body, setBody] = useState(""); const [page, setPage] = useState(0); const [saving, setSaving] = useState(false);
  const db = supabase as SupabaseClient;
  const notes = useQuery({ queryKey: ["coach-student-notes", user?.id, athleteId, page], enabled: !!user,
    queryFn: async ({ signal }) => { const { data, error } = await db.from("coach_student_notes").select("id,body,created_at")
      .eq("athlete_id", athleteId).order("created_at", { ascending: false }).order("id", { ascending: false }).range(page * 25, page * 25 + 24).abortSignal(signal);
      if (error) throw error; return data as { id: string; body: string; created_at: string }[]; } });
  async function save() {
    if (saving || !user || !body.trim()) return; setSaving(true);
    try { const { error } = await db.from("coach_student_notes").insert({ athlete_id: athleteId, author_id: user.id, body: body.trim() });
      if (error) throw error; setBody(""); setPage(0);
      void qc.invalidateQueries({ queryKey: ["coach-student-notes", user.id, athleteId] });
      void qc.invalidateQueries({ queryKey: ["coach-student-context"] }); toast.success("Observação salva na ficha e disponível para a próxima prescrição.");
    } catch (error) { toast.error((error as Error).message || "Não foi possível salvar a observação."); } finally { setSaving(false); }
  }
  return <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Observações do professor">
    <h2 className="font-semibold">Observações do professor</h2>
    <p className="text-sm text-muted-foreground">Registre o contexto do aluno para o acompanhamento e as próximas prescrições.</p>
    <textarea aria-label="Nova observação do aluno" value={body} onChange={event => setBody(event.target.value)} maxLength={3000} disabled={saving} rows={3} placeholder="Ex.: relatou sono ruim hoje; revisar recuperação na próxima sessão." className="block w-full rounded-lg border bg-background p-3 text-sm" />
    <Button disabled={saving || !body.trim()} onClick={() => void save()}>{saving ? "Salvando…" : "Salvar observação com data"}</Button>
    <h3 className="text-sm font-medium">Histórico de observações</h3>
    {notes.isPending ? <p role="status">Carregando histórico…</p> : notes.isError ? <p role="alert">Falha ao carregar. <button className="underline" onClick={() => void notes.refetch()}>Tentar novamente</button></p>
      : !notes.data.length ? <p className="text-sm text-muted-foreground">Nenhuma observação nesta página.</p> : <ul className="space-y-2">{notes.data.map(note => <li key={note.id} className="rounded-lg border p-3"><time className="text-xs text-muted-foreground" dateTime={note.created_at}>{new Date(note.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time><p className="mt-1 whitespace-pre-wrap text-sm">{note.body}</p></li>)}</ul>}
    <div className="flex items-center gap-3 text-xs"><Button variant="outline" size="sm" disabled={!page || notes.isFetching} onClick={() => setPage(value => value - 1)}>Anteriores</Button><span>Página {page + 1}</span><Button variant="outline" size="sm" disabled={notes.isFetching || notes.isError || (notes.data?.length || 0) < 25} onClick={() => setPage(value => value + 1)}>Mais antigas</Button></div>
  </section>;
}
