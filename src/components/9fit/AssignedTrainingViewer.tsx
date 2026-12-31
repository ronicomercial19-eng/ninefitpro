import { ArrowLeft } from 'lucide-react';
import { PrescriptionPhaseDetails } from './PrescriptionPhaseDetails';
import { privatePlanPath, downloadPlan } from "@/lib/privateMedia";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AssignedTraining, trainingMedia } from "@/lib/assignedProtocols";
import { formatWorkoutDose, normalizeExerciseDisplayName } from "@/lib/workoutDose";

export function AssignedTrainingViewer({
  training,
  onBack,
}: {
  training: AssignedTraining;
  onBack: () => void;
}) {
  const media = trainingMedia(training);
  const [html, setHtml] = useState<string | null>(media.html);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [model, setModel] = useState<{
    description?: string;
    goal?: string;
    duration?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let objectUrl: string | null = null;
    const controller = new AbortController();
    setHtml(media.html);
    setError(false);
    setLoading(false);
    setResolvedUrl(media.url);
    const raw =
      training.periodization_file_url || training.training_data?.file_path;
    if (media.kind === "pdf" && raw && privatePlanPath(raw)) {
      setResolvedUrl(null);
      setLoading(true);
      void downloadPlan(raw, controller.signal).catch(() => null).then((blob) => {
        if (!controller.signal.aborted) {
          objectUrl = blob ? URL.createObjectURL(blob) : null;
          setResolvedUrl(objectUrl);
          setError(!objectUrl);
          setLoading(false);
        }
      });
    }
    setModel(null);
    if (media.kind === "model" && training.training_data?.model_id) {
      setLoading(true);
      supabase
        .from("periodization_models")
        .select("description,goal,duration")
        .eq("id", training.training_data.model_id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (controller.signal.aborted) return;
          setModel(data);
          setError(!!error);
          setLoading(false);
        });
    }
    if (media.kind === "html" && !media.html && media.url) {
      setLoading(true);
      fetch(media.url, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Arquivo indisponível");
          const content = await response.text();
          if (!content.trim()) throw new Error("Arquivo vazio");
          if (!controller.signal.aborted) setHtml(content);
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    training.id,
    training.periodization_file_url,
    training.training_data?.file_path,
    media.html,
    media.url,
    media.kind,
    training.training_data?.model_id,
    attempt,
  ]);
  const data = training.training_data || {};
  return (
    <div className="space-y-4">
      <Button variant="outline" className="min-h-11 gap-2" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true"/>
        Voltar aos protocolos
      </Button>
      <div className="rounded-2xl border bg-card p-5">
        <p className="text-label mb-2">Prescrição do professor</p>
        <h2 className="text-display text-2xl">{training.training_name}</h2>
        {training.training_description && (
          <p className="mt-2 text-sm text-muted-foreground">
            {training.training_description}
          </p>
        )}
      </div>
      {loading && <p role="status">Carregando protocolo…</p>}
      <PrescriptionPhaseDetails key={training.id} training={training} />
      {error && (
        <div role="alert" className="surface-card p-4">
          <p>Não foi possível carregar o conteúdo.</p>
          <Button onClick={() => setAttempt((v) => v + 1)}>
            Tentar novamente
          </Button>
        </div>
      )}
      {html && (
        <iframe
          srcDoc={html}
          sandbox="allow-scripts" referrerPolicy="no-referrer"
          title={training.training_name}
          className="w-full h-[75vh] rounded-xl border bg-white"
        />
      )}
      {!html && media.kind === "pdf" && resolvedUrl && (
        <iframe
          src={resolvedUrl}
          title={training.training_name}
          className="w-full h-[75vh] rounded-xl border bg-white"
        />
      )}
      {media.kind === "pdf" && (
        <Button variant="ghost" onClick={() => setAttempt((v) => v + 1)}>
          Atualizar acesso ao arquivo
        </Button>
      )}
      {resolvedUrl && (
        <a
          href={resolvedUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-primary underline"
        >
          {media.kind === "pdf"
            ? "Abrir / baixar PDF"
            : "Abrir arquivo em nova aba"}
        </a>
      )}
      {media.kind === "model" && (
        <div className="surface-card p-4 space-y-2">
          {data.model_title && <p>{data.model_title}</p>}
          {model?.description && (
            <p className="whitespace-pre-wrap">{model.description}</p>
          )}
          {data.goal && <p>Objetivo: {data.goal}</p>}
          {data.duration && <p>Duração: {data.duration}</p>}
          {Array.isArray(data.exercises) && data.exercises.length > 0 && (
            <ol className="divide-y divide-border" aria-label="Exercícios da prescrição">
              {data.exercises.map((ex: any, i: number) => (
                <li key={i} className="grid grid-cols-[auto_1fr] gap-3 py-3">
                  <span className="text-sm font-semibold tabular-nums text-primary" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0">
                    <p className="font-semibold">{normalizeExerciseDisplayName(ex.name)}</p>
                    <p className="text-sm tabular-nums text-muted-foreground">{ex.sets} séries · {formatWorkoutDose(ex)}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {!data.exercises?.length && (
            <p className="text-sm text-muted-foreground">
              Modelo atribuído pelo coach. A prescrição de exercícios deve ser
              preparada pelo coach antes de iniciar uma sessão guiada.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
