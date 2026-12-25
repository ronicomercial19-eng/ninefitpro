-- Trusted API clients and existing SECURITY DEFINER procedures retain their grants.
drop policy if exists "Authenticated insert api logs" on public.api_access_logs;
drop policy if exists "Authenticated insert fitpro events" on public.fitpro_events;
drop policy if exists authenticated_read on public.referencias_planejamento;
revoke insert,update,delete,truncate on public.api_access_logs,public.fitpro_events from public,anon,authenticated;
revoke all on public.referencias_planejamento from public,anon,authenticated;
