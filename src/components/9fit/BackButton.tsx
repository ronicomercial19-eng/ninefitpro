import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { goBackOrHome } from "@/lib/ninefitNavigation";

const HIDE_ON = ["/9fit/hub", "/9fit/os", "/9fit/train", "/9fit/protocolo", "/9fit/staff/fluxo", "/9fit/healthflix", "/9fit/primepass", "/9fit/prime", "/9fit/progresso", "/9fit/profile", "/9fit/login", "/9fit/onboarding", "/9fit/first-access", "/9fit/planejamento", "/9fit/postura-pro", "/9fit/events", "/9fit/academy"];

/**
 * Botão de voltar — aparece em todas as telas /9fit/* exceto Hub e fluxos isolados.
 * Posicionado abaixo da TopBar e da área segura do dispositivo.
 * O espaçador no fluxo (h-11) reserva a faixa do botão: ele nunca cobre o conteúdo da tela.
 */
export function BackButton() {
  const navigate = useNavigate();
  const location = useLocation();
  if (HIDE_ON.includes(location.pathname) || location.pathname.startsWith('/9fit/progresso/') || location.pathname.startsWith('/9fit/protocols') || location.pathname === '/9fit/ajuste-treino') return null;

  return (
    <>
      <div aria-hidden="true" className="h-11 shrink-0" />
      <button
        onClick={() => goBackOrHome(navigate)}
        aria-label="Voltar"
        className="fixed left-3 top-[calc(env(safe-area-inset-top,0px)+64px)] z-40 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/10 bg-background/80 px-3 py-1.5 text-xs font-data uppercase tracking-widest text-foreground/90 backdrop-blur hover:border-primary/60 hover:text-primary transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Voltar
      </button>
    </>
  );
}
