import { useState, useEffect } from "react";
import { Users } from "lucide-react";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { supabase } from "@/integrations/supabase/client";
import { SkeletonCard } from "@/components/9fit/SkeletonCard";

interface Achievement {
  id: string;
  name: string;
  level: number;
  total_xp: number;
  type: "level_up" | "streak" | "workout";
  message: string;
}

export default function NineFitSocial({ embedded = false }: { embedded?: boolean } = {}) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    fetchAchievements();
  }, []);

  const fetchAchievements = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      // QA Fase F (16/09): antes lia `athletes` direto, mas a RLS só deixa
      // cada atleta ver a própria linha — esse "Ranking" nunca mostrou
      // ninguém além do próprio usuário. fn_get_leaderboard() é SECURITY
      // DEFINER, deliberadamente pública dentro do app (só nome+xp+level,
      // nada sensível) — mesma função usada no Ranking Global da Home.
      const { data, error } = await supabase.rpc("fn_get_leaderboard" as any, { p_limit: 20 });
      if (error) throw error;

      if (data) {
        const feed: Achievement[] = (data as any[]).map((a) => ({
          id: a.id,
          name: (a.name || "—").split(" ")[0],
          level: a.level || 1,
          total_xp: typeof a.total_xp === "number" ? a.total_xp : 0,
          type: (a.level || 1) >= 5 ? "level_up" : "workout" as const,
          message:
            (a.level || 1) >= 5
              ? `Atingiu Nível ${a.level}!`
              : typeof a.total_xp === "number" && a.total_xp > 0
                ? `Acumulou ${a.total_xp} XP de treinos confirmados`
                : "XP ainda não confirmado — treino concluído e registrado é o que conta",
        }));
        setAchievements(feed);
      }
    } catch (e) {
      console.error("Error:", e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={embedded ? "bg-background" : "min-h-screen bg-background pb-24"}>
      <div className="px-4 pt-6 pb-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">NINE<span className="text-foreground">.</span> / Ranking</p>
        <h1 className="mt-1 font-serif italic text-4xl text-foreground">Atletas</h1>
      </div>

      {/* Leaderboard */}
      <div className="px-4 mb-6">
        {loading ? (
          <div className="space-y-3">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : loadError ? (
          <div className="border-t border-white/10 py-8" role="alert">
            <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Não foi possível carregar o ranking agora. Isso não significa XP zerado.
            </p>
            <button type="button" onClick={() => void fetchAchievements()} className="mt-3 min-h-11 text-sm font-semibold text-primary underline">
              Tentar novamente
            </button>
          </div>
        ) : achievements.length === 0 ? (
          <div className="border-t border-white/10 py-8">
            <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Nenhum XP confirmado ainda. O XP entra quando um treino é concluído e registrado — concluir o treino de hoje é o primeiro passo para aparecer aqui.
            </p>
          </div>
        ) : (
          <div>
            {achievements.map((a, i) => (
              <div key={a.id} className="flex items-baseline gap-4 border-t border-white/10 py-4">
                <span className={`w-14 shrink-0 font-serif italic text-4xl leading-none ${i === 0 ? "text-champagne" : "text-foreground/70"}`}>{i + 1}º</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{a.name}</p>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Nível {a.level}</p>
                </div>
                <p className="shrink-0 font-serif italic text-2xl leading-none text-foreground">{a.total_xp.toLocaleString("pt-BR")}<span className="ml-1 text-[10px] not-italic font-sans uppercase tracking-widest text-muted-foreground">XP</span></p>
              </div>
            ))}
          </div>
        )}
      </div>

      {!embedded && <BottomNavigation />}
    </div>
  );
}
