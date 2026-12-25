begin;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values('00000000-0000-4000-a000-000000000011','qa-roles@example.invalid',null,'{"fitpro_role":"admin"}');
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000011';
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if public.is_admin(auth.uid()) or private.fitpro_actor_role() is not null or public.current_user_email() is not null then raise exception 'unconfirmed';end if;
 update auth.users set email_confirmed_at=now() where id=auth.uid();
 if public.is_admin(auth.uid()) is not true or private.fitpro_actor_role() is distinct from 'admin' then raise exception 'active';end if;
 update public.profiles set is_active=false where user_id=auth.uid();
 if public.is_admin(auth.uid()) or public.has_role(auth.uid(),'admin') or public.is_trainer(auth.uid()) or private.fitpro_actor_role() is not null then raise exception 'disabled';end if;
end$$;
set local role authenticated;
do $$begin
 update public.profiles set full_name='QA' where user_id=auth.uid();
 if found then raise exception 'disabled edit';end if;
 if public.fn_fitpro_can_prescribe(auth.uid()) is not false then raise exception 'write guard';end if;
 perform 1 from public.user_workout_logs limit 1;
 perform 1 from public.exercise_logs limit 1;
 perform 1 from public.posts limit 1;
 perform 1 from public.feed_visibility limit 1;
 if exists(select from public.api_connectors) then raise exception 'connector exposed'; end if;
end$$;
reset role;
select true passed;rollback;
