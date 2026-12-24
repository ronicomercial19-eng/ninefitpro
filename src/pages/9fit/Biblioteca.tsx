import { withTimeout } from '@/lib/withTimeout';
import { useEffect, useState } from "react";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { useAthleteId } from "@/hooks/useAthleteId";
import { BookOpen, Loader2, ExternalLink, Lock, Play, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";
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
    <div className="min-h-screen gradient-mission pb-28">
      <StudentSectionHeader kicker="9FIT // BIBLIOTECA" title="Biblioteca 9FIT" description={`Acervo nativo${loading ? " · carregando…" : error ? " · leitura falhou" : ` · ${items.length} conteúdos`}`} />

      <div className="px-4 mb-5 flex gap-2 overflow-x-auto scrollbar-hide">{sections.map((section) => <button key={section} type="button" onClick={() => setActiveSection(section)} className={`shrink-0 rounded-full border px-3 py-2 text-[10px] font-semibold uppercase tracking-wider ${activeSection === section ? "border-primary bg-primary text-primary-foreground" : "border-white/10 text-muted-foreground"}`}>{labels[section]}</button>)}</div>

      {athleteError && (
        <div className="px-4 mb-4">
          <div className="glass-mission rounded-xl p-4 text-center">
            <p className="text-xs">{athleteError}</p>
          </div>
        </div>
      )}

      {contentLocked && !paidAccess.isPending && (
        <div className="px-4 mb-4">
          <div className="glass-mission rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Você está vendo o acervo. O conteúdo abre com acesso ativo ao 9FIT PRO.</p>
            <a href="/9fit/planos" className="min-h-11 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground">Ver planos</a>
          </div>
        </div>
      )}

      <div className="px-4 grid grid-cols-2 gap-3">
        {loading && (
          <div className="col-span-2 flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        )}
        {!loading && error && (
          <div className="col-span-2 glass-mission rounded-xl p-6 flex flex-col items-center text-center">
            <BookOpen className="w-6 h-6 text-destructive mb-2" />
            <p className="text-sm font-semibold text-foreground">Não foi possível ler o acervo</p>
            <p className="mt-1 text-xs text-muted-foreground">A leitura do acervo falhou nesta tentativa. Tente de novo ou continue pelo HealthFlix e pelos protocolos.</p>
            <button onClick={() => setReloadKey((k) => k + 1)} className="mt-3 min-h-11 rounded-lg border border-primary/40 px-4 py-2 text-xs font-semibold text-primary">Tentar novamente{reloadKey > 0 ? ` (tentativa ${reloadKey + 1})` : ""}</button>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <a href="/9fit/healthflix" className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">Abrir HealthFlix</a>
              <a href="/9fit/protocols" className="rounded-lg border border-white/15 px-4 py-2 text-xs">Ver protocolos</a>
            </div>
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="col-span-2 glass-mission rounded-xl p-6 flex flex-col items-center text-center">
            <BookOpen className="w-6 h-6 text-primary mb-2" />
            <p className="text-xs text-muted-foreground">Sem conteúdos atribuídos ainda nesta seção.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <a href="/9fit/healthflix" className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">Abrir HealthFlix</a>
              <a href="/9fit/protocols" className="rounded-lg border border-white/15 px-4 py-2 text-xs">Ver protocolos</a>
            </div>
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
              className={`glass-mission rounded-xl overflow-hidden block ${locked ? "opacity-60" : ""}`}
            >
              <div className="aspect-video bg-white/[0.03] flex flex-col items-center justify-center gap-1">
                {thumb ? (
                  <img src={thumb} alt={title} className="w-full h-full object-cover" loading="lazy"
                    onError={() => setBrokenThumbs((prev) => new Set(prev).add(it.id))} />
                ) : (
                  <>
                    {locked ? <Lock className="w-6 h-6 text-muted-foreground" /> : url ? <Play className="w-6 h-6 text-primary" /> : <BookOpen className="w-6 h-6 text-muted-foreground" />}
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground">Sem miniatura</span>
                  </>
                )}
              </div>
              <div className="px-2 py-2">
                <p className="text-xs text-foreground break-words">{title}</p>
                <p className="text-[9px] text-muted-foreground mt-0.5 uppercase tracking-widest flex items-center gap-1">
                  {locked ? (paidAccess.isPending ? "Conferindo seu acesso…" : "Disponível com acesso ativo — ver planos") : it.assigned ? <><CheckCircle2 className="w-2.5 h-2.5 text-primary" /> Atribuído</> : url ? (it.category || it.type || "conteúdo") : "Link do treino indisponível · abrir acervo interno"} {!locked && it.external && <ExternalLink className="w-2.5 h-2.5" />}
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
