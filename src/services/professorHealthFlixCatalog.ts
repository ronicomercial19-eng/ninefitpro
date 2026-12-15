import { supabase } from "@/integrations/supabase/client";
import type {
  LocalLibraryRow,
  ProfessorHealthFlixAttempt,
} from "@/lib/professorHealthFlixRead";

/** Leitura do painel. Não altera o catálogo do aluno: a API continua sendo a HealthFlix. */
export async function readProfessorHealthFlixSources(): Promise<ProfessorHealthFlixAttempt> {
  const [upstream, localResult] = await Promise.all([
    supabase.functions
      .invoke("healthflix-proxy?action=content", { method: "GET" })
      .then((result) => result)
      .catch(() => null),
    readLocalRows(),
  ]);

  const externalFailed =
    !upstream ||
    Boolean(upstream.error) ||
    upstream.data?.success === false ||
    !Array.isArray(upstream.data?.items);

  return {
    externalFailed,
    localFailed: localResult.failed,
    remoteItems: externalFailed ? [] : upstream.data.items,
    localRows: localResult.rows,
  };
}

async function readLocalRows(): Promise<{ failed: boolean; rows: LocalLibraryRow[] }> {
  const rows: LocalLibraryRow[] = [];
  try {
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase
        .from("library_items")
        .select(
          "id,external_id,name,category,thumbnail_url,player_url,slug,payload,updated_at",
        )
        .in("type", ["videos", "video", "streaming", "aula"])
        .order("id")
        .range(offset, offset + 499);
      if (error) return { failed: true, rows: [] };
      rows.push(...((data || []) as LocalLibraryRow[]));
      if ((data || []).length < 500) break;
    }
    return { failed: false, rows };
  } catch {
    return { failed: true, rows: [] };
  }
}
