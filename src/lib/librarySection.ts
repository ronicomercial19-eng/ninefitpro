/**
 * Leitura da Biblioteca (library-full-proxy).
 * O proxy nem sempre devolve a seção pedida nem o mesmo envelope:
 * seção ausente é acervo vazio naquela aba, não erro da tela inteira.
 * Só envelope explicitamente falho vira erro (retry real na página).
 */
export function librarySection(raw: unknown, section: string) {
  const root = raw as { data?: unknown; error?: unknown; success?: boolean } | null;
  if (!root || typeof root !== "object" || root.error || root.success === false)
    throw new Error("library_unavailable");
  // Envelope pode vir aninhado (data.data) conforme a versão do proxy.
  let payload = (root.data ?? root) as Record<string, unknown>;
  if (payload && typeof payload === "object" && !payload.sections && !payload.items
      && payload.data && typeof payload.data === "object")
    payload = payload.data as Record<string, unknown>;
  const sections = payload?.sections as
    | Record<string, { items?: unknown } | unknown[]>
    | Array<{ key?: string; id?: string; items?: unknown }>
    | undefined;
  let rawItems: unknown;
  if (Array.isArray(sections)) {
    rawItems = sections.find((s) => s?.key === section || s?.id === section)?.items;
  } else if (sections && typeof sections === "object") {
    const entry = sections[section];
    rawItems = Array.isArray(entry) ? entry : entry?.items;
  } else {
    rawItems = payload?.items;
  }
  // items pode vir como mapa id->item; normaliza para lista.
  const list = Array.isArray(rawItems)
    ? rawItems
    : rawItems && typeof rawItems === "object"
      ? Object.values(rawItems as Record<string, unknown>)
      : [];
  const items = list.filter(
    (item): item is Record<string, unknown> =>
      !!item && typeof item === "object" && !Array.isArray(item),
  );
  const student = payload?.student as { tier?: string } | undefined;
  return { items, tier: (payload?.userTier as string) || student?.tier || null };
}
