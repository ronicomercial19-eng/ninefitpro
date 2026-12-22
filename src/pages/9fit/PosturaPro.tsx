import { useEffect, useState } from "react";
import { Activity, Loader2, Upload, ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { PosturaResult, isPosturaResult } from "@/components/postura/PosturaResult";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { goBackOrHome } from "@/lib/ninefitNavigation";
import { analyzePostureLocally, persistLocalPostureResult } from "@/lib/posturaLocalAnalysis";

const SIDES = ["front", "back", "left", "right"] as const;
type Side = (typeof SIDES)[number];

export default function NineFitPosturaPro() {
  const { user } = useAuth();
  return <PostureSession key={user?.id ?? "guest"} />;
}

function PostureSession() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [files, setFiles] = useState<Partial<Record<Side, File>>>({});
  const [readState, setReadState] = useState<"loading" | "error" | "ready">("loading");
  const [scans, setScans] = useState<any[]>([]);
  const selected = SIDES.filter(side => files[side]).length;
  const [saving, setSaving] = useState(false);

  async function load() {
    if (!user) return setReadState("error");
    setReadState("loading");
    const { data: athleteId, error: identityError } = await supabase.rpc(
      "fn_current_athlete_id",
    );
    if (identityError) {
      setReadState("error");
      toast.error("Não foi possível confirmar seu perfil.");
      return;
    }
    let query = supabase
      .from("postura_scans")
      .select("id,status,created_at,result");
    query = athleteId
      ? query.or(`user_id.eq.${user.id},athlete_id.eq.${athleteId}`)
      : query.eq("user_id", user.id);
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) {
      setReadState("error");
      toast.error("Não foi possível carregar suas análises.");
      return;
    }
    setScans((data as any[]) || []);
    setReadState("ready");
  }
  useEffect(() => {
    setFiles({});
    setScans([]);
    void load();
  }, [user?.id]);

  async function submit() {
    if (!user) return toast.error("Faça login para continuar");
    const missing = SIDES.filter((side) => !files[side]);
    if (missing.length) return toast.error(`Envie: ${missing.join(", ")}`);
    setSaving(true);
    try {
      const urls: Record<string, string> = {};
      for (const side of SIDES) {
        const file = files[side]!;
        const path = `${user.id}/${crypto.randomUUID()}_${side}.${file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "").slice(0, 6) || "jpg"}`;
        const { error } = await supabase.storage
          .from("assessments")
          .upload(path, file, { upsert: true });
        if (error) throw error;
        urls[`${side}_url`] = path;
      }
      const { data: scan, error } = await supabase
        .from("postura_scans" as any)
        .insert({ user_id: user.id, ...urls, status: "pending" })
        .select("id")
        .single();
      if (error) throw error;
      const scanId = (scan as any).id;
      const { error: fnError } = await supabase.functions.invoke(
        "postura-pro-scan",
        { body: { scan_id: scanId } },
      );
      if (fnError) {
        const result = await analyzePostureLocally(files as Record<Side, Blob>);
        await persistLocalPostureResult(supabase, scanId, result);
      }
      const { data: confirmed, error: readError } = await supabase.from("postura_scans" as any)
        .select("status,result").eq("id", scanId).single();
      const savedScan = confirmed as unknown as { status: string; result?: { source?: string } };
      if (readError || savedScan?.status !== "done" || !savedScan.result) {
        toast.info("Análise ainda sem confirmação. Acompanhe pelo histórico.");
      } else {
        toast.success(savedScan.result.source === "local_client_fallback"
          ? "Triagem local salva no histórico. Confirme com seu profissional."
          : "Análise postural concluída");
      }
      setFiles({});
      await load();
    } catch (error: any) {
      await load();
      toast.error("Não foi possível confirmar a análise. Consulte o histórico antes de repetir.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-background pb-32 text-foreground">
      <div className="px-4 pt-6 flex items-center gap-3">
        <button
          type="button"
          aria-label="Voltar"
          onClick={() => goBackOrHome(navigate)}
          className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <p className="text-[10px] tracking-[0.3em] text-primary">
            9FIT // POSTURA PRO
          </p>
          <h1 className="text-3xl font-display">Análise Postural</h1>
        </div>
      </div>
      <p className="px-4 mt-2 text-sm text-muted-foreground">
        1. Enquadre o corpo inteiro, com boa iluminação e fundo livre.
        Use a mesma distância da câmera nos quatro ângulos.
      </p>
      <p className="px-4 mt-3 text-sm" role="status">
        2. Selecione as fotos · {selected} de {SIDES.length} prontas. Toque em uma foto para substituí-la.
      </p>
      <div className="mx-4 mt-6 grid grid-cols-2 gap-3">
        {SIDES.map((side) => (
          <label
            key={side}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center cursor-pointer"
          >
            <Upload className="mx-auto mb-2 text-primary" />
            <span className="text-xs uppercase">
              {side === "front"
                ? "Frente"
                : side === "back"
                  ? "Costas"
                  : side === "left"
                    ? "Lado esquerdo"
                    : "Lado direito"}
            </span>
            {files[side] && (
              <p className="mt-2 truncate text-[10px] text-emerald-400">
                ✓ {files[side]!.name}
              </p>
            )}
            <input
              disabled={saving}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) =>
                e.target.files?.[0] &&
                setFiles((current) => ({
                  ...current,
                  [side]: e.target.files![0],
                }))
              }
            />
          </label>
        ))}
      </div>
      <button
        onClick={submit}
        disabled={saving || selected !== SIDES.length}
        className="mx-4 mt-5 w-[calc(100%-2rem)] rounded-2xl bg-primary py-4 text-primary-foreground font-semibold flex items-center justify-center gap-2"
      >
        {saving ? <Loader2 className="animate-spin" /> : <Activity />}{" "}
        {saving ? "Enviando…" : "Analisar postura"}
      </button>
      <div className="mx-4 mt-8">
        <h2 className="text-xl font-display mb-3">3. Acompanhe o resultado</h2>
        <button type="button" className="mb-3 text-sm text-primary underline" disabled={saving} onClick={() => void load()}>Atualizar análises</button>
        {readState === "loading" ? <p role="status">Consultando suas análises…</p>
          : readState === "error" ? <p role="alert">Não foi possível consultar o histórico. Tente atualizar.</p>
          : scans.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma análise realizada.
          </p>
        ) : (
          scans.map((scan) => (
            <article
              key={scan.id}
              className="mb-3 rounded-xl border border-white/10 p-4"
            >
              <div className="flex items-center gap-3">
                <Activity className="shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-semibold">
                    {scan.status === "done"
                      ? "Análise concluída"
                      : scan.status === "error" || scan.status === "unavailable"
                        ? "Análise indisponível"
                        : "Processando análise"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(scan.created_at).toLocaleString("pt-BR")}
                  </p>
                </div>
              </div>
              {scan.status === "done" && scan.result && (
                <div className="mt-4 space-y-3">
                  {isPosturaResult(scan.result) ? (
                    <PosturaResult result={scan.result} variant="aluno" />
                  ) : (
                    <p className="text-sm">
                      {typeof scan.result.summary === "string"
                        ? scan.result.summary
                        : "Resultado da análise postural"}
                    </p>
                  )}
                  {Array.isArray(scan.result.findings) && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
                        Pontos observados
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {scan.result.findings.map(
                          (finding: any, index: number) => (
                            <li
                              key={`${finding.region ?? "item"}-${index}`}
                              className="rounded-lg bg-white/5 p-3 text-sm"
                            >
                              <span className="font-medium">
                                {finding.region ?? "Observação"}
                              </span>
                              {finding.severity && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  · {finding.severity}
                                </span>
                              )}
                              {finding.note && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {finding.note}
                                </p>
                              )}
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(scan.result.recommendations) && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
                        Sugestões educativas
                      </h3>
                      <ul className="mt-2 list-inside list-disc space-y-1 text-sm">
                        {scan.result.recommendations.map(
                          (recommendation: unknown, index: number) =>
                            typeof recommendation === "string" ? (
                              <li key={index}>{recommendation}</li>
                            ) : null,
                        )}
                      </ul>
                    </div>
                  )}
                  {!isPosturaResult(scan.result) && (
                    <p className="text-xs text-muted-foreground">
                      Leitura educativa, não substitui avaliação profissional.
                    </p>
                  )}
                </div>
              )}
              {(scan.status === "error" || scan.status === "unavailable") && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-amber-300">
                    A análise não foi concluída. Nenhum resultado foi inferido.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Suas fotos continuam associadas ao registro. Envie uma nova
                    análise quando o serviço estiver disponível.
                  </p>
                </div>
              )}
            </article>
          ))
        )}
      </div>
      <BottomNavigation />
    </div>
  );
}
