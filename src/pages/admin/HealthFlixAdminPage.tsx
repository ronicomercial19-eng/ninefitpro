import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ApiConnectorCard } from "@/components/admin/ApiConnectorCard";
import { Button } from "@/components/ui/button";
import {
  loadHealthFlixCatalog,
  type HealthVideo,
} from "@/services/healthFlixCatalog";
import { toast } from "sonner";
import { LibraryAssignDialog } from "@/components/students/LibraryAssignDialog";
import {
  healthflixAdminAfterRead,
  healthflixAdminCopy,
  type HealthFlixAdminRead,
  type HealthFlixAdminSnapshot,
} from "@/lib/healthflixAdminRead";
function securePreviewUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
const normalizeTerm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
const displayCategory = (value: string | null | undefined) => {
  const clean = (value || "geral").trim();
  const known: Record<string, string> = { forca: "Força", mobilidade: "Mobilidade", geral: "Geral", yoga: "Yoga", cardio: "Cardio" };
  return known[normalizeTerm(clean)] || clean.charAt(0).toLocaleUpperCase("pt-BR") + clean.slice(1);
};
export default function HealthFlixAdminPage() {
  const [assigning, setAssigning] = useState<HealthVideo | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const qc = useQueryClient(),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<any>(null);
  const q = useQuery({
    queryKey: ["healthflix-catalog"],
    queryFn: loadHealthFlixCatalog,
  });
  const confirmedRef = useRef<HealthFlixAdminSnapshot<HealthVideo> | null>(null);
  const [read, setRead] = useState<HealthFlixAdminRead<HealthVideo>>(() =>
    healthflixAdminAfterRead(null, true, null),
  );
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (q.isPending || q.isFetching) return;
    const next =
      !q.isError && q.data
        ? {
            items: q.data.items,
            hiddenItems: q.data.hiddenItems,
            externalAvailable: q.data.externalAvailable,
          }
        : null;
    const computed = healthflixAdminAfterRead(
      confirmedRef.current,
      q.isError || !q.data,
      next,
    );
    confirmedRef.current = computed.confirmed;
    setRead(computed);
    setSettled(true);
  }, [q.isPending, q.isFetching, q.isError, q.data, q.dataUpdatedAt, q.errorUpdatedAt]);
  const loading = !settled || (q.isFetching && read.unread);
  const copy = healthflixAdminCopy(read, loading);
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
      await qc.invalidateQueries({ queryKey: ["healthflix-catalog"] });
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
        title="Integração do catálogo HealthFlix"
        description="Configuração administrativa e verificação da integração externa."
        healthPath="/fitpro-health"
      />
      <div className="flex gap-2">
        <Button
          disabled={busy || q.isFetching}
          onClick={() => void q.refetch()}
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
      {copy.alert && (
        <p role="alert">
          {copy.alert}{" "}
          <Button onClick={() => void q.refetch()}>Tentar novamente</Button>
        </p>
      )}
      <p role="status">{copy.status}</p>
      {copy.reconnect && (
        <Button variant="outline" disabled={q.isFetching} onClick={() => void q.refetch()}>
          Tentar reconectar catálogo
        </Button>
      )}
      {read.snapshot && !read.unread && (
        <>
          {copy.empty && <p className="text-sm text-muted-foreground">{copy.empty}</p>}
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-56 flex-1 text-sm">Buscar vídeo
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Título do vídeo" className="mt-1 min-h-11 w-full rounded border bg-background px-3 py-2" />
            </label>
            <label className="text-sm">Categoria
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 block min-h-11 rounded border bg-background px-3 py-2">
                <option value="all">Todas as categorias</option>
                {[...new Map(read.snapshot.items.map((v) => [normalizeTerm(v.category || "geral"), displayCategory(v.category)])).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          {(() => {
            const visible = read.snapshot.items.filter((v) =>
              (category === "all" || normalizeTerm(v.category || "geral") === category) &&
              normalizeTerm(v.title || "").includes(normalizeTerm(search)));
            return <>
              <p className="text-sm text-muted-foreground" aria-live="polite">{visible.length} de {read.snapshot.items.length} vídeos neste filtro.</p>
              {!visible.length && <div className="space-y-2 rounded-xl border bg-card p-4 text-sm"><p>Nenhum vídeo corresponde à busca e à categoria.</p><Button variant="outline" onClick={() => { setSearch(""); setCategory("all"); }}>Limpar busca e filtro</Button></div>}
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((v) => (
              <article
                key={v.external_id}
                className="rounded-md border bg-card p-4 space-y-3"
              >
                <h2 className="text-lg font-semibold">{v.title}</h2>
                <p className="text-sm text-muted-foreground">{displayCategory(v.category)}</p>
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
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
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
            </>;
          })()}
          {!!read.snapshot.hiddenItems.length && (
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
        </>
      )}
    </div>
  );
}
