import { DIET_PLAN_ANCHOR_ID } from "@/components/9fit/nutritionTodayCopy";
import { Plus, Flame } from "lucide-react";
import { withTimeout } from '@/lib/withTimeout';
import { useState, useEffect, useRef } from "react";
import { format, parseISO, isAfter, isBefore, isEqual } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
  ChevronLeft, 
  ChevronRight, 
  Utensils, 
  Apple,
  Beef,
  Droplets,
  Loader2,
  CheckCircle,
  ExternalLink,
  Globe,
  X,
  Calendar,
  Trash2,
  Camera,
  ScanLine,
  Sparkles
} from "lucide-react";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { useAuth } from "@/contexts/AuthContext";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useRealtimeTable } from "@/hooks/useRealtimeTable";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NutritionLogForm } from "@/components/9fit/NutritionLogForm";
import { FoodScannerModal } from "@/components/9fit/FoodScannerModal";
import { useLocation, useSearchParams } from 'react-router-dom';
import { NutritionTodaySummary } from '@/components/9fit/NutritionTodaySummary';
import { EcoEmbed } from '@/components/9fit/EcoEmbed';
import { isDayCacheStale, readDietDayCache, writeDietDayCache } from '@/lib/dayCache';
import { dietPlanName, dietPlanSourceLine, nutritionRead } from '@/components/9fit/nutritionTodayCopy';

interface DietAssignment {
  id: string;
  diet_name: string;
  diet_description: string | null;
  diet_type: string;
  diet_file_url: string | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
}

interface NutritionPlan {
  id: string;
  calories_goal: number;
  protein_goal: number;
  carbs_goal: number;
  fat_goal: number;
  meals: Meal[];
}

interface Meal {
  id: string;
  name: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  foods: string[];
  completed?: boolean;
}

// Skeleton component
function DietaSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-24 bg-card border border-border rounded-sm animate-shimmer" />
      <div className="h-32 bg-card border border-border rounded-sm animate-shimmer" />
      <div className="h-32 bg-card border border-border rounded-sm animate-shimmer" />
    </div>
  );
}

// Empty state component
function EmptyDieta() {
  return (
    <div className="bg-card border border-border rounded-sm p-8 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
        <Utensils className="w-8 h-8 text-primary" />
      </div>
      <h3 className="text-lg font-bold text-foreground mb-2">
        Nenhum plano alimentar disponível
      </h3>
      <p className="text-sm text-muted-foreground mb-4">
        Seu professor ainda não atribuiu um plano alimentar para você.
      </p>
    </div>
  );
}

