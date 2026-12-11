SET lock_timeout='3s';
DROP POLICY "Only permanent users can view activation_events" ON public.activation_events;
DROP POLICY perm_only_select ON public.activation_events;
DROP POLICY perm_only_insert ON public.activation_events;
