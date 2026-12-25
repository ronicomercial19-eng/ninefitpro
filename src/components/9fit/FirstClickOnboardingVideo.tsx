import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { browserLocalStorage, readScopedItem, writeScopedItem } from "@/lib/userScopedStorage";
import {
  ONBOARDING_VIDEOS,
  onboardingEventKey,
  onboardingVideoForRoute,
  type OnboardingVideoResolved,
} from "@/config/onboardingVideos";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Vídeo de primeiro clique: na primeira entrada em cada função, abre
 * o vídeo curto daquela função (catálogo em @/config/onboardingVideos).
 * Pulável; pular/fechar/terminar marca visto na conta
 * (activation_events, tour_<id>) + espelho local isolado por conta —
 * troca de aparelho não repete, troca de conta não herda.
 * Sem vídeo publicado na rota, nada aparece.
 */
const STORAGE_KEY = "9fit:onboarding-primeiro-clique";

function readLocalSeen(ownerId: string | null | undefined): Set<string> {
  try {
    const parsed = JSON.parse(readScopedItem(browserLocalStorage(), STORAGE_KEY, ownerId) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function FirstClickOnboardingVideo() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [video, setVideo] = useState<OnboardingVideoResolved | null>(null);
  const shownFor = useRef<string | null>(null);

  useEffect(() => {
    setVideo(null);
    if (!user || user.is_anonymous) return;
    if (!onboardingVideoForRoute(pathname, import.meta.env, readLocalSeen(user.id))) return;
    let cancelled = false;
    (async () => {
      const seen = readLocalSeen(user.id);
      // Conta é a verdade: mescla o que já foi visto em outro aparelho.
      try {
        const { data } = await supabase
          .from("activation_events" as any)
          .select("event_key")
          .eq("user_id", user.id)
          .like("event_key", "tour_%");
        if (data) {
          const keys = new Set((data as unknown as { event_key: string }[]).map((r) => r.event_key));
          for (const v of ONBOARDING_VIDEOS) if (keys.has(onboardingEventKey(v.id))) seen.add(v.id);
        }
      } catch {
        /* offline: vale o espelho local */
      }
      if (cancelled) return;
      const next = onboardingVideoForRoute(pathname, import.meta.env, seen);
      // Uma abertura por entrada na rota; fechar não reabre na mesma tela.
      const guard = `${user.id}:${pathname}:${next?.id ?? ""}`;
      if (next && shownFor.current !== guard) {
        shownFor.current = guard;
        setVideo(next);
      }
    })();
    return () => { cancelled = true; };
  }, [pathname, user?.id]);

  const markSeen = useCallback(
    (id: string) => {
      if (!user) return;
      const seen = readLocalSeen(user.id);
      seen.add(id);
      writeScopedItem(browserLocalStorage(), STORAGE_KEY, user.id, JSON.stringify([...seen]));
      void supabase
        .from("activation_events" as any)
        .upsert(
          { user_id: user.id, event_key: onboardingEventKey(id), completed_at: new Date().toISOString() } as any,
          { onConflict: "user_id,event_key" },
        )
        .then(() => undefined, () => undefined);
    },
    [user?.id],
  );

  const close = useCallback(() => {
    if (video) markSeen(video.id);
    setVideo(null);
  }, [video, markSeen]);

  if (!video) return null;
  const signature = video.signature === "rony-napoleao" ? "Rony Napoleão" : "Treinador Rony";

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-w-md" aria-label={`Primeira vez: ${video.title}`}>
        <DialogHeader>
          <p className="text-[9px] font-data tracking-[0.3em] text-primary/80">
            PRIMEIRA VEZ · {video.num}/30
          </p>
          <DialogTitle className="font-display uppercase">{video.title}</DialogTitle>
          <DialogDescription>Vídeo curto de guia. Segue. — {signature}</DialogDescription>
        </DialogHeader>
        {video.source.kind === "file" ? (
          <video
            src={video.source.src}
            controls
            autoPlay
            muted
            playsInline
            preload="metadata"
            onEnded={close}
            aria-label={video.title}
            className="w-full rounded-xl bg-black aspect-[4/5] max-h-[60dvh] object-contain"
          />
        ) : video.source.kind === "youtube" ? (
          <iframe
            src={video.source.embedUrl}
            title={video.title}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full rounded-xl bg-black aspect-[4/5] max-h-[60dvh] border-0"
          />
        ) : null}
        <button
          type="button"
          onClick={close}
          className="w-full min-h-11 rounded-full bg-primary text-primary-foreground text-[11px] font-display uppercase tracking-widest"
        >
          Pular e entrar
        </button>
      </DialogContent>
    </Dialog>
  );
}
