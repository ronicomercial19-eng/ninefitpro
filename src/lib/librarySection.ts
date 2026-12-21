export function librarySection(raw: unknown, section: string) {
  const root = raw as { data?: unknown; error?: unknown; success?: boolean } | null;
  if (!root || root.error || root.success === false) throw new Error("library_unavailable");
  const payload = (root.data ?? root) as {
    sections?: Record<string, { items?: unknown }>;
    items?: unknown; userTier?: string; student?: {tier?: string};
  };
  const items = payload.sections ? payload.sections[section]?.items : payload.items;
  if (!Array.isArray(items) || items.some(item => !item || typeof item !== "object" || Array.isArray(item)))
    throw new Error("invalid_library_section");
  return { items, tier: payload.userTier || payload.student?.tier || null };
}
