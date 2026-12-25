create or replace function private.fitpro_payment_manager(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (
 (select private.fitpro_actor_role()) in ('admin','super_admin')
 or ((select private.fitpro_actor_role()) in ('professor','trainer')
 and exists(select 1 from public.students s join public.profiles p on p.id=s.profile_id
 where s.professor_id=(select auth.uid()) and p.user_id=target and p.user_id<>s.professor_id))
);
$$;
revoke all on function private.fitpro_payment_manager(uuid) from public,anon;
grant execute on function private.fitpro_payment_manager(uuid) to authenticated;
-- A student can still read receipts through "Students view own payments".
alter policy "Professors manage student payments" on public.payments
to authenticated using (private.fitpro_payment_manager(student_id))
with check (private.fitpro_payment_manager(student_id));

create policy fitpro_no_guest_identity on storage.objects as restrictive
for all to authenticated
using (not coalesce((select auth.jwt()->>'is_anonymous')::boolean,false))
with check (not coalesce((select auth.jwt()->>'is_anonymous')::boolean,false));
