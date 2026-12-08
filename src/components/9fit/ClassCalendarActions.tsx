import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getAccessToken, googleSignIn } from "@/services/googleAuth";
import { syncConfirmedCommitment } from "@/services/googleCalendar";
import { classCalendarFile, reservedClassEvent, type ReservedClass } from "@/lib/calendarExport";
import { toast } from "sonner";

export function ClassCalendarActions({ appointment, athleteId, onSynced }: { appointment: ReservedClass; athleteId: string; onSynced: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!["scheduled", "confirmed"].includes(appointment.status)) return null;
  async function google() {
    if (busy) return; setBusy(true);
    try {
      const { data: current, error } = await supabase.from("appointments").select("id,scheduled_at,duration,title,status")
        .eq("id", appointment.id).eq("student_id", athleteId).single();
      if (error) throw error;
      const event = reservedClassEvent(current);
      const token = getAccessToken() || (await googleSignIn()).accessToken;
      const saved = await syncConfirmedCommitment(token, current.id, event);
      const { error: saveError } = await supabase.from("appointments").update({ google_calendar_event_id: saved.id, google_calendar_status: "synced" })
        .eq("id", current.id).eq("student_id", athleteId).in("status", ["scheduled", "confirmed"]).select("id").single();
      if (saveError) throw saveError;
      toast.success("Aula adicionada à sua Google Agenda."); onSynced();
    } catch (error) { toast.error((error as Error).message || "Não foi possível salvar na agenda."); }
    finally { setBusy(false); }
  }
  function download() {
    try {
      const url = URL.createObjectURL(new Blob([classCalendarFile(appointment)], { type: "text/calendar;charset=utf-8" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `9fit-aula-${appointment.id}.ics`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast.info("Abra o arquivo para salvar a reserva no calendário do celular.");
    } catch (error) { toast.error((error as Error).message); }
  }
  return <details className="my-3 rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-semibold text-primary">Adicionar à agenda</summary><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void google()}>{busy ? "Salvando…" : "Google Agenda"}</Button><Button size="sm" variant="outline" disabled={busy} onClick={download}>Calendário do celular (.ics)</Button></div></details>;
}
