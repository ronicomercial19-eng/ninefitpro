begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000014','QA');

set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if has_table_privilege('authenticated','public.user_achievements','INSERT,UPDATE,DELETE') then raise exception 'direct write'; end if;
end$$;
reset role;
insert into private.student_reward_receipts(athlete_id,event_type,event_id,xp)
select '00000000-0000-4000-a000-000000000012','complete_profile_7d','complete_profile_7d',500 from generate_series(1,2) on conflict do nothing;
do $$begin
 if (select count(*) from public.user_achievements where athlete_id='00000000-0000-4000-a000-000000000012' and points=500 and achievement_type='consistency_7d')<>1 then raise exception 'badge count';end if;
end$$;
rollback;
