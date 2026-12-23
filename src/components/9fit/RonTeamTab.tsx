import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { useSendZap, useZapMessages, useZapThread, useZapOutbox } from "@/hooks/use-ninezap-chat";

const AppSupport = lazy(() =>
  import("./AppSupport").then((m) => ({ default: m.AppSupport })),
);

const fmtTime = (iso?: string) =>
  new Date(iso || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * Aba Equipe (9zap) do chat único — integração RON↔9zap↔agente intacta:
 * mesma thread, mesmas mensagens, mesma fila offline (outbox) e mesmo
 * envio. Só deixou de montar junto com a abertura do RON: os hooks do
 * 9zap agora vivem aqui e só rodam quando a aba Equipe é aberta, com
 * boundary local no sheet. Falha do 9zap não derruba mais o RON IA,
 * e falha do RON IA não derruba a Equipe.
 */
export function RonTeamTab({
  userId,
  profileName,
  onClose,
  onNavigate,
}: {
  userId?: string;
  profileName?: string | null;
  onClose: () => void;
  onNavigate: (path: string) => void;
}) {
  const [teamInput, setTeamInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Abre a conversa ao entrar em Equipe e mantém polling lento quando fechada.
  const zapThread = useZapThread(
    userId,
    `Atendimento — ${profileName || "Aluno"}`,
    true,
  );
  const zapMessages = useZapMessages(zapThread.data, true, userId);
  const sendZap = useSendZap(zapThread.data, userId);
  const zapOutbox = useZapOutbox(userId, true);
  const teamConnected = !!zapThread.data && !zapThread.isError && !zapMessages.isPending && !zapMessages.isError;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [zapMessages.data]);

  const sendTeam = async () => {
    const text = teamInput.trim();
    if (!text || sendZap.isPending || !userId) return;
    try {
      await sendZap.mutateAsync(text);
      setTeamInput("");
    } catch (e) {
      console.warn("[Equipe] envio falhou", e);
      toast.error("Não foi possível enviar a mensagem. Tente novamente.");
    }
  };

  const zapList = zapMessages.data || [];
  const isMine = (t: string) => t === "student" || t === "user";

  return (
    <>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 mt-2">
        <p className="text-[10px] text-center text-muted-foreground uppercase tracking-widest">
          Atendimento NINE · respostas pelo app
        </p>
        {zapThread.isPending && <p className="text-[11px] text-muted-foreground text-center">Conectando ao atendimento...</p>}
        {(zapThread.isError || zapMessages.isError || sendZap.isError) && (
          <div role="alert" className="space-y-3 text-center"><button
            onClick={() => { void zapThread.refetch(); if (zapThread.data) void zapMessages.refetch(); }}
            className="block mx-auto text-[11px] text-muted-foreground underline underline-offset-2"
          >
            {zapThread.error?.message === "profile_phone_required" ? "Informe seu telefone no perfil para conectar o atendimento. Tentar novamente" : "Não foi possível conectar ao atendimento. Tentar novamente"}
          </button>{zapThread.error?.message === "profile_phone_required" && <button type="button" className="text-sm text-primary underline" onClick={() => { onClose(); onNavigate("/9fit/ativacao"); }}>Atualizar meu telefone</button>}<details className="text-left"><summary className="cursor-pointer text-primary underline text-sm">Abrir chamado de suporte</summary><Suspense fallback={<p role="status" className="text-[11px] text-muted-foreground">Abrindo suporte…</p>}><AppSupport initialMessage={teamInput} /></Suspense></details></div>
        )}
        {teamConnected && zapList.length === 0 && (
          <p className="text-[11px] text-muted-foreground text-center">Nenhuma mensagem ainda. Escreva abaixo para falar com a equipe.</p>
        )}
        {zapList.map((m) => (
          <div key={m.id} className={`flex flex-col ${isMine(m.sender_type) ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
                isMine(m.sender_type)
                  ? "bg-primary text-primary-foreground font-medium rounded-br-xs"
                  : "bg-white/5 border border-white/10 text-neutral-200 rounded-bl-xs"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.body}</p>
            </div>
            <span className="text-[9px] text-muted-foreground/60 mt-1 px-1">
              {!isMine(m.sender_type) && (m.sender_type === "operator" ? "Professor · " : "NINE · ")}{fmtTime(m.created_at)}
            </span>
          </div>
        ))}
        {zapList.length > 0 && zapList[zapList.length - 1].sender_type === "user" && (
          <p className="text-xs text-center text-muted-foreground">
            {Date.now() - Date.parse(zapList[zapList.length - 1].created_at) > 180000
              ? "A resposta está demorando. Você pode solicitar atendimento humano."
              : "Recebemos sua mensagem. Aguardando resposta."}
            {Date.now() - Date.parse(zapList[zapList.length - 1].created_at) > 180000 && (
              <button type="button" className="block mx-auto mt-2 underline"
                disabled={sendZap.isPending || (zapOutbox.data || []).some(m => m.body === "Quero falar com meu professor.")}
                onClick={() => void sendZap.mutateAsync("Quero falar com meu professor.").catch(() => toast.error("Não foi possível guardar a mensagem."))}>
                Solicitar professor
              </button>
            )}
          </p>
        )}
        {(zapOutbox.data || []).map((m) => (
          <div key={m.id} className="flex flex-col items-end gap-1">
            <div className="max-w-[85%] rounded-2xl p-3 text-xs bg-primary text-primary-foreground whitespace-pre-wrap">{m.body}</div>
            <span className="text-[10px] text-muted-foreground">
              {m.state === "failed" ? "Falha no envio" : navigator.onLine ? "Aguardando envio" : "Sem conexão · envio pendente"}
            </span>
            {m.state === "failed" && <button className="text-xs underline" onClick={() => void zapOutbox.retry(m)}>Reenviar</button>}
          </div>
        ))}
        {!navigator.onLine && <p role="status" className="text-xs text-center">Sem conexão. Suas mensagens ficam na fila deste dispositivo.</p>}
        <div ref={messagesEndRef} />
      </div>
      <div className="p-3 border-t border-white/10 bg-background">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTeam();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={teamInput}
            onChange={(e) => setTeamInput(e.target.value)}
            placeholder="Escreva para a equipe..."
            maxLength={4000}
            disabled={!userId || zapThread.error?.message === "profile_phone_required"}
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-muted-foreground focus:outline-hidden focus:border-primary/60 transition-colors disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!teamInput.trim() || sendZap.isPending || !userId || zapThread.error?.message === "profile_phone_required"}
            className="p-2.5 rounded-xl bg-primary text-primary-foreground font-bold hover:brightness-110 disabled:opacity-40 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </>
  );
}
