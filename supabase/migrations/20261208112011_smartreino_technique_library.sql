CREATE TABLE public.smart_treino_techniques (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  source_reference jsonb NOT NULL DEFAULT '{}'::jsonb,
  examples jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_document text NOT NULL,
  source_sha256 text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.smart_treino_techniques ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.smart_treino_techniques FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.smart_treino_techniques TO authenticated;
CREATE POLICY technique_catalog_read ON public.smart_treino_techniques FOR SELECT TO authenticated
  USING (is_active AND (SELECT auth.uid()) IS NOT NULL
    AND coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false) = false);
COMMENT ON TABLE public.smart_treino_techniques IS 'Referências de técnicas do SmartTreino. Doses do documento de origem são exemplos; aplicação depende da prescrição contextualizada.';

INSERT INTO public.smart_treino_techniques
  (id,name,category,description,source_reference,examples,source_document,source_sha256)
SELECT id,name,category,description,reference,examples,'Treinos & Técnicas.html',
  '367cff4b2ac8e34e3e4037cb1abcb30c77886708841c3c85b14c85066bd54f56'
FROM (VALUES
  ('bi-set-super-set','Bi-Set / Super-Set','Associação',
   'Executar o primeiro exercício seguido do segundo, sem descanso entre eles.',
   '{"exercise_sequence":2,"rest_between_exercises_seconds":0}'::jsonb,
   '[{"workout":"A","exercises":["Afundo com Halteres","Cadeira Extensora Bilateral"]},{"workout":"A","exercises":["Agachamento Sumô com Halter","Cadeira Abdutora"]},{"workout":"B","exercises":["Puxada Polia Romana","Remada Articulada Pronada(a)"]}]'::jsonb),
  ('drop-set','Drop-Set','Intensificação',
   'No documento, após a falha, reduzir 20–30% da carga e realizar mais repetições.',
   '{"load_reduction_percent":[20,30],"source_uses_failure":true}'::jsonb,
   '[{"workout":"B","exercise":"Remada Articulada Pronada(a)"},{"workout":"C","exercise":"Elevação Lateral Polia","application":"última série"}]'::jsonb),
  ('rest-pause','Rest-Pause','Intensificação',
   'No documento, alcançar a falha, pausar 10–15 segundos e retomar as repetições.',
   '{"pause_seconds":[10,15],"source_uses_failure":true}'::jsonb,
   '[{"workout":"B","exercise":"Mesa Flexora","application":"última série"},{"workout":"C","exercise":"Tríceps Polia Corda"}]'::jsonb),
  ('ponto-zero-isometria','Ponto Zero / Isometria','Controle',
   'Sustentar uma posição estática no ponto de tensão indicado para o exercício.',
   '{"example_hold_seconds":[2,10,45],"duration_is_exercise_specific":true}'::jsonb,
   '[{"workout":"A","exercise":"Leg Press","hold_seconds":10},{"workout":"A","exercise":"Abdominal Reto","hold_seconds":2},{"workout":"B","exercise":"Gêmeos no Leg Press","hold_seconds":2,"position":"alongado"},{"workout":"C","exercise":"Prancha Isométrica Lateral","hold_seconds":45}]'::jsonb),
  ('cadencia-lenta','Cadência Lenta','Controle',
   'Realizar subida e descida de forma lenta e controlada. O documento não define segundos por fase.',
   '{"concentric":"lenta","eccentric":"lenta","seconds_per_phase":null}'::jsonb,
   '[{"workout":"A","exercise":"Cadeira Extensora","application":"subida e descida controladas"}]'::jsonb)
) AS techniques(id,name,category,description,reference,examples)
ON CONFLICT (id) DO NOTHING;
