import { withTimeout } from '@/lib/withTimeout';
import { useEffect, useState } from "react";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { useAthleteId } from "@/hooks/useAthleteId";
import { BookOpen, Loader2, ExternalLink, Lock, Play, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { normalizeLibraryItems, type LibraryCard } from "@/lib/libraryCatalog";
import { usePaidAccess } from "@/hooks/usePaidAccess";

type LibItem = LibraryCard & { locked?: boolean; assigned?: boolean };

const sections = ["videos", "infoproducts", "apps", "nineMethods", "challenges", "assessments", "certifications"] as const;
const labels: Record<string, string> = { videos: "Vídeos", infoproducts: "Infoprodutos", apps: "Apps", nineMethods: "Métodos", challenges: "Desafios", assessments: "Avaliações", certifications: "Certificações" };

export default function NineFitBiblioteca() {
  const { error: athleteError } = useAthleteId();
  const paidAccess = usePaidAccess();
  // Catálogo visível para todos; conteúdo só abre com acesso pago confirmado.
  const contentLocked = !paidAccess.allowed;
  const [items, setItems] = useState<LibItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeSection, setActiveSection] = useState<(typeof sections)[number]>("videos");
  const [, setTier] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError(false);
      try {
        const aliases: Record<string, string[]> = {
          videos: ["videos", "video", "streaming", "aula"],
          infoproducts: ["infoproducts", "infoproduto", "ebook", "ebooks", "pdf"],
          apps: ["apps", "app"],
          nineMethods: ["nineMethods", "metodos", "protocolo", "protocolos"],
          challenges: ["challenges", "desafios"],
          assessments: ["assessments", "avaliacoes"],
          certifications: ["certifications", "certificacoes"],
        };
        // Fonte única (libraryCatalog): lê o acervo inteiro da seção
        // (Core mostra 127; limit fixo cortava) e deduplica aliases.
        const rows: any[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error: readError } = await withTimeout(
            supabase.from("library_items" as any)
              .select("id,external_id,slug,name,category,type,thumbnail_url,player_url,payload,updated_at")
              .in("type", aliases[activeSection]).order("name").order("id")
              .range(offset, offset + 499),
          );
          if (readError) throw readError;
          rows.push(...((data as any[]) ?? []));
          if (((data as any[]) ?? []).length < 500) break;
        }
        let items: LibItem[] = normalizeLibraryItems(rows);
        if (activeSection === "nineMethods") {
          const { data: protos } = await supabase.from("biohacker_protocols" as any)
            .select("id,name,category").eq("status", "active").limit(50);
          items = normalizeLibraryItems([
            ...rows,
            ...(((protos as any[]) ?? []).map((pr) => ({
              id: pr.id, name: pr.name, category: pr.category, type: "nineMethods",
              player_url: `/9fit/protocols/${pr.category}/${pr.id}`,
            }))),
          ]);
        }
        if (!active) return;
        setTier(null); setItems(items);
      } catch {
        if (!active) return;
        setError(true);
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [reloadKey, activeSection]);

  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <header className="px-5 pt-8 pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">NINE / BIBLIOTECA</p>
        <div className="mt-3 flex items-end gap-4">
          <span className="[font-family:Georgia,'Times_New_Roman',serif] text-7xl leading-none text-foreground">{loading ? "—" : items.length}</span>
          <p className="pb-1 text-sm text-foreground/60">{error ? "Leitura falhou." : loading ? "Lendo o acervo." : `conteúdos em ${labels[activeSection]}.`}</p>
        </div>
      </header>

      <div className="px-5 mb-8 flex gap-2 overflow-x-auto scrollbar-hide">{sections.map((section) => <button key={section} type="button" onClick={() => setActiveSection(section)} className={`shrink-0 rounded-full border px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] ${activeSection === section ? "border-foreground bg-foreground text-black" : "border-white/10 text-foreground/60"}`}>{labels[section]}</button>)}</div>

      {athleteError && (
        <div className="px-5 mb-4">
          <div className="rounded-2xl border border-[hsl(var(--champagne))]/25 p-4 text-center">
            <p className="text-xs">{athleteError}</p>
          </div>
        </div>
      )}

      <div className="px-5 grid grid-cols-2 gap-4">
        {loading && (
          <div className="col-span-2 flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-foreground/60" />
          </div>
        )}
        {!loading && error && (
          <div className="col-span-2 rounded-2xl border border-[hsl(var(--champagne))]/25 p-6 flex flex-col items-center text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">NINE / BIBLIOTECA</p>
            <p className="mt-3 text-sm font-semibold">Acervo não lido.</p>
            <button onClick={() => setReloadKey((k) => k + 1)} className="mt-5 min-h-12 w-full rounded-full bg-primary px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-black">Tentar de novo{reloadKey > 0 ? ` (${reloadKey + 1})` : ""}</button>
            <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs text-foreground/60">
              <a href="/9fit/healthflix" className="underline underline-offset-4">HealthFlix</a>
              <a href="/9fit/protocols" className="underline underline-offset-4">Protocolos</a>
            </div>
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="col-span-2 rounded-2xl border border-[hsl(var(--champagne))]/25 p-6 flex flex-col items-center text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">NINE / BIBLIOTECA</p>
            <p className="mt-3 text-sm font-semibold">Nada nesta seção ainda.</p>
            <a href="/9fit/healthflix" className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-black">Abrir HealthFlix</a>
            <a href="/9fit/protocols" className="mt-4 text-xs text-foreground/60 underline underline-offset-4">Protocolos</a>
          </div>
        )}
        {!loading && !error && items.map((it, i) => {
          const title = it.title;
          const thumb = it.thumbnail && !brokenThumbs.has(it.id) ? it.thumbnail : null;
          const url = it.playerUrl;
          const locked = contentLocked || Boolean(it.locked);
          return (
            <motion.a
              key={it.id}
              href={locked ? "/9fit/planos" : url || (activeSection === "videos" ? "/9fit/healthflix" : "/9fit/protocols")}
              target={!locked && it.external ? "_blank" : undefined}
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.02, 0.4) }}
              className={`block overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02] ${locked ? "opacity-60" : ""}`}
            >
              <div className="aspect-video bg-white/[0.03] flex flex-col items-center justify-center gap-1">
                {thumb ? (
                  <img src={thumb} alt={title} className="w-full h-full object-cover" loading="lazy"
                    onError={() => setBrokenThumbs((prev) => new Set(prev).add(it.id))} />
                ) : (
                  <>
                    {locked ? <Lock className="w-6 h-6 text-foreground/50" /> : url ? <Play className="w-6 h-6 text-[hsl(var(--champagne))]" /> : <BookOpen className="w-6 h-6 text-foreground/50" />}
                    <span className="[font-family:Georgia,'Times_New_Roman',serif] text-2xl leading-none text-[hsl(var(--champagne))]">{String(i + 1).padStart(2, "0")}</span>
                  </>
                )}
              </div>
              <div className="border-t border-[hsl(var(--champagne))]/20 px-3 py-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-primary">NINE / {labels[activeSection]}</p>
                <p className="mt-1.5 text-xs font-semibold break-words">{title}</p>
                <p className="mt-1 flex items-center gap-1 text-[9px] uppercase tracking-[0.2em] text-foreground/50">
                  {locked ? "Com plano ativo" : it.assigned ? <><CheckCircle2 className="w-2.5 h-2.5 text-[hsl(var(--champagne))]" /> Atribuído</> : url ? (it.category || it.type || "conteúdo") : "Abrir acervo"} {!locked && it.external && <ExternalLink className="w-2.5 h-2.5" />}
                </p>
              </div>
            </motion.a>
          );
        })}
      </div>

      <BottomNavigation />
    </div>
  );
}