// Inject mobile viewport meta tag into HTML content
function injectMobileViewport(html: string): string {
  const viewportTag = '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">';
  const mobileStyles = `<style>
    * { box-sizing: border-box; }
    body { max-width: 100vw !important; overflow-x: hidden !important; margin: 0; padding: 8px; }
    table { width: 100% !important; max-width: 100vw !important; table-layout: fixed !important; font-size: 12px !important; }
    td, th { word-wrap: break-word !important; overflow-wrap: break-word !important; padding: 4px !important; }
    img { max-width: 100% !important; height: auto !important; }
  </style>`;
  
  if (html.includes('<head>')) {
    return html.replace('<head>', `<head>${viewportTag}${mobileStyles}`);
  } else if (html.includes('<html')) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${viewportTag}${mobileStyles}</head>`);
  }
  return `<!DOCTYPE html><html><head>${viewportTag}${mobileStyles}</head><body>${html}</body></html>`;
}

/**
 * Apps externos de alimentação (antigas rotas /9fit/foods e /9fit/kitchen,
 * hoje redirect para cá): continuam acessíveis, sem esconder módulo. São
 * outro aplicativo — podem pedir acesso próprio e o registro lá não
 * sincroniza com a Dieta nativa acima.
 */
function ExternalNutritionApps() {
  const [external, setExternal] = useState<null | { title: string; url: string }>(null);
  useEffect(() => {
    if (window.location.hash === '#apps-alimentacao') {
      document.getElementById('apps-alimentacao')?.scrollIntoView({ block: 'start' });
    }
  }, []);
  if (external) return <EcoEmbed title={external.title} url={external.url} onClose={() => setExternal(null)} />;
  // Sem fallback: o endereço antigo do 9Kitchen (9foods.lovable.app) não
  // responde mais. Sem VITE_KITCHEN_EMBED_URL configurada, nada de iframe
  // morto — o módulo fica visível com o estado honesto abaixo.
  const kitchenUrl = ((import.meta as any).env?.VITE_KITCHEN_EMBED_URL as string | undefined)?.trim() || null;
  return (
    <section id="apps-alimentacao" className="px-4 mb-4 scroll-mt-4" aria-label="Aplicativos externos de alimentação">
      <div className="rounded-xl border border-white/10 p-4 space-y-3">
        <h2 className="text-base font-semibold">9Foods e 9Kitchen (aplicativos externos)</h2>
        <p className="text-sm text-muted-foreground">
          Abrem fora do 9FIT e podem pedir um acesso próprio — o login do app não
          entra automaticamente lá. Registros feitos neles não atualizam sua água
          e suas refeições aqui; para sincronizar, use a Dieta nativa acima.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setExternal({ title: "9Foods", url: "https://ninefoodss.lovable.app" })}
            className="min-h-11 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary">
            Abrir 9Foods mesmo assim
          </button>
          {kitchenUrl && (
            <button type="button" onClick={() => setExternal({ title: "9KITCHEN — 9Foods", url: kitchenUrl })}
              className="min-h-11 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold">
              Abrir 9Kitchen mesmo assim
            </button>
          )}
        </div>
        {!kitchenUrl && (
          <p className="text-sm text-muted-foreground" role="status">
            9Kitchen indisponível no momento — o aplicativo externo da cozinha
            não está configurado. Sua alimentação continua na Dieta nativa acima.
          </p>
        )}
      </div>
    </section>
  );
}

export default function NineFitDieta() {
  const [searchParams,setSearchParams]=useSearchParams();
  const location=useLocation();
  const { user } = useAuth();
  const { athleteId, loading: athleteLoading, error: athleteError } = useAthleteId();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const dietRequest = useRef(0);
  const [dietError, setDietError] = useState(false);
  const [assignedDiets, setAssignedDiets] = useState<DietAssignment[]>([]);
  const [selectedDiet, setSelectedDiet] = useState<DietAssignment | null>(null);
  const [dietContent, setDietContent] = useState<string>('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [showLogForm, setShowLogForm] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  
  // Real nutrition tracking from nutrition_logs
  const [consumed, setConsumed] = useState({ calories: 0, protein: 0, carbs: 0, fat: 0 });
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState(false);
  const logsRequest = useRef(0);
  const logsConfirmedKey = useRef<string | null>(null);
  const dietsConfirmed = useRef(false);
  const [todayMeals, setTodayMeals] = useState<any[]>([]);
  const [dietMode, setDietMode] = useState<"assigned" | "self_guided" | "inactive">("self_guided");
  const [caloriesGoal, setCaloriesGoal] = useState<number | null>(null);
  const [cacheSavedAt, setCacheSavedAt] = useState<number | null>(null);
  // Cache do dia: sem rede, mostra a última leitura confirmada (marcada como
  // antiga) em vez de skeleton/zero. A busca normal continua e sobrescreve.
  useEffect(() => {
    if (!athleteId) return;
    const cache = readDietDayCache(athleteId, format(currentDate, "yyyy-MM-dd"));
    if (!cache) { setCacheSavedAt(null); return; }
    setAssignedDiets(cache.assignedDiets as DietAssignment[]);
    setDietMode(cache.dietMode);
    setCaloriesGoal(cache.caloriesGoal);
    if (cache.mealsConfirmed) logsConfirmedKey.current = `${athleteId}:${format(currentDate, "yyyy-MM-dd")}`;
    dietsConfirmed.current = cache.dietsConfirmed === true;
    setTodayMeals(cache.todayMeals);
    setConsumed(cache.consumed);
    setCacheSavedAt(cache.savedAt);
    setLoading(false);
  }, [athleteId, currentDate]);
  useEffect(()=>{if(searchParams.get('action')==='log'&&athleteId){setCurrentDate(new Date());setShowLogForm(true);const next=new URLSearchParams(searchParams);next.delete('action');setSearchParams(next,{replace:true});}},[searchParams,athleteId,setSearchParams]);
  // Chegada de Foods/Início ("Ver meu plano"): a seção só existe depois da
  // leitura, então rola quando ela entra na página, não só no clique.
  useEffect(()=>{
    if(location.hash!==`#${DIET_PLAN_ANCHOR_ID}`||loading)return;
    document.getElementById(DIET_PLAN_ANCHOR_ID)?.scrollIntoView({behavior:'smooth',block:'start'});
  },[location.hash,loading,dietError,assignedDiets.length]);

  const fetchNutritionLogs = async (aid: string) => {
    const today = format(currentDate, "yyyy-MM-dd");
    const key = `${aid}:${today}`;
    const request = ++logsRequest.current;
    // Refresh do mesmo dia mantém a última leitura; troca de dia não herda número do dia anterior.
    if (logsConfirmedKey.current !== key) { setTodayMeals([]); setConsumed({ calories: 0, protein: 0, carbs: 0, fat: 0 }); }
    setLogsLoading(logsConfirmedKey.current !== key);
    setLogsError(false);
    const { data, error } = await supabase
      .from("nutrition_logs")
      .select("*")
      .eq("athlete_id", aid)
      .eq("date", today)
      .order("created_at", { ascending: true });
    if (request !== logsRequest.current) return;
    setLogsLoading(false);
    if (error) { setLogsError(true); if (!readDietDayCache(aid, today)) toast.error("Não foi possível atualizar o diário alimentar."); return; }
    logsConfirmedKey.current = key;
    const meals = data || [];
    const totals = {
      calories: meals.reduce((s: number, m: any) => s + Number(m.calories || 0), 0),
      protein: meals.reduce((s: number, m: any) => s + Number(m.protein || 0), 0),
      carbs: meals.reduce((s: number, m: any) => s + Number(m.carbs || 0), 0),
      fat: meals.reduce((s: number, m: any) => s + Number(m.fat || 0), 0),
    };
    setTodayMeals(meals);
    setConsumed(totals);
    const existing = readDietDayCache(aid, today);
    writeDietDayCache({
      athleteId: aid, date: today, savedAt: Date.now(), mealsConfirmed: true, dietsConfirmed: existing?.dietsConfirmed,
      assignedDiets: existing?.assignedDiets ?? [], dietMode: existing?.dietMode ?? 'self_guided',
      caloriesGoal: existing?.caloriesGoal ?? null, todayMeals: meals, consumed: totals,
    });
    setCacheSavedAt(Date.now());
  };

  const deleteMeal = async (id: string) => {
    const { error } = await supabase.from("nutrition_logs").delete().eq("id", id).eq("athlete_id", athleteId!);
    if (error) { toast.error("Não foi possível remover a refeição."); return; }
    window.dispatchEvent(new Event("9fit:nutrition-updated"));
    if (athleteId) fetchNutritionLogs(athleteId);
    toast.success("Refeição removida");
  };

  // Fetch assigned diets from database
  const fetchAssignedDiets = async () => {
    const request = ++dietRequest.current;
    if (!athleteId) { setAssignedDiets([]); setLoading(athleteLoading); setDietError(!!athleteError); return; }
    if (!dietsConfirmed.current) setLoading(true); setDietError(false);
    try {
      const [assignment, context] = await withTimeout(Promise.all([
        supabase.from('student_diet_assignments').select('*').eq('student_id', athleteId).eq('is_active', true).order('created_at', { ascending: false }),
        supabase.from('vw_fitpro_diet_context' as any).select('diet_mode,diet_data').eq('athlete_id', athleteId).maybeSingle(),
      ]));
      if (request !== dietRequest.current) return;
      const { data: diets, error } = assignment;
      if (context.error) throw context.error;
      if (error) throw error;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const validDiets = (diets || []).filter(diet => {
        const startDate = parseISO(diet.start_date);
        const endDate = diet.end_date ? parseISO(diet.end_date) : null;
        const startValid = isBefore(startDate, today) || isEqual(startDate, today);
        const endValid = !endDate || isAfter(endDate, today) || isEqual(endDate, today);
        return startValid && endValid;
      });
      dietsConfirmed.current = true;
      setAssignedDiets(validDiets);
      const row = context.data as any;
      const mode = validDiets.length ? 'assigned' : row?.diet_mode === 'inactive' ? 'inactive' : 'self_guided';
      setDietMode(mode);
      const goal = Number(row?.diet_data?.calories_goal || row?.diet_data?.daily_calories || 0);
      setCaloriesGoal(goal > 0 ? goal : null);
      const todayKey = format(new Date(), "yyyy-MM-dd");
      const existing = readDietDayCache(athleteId, todayKey);
      writeDietDayCache({
        athleteId, date: todayKey, savedAt: Date.now(), mealsConfirmed: existing?.mealsConfirmed, dietsConfirmed: true, assignedDiets: validDiets,
        dietMode: mode, caloriesGoal: goal > 0 ? goal : null,
        todayMeals: existing?.todayMeals ?? [],
        consumed: existing?.consumed ?? { calories: 0, protein: 0, carbs: 0, fat: 0 },
      });
      setCacheSavedAt(Date.now());
    } catch (error) {
      if (request !== dietRequest.current) return;
      // Com cache do dia, a tela segue utilizável offline; erro só sem cache.
      if (athleteId && readDietDayCache(athleteId, format(new Date(), "yyyy-MM-dd"))) return;
      if (!dietsConfirmed.current) setDietError(true);
      console.error('Error fetching diets:', error);
      toast.error('Erro ao carregar planos alimentares');
    } finally {
      if (request === dietRequest.current) setLoading(false);
    }
  };

  useEffect(() => { void fetchAssignedDiets(); return () => { ++dietRequest.current; }; }, [athleteId, athleteLoading, athleteError]);

  // Listener para abertura do scanner via evento global
  useEffect(() => {
    const onOpenScanner = () => setShowScanner(true);
    window.addEventListener("9fit:open-food-scanner", onOpenScanner);
    return () => window.removeEventListener("9fit:open-food-scanner", onOpenScanner);
  }, []);

  // Realtime: re-fetch when diet assignments change for this student
  useRealtimeTable(
    { table: "student_diet_assignments", filter: athleteId ? `student_id=eq.${athleteId}` : undefined, enabled: !!athleteId },
    () => fetchAssignedDiets(),
  );

  // Fetch nutrition logs when date changes
  useEffect(() => {
    if (athleteId) fetchNutritionLogs(athleteId);
  }, [athleteId, currentDate]);

  useEffect(() => {
    const refresh = () => { if (athleteId) void fetchNutritionLogs(athleteId); };
    window.addEventListener("9fit:nutrition-updated", refresh);
    return () => window.removeEventListener("9fit:nutrition-updated", refresh);
  }, [athleteId, currentDate]);

  // Realtime: refresh logs when nutrition_logs change
  useRealtimeTable(
    { table: "nutrition_logs", filter: athleteId ? `athlete_id=eq.${athleteId}` : undefined, enabled: !!athleteId },
    () => { if (athleteId) fetchNutritionLogs(athleteId); },
  );

  // Open diet viewer
  const handleOpenDiet = async (diet: DietAssignment) => {
    setSelectedDiet(diet);
    
    if (diet.diet_type === 'link') {
      // For links, just show the dialog with link info
      setDietContent('');
      return;
    }
    
    if (diet.diet_file_url) {
      setLoadingContent(true);
      try {
        const response = await fetch(diet.diet_file_url);
        let content = await response.text();
        
        // Decode HTML entities if content was escaped
        if (content.includes('&lt;') || content.includes('&gt;')) {
          const parser = new DOMParser();
          const doc = parser.parseFromString(`<!doctype html><body>${content}`, 'text/html');
          content = doc.body.textContent || '';
        }
        
        // If content doesn't look like HTML, wrap it
        if (!content.trim().startsWith('<') && !content.trim().startsWith('<!')) {
          content = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: system-ui, sans-serif; padding: 20px; line-height: 1.6; }
  </style>
</head>
<body>
  <pre style="white-space: pre-wrap;">${content}</pre>
</body>
</html>`;
        }
        
        setDietContent(content);
      } catch (error) {
        console.error('Error fetching diet content:', error);
        toast.error('Erro ao carregar conteúdo');
      } finally {
        setLoadingContent(false);
      }
    }
  };

  const logsRead = !athleteId ? 'unread' as const : nutritionRead(logsLoading, logsError, logsConfirmedKey.current === `${athleteId}:${format(currentDate, "yyyy-MM-dd")}`);
  const logsKnown = logsRead === 'ready' || logsRead === 'stale';

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('pt-BR');
  };

  const getTypeBadge = (type: string) => {
    if (type === 'link') {
      return <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-champagne">Link</span>;
    }
    return <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-champagne">Documento</span>;
  };

  return (
    <div className="min-h-screen bg-background" style={{paddingBottom:"calc(15rem + env(safe-area-inset-bottom))"}}>
      {/* Header */}
      <div className="px-5 pt-6 pb-4 flex items-center justify-between">
        <button 
          onClick={() => setCurrentDate(d => new Date(d.setDate(d.getDate() - 1)))}
          className="p-2 hover:bg-muted rounded-sm transition-colors"
        >
          <ChevronLeft className="w-5 h-5 text-foreground" />
        </button>
        <div className="text-center">
          <h1 className="font-serif italic text-2xl text-foreground capitalize">
            {format(currentDate, "EEEE, d 'de' MMMM", { locale: ptBR })}
          </h1>
        </div>
        <button 
          onClick={() => setCurrentDate(d => new Date(d.setDate(d.getDate() + 1)))}
          className="p-2 hover:bg-muted rounded-sm transition-colors"
        >
          <ChevronRight className="w-5 h-5 text-foreground" />
        </button>
      </div>

      {cacheSavedAt && isDayCacheStale({ savedAt: cacheSavedAt }) && (
        <p role="status" className="px-5 mb-2 text-xs text-muted-foreground">
          Leitura salva neste aparelho às {format(new Date(cacheSavedAt), "HH:mm")} — atualiza quando houver conexão.
        </p>
      )}
      <div className="px-4 mb-4"><NutritionTodaySummary interactive date={format(currentDate, "yyyy-MM-dd")} /></div>
      <ExternalNutritionApps />
      {loading ? (
        <div className="px-5">
          <DietaSkeleton />
        </div>
      ) : dietError ? <div role="alert" className="px-5"><p>Não foi possível confirmar seu plano alimentar.</p><Button onClick={() => void fetchAssignedDiets()}>Tentar novamente</Button></div> : assignedDiets.length === 0 ? (
        <div id="plano-alimentar" className="px-5 space-y-5 scroll-mt-4">
          {/* Scanner de Alimentos IA Banner */}
          <div className="rounded-3xl border border-white/10 bg-background p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center text-primary shrink-0">
                <ScanLine className="w-5 h-5 animate-pulse" />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-mono uppercase tracking-wider text-primary font-bold block">
                  Scanner
                </span>
                <p className="font-serif italic text-xl text-foreground truncate">Escanear prato</p>
                              </div>
            </div>
            <Button
              size="sm"
              onClick={() => setShowScanner(true)}
              className="min-h-11 rounded-full bg-primary px-5 text-primary-foreground font-bold shrink-0 text-sm cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 mr-1.5" />
              Escanear
            </Button>
          </div>

          <div className="border-t border-white/10 py-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Modo {dietMode === "self_guided" ? "autoguiado" : "sem plano ativo"}</p>
            <h2 className="font-serif italic text-3xl text-foreground mt-1">Consistência alimentar</h2>
                      </div>
          <div className="rounded-3xl border border-white/10 bg-background p-5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">Hoje</span>
              <div className="flex items-center gap-1.5">
                <Button onClick={() => setShowScanner(true)} className="min-h-11 rounded-full bg-primary px-5 text-primary-foreground font-bold text-sm">
                  <Camera className="w-3.5 h-3.5 mr-1" />Escanear
                </Button>
                <Button variant="ghost" onClick={() => setShowLogForm(true)} className="min-h-11 text-sm text-primary underline underline-offset-4">
                  <Plus className="w-3 h-3 mr-1" />Manual
                </Button>
              </div>
            </div>
            {logsKnown ? <p className="font-serif italic text-7xl leading-none text-foreground mt-3">{todayMeals.some(m=>m.calories!=null) ? consumed.calories : "—"}<span className="ml-2 text-xl text-champagne">kcal registradas</span></p>
              : logsRead === 'loading' ? <div aria-label="Lendo o diário alimentar" className="h-8 w-32 mt-2 bg-muted rounded-sm animate-shimmer" />
              : <p className="text-sm text-muted-foreground mt-2">Diário não confirmado. <button className="text-primary font-semibold underline" onClick={() => athleteId && void fetchNutritionLogs(athleteId)}>Tentar novamente</button></p>}
            {caloriesGoal ? <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne">Meta {caloriesGoal} kcal</p> : null}
          </div>
        </div>
      ) : (
        <div id="plano-alimentar" className="px-5 space-y-6 scroll-mt-4">
          {/* Scanner de Alimentos IA Banner */}
          <div className="rounded-3xl border border-white/10 bg-background p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center text-primary shrink-0">
                <ScanLine className="w-5 h-5 animate-pulse" />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-mono uppercase tracking-wider text-primary font-bold block">
                  Scanner
                </span>
                <p className="font-serif italic text-xl text-foreground truncate">Escanear prato</p>
                              </div>
            </div>
            <Button
              size="sm"
              onClick={() => setShowScanner(true)}
              className="min-h-11 rounded-full bg-primary px-5 text-primary-foreground font-bold shrink-0 text-sm cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 mr-1.5" />
              Escanear
            </Button>
          </div>

          {/* Assigned Diets Section */}
          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary mb-3 flex items-center gap-2">
              <Utensils className="w-4 h-4 text-primary" />
              Meus Planos Alimentares
            </h2>
            
            <div className="space-y-3">
              {assignedDiets.map((diet) => (
                <div
                  key={diet.id}
                  className="rounded-3xl border border-white/10 bg-background p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-serif italic text-2xl text-foreground">{dietPlanName(diet.diet_name)}</h3>
                        {getTypeBadge(diet.diet_type)}
                      </div>
                      
                      <p className="text-xs text-muted-foreground mb-2">{dietPlanSourceLine(diet.diet_name)}</p>
                      {diet.diet_description && (
                        <p className="text-sm text-muted-foreground mb-2">
                          {diet.diet_description}
                        </p>
                      )}
                      
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          Desde {formatDate(diet.start_date)}
                        </span>
                        {diet.end_date && (
                          <span>até {formatDate(diet.end_date)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <Button
                    onClick={() => handleOpenDiet(diet)}
                    className="min-h-11 rounded-full bg-primary px-6 text-primary-foreground font-bold hover:bg-primary/90"
                  >
                    Ver plano
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Daily Nutrition Tracking */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary flex items-center gap-2">
                <Flame className="w-4 h-4 text-primary" />
                Acompanhamento Diário
              </h2>
              <div className="flex items-center gap-1.5">
                <Button onClick={() => setShowScanner(true)} className="min-h-11 rounded-full bg-primary px-5 text-primary-foreground font-bold text-sm cursor-pointer">
                  <Camera className="w-3.5 h-3.5 mr-1" />Escanear
                </Button>
                <Button variant="ghost" onClick={() => setShowLogForm(true)} className="min-h-11 text-sm text-primary underline underline-offset-4 cursor-pointer">
                  <Plus className="w-3 h-3 mr-1" />Manual
                </Button>
              </div>
            </div>

            {/* Calorie Progress Bar */}
            <div className="rounded-3xl border border-white/10 bg-background p-5 mb-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">Consumo registrado hoje</p>
              <p className="mt-2 font-serif italic text-7xl leading-none text-foreground">{logsKnown && todayMeals.some(m=>m.calories!=null) ? consumed.calories : '—'}<span className="ml-2 text-xl text-champagne">kcal{caloriesGoal?` de ${caloriesGoal}`:''}</span></p>
              <div className="mt-4 h-px w-full bg-white/15">
                <div
                  className="h-px transition-all duration-500"
                  style={{ width: `${logsKnown && caloriesGoal?Math.min(100, (consumed.calories / caloriesGoal) * 100):0}%`, background: "hsl(var(--champagne))" }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Proteína</p>
                  <p className="font-serif italic text-2xl text-foreground">{logsKnown && todayMeals.some(m=>m.protein!=null) ? `${consumed.protein}g` : '—'}</p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Carbs</p>
                  <p className="font-serif italic text-2xl text-foreground">{logsKnown && todayMeals.some(m=>m.carbs!=null) ? `${consumed.carbs}g` : '—'}</p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Gordura</p>
                  <p className="font-serif italic text-2xl text-foreground">{logsKnown && todayMeals.some(m=>m.fat!=null) ? `${consumed.fat}g` : '—'}</p>
                </div>
              </div>
            </div>

            {/* Today's meals */}
            {!logsKnown ? (
              <div className="border-t border-white/10 py-4 text-center">
                {logsRead === 'loading'
                  ? <p role="status" className="text-xs text-muted-foreground">Lendo as refeições do dia…</p>
                  : <p className="text-xs text-muted-foreground">Refeições não confirmadas. <button className="text-primary font-semibold underline" onClick={() => athleteId && void fetchNutritionLogs(athleteId)}>Tentar novamente</button></p>}
              </div>
            ) : todayMeals.length > 0 ? (
              <div className="space-y-2">
                {todayMeals.map((meal) => (
                  <div key={meal.id} className="flex items-center justify-between gap-3 border-t border-white/[0.06] py-3 pr-20">
                    <div>
                      <p className="text-sm">{meal.meal_name}</p>
                      <p className="text-[10px] text-muted-foreground">{meal.calories==null?"Sem kcal informadas":meal.calories+" kcal"}</p>
                    </div>
                    <button aria-label="Excluir refeição" onClick={() => deleteMeal(meal.id)} className="min-h-11 shrink-0 px-2 text-muted-foreground hover:text-foreground transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="border-t border-white/10 py-4 text-center">
                <p className="text-xs text-muted-foreground">Nenhuma refeição registrada hoje</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Diet Viewer Dialog */}
      <Dialog open={!!selectedDiet} onOpenChange={() => setSelectedDiet(null)}>
        <DialogContent className="max-w-[100vw] w-full h-[100dvh] p-0 m-0 bg-dark-900 text-foreground rounded-none border-none">
          {/* Header */}
          <div className="flex items-center justify-between p-3 border-b border-primary/20 bg-dark-900 flex-shrink-0">
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-sm truncate">{dietPlanName(selectedDiet?.diet_name)}</h3>
              <p className="text-xs text-muted-foreground">
                {selectedDiet?.diet_type === 'link' ? 'Link externo' : 'Plano alimentar'}
              </p>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {selectedDiet?.diet_type === 'link' && selectedDiet.diet_file_url && (
                <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                  <a 
                    href={selectedDiet.diet_file_url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </Button>
              )}
              <Button 
                variant="ghost" 
                size="icon"
                className="h-8 w-8"
                onClick={() => setSelectedDiet(null)}
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>
          
          {/* Content */}
          <div className="flex-1 overflow-auto bg-dark-900" style={{ height: 'calc(100dvh - 60px)' }}>
            {loadingContent ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
              </div>
            ) : selectedDiet?.diet_type === 'link' ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-8">
                <Globe className="w-20 h-20 text-muted-foreground mb-6" />
                <h3 className="text-xl font-bold mb-2">Link Externo</h3>
                <p className="text-muted-foreground mb-6 max-w-md">
                  Este plano alimentar está hospedado em um link externo.
                </p>
                <Button asChild size="lg">
                  <a 
                    href={selectedDiet?.diet_file_url || ''} 
                    target="_blank" 
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="w-5 h-5 mr-2" />
                    Abrir Plano Alimentar
                  </a>
                </Button>
              </div>
            ) : (
              <iframe
                srcDoc={injectMobileViewport(dietContent)}
                className="w-full h-full border-0"
                sandbox="allow-same-origin"
                title="Plano Alimentar"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Nutrition Log Form */}
      {athleteId && (
        <NutritionLogForm
          open={showLogForm}
          onClose={() => setShowLogForm(false)}
          athleteId={athleteId}
          date={format(currentDate,"yyyy-MM-dd")}
          onSaved={() => { setCurrentDate(new Date()); if (athleteId) void fetchNutritionLogs(athleteId); }}
        />
      )}

      {/* Food Scanner Modal */}
      {athleteId && (
        <FoodScannerModal
          open={showScanner}
          onClose={() => setShowScanner(false)}
          athleteId={athleteId}
          onSaved={() => { setCurrentDate(new Date()); if (athleteId) void fetchNutritionLogs(athleteId); }}
        />
      )}

      {/* FAB único: registrar. Câmera já é o primário do banner Scanner.
          Safe-area + padding inferior da página: nada fica coberto. */}
      {athleteId && !showScanner && !showLogForm && (
        <button
          onClick={() => setShowLogForm(true)}
          aria-label="Registrar refeição manualmente"
          className="fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl transition-transform hover:scale-105"
          style={{ bottom: "calc(6rem + env(safe-area-inset-bottom))" }}
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      <BottomNavigation />
    </div>
  );
}
