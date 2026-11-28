import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { goBackOrHome } from "@/lib/ninefitNavigation";

const HIDE_ON = ["/9fit/hub", "/9fit/os", "/9fit/train", "/9fit/protocolo", "/9fit/staff/fluxo", "/9fit/healthflix", "/9fit/primepass", "/9fit/prime", "/9fit/progresso", "/9fit/profile", "/9fit/login", "/9fit/onboarding", "/9fit/first-access", "/9fit/planejamento", "/9fit/postura-pro", "/9fit/events", "/9fit/academy"];

/**
 * Botão de voltar — aparece em todas as telas /9fit/* exceto Hub e fluxos isolados.
 * Posicionado abaixo da TopBar (top-[68px]) e à esquerda.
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
        className="fixed left-3 top-[68px] z-40 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-background/70 backdrop-blur px-3 py-1.5 text-xs font-data uppercase tracking-widest text-foreground/90 hover:border-primary/60 hover:text-primary transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Voltar
      </button>
    </>
  );
}
