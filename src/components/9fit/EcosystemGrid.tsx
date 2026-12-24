import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ChevronRight,
  Image as ImageIcon,
  RefreshCw,
  Users,
  Dumbbell,
  Crown,
  Library,
  Brain,
  TrendingUp,
  Apple,
  ShoppingBag,
  Film,
  CheckSquare,
  MessageSquare,
  Calendar,
  LayoutGrid,
  UserCheck,
  Waypoints,
  Trophy,
  Layers,
  ClipboardCheck,
  LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { MODULE_IMAGES } from "@/assets/modules";
import { useTiltCard } from "@/hooks/useTiltCard";
import { ModuleHologram } from "./ModuleHologram";
import { EcosystemOverlay } from "./EcosystemOverlay";
import { moduleRoute, SMART_TREINO_ROUTE, STAFF_FLOW_ROUTE } from "@/lib/moduleRoute";
import { safeExternalAppUrl } from "@/lib/externalApps";
import {
  cardStatusCopy,
  catalogAfterRead,
  configuredCountLabel,
  hologramStatusCopy,
  mergeCatalogModules,
  moduleActionCopy,
  type ConfirmedCatalog,
  type ModuleLink,
} from "./ecosystemCatalogRead";

interface PhysioModule {
  id: string;
  key: string;
  name: string;
  description: string;
  hero_image: string | null;
  cta_label: string;
  cta_route: string | null;
  category: string;
  display_order: number;
  connector_key: string | null;
  iframe_url?: string | null;
}

interface Props {
  category?: string;
  variant?: "grid" | "rail" | "dense" | "hologram";
  showHeader?: boolean;
  showAll?: boolean;
  onModuleSelect?: (m: PhysioModule) => void;
}

// Canonical icon & color mapping for 9FIT modules matching the print
const MODULE_META: Record<
  string,
  { icon: LucideIcon; category: string; color: string; defaultRoute: string }
> = {
  staff: {
    icon: UserCheck,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/staff",
  },
  smarttreino: {
    icon: Dumbbell,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: SMART_TREINO_ROUTE,
  },
  prime_pass: {
    icon: Crown,
    category: "PREMIUM",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/planos",
  },
  primepass: {
    icon: Crown,
    category: "PREMIUM",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/planos",
  },
  biblioteca: {
    icon: Library,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/biblioteca",
  },
  ron: {
    icon: Brain,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/ron",
  },
  progress: {
    icon: TrendingUp,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/progresso",
  },
  progresso: {
    icon: TrendingUp,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/progresso",
  },
  foods: {
    icon: Apple,
    category: "NUTRIÇÃO",
    color: "hsl(var(--neon-green))",
    defaultRoute: "/9fit/foods",
  },
  store: {
    icon: ShoppingBag,
    category: "COMMERCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/native-system?app=store",
  },
  healthflix: {
    icon: Film,
    category: "STREAMING",
    color: "hsl(var(--destructive))",
    defaultRoute: "/9fit/healthflix",
  },
  habitflow: {
    icon: CheckSquare,
    category: "HÁBITOS",
    color: "hsl(var(--neural))",
    defaultRoute: "/9fit/habitflow",
  },
  zap: {
    icon: MessageSquare,
    category: "MENSAGENS",
    color: "hsl(var(--neon-green))",
    defaultRoute: "/9fit/mensagens",
  },
  community: {
    icon: Users,
    category: "COMUNIDADE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/community/entrada",
  },
  nexus: {
    icon: Waypoints,
    category: "SINCRONIZAÇÃO",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/nexus",
  },
  events: {
    icon: Calendar,
    category: "EVENTOS",
    color: "hsl(var(--nine-pro-purple))",
    defaultRoute: "/9fit/events",
  },
  social: {
    icon: Trophy,
    category: "COMUNIDADE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/social",
  },
  collections: {
    icon: Layers,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/collections",
  },
  pos_treino: {
    icon: ClipboardCheck,
    category: "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/pos-treino",
  },
};

