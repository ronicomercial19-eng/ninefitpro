CREATE OR REPLACE FUNCTION public.current_user_email()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT email::text FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL AND is_anonymous IS NOT TRUE;
$function$;
CREATE OR REPLACE FUNCTION private.fitpro_actor_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN p.is_active IS FALSE THEN NULL ELSE p.role::text END
  FROM public.profiles p JOIN auth.users u ON u.id=p.user_id
  WHERE p.user_id=auth.uid() AND p.is_active IS TRUE AND u.is_anonymous IS NOT TRUE
    AND (p.role::text = 'student' OR u.email_confirmed_at IS NOT NULL);
$function$;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active IS TRUE
    JOIN auth.users u ON u.id=r.user_id AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS NOT TRUE
    WHERE r.user_id = _user_id
      AND r.role = _role
  );
$function$;
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active IS TRUE
    JOIN auth.users u ON u.id=r.user_id AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS NOT TRUE
    WHERE r.user_id = check_user_id
    AND r.role IN ('admin', 'super_admin')
  );
$function$;
CREATE OR REPLACE FUNCTION public.is_trainer(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles r
    JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active IS TRUE
    JOIN auth.users u ON u.id=r.user_id AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS NOT TRUE
    WHERE r.user_id = _user_id
      AND r.role IN ('trainer', 'admin', 'super_admin')
  );
$function$;
ALTER POLICY "Users can update own profile" ON public.profiles
 USING (user_id=auth.uid() AND is_active IS TRUE AND NOT coalesce((auth.jwt()->>'is_anonymous')::boolean,false))
 WITH CHECK (user_id=auth.uid() AND is_active IS TRUE);
DROP POLICY IF EXISTS "connectors readable by staff" ON public.api_connectors;
ALTER POLICY "athlete reads own weight history" ON public.athlete_weight_history
 USING (athlete_id=public.fn_current_athlete_id() OR private.fitpro_can_manage_athlete(athlete_id));

CREATE OR REPLACE FUNCTION public.can_access_instructor_content(_user_id uuid, _instructor_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT coalesce(_user_id=auth.uid() AND NOT coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
    AND (EXISTS (SELECT FROM public.instructor_subscriptions s WHERE s.user_id=auth.uid() AND s.instructor_id=_instructor_id AND s.status='active')
    OR EXISTS (SELECT FROM public.instructor_profiles i WHERE i.id=_instructor_id AND i.user_id=auth.uid())),false)
$$;
CREATE OR REPLACE FUNCTION private.fitpro_post_visible(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT FROM public.posts p LEFT JOIN public.feed_visibility v ON v.post_id=p.id
   WHERE p.id=p_id AND (p.author_id=auth.uid() OR (p.is_published IS TRUE AND (
      coalesce(v.visibility::text,'free')='free'
      OR (v.visibility::text='instructor_only' AND EXISTS (
        SELECT FROM public.instructor_profiles i WHERE i.user_id=p.author_id
        AND public.can_access_instructor_content(auth.uid(),i.id)
      ))
   )))
 )
$$;
REVOKE ALL ON FUNCTION private.fitpro_post_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.fitpro_post_visible(uuid) TO anon,authenticated;
ALTER POLICY "Everyone can view published posts" ON public.posts
 USING (is_published IS TRUE AND private.fitpro_post_visible(id));
ALTER POLICY "fv read" ON public.feed_visibility
 USING (auth.uid() IS NOT NULL AND NOT coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 AND private.fitpro_post_visible(post_id));
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT ur.role::text
  FROM public.user_roles ur
  JOIN public.profiles p ON p.user_id=ur.user_id AND p.is_active IS TRUE
  JOIN auth.users u ON u.id=ur.user_id AND u.is_anonymous IS NOT TRUE
  WHERE ur.user_id=_user_id AND (ur.role::text IN ('user','student') OR u.email_confirmed_at IS NOT NULL)
  ORDER BY CASE ur.role::text
    WHEN 'super_admin' THEN 1
    WHEN 'admin' THEN 2
    WHEN 'professor' THEN 3
    WHEN 'trainer' THEN 4
    WHEN 'student' THEN 5
    WHEN 'user' THEN 6
    ELSE 99
  END
  LIMIT 1;
$function$;
ALTER POLICY exercises_canonical_staff_write ON public.exercises
 USING (private.fitpro_actor_role() IN ('admin','super_admin') OR
        (created_by=auth.uid() AND private.fitpro_actor_role() IN ('professor','trainer')))
 WITH CHECK (private.fitpro_actor_role() IN ('admin','super_admin') OR
        (created_by=auth.uid() AND private.fitpro_actor_role() IN ('professor','trainer')));
CREATE OR REPLACE FUNCTION private.fitpro_log_manager(target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT coalesce(private.fitpro_actor_role() IN ('admin','super_admin'),false)
  OR (private.fitpro_actor_role() IN ('professor','trainer') AND EXISTS (
     SELECT FROM public.athletes a WHERE a.coach_id=auth.uid() AND a.user_id=target));
$$;
REVOKE ALL ON FUNCTION private.fitpro_log_manager(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.fitpro_log_manager(uuid) TO authenticated;
ALTER POLICY "Owner or staff view workout logs" ON public.workout_logs
 USING (student_id=auth.uid() OR private.fitpro_log_manager(student_id));
CREATE POLICY fitpro_scoped_log_change ON public.workout_logs AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (private.fitpro_log_manager(student_id)) WITH CHECK (private.fitpro_log_manager(student_id));
ALTER POLICY "Owner or staff view exercise logs" ON public.exercise_logs
 USING (EXISTS (SELECT FROM public.workout_logs w WHERE w.id=workout_log_id AND
       (w.student_id=auth.uid() OR private.fitpro_log_manager(w.student_id))));
ALTER POLICY "Trainers can manage exercise logs" ON public.exercise_logs
 USING (EXISTS (SELECT FROM public.workout_logs w WHERE w.id=workout_log_id AND private.fitpro_log_manager(w.student_id)))
 WITH CHECK (EXISTS (SELECT FROM public.workout_logs w WHERE w.id=workout_log_id AND private.fitpro_log_manager(w.student_id)));

DROP POLICY IF EXISTS "Users view own workout logs" ON public.user_workout_logs;
ALTER POLICY "Owner view user workout logs" ON public.user_workout_logs
 USING (user_email=public.current_user_email() OR EXISTS (
 SELECT FROM public.athletes a WHERE a.email=user_workout_logs.user_email AND private.fitpro_can_manage_athlete(a.id)));
ALTER POLICY "Trainers can manage workout logs" ON public.user_workout_logs
 USING (EXISTS (SELECT FROM public.athletes a WHERE a.email=user_workout_logs.user_email AND private.fitpro_can_manage_athlete(a.id)))
 WITH CHECK (EXISTS (SELECT FROM public.athletes a WHERE a.email=user_workout_logs.user_email AND private.fitpro_can_manage_athlete(a.id)));

CREATE OR REPLACE FUNCTION public.fn_fitpro_can_prescribe(p_target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND NOT coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 AND EXISTS (SELECT FROM public.athletes a WHERE a.id=p_target AND private.fitpro_can_manage_athlete(a.id))
$$;
REVOKE ALL ON FUNCTION public.fn_fitpro_can_prescribe(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_fitpro_can_prescribe(uuid) TO authenticated;
