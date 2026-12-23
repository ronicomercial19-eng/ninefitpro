import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { ExternalLink, Loader2, Heart, Send } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

import { COMMUNITY_URL } from "@/lib/communityUrl";

export default function Community() {
  const { user } = useAuth();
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
    <div className="min-h-screen bg-background pb-28 flex flex-col text-foreground">
      <header className="px-5 pt-8 pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary">NINE / COMUNIDADE</p>
        <div className="mt-3 flex items-end gap-4">
          <span className="[font-family:Georgia,'Times_New_Roman',serif] text-7xl leading-none">{feed.data ? feed.data.length : "—"}</span>
          <p className="pb-1 text-sm text-foreground/60">{feed.isLoading ? "Lendo o feed." : feed.isError ? "Feed não lido." : "publicações. A sua entra abaixo."}</p>
        </div>
      </header>

      <div className="flex-1 px-5 space-y-4">
        <div className="flex items-center justify-between text-xs text-foreground/60">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-foreground">Publicações</h2>
          <div className="flex items-center gap-4">
            <Link className="underline underline-offset-4" to="/9fit/events">Eventos</Link>
            <a href={COMMUNITY_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1 underline underline-offset-4"><ExternalLink className="w-3 h-3" /> Comunidade</a>
            <button type="button" disabled={feed.isFetching} onClick={() => void feed.refetch()} className="underline underline-offset-4 disabled:opacity-40">Atualizar</button>
          </div>
        </div>

        <div className="rounded-2xl border border-[hsl(var(--champagne))]/25 bg-white/[0.02] p-4 space-y-3">
          <label className="text-[11px] font-semibold uppercase tracking-[0.3em] text-primary" htmlFor="community-draft">NINE / Sua publicação</label>
          <textarea id="community-draft" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} rows={3}
            placeholder="Como foi seu treino hoje?" className="w-full rounded-xl border border-white/10 bg-background p-3 text-sm text-foreground placeholder:text-foreground/40" />
          <button type="button" disabled={!draft.trim() || publishing} onClick={() => void publish()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-black disabled:opacity-40">
            <Send className="w-4 h-4" />{publishing ? "Publicando…" : "Publicar"}
          </button>
        </div>
        {feed.isLoading ? (
          <div className="flex items-center justify-center py-12 text-foreground/60">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando feed…
          </div>
        ) : feed.isError ? (
          <div className="rounded-2xl border border-[hsl(var(--champagne))]/25 p-6 text-center">
            <h2 className="text-sm font-semibold">Feed não lido.</h2>
            <button type="button" disabled={feed.isFetching} onClick={() => void feed.refetch()} className="mt-5 min-h-12 w-full rounded-full bg-primary px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-black disabled:opacity-40">Tentar de novo</button>
          </div>
        ) : feed.data && feed.data.length > 0 ? (
          feed.data.map((post) => (
            <article key={post.id} className="rounded-2xl border border-white/[0.08] border-t-[hsl(var(--champagne))]/30 bg-white/[0.02] p-4">
              {post.author && <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-[hsl(var(--champagne))]">{post.author}</p>}
              <p className="whitespace-pre-wrap break-words text-sm">{post.content}</p>
              <div className="mt-2 flex items-center justify-between">
                <p className="text-[11px] text-foreground/50">{new Date(post.created_at).toLocaleString("pt-BR")}</p>
                <button type="button" onClick={() => void cheer(post.id)} className="inline-flex min-h-9 items-center gap-1 text-xs text-foreground/70" aria-label="Apoiar publicação">
                  <Heart className="w-4 h-4" />{post.cheer_count > 0 ? post.cheer_count : "Apoiar"}
                </button>
              </div>
              {user?.id && <PostComments key={user.id} postId={post.id} viewer={user.id} />}
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-[hsl(var(--champagne))]/25 p-6 text-center">
            <h2 className="text-sm font-semibold">Nenhuma publicação ainda.</h2>
            <p className="mt-2 text-xs text-foreground/60">A primeira é a sua, acima.</p>
          </div>
        )}
      </div>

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
      <button type="button" className="min-h-11 text-xs font-semibold uppercase tracking-[0.2em] text-foreground/70"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Fechar comentários" : "Ver comentários ou comentar"}
      </button>
      {open && <div className="space-y-3">
        <form className="space-y-2" onSubmit={event => { event.preventDefault(); void send(); }}>
          <textarea aria-label="Seu comentário" className="w-full rounded-xl border border-white/10 bg-background p-3 text-sm text-foreground placeholder:text-foreground/40"
            maxLength={1000} rows={2} placeholder="Escreva um comentário" disabled={sending}
            value={draft} onChange={event => setDraft(event.target.value)} />
          <button type="submit" disabled={sending || !draft.trim()} className="min-h-11 rounded-full border border-white/20 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-foreground disabled:opacity-40">{sending ? "Enviando…" : "Comentar"}</button>
        </form>
        {comments.isPending ? <p role="status">Carregando comentários…</p>
          : comments.isError ? <button type="button" onClick={() => void comments.refetch()} className="min-h-11 rounded-full border border-white/20 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em]">Tentar de novo</button>
          : !comments.data.length ? <p className="text-sm">Ainda não há comentários.</p>
          : <ul aria-label="Últimos 50 comentários" className="space-y-3">
            {comments.data.map(row => <li key={row.id} className="border-t border-[hsl(var(--champagne))]/20 pt-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[hsl(var(--champagne))]">{row.user_id === viewer ? "Você" : "Participante"} · {new Date(row.created_at).toLocaleString("pt-BR")}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{row.content}</p>
            </li>)}
          </ul>}
      </div>}
    </div>
  );
}
