-- Expired entries remain listed for renewal. Future and disabled plans stay private.
alter policy fitpro_assignments_read on public.student_training_assignments
using (private.fitpro_can_manage_athlete(student_id) or (
 student_id=(select public.fn_current_athlete_id()) and is_active is true
 and start_date <= (now() at time zone 'America/Sao_Paulo')::date
));
-- The proxy uses service_role. Direct access already has a deny-all policy.
revoke all on public.fitpro_healthflix_assignments,public.fitpro_healthflix_progress from public,anon,authenticated;
