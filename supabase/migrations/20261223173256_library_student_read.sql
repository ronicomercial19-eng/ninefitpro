-- Biblioteca Pro (item 4.3): leitura do aluno explícita e única.
-- Antes a leitura dependia da policy genérica "Library readable by
-- authenticated" (USING true), alterada em massa pela migration de
-- segurança do catálogo. Aqui ela vira regra nomeada: aluno identificado
-- (não anônimo) lê o acervo visível; item oculto (fitpro_hidden) só staff
-- vê, pela policy staff_manage_library existente. Escrita continua staff.
-- Duplicados por alias legado NÃO são apagados aqui: a leitura deduplica
-- (src/lib/libraryCatalog.ts) e apagar linha pode quebrar atribuições.
DROP POLICY IF EXISTS "Library readable by authenticated" ON public.library_items;
DROP POLICY IF EXISTS student_read_library ON public.library_items;
CREATE POLICY student_read_library ON public.library_items FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) IS NOT NULL
    AND NOT coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean, false)
    AND coalesce(payload->>'fitpro_hidden', 'false') <> 'true'
  );
GRANT SELECT ON public.library_items TO authenticated;