// Default canonical fallback list matching print order
const CANONICAL_MODULES: PhysioModule[] = [
  {
    id: "mod-staff",
    key: "staff",
    name: "Staff",
    description: "Conectar com profissionais e agendar",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/staff",
    category: "PERFORMANCE",
    display_order: 10,
    connector_key: "staff",
  },
  {
    id: "mod-smarttreino",
    key: "smarttreino",
    name: "SmartTreino",
    description: "Treinos adaptativos e prescrições sob medida",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: SMART_TREINO_ROUTE,
    category: "PERFORMANCE",
    display_order: 20,
    connector_key: null,
  },
  {
    id: "mod-primepass",
    key: "prime_pass",
    name: "Assinatura do app",
    description: "Seu acesso ao 9FIT PRO: plano, preço e estado da assinatura",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/planos",
    category: "PREMIUM",
    display_order: 30,
    connector_key: null,
  },
  {
    id: "mod-biblioteca",
    key: "biblioteca",
    name: "Biblioteca",
    description: "Conteúdo do professor e acervo técnico",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/biblioteca",
    category: "PERFORMANCE",
    display_order: 40,
    connector_key: null,
  },
  {
    id: "mod-ron",
    key: "ron",
    name: "RON",
    description: "Assistente com memória e inteligência adaptativa",
    hero_image: null,
    cta_label: "Conversar",
    cta_route: "/9fit/ron",
    category: "PERFORMANCE",
    display_order: 50,
    connector_key: "ron",
  },
  {
    id: "mod-progress",
    key: "progress",
    name: "Minha evolução",
    description: "Avaliações e histórico de resultados",
    hero_image: null,
    cta_label: "Ver progresso",
    cta_route: "/9fit/progresso",
    category: "PERFORMANCE",
    display_order: 60,
    connector_key: "progress",
  },
  {
    id: "mod-foods",
    key: "foods",
    name: "Foods",
    description: "Dieta nativa sincronizada; 9Foods externo explicado dentro",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/foods",
    category: "NUTRIÇÃO",
    display_order: 70,
    connector_key: "foods_9",
  },
  {
    id: "mod-store",
    key: "store",
    name: "Store",
    description: "Loja oficial externa e planos do app com preço confirmado",
    hero_image: null,
    cta_label: "Visitar",
    cta_route: "/9fit/native-system?app=store",
    category: "COMMERCE",
    display_order: 80,
    connector_key: "store_9fit",
  },
  {
    id: "mod-healthflix",
    key: "healthflix",
    name: "HealthFlix",
    description: "Conteúdo de treino e educação em vídeo",
    hero_image: null,
    cta_label: "Assistir",
    cta_route: "/9fit/healthflix",
    category: "STREAMING",
    display_order: 90,
    connector_key: "healthflix",
  },
  {
    id: "mod-habitflow",
    key: "habitflow",
    name: "HabitFlow",
    description: "Construção de hábitos sustentáveis",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/habitflow",
    category: "HÁBITOS",
    display_order: 100,
    connector_key: "habitflow",
  },
  {
    id: "mod-zap",
    key: "zap",
    name: "9Zap",
    description: "Conversa com seu profissional e histórico das mensagens",
    hero_image: null,
    cta_label: "Acessar",
    cta_route: "/9fit/mensagens",
    category: "MENSAGENS",
    display_order: 110,
    connector_key: "zap_9",
  },
  {
    id: "mod-events",
    key: "events",
    name: "Eventos",
    description: "Agenda de eventos e encontros da Nine",
    hero_image: null,
    cta_label: "Ver eventos",
    cta_route: "/9fit/events",
    category: "EVENTOS",
    display_order: 120,
    connector_key: "events",
  },
  {
    id: "mod-community",
    key: "community",
    name: "Comunidade",
    description: "Publicações e conversa com outros alunos",
    hero_image: null,
    cta_label: "Abrir",
    cta_route: "/9fit/community/entrada",
    category: "EVENTOS",
    display_order: 130,
    connector_key: null,
  },
  {
    id: "mod-nexus",
    key: "nexus",
    name: "Nexus",
    description: "Seu Sync único e avisos neste aparelho",
    hero_image: null,
    cta_label: "Abrir",
    cta_route: "/9fit/nexus",
    category: "PERFORMANCE",
    display_order: 140,
    connector_key: null,
  },
  {
    id: "mod-social",
    key: "social",
    name: "Ranking",
    description: "Posição dos alunos por XP e nível dentro do app",
    hero_image: null,
    cta_label: "Ver ranking",
    cta_route: "/9fit/social",
    category: "COMUNIDADE",
    display_order: 150,
    connector_key: null,
  },
  {
    id: "mod-collections",
    key: "collections",
    name: "Coleções",
    description: "Coleções e programas disponíveis no app",
    hero_image: null,
    cta_label: "Ver coleções",
    cta_route: "/9fit/collections",
    category: "PERFORMANCE",
    display_order: 160,
    connector_key: null,
  },
  {
    id: "mod-pos-treino",
    key: "pos_treino",
    name: "Pós-treino",
    description: "Registro de como foi o treino: execução e esforço percebido",
    hero_image: null,
    cta_label: "Registrar",
    cta_route: "/9fit/pos-treino",
    category: "PERFORMANCE",
    display_order: 170,
    connector_key: null,
  },
];

