import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { Switch } from "@/components/ui/switch";
import {
  normalizePushPreferences, serializePushPreferences, type PushPreferences,
} from "@/lib/pushPreferences";

const CATEGORIES: { key: keyof PushPreferences["categories"]; label: string }[] = [
  { key: "treino", label: "Treino" },
  { key: "refeicao", label: "Refeição" },
  { key: "agua", label: "Água" },
  { key: "mente", label: "Pausa mental" },
  { key: "resgate", label: "Volta quando sumir" },
  { key: "mensagens", label: "Mensagens" },
  // Comercial desligado por padrão (decisão do Roni pendente); o aluno
  // pode ligar, nunca vem ligado sozinho.
  { key: "comercial", label: "Comercial (ofertas)" },
];

/**
 * Push neste aparelho + categorias + horário de silêncio.
 * A permissão do navegador só é pedida no clique de ativar.
 * Preferências persistem em profiles.notification_preferences (mesma
 * leitura que a Edge Function send-push usa para filtrar o envio).
 */
export function PushPreferencesCard() {
  const { user } = useAuth();
  const push = usePushNotifications();
  const [prefs, setPrefs] = useState<PushPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const stored = useRef<Record<string, unknown>>({});
  const owner = useRef(user?.id);
  owner.current = user?.id;

  useEffect(() => {
    if (!user?.id) { setPrefs(null); return; }
    const uid = user.id;
    void supabase.from("profiles").select("notification_preferences")
      .eq("user_id", uid).maybeSingle()
      .then(({ data, error }) => {
        if (owner.current !== uid) return;
        stored.current = (!error && data?.notification_preferences && typeof data.notification_preferences === "object")
          ? data.notification_preferences as Record<string, unknown> : {};
        setPrefs(normalizePushPreferences(stored.current));
      });
  }, [user?.id]);

  const save = async (next: PushPreferences) => {
    if (!user?.id || saving) return;
    const uid = user.id;
    const previous = prefs;
    setPrefs(next);
    setSaving(true);
    const merged = { ...stored.current, ...serializePushPreferences(next) };
    const { error } = await supabase.from("profiles")
      .update({ notification_preferences: merged })
      .eq("user_id", uid).select("user_id").single();
    setSaving(false);
    if (owner.current !== uid) return;
    if (error) {
      setPrefs(previous);
      toast.error("Não foi possível salvar a preferência. Tente novamente.");
      return;
    }
    stored.current = merged;
  };

  const status = !push.supported
    ? push.unsupportedReason === "ios_install_required"
      ? "No iPhone, instale o app na tela inicial (Compartilhar → Adicionar à Tela de Início) e abra por lá para ativar push."
      : "Este navegador não suporta notificações push."
    : push.permission === "denied"
      ? "Permissão negada neste aparelho. Libere nas configurações do navegador/app e volte aqui."
      : push.subscribed
        ? "Ativo neste aparelho."
        : "Inativo neste aparelho.";

  return (
    <section aria-label="Notificações push" className="glass-mission rounded-xl p-4 space-y-4 mb-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-display text-foreground flex items-center gap-2">
            {push.subscribed ? <Bell className="h-4 w-4 text-primary" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
            Push neste aparelho
          </h2>
          <p className="text-[11px] text-muted-foreground mt-1">{status}</p>
        </div>
        {push.supported && push.permission !== "denied" && (
          <button
            type="button"
            disabled={push.loading}
            onClick={() => void (push.subscribed ? push.unsubscribe() : push.subscribe())}
            className="shrink-0 rounded-lg bg-primary px-3 py-2 text-[11px] font-semibold text-primary-foreground disabled:opacity-50"
          >
            {push.loading ? "Atualizando…" : push.subscribed ? "Desativar" : "Ativar"}
          </button>
        )}
      </div>

      {push.subscribed && (
        <button
          type="button"
          onClick={() => void push.testLocal()}
          className="flex items-center gap-1.5 text-[11px] font-semibold text-primary underline underline-offset-2"
        >
          <Send className="h-3.5 w-3.5" /> Enviar teste neste aparelho
        </button>
      )}

      {prefs && (
        <>
          <div className="space-y-2">
            {CATEGORIES.map(({ key, label }) => (
              <label key={key} className="flex items-center justify-between gap-3 text-sm text-foreground">
                {label}
                <Switch
                  checked={prefs.categories[key]}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    void save({ ...prefs, categories: { ...prefs.categories, [key]: checked } })}
                  aria-label={`Push de ${label}`}
                />
              </label>
            ))}
          </div>

          <div className="space-y-2 border-t border-primary/10 pt-3">
            <label className="flex items-center justify-between gap-3 text-sm text-foreground">
              Horário do treino
              <input
                type="time" value={prefs.schedule.trainingTime ?? ""} disabled={saving}
                onChange={(e) =>
                  void save({ ...prefs, schedule: { ...prefs.schedule, trainingTime: e.target.value || null } })}
                className="rounded-md bg-background px-2 py-1 text-foreground"
                aria-label="Horário fixo do treino"
              />
            </label>
            <p className="text-[11px] text-muted-foreground">
              Com horário definido, aviso 2h antes e na hora. Máximo de{" "}
              {prefs.schedule.dailyCap} push por dia, silêncio das{" "}
              {prefs.schedule.quietStart} às {prefs.schedule.quietEnd} — e o que
              você já registrou não gera aviso.
            </p>
          </div>

          <div className="space-y-2 border-t border-primary/10 pt-3">
            <label className="flex items-center justify-between gap-3 text-sm text-foreground">
              Horário de silêncio
              <Switch
                checked={prefs.quietHours.enabled}
                disabled={saving}
                onCheckedChange={(checked) =>
                  void save({ ...prefs, quietHours: { ...prefs.quietHours, enabled: checked } })}
                aria-label="Horário de silêncio"
              />
            </label>
            {prefs.quietHours.enabled && (
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span>Das</span>
                <input
                  type="time" value={prefs.quietHours.start} disabled={saving}
                  onChange={(e) => e.target.value &&
                    void save({ ...prefs, quietHours: { ...prefs.quietHours, start: e.target.value } })}
                  className="rounded-md bg-background px-2 py-1 text-foreground"
                  aria-label="Início do silêncio"
                />
                <span>às</span>
                <input
                  type="time" value={prefs.quietHours.end} disabled={saving}
                  onChange={(e) => e.target.value &&
                    void save({ ...prefs, quietHours: { ...prefs.quietHours, end: e.target.value } })}
                  className="rounded-md bg-background px-2 py-1 text-foreground"
                  aria-label="Fim do silêncio"
                />
                <span>({prefs.quietHours.timezone})</span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
