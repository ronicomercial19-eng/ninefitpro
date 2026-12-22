import { useState } from "react";
import { appUpdate } from "@/lib/appUpdate";
import { Button } from "@/components/ui/button";

export function AppRelease() {
  const [status, setStatus] = useState<"idle" | "checking" | "current" | "different" | "error">("idle");
  const date = new Date(__APP_RELEASE__);
  const version = /^\d{4}-\d{2}-\d{2}T/.test(__APP_RELEASE__) && Number.isFinite(date.getTime())
    ? date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " (Brasília)"
    : __APP_RELEASE__.slice(0, 10);

  async function check() {
    setStatus("checking");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`/release.json?t=${Date.now()}`, {
        cache: "no-store", credentials: "omit", signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const { release } = await response.json();
      if (typeof release !== "string" || !release.trim()) throw new Error();
      setStatus(release === __APP_RELEASE__ ? "current" : "different");
    } catch {
      setStatus("error");
    } finally {
      clearTimeout(timer);
    }
  }

  if (import.meta.env.DEV) return null;
  return (
    <section className="rounded-2xl border bg-card/70 p-5 space-y-2 text-sm">
      <h2 className="font-semibold">Versão do aplicativo</h2>
      <p className="text-muted-foreground">{version}</p>
      <div role="status">
        {status === "current" && "Você está usando a versão publicada."}
        {status === "different" && "A versão publicada mudou. Salve suas alterações antes de recarregar."}
        {status === "error" && "Não foi possível conferir a versão. Tente novamente."}
      </div>
      {status === "different" ? (
        <Button type="button" onClick={() => appUpdate.requestReload()}>Recarregar aplicativo</Button>
      ) : (
        <Button type="button" variant="outline" disabled={status === "checking"} onClick={check}>
          {status === "checking" ? "Verificando…" : "Verificar atualizações"}
        </Button>
      )}
    </section>
  );
}
