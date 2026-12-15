import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ApiConnectorCard } from "@/components/admin/ApiConnectorCard";
import { Button } from "@/components/ui/button";
import { type HealthVideo } from "@/services/healthFlixCatalog";
import { readProfessorHealthFlixSources } from "@/services/professorHealthFlixCatalog";
import {
  PROFESSOR_HEALTHFLIX_UNREAD,
  professorHealthFlixAfterRead,
  professorHealthFlixEmptyCopy,
  professorHealthFlixStatus,
  type ProfessorHealthFlixRead,
  type ProfessorHealthFlixSnapshot,
} from "@/lib/professorHealthFlixRead";
import { toast } from "sonner";
import { LibraryAssignDialog } from "@/components/students/LibraryAssignDialog";
function securePreviewUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
export default function HealthFlixAdminPage() {
  const [assigning, setAssigning] = useState<HealthVideo | null>(null);
  const confirmedRef = useRef<ProfessorHealthFlixSnapshot | null>(null);
  const [read, setRead] = useState<ProfessorHealthFlixRead>(PROFESSOR_HEALTHFLIX_UNREAD);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const attempt = await readProfessorHealthFlixSources();
      const next = professorHealthFlixAfterRead(confirmedRef.current, attempt);
      confirmedRef.current = next.confirmed;
      setRead(next);
    } catch {
      const next = professorHealthFlixAfterRead(confirmedRef.current, {
        externalFailed: true,
        localFailed: true,
        remoteItems: [],
        localRows: [],
      });
      confirmedRef.current = next.confirmed;
      setRead(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  async function save(hidden = false, video?: HealthVideo) {
    if (busy) return;
    setBusy(true);
    try {
      const row = video
        ? {
            external_id: video.external_id,
            name: video.title,
            thumbnail_url: video.thumbnail || null,
            player_url: video.video_url || null,
            category: video.category || null,
            payload: {
              ...(video.payload || {}),
              fitpro_hidden: hidden,
              fitpro_override: true,
            },
          }
        : {
            ...editing,
            payload: {
              ...(editing.payload || {}),
              fitpro_hidden: false,
              fitpro_override: true,
            },
          };
      if (!row.external_id?.trim() || !row.name?.trim())
        throw new Error("ID e nome obrigatórios.");
      if (!hidden) {
        const u = new URL(row.player_url);
        if (u.protocol !== "https:" || u.username || u.password)
          throw new Error("Informe uma URL HTTPS de vídeo válida.");
      }
      const { data, error } = await supabase
        .from("library_items")
        .upsert(
          { ...row, type: "videos", synced_at: new Date().toISOString() },
          { onConflict: "type,external_id" },
        )
        .select("id")
        .single();
      if (error || !data) throw error || new Error("Gravação não confirmada.");
      setEditing(null);
      await load();
      toast.success(
        hidden
          ? "Conteúdo ocultado do catálogo FitPro."
          : "Vídeo publicado no catálogo compartilhado com o aluno.",
      );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <header><p className="nine-core-kicker">Biblioteca de vídeos</p><h1 className="nine-core-title">HealthFlix</h1></header>
      <LibraryAssignDialog open={!!assigning} onOpenChange={(open) => { if (!open) setAssigning(null); }} item={assigning ? {
        type: "videos", external_id: assigning.external_id, name: assigning.title,
        player_url: assigning.video_url, thumbnail_url: assigning.thumbnail,
      } : null} />
      <p>
        Este é o catálogo efetivo usado pelo aluno: conteúdo externo e
        publicações locais. Ocultar atua no FitPro; não exclui o original do
        provedor.
      </p>
      <ApiConnectorCard
        moduleKey="healthflix"
        title="HealthFlix API"
        description="Configuração administrativa e verificação da integração externa."
        healthPath="/fitpro-health"
      />
      <div className="flex gap-2">
        <Button
          disabled={busy || loading}
          onClick={() => void load()}
        >
          Atualizar catálogo
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            setEditing({
              external_id: `manual-${crypto.randomUUID()}`,
              name: "",
              player_url: "",
              thumbnail_url: "",
              category: "geral",
            })
          }
        >
          Novo vídeo
        </Button>
      </div>
      {editing && (
        <section className="rounded-md border bg-card p-4 space-y-3">
          {[
            ["Nome", "name"],
            ["URL HTTPS do vídeo", "player_url"],
            ["Imagem", "thumbnail_url"],
            ["Categoria", "category"],
          ].map(([label, key]) => (
            <label key={key} className="block">
              {label}
              <input
                disabled={busy}
                value={editing[key] || ""}
                onChange={(e) =>
                  setEditing({ ...editing, [key]: e.target.value })
                }
                className="block w-full rounded border bg-background p-2"
              />
            </label>
          ))}
          <Button disabled={busy} onClick={() => void save()}>
            Publicar
          </Button>{" "}
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => setEditing(null)}
          >
            Cancelar
          </Button>
        </section>
      )}
      {read.unread && !loading && (
        <p role="alert">
          Não foi possível consultar o catálogo HealthFlix. Isso não significa que não há vídeos.{" "}
          <Button onClick={() => void load()}>Tentar novamente</Button>
        </p>
      )}
      {read.stale && (
        <p role="alert">
          Não foi possível atualizar. A última leitura confirmada continua na tela.{" "}
          <Button variant="outline" disabled={loading} onClick={() => void load()}>
            Tentar novamente
          </Button>
        </p>
      )}
      <p role="status">{professorHealthFlixStatus(read, loading)}</p>
      {read.snapshot && !read.snapshot.externalAvailable && (
        <Button variant="outline" disabled={loading} onClick={() => void load()}>
          Tentar reconectar catálogo
        </Button>
      )}
      {professorHealthFlixEmptyCopy(read) && (
        <p className="text-sm text-muted-foreground">{professorHealthFlixEmptyCopy(read)}</p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(read.snapshot?.items ?? []).map((v) => (
              <article
                key={v.external_id}
                className="rounded-md border bg-card p-4 space-y-3"
              >
                <h2 className="text-lg font-semibold">{v.title}</h2>
                <p className="text-sm text-muted-foreground">{v.category}</p>
                {securePreviewUrl(v.video_url) && <Button variant="outline" asChild><a href={securePreviewUrl(v.video_url)!} target="_blank" rel="noopener noreferrer">Prévia do vídeo <span className="sr-only">(nova aba)</span></a></Button>}
                <Button disabled={!securePreviewUrl(v.video_url)} onClick={() => setAssigning(v)}>Atribuir ao aluno</Button>
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() =>
                    setEditing({
                      external_id: v.external_id,
                      name: v.title,
                      player_url: v.video_url,
                      thumbnail_url: v.thumbnail,
                      category: v.category,
                      payload: v.payload,
                    })
                  }
                >
                  Editar no FitPro
                </Button>{" "}
                <Button
                  disabled={busy}
                  variant="destructive"
                  onClick={() => {
                    if (
                      window.confirm(`Ocultar ${v.title} do catálogo do aluno?`)
                    )
                      void save(true, v);
                  }}
                >
                  Ocultar
                </Button>
              </article>
            ))}
      </div>
      {!!read.snapshot?.hiddenItems.length && (
        <section className="space-y-3 rounded border p-4">
          <h2 className="font-semibold">Ocultados no FitPro</h2>
          {read.snapshot.hiddenItems.map((v) => (
                <div
                  key={v.external_id}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span>{v.title}</span>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() =>
                      setEditing({
                        external_id: v.external_id,
                        name: v.title,
                        player_url: v.video_url,
                        thumbnail_url: v.thumbnail,
                        category: v.category,
                        payload: v.payload,
                      })
                    }
                  >
                    Revisar e republicar
                  </Button>
                </div>
              ))}
            </section>
      )}
    </div>
  );
}
