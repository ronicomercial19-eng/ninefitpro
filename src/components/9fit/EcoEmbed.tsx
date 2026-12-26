import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { Link } from 'react-router-dom';
import { EXTERNAL_IFRAME_ALLOW, EXTERNAL_IFRAME_SANDBOX, safeExternalAppUrl } from '@/lib/externalApps';

/**
 * Embed externo em tela cheia. Quem abre por estado dentro da própria tela
 * (ex.: Foods/Kitchen dentro da Dieta) passa `onClose`: o X limpa o estado e
 * fecha aqui mesmo. Navegar para a rota atual não fecha nada — a tela não
 * remonta e o embed fica preso. Sem `onClose` (rota própria), o X navega
 * para `backTo`.
 */
export function EcoEmbed({ title, url, backTo = "/9fit/profile", onClose }: { title: string; url: string; backTo?: string; onClose?: () => void }) {
  const navigate = useNavigate();
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = () => onClose ? onClose() : navigate(backTo);
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; closeButton.current?.focus(); return () => { if (previous?.isConnected) previous.focus(); }; }, []);
  const safeUrl = safeExternalAppUrl(url);
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!safeUrl || !waiting) return;
    const timer = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(timer);
  }, [waiting, attempt, safeUrl]);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }} className="fixed inset-0 bg-black z-[110] flex flex-col">
      <header className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/80 backdrop-blur">
        <span className="text-[11px] font-display tracking-[0.3em] uppercase text-primary">{title}</span>
        <button type="button" ref={closeButton} onClick={close} className="p-2 rounded-full hover:bg-white/10" aria-label="Fechar">
          <X className="w-5 h-5 text-foreground" />
        </button>
      </header>
      <p className="px-4 py-2 text-xs text-muted-foreground">Aplicativo externo: pode solicitar acesso próprio. Seus registros aqui não comprovam sincronização com o 9FIT. {safeUrl && <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">Abrir em nova aba</a>}</p>
      {safeUrl && <div className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
        <span role="status">{waiting ? slow ? "A página está demorando. Tente novamente ou abra em outra aba." : "Carregando…" : title}</span>
        <button type="button" className="min-h-10 text-primary underline" onClick={() => {
          setWaiting(true); setSlow(false); setAttempt(value => value + 1);
        }}>Recarregar</button>
      </div>}
      {!safeUrl ? <div role="alert" className="p-6"><p>Este destino não está autorizado ou configurado.</p><Link className="text-primary" to="/9fit/mensagens">Falar com a equipe</Link></div> : <iframe
        key={safeUrl + ":" + attempt}
        onLoad={() => setWaiting(false)}
        onError={() => setSlow(true)}
        src={safeUrl}
        title={title}
        className="min-h-0 flex-1 w-full bg-black"
        sandbox={EXTERNAL_IFRAME_SANDBOX}
        allow={EXTERNAL_IFRAME_ALLOW}
      />}
    </div>, document.body
  );
}
