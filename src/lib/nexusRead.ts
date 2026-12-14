export interface NexusConnector {
  key: string;
  provider: string | null;
  status: string;
  endpoint: string | null;
  updated_at: string;
}

export interface NexusEvent {
  event_type: string;
  source: string;
  created_at: string;
}

export interface ConfirmedNexus {
  connectors: NexusConnector[];
  events: NexusEvent[];
}

export interface NexusRead {
  connectors: NexusConnector[];
  events: NexusEvent[];
  confirmed: ConfirmedNexus | null;
  stale: boolean;
  unread: boolean;
}

export type NexusTone = "unknown" | "online" | "attention";

export interface NexusCard {
  key: "registry" | "configured" | "pending" | "predictive";
  detail: string;
  tone: NexusTone;
}

/** Leitura já confirmada do Nexus não vira zero se a consulta seguinte falhar. */
export function nexusAfterRead(
  previous: ConfirmedNexus | null,
  failed: boolean,
  connectors: NexusConnector[],
  events: NexusEvent[],
): NexusRead {
  if (!failed) {
    const next = { connectors, events };
    return {
      connectors,
      events,
      confirmed: next,
      stale: false,
      unread: false,
    };
  }
  if (previous) {
    return {
      connectors: previous.connectors,
      events: previous.events,
      confirmed: previous,
      stale: true,
      unread: false,
    };
  }
  return {
    connectors: [],
    events: [],
    confirmed: null,
    stale: false,
    unread: true,
  };
}

export function nexusCards(read: NexusRead, loading: boolean): NexusCard[] {
  if (loading && read.unread) {
    return [
      { key: "registry", detail: "Consultando…", tone: "unknown" },
      { key: "configured", detail: "Consultando…", tone: "unknown" },
      { key: "pending", detail: "Consultando…", tone: "unknown" },
      { key: "predictive", detail: "sem endpoint externo ainda", tone: "attention" },
    ];
  }
  if (read.unread) {
    return [
      { key: "registry", detail: "Leitura não confirmada", tone: "unknown" },
      { key: "configured", detail: "Leitura não confirmada", tone: "unknown" },
      { key: "pending", detail: "Leitura não confirmada", tone: "unknown" },
      { key: "predictive", detail: "sem endpoint externo ainda", tone: "attention" },
    ];
  }
  const active = read.connectors.filter((item) => item.status === "active").length;
  const pending = read.connectors.length - active;
  return [
    {
      key: "registry",
      detail: `${read.events.length} eventos recentes`,
      tone: read.events.length > 0 ? "online" : "attention",
    },
    {
      key: "configured",
      detail: `${active}/${read.connectors.length} configurados`,
      tone: active > 0 ? "online" : "attention",
    },
    {
      key: "pending",
      detail: `${pending} aguardando configuração`,
      tone: read.connectors.length > 0 && pending === 0 ? "online" : "attention",
    },
    { key: "predictive", detail: "sem endpoint externo ainda", tone: "attention" },
  ];
}

export function connectorListCopy(read: NexusRead, loading: boolean): string | null {
  if (read.connectors.length > 0) return null;
  if (loading && read.unread) return "Consultando conectores…";
  if (read.unread) return "Leitura dos conectores não confirmada.";
  return "Nenhum conector cadastrado.";
}

export function eventListCopy(read: NexusRead, loading: boolean): string | null {
  if (read.events.length > 0) return null;
  if (loading && read.unread) return "Consultando eventos…";
  if (read.unread) return "Leitura dos eventos não confirmada.";
  return "Nenhum evento registrado ainda.";
}
