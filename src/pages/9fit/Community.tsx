import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { ExternalLink, Users, Loader2, Heart, Send } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

import { COMMUNITY_URL } from "@/lib/communityUrl";
import NineFitSocial from "@/pages/9fit/Social";
import { useEffect } from "react";

export default function Community() {
  const { user } = useAuth();
  // Link antigo /9fit/social redireciona para cá com #ranking.
  useEffect(() => {
    if (window.location.hash === "#ranking") {
      document.getElementById("ranking")?.scrollIntoView({ block: "start" });
    }
  }, []);
  const [draft, setDraft] = useState("");
  const [publishing, setPublishing] = useState(false);
  const feed = useQuery({
    queryKey: ["student-community-feed", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("community_posts" as any)
        .select("id,user_id,content,cheer_count,created_at")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      const rows = (data as any[]) ?? [];
      const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
      let names = new Map<string, string>();
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles" as any)
          .select("user_id,full_name").in("user_id", ids);
        names = new Map(((profs as any[]) ?? []).map((pr) => [pr.user_id, pr.full_name]));
      }
      return rows.map((r) => ({
        id: String(r.id), content: String(r.content ?? ""),
        created_at: r.created_at, author: names.get(r.user_id) ?? "Aluno 9FIT",
        cheer_count: Number(r.cheer_count ?? 0),
      })).filter((r) => r.content.trim());
    },
    retry: 1,
  });
  const publish = async () => {
    const content = draft.trim();
    if (!content || !user?.id || publishing) return;
    setPublishing(true);
    const { error } = await supabase.from("community_posts" as any)
      .insert({ user_id: user.id, content });
    setPublishing(false);
    if (error) { toast.error("Não foi possível publicar. Tente novamente."); return; }
    setDraft(""); toast.success("Publicado na comunidade."); void feed.refetch();
  };
  const cheer = async (postId: string) => {
    if (!user?.id) return;
    const { error } = await supabase.from("community_cheers" as any)
      .insert({ post_id: postId, user_id: user.id });
    if (!error) void feed.refetch();
  };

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

        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <label className="text-sm font-semibold" htmlFor="community-draft">Compartilhe com a comunidade</label>
          <textarea id="community-draft" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} rows={3}
            placeholder="Como foi seu treino hoje?" className="w-full rounded-xl border bg-background p-3 text-sm" />
          <Button size="sm" disabled={!draft.trim() || publishing} onClick={() => void publish()}>
            <Send className="w-4 h-4 mr-2" />{publishing ? "Publicando…" : "Publicar"}
          </Button>
        </div>
        {feed.isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando feed…
          </div>
        ) : feed.isError ? (
          <div className="rounded-2xl border border-primary/20 bg-card p-6 text-center">
            <Users className="mx-auto mb-3 w-8 h-8 text-primary" />
            <h2 className="font-semibold">Não foi possível ler o feed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              A leitura do feed falhou nesta tentativa. Tente de novo aqui mesmo.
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
              <div className="mt-2 flex items-center justify-between">
                <p className="text-[11px] text-muted-foreground">{new Date(post.created_at).toLocaleString("pt-BR")}</p>
                <button type="button" onClick={() => void cheer(post.id)} className="inline-flex min-h-9 items-center gap-1 text-xs text-primary" aria-label="Apoiar publicação">
                  <Heart className="w-4 h-4" />{post.cheer_count > 0 ? post.cheer_count : "Apoiar"}
                </button>
              </div>
              {user?.id && <PostComments key={user.id} postId={post.id} viewer={user.id} />}
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-primary/20 bg-card p-6 text-center">
            <Users className="mx-auto mb-3 w-8 h-8 text-primary" />
            <h2 className="font-semibold">Nenhuma publicação ainda</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Seja o primeiro: publique acima e o post aparece para quem tem acesso a esta comunidade.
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

      <section id="ranking" className="scroll-mt-4" aria-label="Ranking dos atletas">
        <NineFitSocial embedded />
      </section>

      <BottomNavigation />
    </div>
  );
}

type CommentRow = { id: string; user_id: string; created_at: string; content: string };

function PostComments({ postId, viewer }: { postId: string; viewer: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const locked = useRef(false);
  const comments = useQuery({
    queryKey: ["community-comments", viewer, postId],
    enabled: open,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase.from("community_comments" as any)
        .select("id,user_id,content,created_at").eq("post_id", postId)
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as CommentRow[];
    },
  });

  async function send() {
    const content = draft.trim();
    if (!content || locked.current) return;
    locked.current = true;
    setSending(true);
    try {
      const { error } = await supabase.from("community_comments" as any)
        .insert({ post_id: postId, content }).select("id").single();
      if (error) throw error;
      setDraft("");
      toast.success("Comentário publicado.");
      await comments.refetch();
    } catch {
      toast.error("Não foi possível confirmar o comentário. Confira a lista antes de tentar novamente.");
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  return (
    <div className="mt-2 border-t border-white/10">
      <button type="button" className="min-h-11 text-sm font-semibold text-primary"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Fechar comentários" : "Ver comentários ou comentar"}
      </button>
      {open && <div className="space-y-3">
        <form className="space-y-2" onSubmit={event => { event.preventDefault(); void send(); }}>
          <textarea aria-label="Seu comentário" className="w-full rounded-xl border bg-background p-3 text-sm"
            maxLength={1000} rows={2} placeholder="Escreva um comentário" disabled={sending}
            value={draft} onChange={event => setDraft(event.target.value)} />
          <Button type="submit" disabled={sending || !draft.trim()}>{sending ? "Enviando…" : "Comentar"}</Button>
        </form>
        {comments.isPending ? <p role="status">Carregando comentários…</p>
          : comments.isError ? <Button variant="outline" onClick={() => void comments.refetch()}>Tentar carregar comentários novamente</Button>
          : !comments.data.length ? <p className="text-sm">Ainda não há comentários.</p>
          : <ul aria-label="Últimos 50 comentários" className="space-y-3">
            {comments.data.map(row => <li key={row.id} className="rounded-xl bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{row.user_id === viewer ? "Você" : "Participante"} · {new Date(row.created_at).toLocaleString("pt-BR")}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{row.content}</p>
            </li>)}
          </ul>}
      </div>}
    </div>
  );
}
