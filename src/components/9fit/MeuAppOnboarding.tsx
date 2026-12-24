import { meuAppVideoModules, meuAppVideosPublished, type MeuAppVideoResolved } from "@/config/meuAppVideos";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { browserLocalStorage, readScopedItem, writeScopedItem } from "@/lib/userScopedStorage";

/**
 * Onboarding guiado do app (Perfil > Onboardings > Conhecer o app).
 * Os vídeos vivem no catálogo configurável `@/config/meuAppVideos`
 * (variável de ambiente por módulo ou `videoUrl` colada lá) — esta tela
 * não guarda URL nenhuma. Sem URL publicada, o card mostra o roteiro e
 * o estado honesto "gravação pendente"; com URL, o vídeo toca aqui dentro
 * (arquivo mp4/webm/ogg ou embed youtube-nocookie).
 * O "visto" é salvo na conta (activation_events, chave tour_<id>) e espelhado no
 * localStorage; o professor enxerga o progresso em fn_student_onboardings.
 */
const MODULES: MeuAppVideoResolved[] = meuAppVideoModules(import.meta.env);
const PUBLISHED = meuAppVideosPublished(MODULES);

// Espelho local isolado por conta: a chave legada sem dono não é lida
// (dono desconhecido) nem apagada; a conta repovoa via activation_events.
const STORAGE_KEY = "9fit:meu-app-onboarding";
const eventKey = (id: string) => `tour_${id.replace(/-/g, "_")}`;
const isPublished = (m: MeuAppVideoResolved) => m.source.kind === "file" || m.source.kind === "youtube";

function readDone(ownerId: string | null | undefined): string[] {
  try {
    const raw = readScopedItem(browserLocalStorage(), STORAGE_KEY, ownerId);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function VideoPlayer({ module, onEnded }: { module: MeuAppVideoResolved; onEnded: () => void }) {
  if (module.source.kind === "file") {
    return (
      <video
        src={module.source.src}
        controls
        playsInline
        preload="metadata"
        onEnded={onEnded}
        aria-label={module.title}
        className="w-full rounded-xl bg-black aspect-video"
      />
    );
  }
  if (module.source.kind === "youtube") {
    return (
      <iframe
        src={module.source.embedUrl}
        title={module.title}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="w-full rounded-xl bg-black aspect-video border-0"
      />
    );
  }
  return null;
}

export function MeuAppOnboarding() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [done, setDone] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(MODULES[0].id);

  useEffect(() => {
    // Trocar de conta reseta para o espelho da conta atual antes de mesclar
    // o que a conta confirma — nada da conta anterior atravessa.
    setDone(readDone(user?.id));
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.from("activation_events" as any).select("event_key").eq("user_id", user.id).like("event_key", "tour_%");
        if (cancelled || !data) return;
        const keys = new Set((data as unknown as { event_key: string }[]).map((r) => r.event_key));
        const fromAccount = MODULES.filter((m) => keys.has(eventKey(m.id))).map((m) => m.id);
        setDone((prev) => Array.from(new Set([...prev, ...fromAccount])));
      } catch {
        /* sem conta: segue com o armazenamento local */
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const persist = async (id: string, nowDone: boolean) => {
    if (!user) return;
    try {
      if (nowDone) {
        await supabase.from("activation_events" as any).upsert({ user_id: user.id, event_key: eventKey(id), completed_at: new Date().toISOString() } as any, { onConflict: "user_id,event_key" });
      } else {
        await supabase.from("activation_events" as any).delete().eq("user_id", user.id).eq("event_key", eventKey(id));
      }
      void client.invalidateQueries({ queryKey: ["my-onboardings"] });
    } catch {
      /* o espelho local continua valendo; sincroniza na próxima marcação */
    }
  };

  const setDoneValue = (id: string, nowDone: boolean) => {
    setDone((prev) => {
      const next = prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id];
      // Sem conta identificada, nada pessoal é gravado (só memória).
      writeScopedItem(browserLocalStorage(), STORAGE_KEY, user?.id, JSON.stringify(next));
      return next;
    });
    void persist(id, nowDone);
  };

  const toggleDone = (id: string) => setDoneValue(id, !done.includes(id));

  const pct = Math.round((done.length / MODULES.length) * 100);

  return (
    <section className="px-4 space-y-4" aria-label="Onboarding guiado">
      <div className="glass-mission rounded-2xl p-4">
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-[9px] font-data tracking-[0.3em] text-primary/80">ONBOARDING GUIADO</p>
          <p className="text-[11px] font-mono text-muted-foreground tabular-nums">{done.length}/{MODULES.length} · {pct}%</p>
        </div>
        <div className="h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {PUBLISHED === 0
            ? `Os ${MODULES.length} roteiros estão prontos abaixo. Os vídeos ainda estão em gravação — nenhum foi publicado ainda.`
            : `${PUBLISHED} de ${MODULES.length} vídeos publicados · ${MODULES.length - PUBLISHED} em gravação. O que ainda não tem vídeo mostra o roteiro.`}
        </p>
      </div>

      <ul className="space-y-2">
        {MODULES.map((m, i) => {
          const complete = done.includes(m.id);
          const open = openId === m.id;
          const published = isPublished(m);
          return (
            <li key={m.id} className="glass-mission rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : m.id)}
                aria-expanded={open}
                className="w-full p-4 flex items-center gap-3 text-left"
              >
                <div className="w-10 h-10 shrink-0 rounded-lg bg-primary/15 grid place-items-center text-xs font-display text-primary">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-display uppercase text-foreground truncate">{m.title}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {m.duration} · {published ? "Vídeo publicado" : "Gravação pendente"}
                  </p>
                </div>
                {complete ? <CheckCircle2 className="w-5 h-5 text-primary shrink-0" /> : <Circle className="w-5 h-5 text-white/35 shrink-0" />}
              </button>

              {open && (
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-muted-foreground">{m.desc}</p>
                  {published ? (
                    <VideoPlayer module={m} onEnded={() => { if (!complete) setDoneValue(m.id, true); }} />
                  ) : (
                    <div className="w-full aspect-video rounded-xl bg-black/40 border border-primary/15 grid place-items-center px-4">
                      <div className="text-center">
                        <PlayCircle className="w-8 h-8 text-primary/60 mx-auto" />
                        <p className="mt-1 text-[10px] font-data tracking-[0.25em] text-muted-foreground">GRAVAÇÃO PENDENTE</p>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          {m.source.kind === "invalid"
                            ? "O link configurado ainda não foi liberado para reprodução. O roteiro abaixo já vale."
                            : "Este vídeo ainda não foi gravado. O roteiro abaixo já vale — o vídeo entra aqui quando for publicado."}
                        </p>
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-[9px] font-data tracking-[0.3em] text-primary/80">
                      {published ? "NESTE VÍDEO" : "ROTEIRO DESTE VÍDEO"}
                    </p>
                    <ol className="mt-2 space-y-1">
                      {m.script.map((step, stepIndex) => (
                        <li key={step} className="text-xs text-muted-foreground flex gap-2">
                          <span className="font-mono text-primary/70">{stepIndex + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-3 text-xs text-foreground">
                      <span className="font-display uppercase tracking-widest text-[10px] text-primary">Próximo passo · </span>
                      {m.nextStep}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleDone(m.id)}
                    className={`w-full min-h-11 rounded-xl text-[11px] font-display uppercase tracking-widest transition-all ${
                      complete ? "border border-primary/30 text-primary" : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {published
                      ? complete ? "Marcar como não visto" : "Marcar como visto"
                      : complete ? "Roteiro lido — desmarcar" : "Marcar roteiro como lido"}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