/**
 * Ecosystem Grid — Native redesign (no mocks).
 * - Reads physio_modules + api_connectors (real status)
 * - Quiet Luxury: night surface, amber performance accent and teal recovery cues
 * - Online pulse, Syne display, DM Mono labels
 *
 * variant "dense" (21/09, feedback Rony: "grid expandido pesado/cansativo"):
 * usado na tela "Todos os módulos" — troca os ~14 cards de imagem 4:3 com
 * glow por linhas compactas (miniatura pequena + nome + status), já que
 * card grande com hero_image faz sentido pra 2 destaques, não pra uma lista
 * inteira. Reserva a intensidade visual pros 2 cards de teaser na Home/Hub.
 */
export function EcosystemGrid({ category, variant = "grid", showHeader = true, showAll = false, onModuleSelect }: Props) {
  const [showOverlay, setShowOverlay] = useState(false);
  const [previewModuleKey, setPreviewModuleKey] = useState<string | null>(null);
  const [items, setItems] = useState<PhysioModule[]>([]);
  const [statusByKey, setStatusByKey] = useState<Record<string, ModuleLink>>({});
  const [iframeByKey, setIframeByKey] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [catalogUnread, setCatalogUnread] = useState(false);
  const [staleNotice, setStaleNotice] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const confirmedRef = useRef<ConfirmedCatalog<PhysioModule> | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const scope = category ?? "all";
    const previous = confirmedRef.current?.scope === scope ? confirmedRef.current : null;
    if (!previous) {
      confirmedRef.current = null;
      setLoading(true);
      setItems([]);
      setStatusByKey({});
      setIframeByKey({});
      setCatalogUnread(false);
      setStaleNotice(null);
    }

    async function loadModules() {
      try {
        let q = supabase
          .from("physio_modules")
          .select("*")
          .eq("status", "active")
          .order("display_order");

        if (category) q = q.eq("category", category);
        const { data, error } = await q;

        if (cancelled) return;
        if (error) throw error;

        // Merge fetched data with CANONICAL_MODULES to guarantee full coverage
        const dbItems = (data ?? []).filter(
          (m) => !["train", "smartperiodizer", "ajuste", "ajuste-treino"].includes(String(m.key).toLowerCase())
        );

        // Sem duplicado e sem cópia antiga do banco por cima do estado
        // honesto canônico (itens 4.7/3.8); módulo novo do banco aparece.
        let list = mergeCatalogModules(CANONICAL_MODULES, dbItems as PhysioModule[]);
        if (category) {
          list = list.filter((m) => m.category.toLowerCase() === category.toLowerCase());
        }

        const keys = list.map((m) => m.connector_key).filter(Boolean);
        const { data: conns, error: connectorError } = keys.length
          ? await supabase.from("api_connectors").select("key, status, iframe_url").in("key", keys)
          : { data: [], error: null };

        if (connectorError) throw connectorError;
        const connectorByKey = new Map((conns || []).map((c) => [c.key, c]));
        const map: Record<string, ModuleLink> = {};
        const iframeMap: Record<string, string | null> = {};

        list.forEach((m) => {
          const fallback = MODULE_META[m.key]?.defaultRoute;
          const target = m.cta_route || fallback;
          const isInternal = target?.startsWith("/");
          // Fio único: a URL do banco só vira destino se passar na
          // allowlist (https + host conhecido/configurado). Conector
          // inativo não libera destino externo; sem URL aprovada o
          // módulo fica "not_configured" e a tela diz isso, sem fingir.
          const connector = m.connector_key ? connectorByKey.get(m.connector_key) : undefined;
          const candidates = m.connector_key
            ? connector?.status === "active"
              ? [connector.iframe_url, m.iframe_url, !isInternal ? target : null]
              : []
            : [m.iframe_url, !isInternal ? target : null];
          const externalUrl =
            candidates.map((candidate) => safeExternalAppUrl(candidate)).find(Boolean) ?? null;
          iframeMap[m.key] = externalUrl;
          map[m.key] = isInternal ? "native" : externalUrl ? "configured" : "not_configured";
        });

        if (cancelled) return;
        const next = catalogAfterRead(previous, scope, false, list, map, iframeMap);
        confirmedRef.current = next.confirmed;
        setItems(next.items);
        setStatusByKey(next.statusByKey);
        setIframeByKey(next.iframeByKey);
        setCatalogUnread(false);
        setStaleNotice(null);
        setLoading(false);
      } catch (err) {
        console.error("[EcosystemGrid] Load error:", err);
        if (cancelled) return;
        const known = category
          ? CANONICAL_MODULES.filter((m) => m.category.toLowerCase() === category.toLowerCase())
          : CANONICAL_MODULES;
        const next = catalogAfterRead(previous, scope, true, known, {}, {});
        confirmedRef.current = next.confirmed;
        if (!next.stale) {
          setItems(next.items);
          setStatusByKey({});
          setIframeByKey({});
        }
        setCatalogUnread(next.unread);
        setStaleNotice(
          next.stale
            ? "Não foi possível atualizar. A última leitura confirmada continua na tela."
            : null,
        );
        setLoading(false);
      }
    }

    void loadModules();
    return () => {
      cancelled = true;
    };
  }, [category, reloadToken]);

  const activeCount = Object.values(statusByKey).filter((s) => s === "native" || s === "configured").length;
  const visibleItems = showAll ? items : items;
  const gridClass =
    variant === "rail"
      ? "flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1"
      : variant === "dense"
      ? "space-y-2.5"
      : "grid grid-cols-1 sm:grid-cols-2 gap-3";

  const fallbackRoutes: Record<string, string> = {
    staff: "/9fit/staff",
    smarttreino: SMART_TREINO_ROUTE,
    prime_pass: "/9fit/primepass",
    primepass: "/9fit/primepass",
    community: "/9fit/community/entrada",
    nexus: "/9fit/nexus",
    biblioteca: "/9fit/biblioteca",
    ron: "/9fit/ron",
    progress: "/9fit/progresso",
    progresso: "/9fit/progresso",
    store: "/9fit/native-system?app=store",
    zap: "/9fit/mensagens",
    events: "/9fit/events",
    planejamento: "/9fit/planejamento",
    ajuste_treino: "/9fit/ajuste-treino",
    foods: "/9fit/foods",
    healthflix: "/9fit/healthflix",
    habitflow: "/9fit/habitflow",
    social: "/9fit/social",
    collections: "/9fit/collections",
    pos_treino: "/9fit/pos-treino",
  };

  if (loading && items.length === 0 && variant === "hologram")
    return (
      <div role="status" className="module-hologram grid min-h-[38rem] place-items-center text-sm text-muted-foreground">
        Carregando módulos…
      </div>
    );

  if (loading && items.length === 0)
    return (
      <section className="space-y-4" aria-busy="true">
        <div className="h-5 w-40 bg-muted/40 animate-pulse rounded-md" />
        <div className={variant === "dense" ? "space-y-2.5" : "grid grid-cols-1 sm:grid-cols-2 gap-3"}>
          {[1, 2, 3, 4].map((key) => (
            <div
              key={key}
              className={
                variant === "dense"
                  ? "h-20 bg-card/40 border border-white/[0.06] animate-pulse rounded-2xl"
                  : "h-48 bg-card/40 border border-white/[0.06] animate-pulse rounded-2xl"
              }
            />
          ))}
        </div>
      </section>
    );

  if (!items.length)
    return (
      <section className="border border-white/10 bg-card/40 p-5 rounded-2xl text-sm text-muted-foreground flex items-center justify-between gap-3">
        <span>
          {catalogUnread
            ? "Não foi possível confirmar os módulos desta categoria. Isso não significa que eles estão desligados."
            : "Nenhum módulo disponível nesta categoria."}
        </span>
        {catalogUnread && (
          <button
            type="button"
            onClick={() => setReloadToken((value) => value + 1)}
            className="inline-flex items-center gap-1.5 text-primary font-semibold shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Tentar novamente
          </button>
        )}
      </section>
    );

  const destination = (m: PhysioModule) =>
    moduleRoute(m) || fallbackRoutes[m.key] || (m.cta_route?.startsWith("/") ? m.cta_route : null);

  const openModule = (m: PhysioModule) => {
    if (onModuleSelect) {
      onModuleSelect(m);
      return;
    }
    const route = destination(m);
    if (route) {
      navigate(route);
      return;
    }
    setPreviewModuleKey(m.key);
    setShowOverlay(true);
  };

  if (variant === "hologram") return <>
    <CatalogNotice unread={catalogUnread} staleNotice={staleNotice} onRetry={() => setReloadToken((value) => value + 1)} />
    <ModuleHologram modules={visibleItems.map(m => {
      const meta = MODULE_META[m.key];
      const status = statusByKey[m.key];
      return { id: m.id, name: m.key === "smarttreino" ? "SmartTreino" : m.key === "progress" ? "Minha evolução" : m.key === "events" ? "Eventos" : m.name,
        description: m.description, category: meta?.category || m.category,
        icon: meta?.icon || LayoutGrid,
        color: ({ staff: "hsl(var(--rhythm-water))", smarttreino: "hsl(var(--primary))", ron: "hsl(var(--rhythm-water))", progress: "hsl(var(--neon-cyan))", progresso: "hsl(var(--neon-cyan))", biblioteca: "hsl(var(--primary))" } as Record<string,string>)[m.key] || meta?.color || "hsl(var(--neon-cyan))",
        available: Boolean(destination(m)) || status === "native" || status === "configured",
        status: hologramStatusCopy(m.key, status, catalogUnread),
        onOpen: () => openModule(m) };
    })} />
    <EcosystemOverlay open={showOverlay} initialModuleKey={previewModuleKey} iframeUrlByKey={iframeByKey} onClose={() => setShowOverlay(false)} />
  </>;

  const teaserItems = showHeader && !showAll ? items.slice(0, 2) : [];
  const listItems = !showHeader || showAll ? visibleItems : [];

  const renderCard = (m: PhysioModule, index: number, cardVariant: "grid" | "dense") => {
    const route = destination(m);
    const status = statusByKey[m.key];
    const online = status === "native" || status === "configured";
    const label = cardStatusCopy(m.key, status, catalogUnread);
    return (
      <EcosystemModuleCard
        key={m.id}
        m={{ ...m, name: m.key === "smarttreino" ? "SmartTreino" : m.key === "progress" ? "Minha evolução" : m.key === "events" ? "Eventos" : m.name }}
        src={m.hero_image || MODULE_IMAGES[m.key] || null}
        online={online}
        label={label}
        canOpen={Boolean(route) || online}
        blockedLabel={catalogUnread ? "Leitura não confirmada" : "Indisponível"}
        fallbackImage={MODULE_IMAGES[m.key]}
        accessibilityLabel={moduleActionCopy(m.key)}
        variant={cardVariant}
        index={index}
        onOpen={() => openModule(m)}
      />
    );
  };

  return (
    <section className="space-y-4">
      <CatalogNotice unread={catalogUnread} staleNotice={staleNotice} onRetry={() => setReloadToken((value) => value + 1)} />
      {showHeader && (
        <header className="p-5 bg-gradient-to-r from-primary/20 to-black rounded-3xl border border-primary/20">
          <h2 className="text-xl font-black uppercase tracking-tight text-white">
            Explorar ecossistema
          </h2>
          <p className="font-mono text-[11px] text-primary mt-2">
            {configuredCountLabel(activeCount, items.length, catalogUnread)}
          </p>
          {items.length > teaserItems.length && (
            <button
              onClick={() => navigate("/9fit/modules")}
              aria-label="Abrir tela com todos os módulos"
              className="mt-4 flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-full font-bold text-xs uppercase tracking-widest"
            >
              Ver módulos
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </header>
      )}

      {teaserItems.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {teaserItems.map((m, index) => renderCard(m, index, "grid"))}
        </div>
      )}

      <EcosystemOverlay open={showOverlay} initialModuleKey={previewModuleKey} iframeUrlByKey={iframeByKey} onClose={() => setShowOverlay(false)} />

      {listItems.length > 0 && (
        <div className={gridClass}>
          {listItems.map((m, index) => renderCard(m, index, variant === "rail" ? "grid" : variant))}
        </div>
      )}
    </section>
  );
}

