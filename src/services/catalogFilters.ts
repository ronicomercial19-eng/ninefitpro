export interface FilterableContent { title: string; category?: string | null; level?: string | null; duration?: string | number | null; objective?: string | null; equipment?: string | string[] | null; }
export interface CatalogFilters { search: string; category: string; level: string; duration: string; objective: string; equipment: string; }
export function durationMinutes(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  const input = value.trim();
  if (/^\d+:\d{2}(?::\d{2})?$/.test(input)) {
    const parts = input.split(':').map(Number);
    if (parts.slice(1).some(part => part >= 60)) return null;
    return parts.length === 3 ? parts[0] * 60 + parts[1] + parts[2] / 60 : parts[0] + parts[1] / 60;
  }
  const match = input.match(/^(\d+(?:[.,]\d+)?)\s*(?:min(?:utos?)?)?$/i);
  return match && Number(match[1].replace(',', '.')) > 0 ? Number(match[1].replace(',', '.')) : null;
}
export function matchesCatalog(item: FilterableContent, filters: CatalogFilters): boolean {
  const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (filters.search && !fold(item.title).includes(fold(filters.search))) return false;
  for (const key of ['category', 'level', 'objective'] as const) {
    if (filters[key] && facetKey(filters[key]) !== facetKey(item[key])) return false;
  }
  const equipment = Array.isArray(item.equipment) ? item.equipment : item.equipment ? [item.equipment] : ['__unknown'];
  if (filters.equipment && !equipment.some(value => facetKey(value) === facetKey(filters.equipment))) return false;
  const minutes = durationMinutes(item.duration);
  if (filters.duration === '__unknown' && minutes !== null) return false;
  if (filters.duration && filters.duration !== '__unknown' && (minutes === null || (filters.duration === 'short' ? minutes > 20 : filters.duration === 'medium' ? minutes <= 20 || minutes > 45 : minutes <= 45))) return false;
  return true;
}

const labels = new Map(Object.entries({
  beginner: "Iniciante", intermediate: "Intermediário", advanced: "Avançado",
  strength: "Força", strength_training: "Treino de força", mobility: "Mobilidade",
  weight_loss: "Emagrecimento", stretching: "Alongamento", bodyweight: "Peso corporal",
  full_body: "Corpo inteiro", no_equipment: "Sem equipamento", dumbbells: "Halteres",
  hiit: "HIIT", yoga: "Yoga", pilates: "Pilates", cardio: "Cardio", forca: "Força",
  running: "Corrida", flexibility: "Flexibilidade", balance: "Equilíbrio", core: "Core",
}));

export function facetLabel(value?: string | null) {
  const text = String(value ?? "").trim();
  if (!text || text === "__unknown") return "";
  const slug = text.toLowerCase().replace(/[ _-]+/g, "_");
  const label = labels.get(slug) ?? text.replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function facetKey(value?: string | null) {
  return facetLabel(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function facetLabels(values: string[]) {
  const result = new Map<string, string>();
  for (const value of values) {
    const key = facetKey(value);
    if (!key) continue;
    const label = facetLabel(value);
    const current = result.get(key);
    // Forca/Força são a mesma categoria: fica o rótulo acentuado em PT.
    const hasNonAscii = (text: string) => [...text].some((char) => (char.codePointAt(0) ?? 0) > 127);
    if (!current || (hasNonAscii(label) && !hasNonAscii(current)))
      result.set(key, label);
  }
  return [...result.values()];
}
