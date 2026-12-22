import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { ExternalLink, Users, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

import { COMMUNITY_URL } from "@/lib/communityUrl";

export default function Community() {
  const { user } = useAuth();
  const feed = useQuery({
    queryKey: ["student-community-feed", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke(
        "community-proxy?action=feed&limit=20",
        { method: "GET" },
      );
      if (error) throw error;
      // Envelope do proxy varia (items/posts/feed/data); lista vazia é feed vazio, não erro.
      const raw = Array.isArray(data) ? data : data?.items ?? data?.posts ?? data?.feed ?? data?.data;
      if (!Array.isArray(raw)) throw new Error("Resposta da comunidade indisponível");
      return raw.flatMap((post: any) => {
        const content = post?.content ?? post?.text ?? post?.body ?? post?.title;
        if (typeof content !== "string" || !content.trim()) return [];
        return [{
          id: String(post.id ?? `${content.slice(0, 24)}-${post.created_at ?? ""}`),
          content,
          created_at: typeof post.created_at === "string" ? post.created_at : new Date().toISOString(),
          author: typeof (post.author_name ?? post.author) === "string" ? (post.author_name ?? post.author) : null,
        }];
      });
    },
    retry: 1,
  });

  return (
    <div className="min-h-screen bg-background pb-28 flex flex-col">
      <div className="px-4 pt-6 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-label">9FIT • COMUNIDADE</p>
            <h1 className="text-display text-2xl mt-1">Comunidade</h1>
          </div>
          <a
            href={COMMUNITY_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1"
          >
            <ExternalLink className="w-3 h-3" /> Abrir comunidade
          </a>
        </div>
      </div>

      <div className="flex-1 px-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Publicações</h2>
          <Link className="text-sm text-primary underline" to="/9fit/events">Eventos</Link>
          <Button
            size="sm"
            variant="outline"
            disabled={feed.isFetching}
            onClick={() => void feed.refetch()}
          >
            Atualizar
          </Button>
        </div>

        {feed.isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando feed…
          </div>
        ) : feed.isError ? (
          <div className="rounded-2xl border border-primary/20 bg-card p-6 text-center">
            <Users className="mx-auto mb-3 w-8 h-8 text-primary" />
            <h2 className="font-semibold">Comunidade indisponível</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              O feed não respondeu agora. Tente de novo aqui ou abra o app da comunidade para ler e publicar — seu acesso continua o mesmo.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Button size="sm" variant="outline" disabled={feed.isFetching} onClick={() => void feed.refetch()}>
                Tentar novamente
              </Button>
              <a
                href={COMMUNITY_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-sm text-primary underline"
              >
                <ExternalLink className="w-3 h-3" /> Abrir comunidade
              </a>
            </div>
          </div>
        ) : feed.data && feed.data.length > 0 ? (
          feed.data.map((post) => (
            <article key={post.id} className="rounded-xl border bg-card p-4">
              {post.author && <p className="mb-1 text-xs font-semibold text-primary">{post.author}</p>}
              <p className="whitespace-pre-wrap break-words text-sm">{post.content}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {new Date(post.created_at).toLocaleString("pt-BR")}
              </p>
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-primary/20 bg-card p-6 text-center">
            <Users className="mx-auto mb-3 w-8 h-8 text-primary" />
            <h2 className="font-semibold">Nenhuma publicação ainda</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Quando houver posts na comunidade, eles aparecem aqui. Para publicar, abra o app da comunidade.
            </p>
            <a
              href={COMMUNITY_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-sm text-primary underline"
            >
              <ExternalLink className="w-3 h-3" /> Abrir comunidade
            </a>
          </div>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
}
