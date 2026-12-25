CREATE OR REPLACE FUNCTION public.is_professor(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
  SELECT FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id
  JOIN auth.users u ON u.id=r.user_id
  WHERE r.user_id=check_user_id AND r.role IN ('professor','trainer','admin','super_admin')
  AND p.is_active IS TRUE AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS NOT TRUE
 )
$$;

ALTER POLICY "Professores podem gerenciar análises de seus alunos" ON public.analises_ia_aluno
 USING (professor_id=auth.uid() AND public.is_professor(auth.uid()) AND
    EXISTS (SELECT FROM public.alunos a WHERE a.id=analises_ia_aluno.aluno_id AND a.professor_id=auth.uid()))
 WITH CHECK (professor_id=auth.uid() AND public.is_professor(auth.uid()) AND
    EXISTS (SELECT FROM public.alunos a WHERE a.id=analises_ia_aluno.aluno_id AND a.professor_id=auth.uid()));

CREATE FUNCTION private.fitpro_prevent_reassignment() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user IN ('authenticated','anon') AND (
   OLD.student_id IS DISTINCT FROM NEW.student_id OR
   (to_jsonb(OLD)->TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(NEW)->TG_ARGV[0])
 ) THEN RAISE EXCEPTION 'record_owner_locked' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fitpro_lock_appointment_parties BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION private.fitpro_prevent_reassignment('teacher_id');
CREATE TRIGGER fitpro_lock_assignment_parties BEFORE UPDATE ON public.student_training_assignments FOR EACH ROW EXECUTE FUNCTION private.fitpro_prevent_reassignment('created_by');
