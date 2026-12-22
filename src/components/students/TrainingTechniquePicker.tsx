import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { TrainingTechnique } from "../../../supabase/functions/_shared/trainingTechniqueContract";

export function TrainingTechniquePicker({ value, onChange, disabled = false }: {
  value: string[]; onChange: (ids: string[]) => void; disabled?: boolean;
}) {
  const { user } = useAuth();
  const catalog = useQuery({
    queryKey: ["smartreino-techniques", user?.id], enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, error } = await (supabase as SupabaseClient).from("smart_treino_techniques")
        .select("id,name,category,description,source_reference,examples,source_document,source_sha256,updated_at")
        .eq("is_active", true).order("category").order("name").abortSignal(signal);
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as TrainingTechnique[];
    },
  });
  return <fieldset disabled={disabled} className="space-y-2 rounded border p-3">
    <legend className="px-1 text-sm font-semibold">Técnicas da base</legend>
    <p className="text-xs text-muted-foreground">Sem seleção, o sistema considera a base automaticamente. Marque técnicas para priorizá-las na geração, conforme fase, preferências, PDI e histórico.</p>
    {catalog.isPending && <p role="status" className="text-sm">Carregando técnicas…</p>}
    {catalog.isError && <p role="alert" className="text-sm">Não foi possível carregar as técnicas. <button type="button" className="underline" onClick={() => void catalog.refetch()}>Tentar novamente</button></p>}
    {(Array.isArray(catalog.data) ? catalog.data : []).map(technique => <label key={technique.id} className="flex items-start gap-2 text-sm">
      <input className="mt-1" type="checkbox" checked={value.includes(technique.id)} onChange={event => onChange(event.target.checked ? [...value, technique.id] : value.filter(id => id !== technique.id))} />
      <span><span className="font-medium">{technique.name}</span><span className="block text-xs text-muted-foreground">{technique.description}</span></span>
    </label>)}
  </fieldset>;
}
