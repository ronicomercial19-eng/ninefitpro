import { validateRonActions } from '../../supabase/functions/_shared/ronActionContract';
import { supabase } from "@/integrations/supabase/client";
export async function requestRonChat(message: string, history: Array<{role: string; content: string}>, charge?: { athleteId: string; requestId: string }) {
  // Enable only after the receipt migration and the compatible ai-coach are live.
  const serverDebit = charge && import.meta.env.VITE_RON_RECEIPTS === "true";
  const refreshCredits = () => {
    if (charge) window.dispatchEvent(new CustomEvent("9fit:credits-changed", { detail: charge.athleteId }));
  };
  if (charge && !serverDebit) {
    const debit = await supabase.rpc("fn_consume_credit" as never, {
      p_athlete_id: charge.athleteId, p_amount: 1, p_reason: "ron_chat",
    } as never);
    refreshCredits();
    const result = debit.data as { ok?: boolean; error?: string } | null;
    if (debit.error || result?.ok !== true) {
      throw new Error(result?.error === "insufficient_credits"
        ? "Você precisa de fichas para enviar uma pergunta ao RON."
        : "Não foi possível confirmar o débito. Confira seu saldo antes de repetir.");
    }
  }
  const {data,error} = await supabase.functions.invoke("ai-coach",{body:{mode:"chat",message,history:history.slice(-20),
    ...(serverDebit && { credit_request_id: charge.requestId, credit_athlete_id: charge.athleteId }),
  }}).finally(() => {
    if (serverDebit) refreshCredits();
  });
  if (error) {
    if (charge && !serverDebit) throw new Error("Ficha debitada, mas sem resposta confirmada. Confira o histórico antes de repetir.");
    const details = await error.context?.json?.().catch(()=>null);
    throw new Error(details?.error?.message || "RON indisponível agora. Tente novamente em instantes.");
  }
  const reply = data?.data ?? data;
  if (serverDebit && reply?.credit_request_id !== charge.requestId) {
    throw new Error("Não foi possível confirmar o processamento da ficha. Confira seu saldo.");
  }
  if(data?.success === false || typeof reply?.content !== "string" || !reply.content.trim()) throw new Error("O RON não retornou uma resposta válida. Tente novamente.");
  return {content:reply.content,actions:validateRonActions(reply.actions)};
}
