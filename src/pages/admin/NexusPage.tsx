import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import {
  Atom,
  Network,
  Zap,
  GitBranch,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  connectorListCopy,
  eventListCopy,
  nexusAfterRead,
  nexusCards,
  type ConfirmedNexus,
  type NexusConnector,
  type NexusEvent,
  type NexusRead,
  type NexusTone,
} from "@/lib/nexusRead";

interface RegistryEvent extends NexusEvent {}

const CARD_META = {
  registry: { icon: Network, name: "Master Registry" },
  configured: { icon: GitBranch, name: "Conectores configurados" },
  pending: { icon: Zap, name: "Conectores Pendentes" },
  predictive: { icon: Atom, name: "Predictive Engine" },
} as const;

function toneClass(tone: NexusTone) {
  if (tone === "online") return "bg-emerald-400 animate-pulse";
  if (tone === "attention") return "bg-amber-400/70";
  return "bg-muted-foreground/40";
}

// A leitura de api_connectors e master_registry não pode parecer zero, nem
// pintar "pendentes resolvidos", enquanto ainda não voltou ou quando falha.
export default function NexusPage() {
  const confirmedRef = useRef<ConfirmedNexus | null>(null);
  const [read, setRead] = useState<NexusRead>(() => nexusAfterRead(null, true, [], []));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void load();
    const ch = supabase
      .channel("nexus-master-registry")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "master_registry" },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const load = async () => {
    setLoading(true);
    const [{ data: conns, error: connsError }, { data: reg, error: regError }] =
      await Promise.all([
        supabase
          .from("api_connectors")
          .select("key, provider, status, endpoint, updated_at")
          .order("key"),
        supabase
          .from("master_registry")
          .select("event_type, source, created_at")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);
    const failed = Boolean(connsError || regError);
    const next = nexusAfterRead(
      confirmedRef.current,
      failed,
      failed ? [] : ((conns as NexusConnector[] | null) ?? []),
      failed ? [] : ((reg as RegistryEvent[] | null) ?? []),
    );
    confirmedRef.current = next.confirmed;
    setRead(next);
    setLoading(false);
  };

  const cards = nexusCards(read, loading);
  const connectorCopy = connectorListCopy(read, loading);
  const eventCopy = eventListCopy(read, loading);
  const connectorCount = read.unread ? "—" : String(read.connectors.length);

  return (
    <div className="space-y-6">
      <Button variant="outline" disabled={loading} onClick={() => void load()}>Atualizar integrações</Button>
      {loading && read.unread && (
        <p role="status">Consultando conectores e eventos do Nexus…</p>
      )}
      {read.unread && !loading && (
        <p role="alert">
          Não foi possível consultar o Nexus. Isso não significa que não há conectores.{" "}
          <button onClick={() => void load()} className="underline">
            Tentar novamente
          </button>
        </p>
      )}
      {read.stale && (
        <p role="alert">
          Não foi possível atualizar. A última leitura confirmada continua na tela.{" "}
          <button onClick={() => void load()} className="underline">
            Tentar novamente
          </button>
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Ativo indica configuração habilitada. Apenas uma chamada validada
        confirma disponibilidade ou entrega; a existência de eventos não
        comprova sincronização de todos os módulos.
      </p>
      <div>
        <h1 className="text-3xl font-display uppercase tracking-tight flex items-center gap-3">
          <Atom className="w-7 h-7 text-primary" /> NEXUS
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Núcleo de orquestração do ecossistema 9FIT — agentes, registros e
          fluxos cruzados.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((card) => {
          const meta = CARD_META[card.key];
          return (
            <Card key={card.key} className="border-primary/20">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/15 flex items-center justify-center">
                  <meta.icon className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-display uppercase">{meta.name}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
                    {card.detail}
                  </p>
                </div>
                <span className={`w-2 h-2 rounded-full ${toneClass(card.tone)}`} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-4">
          <p className="text-xs font-display uppercase tracking-widest text-muted-foreground mb-3">
            Conectores do ecossistema ({connectorCount})
          </p>
          <div className="space-y-1.5">
            {read.connectors.map((c) => (
              <div
                key={c.key}
                className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {c.status === "active" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  )}
                  <span className="font-medium text-sm truncate">
                    {c.provider || c.key}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono">
                    {c.key}
                  </span>
                </div>
                <Badge
                  variant={c.status === "active" ? "default" : "outline"}
                  className="text-[10px] flex-shrink-0"
                >
                  {c.status === "active"
                    ? "Configurado"
                    : c.endpoint
                      ? c.status
                      : "Sem endpoint"}
                </Badge>
              </div>
            ))}
            {connectorCopy && (
              <p className="text-sm text-muted-foreground text-center py-4">
                {connectorCopy}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <p className="text-xs font-display uppercase tracking-widest text-muted-foreground mb-3">
            Últimos eventos no Master Registry
          </p>
          <div className="space-y-1.5">
            {read.events.map((e, i) => (
              <div
                key={`${e.event_type}-${e.created_at}-${i}`}
                className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/30 text-sm"
              >
                <span className="font-mono text-xs">{e.event_type}</span>
                <span className="text-xs text-muted-foreground">
                  {e.source} ·{" "}
                  {formatDistanceToNow(new Date(e.created_at), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </span>
              </div>
            ))}
            {eventCopy && (
              <p className="text-sm text-muted-foreground text-center py-4">
                {eventCopy}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
