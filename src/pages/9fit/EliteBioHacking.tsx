import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Activity, Brain, Droplet, FileUp, HeartPulse, Moon, Pill, ShieldCheck, Trash2, Wind, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

const PROTOCOLS = [
  { icon: Moon, title: "Sono Profundo", desc: "Otimização REM + temperatura", category: "sleep" },
  { icon: HeartPulse, title: "HRV Training", desc: "Coerência cardíaca · 5min/dia", category: "recovery" },
  { icon: Wind, title: "Respiração 4-7-8", desc: "Sistema parassimpático", category: "recovery" },
  { icon: Droplet, title: "Hidratação Hidro", desc: "Eletrólitos + minerais", category: "energy" },
  { icon: Pill, title: "Stack Cognitivo", desc: "Suplementação focada", category: "energy" },
  { icon: Brain, title: "Neurofeedback", desc: "Foco profundo · 25min", category: "performance" },
  { icon: Zap, title: "Crioterapia", desc: "Banho gelado · 3 min", category: "recovery" },
  { icon: Activity, title: "Mobilidade Elite", desc: "Rotina diária · 10min", category: "performance" },
];

type Biomarker = { name: string; value: string | number; unit?: string; reference?: string; status?: string };
type Reading = { id: string; file_path: string; file_name: string; summary?: string; biomarkers: Biomarker[]; alerts: string[]; created_at: string };

const STATUS_LABEL: Record<string, string> = { dentro: "Dentro da faixa", acima: "Acima da faixa", abaixo: "Abaixo da faixa", sem_referencia: "Sem referência no exame" };

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function EliteBioHackingPage() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [readings, setReadings] = useState<Reading[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await (supabase.from("exam_readings" as any) as any)
      .select("*").order("created_at", { ascending: false }).limit(10);
    setAvailable(!error);
    if (error) return;
    setReadings((data as Reading[]) ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function onFile(file: File | undefined) {
    if (!file || busy || !available) return;
    if (!consent) { toast.error("Marque o consentimento para enviar o exame."); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error("Envie foto ou print JPEG, PNG ou WebP do exame."); return; }
    if (file.size > 6 * 1024 * 1024) { toast.error("Arquivo acima de 6 MB."); return; }
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Entre novamente para enviar o exame.");
      const ext = file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `${user.id}/${Date.now()}-exame.${ext}`;
      const { error: upError } = await supabase.storage.from("exam-files").upload(path, file, { contentType: file.type });
      if (upError) throw new Error("Não foi possível guardar o exame. Tente novamente.");
      const imageBase64 = await fileToDataUrl(file);
      const { data, error } = await supabase.functions.invoke("exam-reading", {
        body: { imageBase64, filePath: path, fileName: file.name, consent: true },
      });
      if (error || !(data as any)?.success) throw new Error((data as any)?.error || "Leitura indisponível agora.");
      toast.success("Exame lido. Confira os biomarcadores abaixo.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o exame agora.");
    } finally { setBusy(false); if (inputRef.current) inputRef.current.value = ""; }
  }

  async function remove(reading: Reading) {
    const { error: fileError } = await supabase.storage.from("exam-files").remove([reading.file_path]);
    if (fileError) { toast.error("Não foi possível apagar o arquivo."); return; }
    const { data, error } = await (supabase.from("exam_readings" as any) as any).delete().eq("id", reading.id).select("id").single();
    if (error || !data) { toast.error("Não foi possível confirmar a exclusão da leitura. Tente novamente."); return; }
    toast.success("Exame apagado.");
    await load();
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="px-4 pt-6 pb-3">
        <p className="text-[10px] tracking-[0.4em] text-primary/80">NINE / BIOHACKING</p>
        <h1 className="text-4xl mt-1">Leitura de exame</h1>
        <p className="text-xs text-muted-foreground mt-1">Envie foto do exame. A IA transcreve os biomarcadores e aponta o que está fora da faixa impressa.</p>
      </div>

      <div className="px-4">
        <Card className="border-primary/30">
          <CardContent className="p-4 space-y-3">
            {available === false && <p role="status">Leitura de exames indisponível. <button type="button" className="underline" onClick={() => void load()}>Tentar novamente</button></p>}
            <label className="flex gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
              <span>Autorizo o tratamento do meu exame (dado sensível de saúde, LGPD) só para esta leitura, guardado em área privada da minha conta. Posso apagar quando quiser.</span>
            </label>
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button className="w-full" disabled={!available || !consent || busy} onClick={() => inputRef.current?.click()}>
              <FileUp className="w-4 h-4 mr-2" /> {busy ? "Lendo exame…" : "Enviar exame"}
            </Button>
            <p className="flex gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Leitura informativa, não é diagnóstico nem prescrição. Resultado fora da faixa: converse com seu médico ou profissional de saúde.
            </p>
          </CardContent>
        </Card>
      </div>

      {readings.map((reading) => (
        <div key={reading.id} className="px-4 mt-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{reading.file_name}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(reading.created_at).toLocaleString("pt-BR")}</p>
                </div>
                <button aria-label="Apagar exame" onClick={() => void remove(reading)} className="text-muted-foreground">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {reading.summary ? <p className="text-xs mt-2">{reading.summary}</p> : null}
              <div className="mt-3 divide-y divide-border">
                {(reading.biomarkers ?? []).map((b, i) => (
                  <div key={i} className="py-2 flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-sm">{b.name}</p>
                      <p className="text-[11px] text-muted-foreground">{b.reference ? `Ref. ${b.reference} · ` : ""}{STATUS_LABEL[b.status ?? "sem_referencia"]}</p>
                    </div>
                    <p className="text-lg">{b.value}{b.unit ? <span className="text-xs text-muted-foreground"> {b.unit}</span> : null}</p>
                  </div>
                ))}
              </div>
              {(reading.alerts ?? []).map((alert, i) => (
                <p key={i} className="text-xs mt-2 text-primary">{alert}</p>
              ))}
            </CardContent>
          </Card>
        </div>
      ))}

      <div className="px-4 mt-6 grid grid-cols-2 gap-3">
        {PROTOCOLS.map((p, i) => (
          <motion.div key={p.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Link to={`/9fit/protocols/${p.category}`}>
              <Card className="border-primary/20">
                <CardContent className="p-4">
                  <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center mb-2">
                    <p.icon className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-sm uppercase">{p.title}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{p.desc}</p>
                </CardContent>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
      <BottomNavigation />
    </div>
  );
}
