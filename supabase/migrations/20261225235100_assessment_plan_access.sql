create policy fitpro_private_plan_download on storage.objects as restrictive
for select to authenticated using (
 bucket_id <> 'plans-pdfs' or (select storage.allow_only_operation('storage.object.get_authenticated'))
);

create or replace function private.fitpro_assessment_manager(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select private.fitpro_payment_manager(target) or exists(
  select 1 from public.athletes a where a.user_id=target and private.fitpro_can_manage_athlete(a.id)
 );
$$;
revoke all on function private.fitpro_assessment_manager(uuid) from public,anon;
grant execute on function private.fitpro_assessment_manager(uuid) to authenticated;
alter policy "Professors can create assessments" on public.physical_assessments
to authenticated with check (professor_id=(select auth.uid()) and private.fitpro_assessment_manager(user_id));
alter policy "Professors can update assessments" on public.physical_assessments
to authenticated using (professor_id=(select auth.uid()) and private.fitpro_assessment_manager(user_id))
with check (professor_id=(select auth.uid()) and private.fitpro_assessment_manager(user_id));