function CatalogNotice({
  unread,
  staleNotice,
  onRetry,
}: {
  unread: boolean;
  staleNotice: string | null;
  onRetry: () => void;
}) {
  if (!unread && !staleNotice) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-muted-foreground" role="status">
      <span>
        {staleNotice ?? "Não foi possível confirmar o catálogo. Os módulos abaixo não estão desligados."}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 shrink-0 font-semibold text-primary cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Tentar novamente
      </button>
    </div>
  );
}

interface CardItemProps {
  m: PhysioModule;
  src: string | undefined | null;
  online: boolean;
  label: string;
  canOpen: boolean;
  blockedLabel: string;
  fallbackImage: string | undefined;
  accessibilityLabel: string;
  variant: "grid" | "rail" | "dense";
  index?: number;
  onOpen: () => void;
}

function EcosystemModuleCard({
  m,
  src,
  online,
  label,
  canOpen,
  blockedLabel,
  fallbackImage,
  accessibilityLabel,
  variant,
  index = 0,
  onOpen,
}: CardItemProps) {
  const meta = MODULE_META[m.key] || {
    icon: LayoutGrid,
    category: m.category || "PERFORMANCE",
    color: "hsl(var(--primary))",
    defaultRoute: "/9fit/hub",
  };
  const IconComponent = meta.icon;
  const isFeatured = index === 1 || m.key === "smarttreino"; // SmartTreino has top ember highlight as in IMG_0114.png

  const haloColor = online ? "rgba(239, 122, 69, 0.25)" : "rgba(239, 122, 69, 0.15)";
  const tiltRef = useTiltCard<HTMLButtonElement>({
    maxTilt: variant === "dense" ? 3.5 : 5,
    scale: variant === "dense" ? 1.012 : 1.02,
    haloColor,
    haloSize: variant === "dense" ? "260px" : "320px",
    disabled: !canOpen,
  });

  if (variant === "dense") {
    return (
      <button
        ref={tiltRef}
        type="button"
        disabled={!canOpen}
        onClick={onOpen}
        aria-label={`${m.name}: ${label}. ${accessibilityLabel}`}
        className="group w-full hub-card-interactive rounded-2xl border border-white/[0.08] bg-gradient-to-b from-card to-background p-3 sm:p-3.5 flex items-center justify-between gap-3 text-left shadow-lg shadow-black/50 hover:border-primary/50 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden"
      >
        {/* Top warm radial halo (semelhante ao print IMG_0114 no card SmartTreino e no hover) */}
        <div
          className={`absolute inset-x-0 top-0 h-full pointer-events-none transition-opacity duration-300 bg-[radial-gradient(ellipse_at_top,rgba(239,122,69,0.18),transparent_70%)] ${
            isFeatured ? "opacity-80" : "opacity-0 group-hover:opacity-100"
          }`}
        />

        {/* Lado Esquerdo: Squircle com Ícone/Imagem + Textos */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1 relative z-10">
          {/* Squircle tátil 9FIT */}
          <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-card to-background border border-primary/30 flex items-center justify-center shrink-0 relative overflow-hidden group-hover:border-primary/60 transition-colors shadow-inner">
            {src ? (
              <img
                src={src}
                alt=""
                loading="lazy"
                onError={(event) => {
                  if (fallbackImage && event.currentTarget.src !== fallbackImage) {
                    event.currentTarget.src = fallbackImage;
                  } else {
                    event.currentTarget.style.display = "none";
                  }
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
              />
            ) : null}

            {/* Ícone de vetor dinâmico vibrante (fallback visual ou protagonista) */}
            <div
              className={`w-full h-full flex items-center justify-center ${
                src ? "absolute inset-0 bg-black/45 backdrop-blur-[1px]" : ""
              }`}
            >
              <IconComponent
                className="w-6 h-6 transition-transform duration-300 group-hover:scale-110"
                style={{ color: meta.color }}
              />
            </div>
          </div>

          {/* Nome e Categoria em tipografia oficial do print */}
          <div className="min-w-0 flex-1">
            <p className="font-display font-black text-sm sm:text-base text-white group-hover:text-primary transition-colors tracking-tight break-words">
              {m.name}
            </p>
            <p className="text-[11px] leading-snug text-white/60 mt-0.5">{label}</p>
            <span className="block text-xs font-semibold text-primary mt-1">{canOpen ? accessibilityLabel : blockedLabel}</span>
          </div>
        </div>

        {/* Lado Direito: Chevron Right com micro-container sutil */}
        <div className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/[0.06] bg-white/[0.02] group-hover:border-primary/40 group-hover:bg-primary/10 transition-all shrink-0 relative z-10">
          <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
        </div>
      </button>
    );
  }

  // Variant "grid" ou "rail"
  return (
    <button
      ref={tiltRef}
      type="button"
      disabled={!canOpen}
      onClick={onOpen}
      aria-label={`${m.name}: ${label}. ${accessibilityLabel}`}
      className={`group w-full hub-card-interactive rounded-2xl text-left overflow-hidden border border-white/[0.08] hover:border-primary/50 bg-gradient-to-b from-card to-background shadow-xl shadow-black/60 transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
        variant === "rail" ? "min-w-[280px] snap-start" : ""
      }`}
    >
      <div className="aspect-[16/10] bg-dark-900 relative overflow-hidden">
        {src ? (
          <img
            src={src}
            alt={m.name}
            loading="lazy"
            onError={(event) => {
              if (fallbackImage && event.currentTarget.src !== fallbackImage) {
                event.currentTarget.src = fallbackImage;
              } else {
                event.currentTarget.style.display = "none";
              }
            }}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : null}

        {/* Fallback artístico caso não haja imagem de banner */}
        <div
          className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-card to-background ${
            src ? "hidden" : "flex"
          }`}
        >
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center shadow-lg shadow-primary/10">
            <IconComponent className="w-8 h-8 text-primary" />
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-background via-background/60 to-transparent" />
      </div>

      <div className="p-4 flex items-center justify-between gap-3 relative z-10">
        <div className="min-w-0">
          <p className="font-display font-black text-sm leading-tight text-white group-hover:text-primary transition-colors break-words">
            {m.name}
          </p>
          <p className="text-[11px] leading-snug text-white/60 mt-0.5">{label}</p>
          <span className="block text-xs font-semibold text-primary mt-1">{canOpen ? accessibilityLabel : blockedLabel}</span>
        </div>
        <div className="w-7 h-7 rounded-lg flex items-center justify-center border border-white/10 bg-white/[0.03] group-hover:border-primary/50 group-hover:bg-primary/10 transition-all shrink-0">
          <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
        </div>
      </div>
    </button>
  );
}

